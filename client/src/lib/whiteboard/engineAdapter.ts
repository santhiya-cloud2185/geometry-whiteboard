import {
  applyFillShapeAction,
  renderFreehandAction,
  renderPathAction,
} from './illustrationRenderer';
import {
  Canvas,
  Circle,
  FabricImage,
  FabricObject,
  Group,
  IText,
  Line,
  Path,
  PencilBrush,
  Point,
  Polygon,
  Rect,
  Textbox,
  type TPointerEventInfo,
} from 'fabric';
import type {
  TeachingLesson,
  WhiteboardAction,
} from '@geometry-whiteboard/shared';
import {
  DEFAULT_TOOL_STYLE,
  getEraserDiameter,
} from '@/constants/whiteboard';
import { applyPartialEraseOnCanvas } from '@/lib/whiteboard/partialEraser';
import { parseAiAnswerBlocks } from '@/lib/whiteboard/aiAnswerFormatter';
import {
  buildEducationalIllustration,
  detectIllustrationTopic,
} from '@/lib/whiteboard/educationalIllustrations';
import {
  ensureTeachingFontsLoaded,
  TEACHING_TYPOGRAPHY,
} from '@/lib/whiteboard/teachingFonts';
import {
  applyStyleToFabricObject,
  createDrawingShape,
  finalizeCurvedOr3DShapeGeometry,
  getDefaultShapeSize,
  isShapeTooSmall,
  updateDrawingShape,
} from '@/lib/whiteboard/shapeFactory';
import type {
  CanvasBackgroundType,
  InstrumentDrawingSpec,
  LessonAlignment,
  ShapeVariant,
  ToolStyleSettings,
  WhiteboardEngineAdapter,
  WhiteboardHistoryState,
  WhiteboardTool,
} from '@/types/whiteboard';

const MAX_HISTORY_ENTRIES = 80;
const BASE_TARGET_FIND_TOLERANCE_PX = 8;

function paintBackgroundOnContext(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  background: CanvasBackgroundType
): void {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  if (background === 'dotted') {
    const spacing = 24;
    ctx.fillStyle = '#cbd5e1';
    for (let x = spacing; x < width; x += spacing) {
      for (let y = spacing; y < height; y += spacing) {
        ctx.beginPath();
        ctx.arc(x, y, 1.25, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return;
  }

  if (background === 'graph') {
    const minor = 24;
    const major = 120;

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= width; x += minor) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, height);
    }
    for (let y = 0; y <= height; y += minor) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(100, 116, 139, 0.34)';
    ctx.beginPath();
    for (let x = 0; x <= width; x += major) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, height);
    }
    for (let y = 0; y <= height; y += major) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();
  }
}

function buildArcPathData(
  cx: number,
  cy: number,
  radius: number,
  startAngleRad: number,
  sweepAngleRad: number
): string {
  const clampedSweep =
    sweepAngleRad >= 0
      ? Math.min(sweepAngleRad, Math.PI * 1.999)
      : Math.max(sweepAngleRad, -Math.PI * 1.999);
  const endAngleRad = startAngleRad + clampedSweep;
  const x0 = cx + radius * Math.cos(startAngleRad);
  const y0 = cy + radius * Math.sin(startAngleRad);
  const x1 = cx + radius * Math.cos(endAngleRad);
  const y1 = cy + radius * Math.sin(endAngleRad);
  const largeArcFlag = Math.abs(clampedSweep) > Math.PI ? 1 : 0;
  const sweepFlag = clampedSweep >= 0 ? 1 : 0;
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${radius.toFixed(2)} ${radius.toFixed(2)} 0 ${largeArcFlag} ${sweepFlag} ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

function createInstrumentFabricObject(
  spec: InstrumentDrawingSpec,
  style: ToolStyleSettings
): FabricObject | null {
  const commonProps = {
    stroke: style.strokeColor,
    strokeWidth: style.strokeWidth,
    strokeUniform: true,
    selectable: false,
    evented: false,
  };

  switch (spec.kind) {
    case 'line':
      return new Line([spec.x1, spec.y1, spec.x2, spec.y2], {
        ...commonProps,
        strokeLineCap: 'round',
        fill: null,
      });

    case 'circle':
      if (spec.radius < 2) {
        return null;
      }
      return new Circle({
        ...commonProps,
        originX: 'center',
        originY: 'center',
        left: spec.cx,
        top: spec.cy,
        radius: spec.radius,
        fill: 'transparent',
      });

    case 'arc': {
      if (spec.radius < 2 || Math.abs(spec.sweepAngleRad) < 0.015) {
        return null;
      }
      if (Math.abs(spec.sweepAngleRad) >= Math.PI * 1.97) {
        return new Circle({
          ...commonProps,
          originX: 'center',
          originY: 'center',
          left: spec.cx,
          top: spec.cy,
          radius: spec.radius,
          fill: 'transparent',
        });
      }
      const d = buildArcPathData(
        spec.cx,
        spec.cy,
        spec.radius,
        spec.startAngleRad,
        spec.sweepAngleRad
      );
      return new Path(d, {
        ...commonProps,
        fill: 'transparent',
        strokeLineCap: 'round',
      });
    }

    case 'label':
      return new IText(spec.text, {
        originX: 'center',
        originY: 'center',
        left: spec.x,
        top: spec.y,
        fill: style.strokeColor,
        fontSize: 15,
        fontWeight: 600,
        fontFamily: 'system-ui, -apple-system, sans-serif',
        selectable: false,
        evented: false,
      });
  }
}

/**
 * Fabric.js canvas controller implementing WhiteboardEngineAdapter.
 * Handles freehand pen strokes, 2D/3D educational shapes, circular eraser,
 * selection/transforms, geometry instrument outputs, undo/redo, and PNG export.
 */
export class FabricWhiteboardEngine implements WhiteboardEngineAdapter {
  private fabricCanvas: Canvas | null = null;
  private brush: PencilBrush | null = null;
  private width = 0;
  private height = 0;

  private activeTool: WhiteboardTool = 'pen';
  private activeShape: ShapeVariant = 'triangle';
  private style: ToolStyleSettings = { ...DEFAULT_TOOL_STYLE };
  private background: CanvasBackgroundType = 'plain';

  private startPoint: Point | null = null;
  private drawingShape: FabricObject | null = null;
  private isErasing = false;
  private erasedDuringGesture = false;
  private lastEraserPoint: Point | null = null;
  private activeLessonGroup: Group | null = null;
  private activeLessonAlignment: LessonAlignment = 'left';
  private windowPointerListenersAttached = false;

  private readonly liveOverlayObjects = new Map<string, FabricObject>();

  private history: string[] = [];
  private historyIndex = -1;
  private isRestoringHistory = false;
  private restoreToken = 0;
  private restoreAbortController: AbortController | null = null;

  private readonly historyListeners = new Set<
    (state: WhiteboardHistoryState) => void
  >();
  private readonly selectionListeners = new Set<
    (hasSelection: boolean) => void
  >();

  mount(canvasElement: HTMLCanvasElement, container: HTMLElement): void {
    if (this.fabricCanvas) {
      this.dispose();
    }

    const rect = container.getBoundingClientRect();
    const initialWidth = Math.max(1, Math.floor(rect.width));
    const initialHeight = Math.max(1, Math.floor(rect.height));
    this.width = initialWidth;
    this.height = initialHeight;

    const canvas = new Canvas(canvasElement, {
      width: initialWidth,
      height: initialHeight,
      enablePointerEvents: true,
      preserveObjectStacking: true,
      uniformScaling: false,
      uniScaleKey: 'shiftKey',
      selection: false,
      targetFindTolerance: BASE_TARGET_FIND_TOLERANCE_PX,
      selectionColor: 'rgba(79, 70, 229, 0.1)',
      selectionBorderColor: '#4f46e5',
      selectionLineWidth: 1.5,
    });

    const brush = new PencilBrush(canvas);
    brush.color = this.style.strokeColor;
    brush.width = this.style.strokeWidth;
    canvas.freeDrawingBrush = brush;

    this.fabricCanvas = canvas;
    this.brush = brush;

    this.attachCanvasListeners(canvas);
    void ensureTeachingFontsLoaded();
    this.syncToolMode();

    this.history = [JSON.stringify(canvas.toJSON())];
    this.historyIndex = 0;
    this.notifyHistoryListeners();
    this.notifySelectionListeners();
  }

  dispose(): void {
    this.detachWindowPointerListeners();
    this.cancelActiveInteraction();
    this.liveOverlayObjects.clear();
    this.restoreAbortController?.abort();
    this.restoreAbortController = null;
    this.restoreToken += 1;
    this.isRestoringHistory = false;

    const canvas = this.fabricCanvas;
    if (canvas) {
      this.detachCanvasListeners(canvas);
      this.fabricCanvas = null;
      this.brush = null;
      void canvas.dispose().catch(() => {
        // Ignore aborted dispose promises during React StrictMode remounts.
      });
    }

    this.history = [];
    this.historyIndex = -1;
    this.notifyHistoryListeners();
    this.notifySelectionListeners();
  }

  resize(width: number, height: number): void {
    const nextWidth = Math.floor(width);
    const nextHeight = Math.floor(height);
    if (!this.fabricCanvas || nextWidth <= 0 || nextHeight <= 0) {
      return;
    }

    this.width = nextWidth;
    this.height = nextHeight;
    this.fabricCanvas.setDimensions({ width: nextWidth, height: nextHeight });
    this.fabricCanvas.calcOffset();
    this.fabricCanvas.requestRenderAll();
  }

  setTool(tool: WhiteboardTool, shape?: ShapeVariant): void {
    this.finishActiveInteraction();
    this.activeTool = tool;
    if (shape) {
      this.activeShape = shape;
    }
    this.syncToolMode();
    this.notifySelectionListeners();
  }

  setStyle(style: ToolStyleSettings): void {
    this.style = { ...style };
    if (this.brush) {
      this.brush.color = this.style.strokeColor;
      this.brush.width = this.style.strokeWidth;
    }
  }

  applyStyleToSelection(style: Partial<ToolStyleSettings>): void {
    if (!this.fabricCanvas) {
      return;
    }

    const activeObject = this.fabricCanvas.getActiveObject();
    if (!activeObject) {
      return;
    }

    const changed = applyStyleToFabricObject(activeObject, style);
    if (changed) {
      this.fabricCanvas.requestRenderAll();
      this.commitHistorySnapshot();
    }
  }

  setBackground(background: CanvasBackgroundType): void {
    this.background = background;
  }

  undo(): void {
    if (this.historyIndex <= 0) {
      return;
    }
    this.restoreHistoryAt(this.historyIndex - 1);
  }

  redo(): void {
    if (this.historyIndex >= this.history.length - 1) {
      return;
    }
    this.restoreHistoryAt(this.historyIndex + 1);
  }

  deleteSelected(): boolean {
    if (!this.fabricCanvas || this.activeTool !== 'select') {
      return false;
    }

    const activeObjects = this.fabricCanvas.getActiveObjects();
    if (activeObjects.length === 0) {
      return false;
    }

    const editingText = activeObjects.some(
      (obj) => obj instanceof IText && obj.isEditing
    );
    if (editingText) {
      return false;
    }

    this.fabricCanvas.discardActiveObject();
    for (const obj of activeObjects) {
      this.fabricCanvas.remove(obj);
    }
    this.fabricCanvas.requestRenderAll();
    this.notifySelectionListeners();
    this.commitHistorySnapshot();
    return true;
  }

  clearCanvas(): void {
    if (!this.fabricCanvas) {
      return;
    }

    this.cancelActiveInteraction();
    this.liveOverlayObjects.clear();
    this.fabricCanvas.discardActiveObject();

    const objects = [...this.fabricCanvas.getObjects()];
    for (const obj of objects) {
      this.fabricCanvas.remove(obj);
    }

    this.fabricCanvas.requestRenderAll();
    this.notifySelectionListeners();
    this.commitHistorySnapshot();
  }

  resetSession(): void {
    if (!this.fabricCanvas) {
      return;
    }

    this.cancelActiveInteraction();
    this.restoreAbortController?.abort();
    this.restoreAbortController = null;
    this.restoreToken += 1;
    this.isRestoringHistory = false;

    this.liveOverlayObjects.clear();
    this.fabricCanvas.discardActiveObject();

    const objects = [...this.fabricCanvas.getObjects()];
    for (const obj of objects) {
      this.fabricCanvas.remove(obj);
    }

    this.history = [JSON.stringify(this.fabricCanvas.toJSON())];
    this.historyIndex = 0;

    this.fabricCanvas.requestRenderAll();
    this.notifyHistoryListeners();
    this.notifySelectionListeners();
  }

  hasContent(): boolean {
    if (!this.fabricCanvas) {
      return false;
    }

    const objects = this.fabricCanvas.getObjects();
    if (this.liveOverlayObjects.size === 0) {
      return objects.length > 0;
    }

    const overlaySet = new Set(this.liveOverlayObjects.values());
    return objects.some((obj) => !overlaySet.has(obj));
  }

  executeAiActions(actions: WhiteboardAction[]): {
    executedCount: number;
    errors: string[];
  } {
    if (!this.fabricCanvas) {
      return {
        executedCount: 0,
        errors: ['Whiteboard canvas is not ready yet.'],
      };
    }

    const selectable = this.activeTool === 'select';
    const evented = this.activeTool === 'select' || this.activeTool === 'eraser';
    const errors: string[] = [];
    let executedCount = 0;
    let needsCommit = false;

    for (const action of actions) {
      try {
        switch (action.type) {
          case 'draw_circle': {
            const { x, y, radius, label, color } = action.params;
            if (
              !Number.isFinite(x) ||
              !Number.isFinite(y) ||
              !Number.isFinite(radius) ||
              radius <= 0
            ) {
              errors.push('draw_circle: invalid coordinates or radius.');
              continue;
            }
            const circle = new Circle({
              left: x - radius,
              top: y - radius,
              radius,
              originX: 'left',
              originY: 'top',
              fill: 'transparent',
              stroke: color || this.style.strokeColor,
              strokeWidth: this.style.strokeWidth,
              opacity: 1,
              strokeUniform: true,
              selectable,
              evented,
            });
            this.fabricCanvas.add(circle);
            if (label) {
              const text = new IText(label, {
                left: x,
                top: y - radius - 22,
                fontSize: 16,
                fill: color || this.style.strokeColor,
                opacity: 1,
                selectable,
                evented,
              });
              this.fabricCanvas.add(text);
            }
            executedCount++;
            needsCommit = true;
            break;
          }

          case 'draw_rectangle': {
            const { x, y, width, height, label, color } = action.params;
            if (
              !Number.isFinite(x) ||
              !Number.isFinite(y) ||
              !Number.isFinite(width) ||
              !Number.isFinite(height) ||
              width <= 0 ||
              height <= 0
            ) {
              errors.push('draw_rectangle: invalid coordinates or dimensions.');
              continue;
            }
            const rect = new Rect({
              left: x,
              top: y,
              width,
              height,
              originX: 'left',
              originY: 'top',
              fill: 'transparent',
              stroke: color || this.style.strokeColor,
              strokeWidth: this.style.strokeWidth,
              opacity: 1,
              strokeUniform: true,
              selectable,
              evented,
            });
            this.fabricCanvas.add(rect);
            if (label) {
              const text = new IText(label, {
                left: x,
                top: y - 22,
                fontSize: 16,
                fill: color || this.style.strokeColor,
                opacity: 1,
                selectable,
                evented,
              });
              this.fabricCanvas.add(text);
            }
            executedCount++;
            needsCommit = true;
            break;
          }

          case 'draw_triangle': {
            const { points, label, color } = action.params;
            if (!Array.isArray(points) || points.length !== 3) {
              errors.push('draw_triangle: expected 3 points.');
              continue;
            }
            const triangle = new Polygon(
              points.map((p) => ({ x: p.x, y: p.y })),
              {
                fill: 'transparent',
                stroke: color || this.style.strokeColor,
                strokeWidth: this.style.strokeWidth,
                opacity: 1,
                strokeUniform: true,
                selectable,
                evented,
              }
            );
            this.fabricCanvas.add(triangle);
            const firstPoint = points[0];
            if (label && firstPoint) {
              const text = new IText(label, {
                left: firstPoint.x,
                top: firstPoint.y - 22,
                fontSize: 16,
                fill: color || this.style.strokeColor,
                opacity: 1,
                selectable,
                evented,
              });
              this.fabricCanvas.add(text);
            }
            executedCount++;
            needsCommit = true;
            break;
          }

          case 'draw_line': {
            const { x1, y1, x2, y2, label, color } = action.params;
            if (
              !Number.isFinite(x1) ||
              !Number.isFinite(y1) ||
              !Number.isFinite(x2) ||
              !Number.isFinite(y2)
            ) {
              errors.push('draw_line: invalid coordinates.');
              continue;
            }
            const line = new Line([x1, y1, x2, y2], {
              stroke: color || this.style.strokeColor,
              strokeWidth: this.style.strokeWidth,
              opacity: 1,
              strokeUniform: true,
              selectable,
              evented,
            });
            this.fabricCanvas.add(line);
            if (label) {
              const text = new IText(label, {
                left: (x1 + x2) / 2,
                top: (y1 + y2) / 2 - 20,
                fontSize: 16,
                fill: color || this.style.strokeColor,
                opacity: 1,
                selectable,
                evented,
              });
              this.fabricCanvas.add(text);
            }
            executedCount++;
            needsCommit = true;
            break;
          }

          case 'draw_polygon': {
            const { points, label, color } = action.params;
            if (!Array.isArray(points) || points.length < 3) {
              errors.push('draw_polygon: expected at least 3 points.');
              continue;
            }
            const polygon = new Polygon(
              points.map((p) => ({ x: p.x, y: p.y })),
              {
                fill: 'transparent',
                stroke: color || this.style.strokeColor,
                strokeWidth: this.style.strokeWidth,
                opacity: 1,
                strokeUniform: true,
                selectable,
                evented,
              }
            );
            this.fabricCanvas.add(polygon);
            const firstPoint = points[0];
            if (label && firstPoint) {
              const text = new IText(label, {
                left: firstPoint.x,
                top: firstPoint.y - 22,
                fontSize: 16,
                fill: color || this.style.strokeColor,
                opacity: 1,
                selectable,
                evented,
              });
              this.fabricCanvas.add(text);
            }
            executedCount++;
            needsCommit = true;
            break;
          }

          case 'draw_text': {
            const { x, y, text, fontSize, color, bold } = action.params;
            if (!Number.isFinite(x) || !Number.isFinite(y) || !text.trim()) {
              errors.push('draw_text: invalid coordinates or empty text.');
              continue;
            }
            const textObj = new IText(text, {
              left: x,
              top: y,
              fontSize: fontSize && fontSize > 0 ? fontSize : 18,
              fontWeight: bold ? 'bold' : 'normal',
              fill: color || this.style.strokeColor,
              opacity: 1,
              selectable,
              evented,
            });
            this.fabricCanvas.add(textObj);
            executedCount++;
            needsCommit = true;
            break;
          }

          case 'erase': {
            const { x, y, radius } = action.params;
            if (x !== undefined && y !== undefined) {
              const eraserRadius =
                radius !== undefined && radius > 0
                  ? radius
                  : getEraserDiameter(this.style.strokeWidth) / 2;
              applyPartialEraseOnCanvas(
                this.fabricCanvas,
                {
                  a: new Point(x, y),
                  b: new Point(x, y),
                  radius: eraserRadius,
                },
                false,
                true
              );
              executedCount++;
              needsCommit = true;
            } else {
              errors.push('erase: missing x/y coordinates.');
            }
            break;
          }

          case 'undo': {
            this.undo();
            executedCount++;
            needsCommit = false;
            break;
          }

          case 'redo': {
            this.redo();
            executedCount++;
            needsCommit = false;
            break;
          }

          case 'clear_canvas': {
            this.clearCanvas();
            executedCount++;
            needsCommit = false;
            break;
          }

          case 'draw_image': {
            const src = action.params?.src?.trim();
            if (!src) {
              errors.push('draw_image: src is required.');
              break;
            }
            void this.insertImage(src).catch((err) => {
              console.error('Failed to insert generated image onto canvas:', err);
            });
            executedCount++;
            needsCommit = false;
            break;
          }

          default: {
            errors.push(
              `Unsupported action type: ${(action as { type?: string }).type ?? 'unknown'}`
            );
          }
        }
      } catch (err) {
        errors.push(
          `Failed to execute ${action.type}: ${
            err instanceof Error ? err.message : 'Unknown error'
          }`
        );
      }
    }

    if (needsCommit) {
      this.fabricCanvas.requestRenderAll();
      this.commitHistorySnapshot();
    }

    return { executedCount, errors };
  }

  private createDiagramObjectsForAction(
    action: WhiteboardAction,
    errors: string[]
  ): FabricObject[] {
    const created: FabricObject[] = [];
    const stroke = this.style.strokeColor;
    const strokeWidth = this.style.strokeWidth;

    switch (action.type) {
      case 'draw_circle': {
        const { x, y, radius, label, color } = action.params;
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(radius) || radius <= 0) {
          errors.push('draw_circle: invalid coordinates or radius.');
          return created;
        }
        created.push(
          new Circle({
            left: x - radius,
            top: y - radius,
            radius,
            originX: 'left',
            originY: 'top',
            fill: 'transparent',
            stroke: color || stroke,
            strokeWidth,
            strokeUniform: true,
          })
        );
        if (label) {
          created.push(
            new IText(label, {
              left: x,
              top: y - radius - 22,
              fontSize: 15,
              fill: color || stroke,
            })
          );
        }
        break;
      }
      case 'draw_rectangle': {
        const { x, y, width, height, label, color } = action.params;
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
          errors.push('draw_rectangle: invalid coordinates or dimensions.');
          return created;
        }
        created.push(
          new Rect({
            left: x,
            top: y,
            width,
            height,
            originX: 'left',
            originY: 'top',
            fill: 'transparent',
            stroke: color || stroke,
            strokeWidth,
            strokeUniform: true,
          })
        );
        if (label) {
          created.push(
            new IText(label, {
              left: x,
              top: y - 22,
              fontSize: 15,
              fill: color || stroke,
            })
          );
        }
        break;
      }
      case 'draw_triangle': {
        const { points, label, color } = action.params;
        if (!Array.isArray(points) || points.length !== 3) {
          errors.push('draw_triangle: expected 3 points.');
          return created;
        }
        created.push(
          new Polygon(
            points.map((p) => ({ x: p.x, y: p.y })),
            {
              fill: 'transparent',
              stroke: color || stroke,
              strokeWidth,
              strokeUniform: true,
            }
          )
        );
        if (label) {
          created.push(
            new IText(label, {
              left: points[0].x,
              top: points[0].y - 22,
              fontSize: 15,
              fill: color || stroke,
            })
          );
        }
        break;
      }
      case 'draw_line': {
        const { x1, y1, x2, y2, label, color } = action.params;
        if (!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(x2) || !Number.isFinite(y2)) {
          errors.push('draw_line: invalid coordinates.');
          return created;
        }
        created.push(
          new Line([x1, y1, x2, y2], {
            stroke: color || stroke,
            strokeWidth,
            strokeUniform: true,
          })
        );
        if (label) {
          created.push(
            new IText(label, {
              left: (x1 + x2) / 2,
              top: (y1 + y2) / 2 - 20,
              fontSize: 15,
              fill: color || stroke,
            })
          );
        }
        break;
      }
      case 'draw_polygon': {
        const { points, label, color } = action.params;
        if (!Array.isArray(points) || points.length < 3) {
          errors.push('draw_polygon: expected at least 3 points.');
          return created;
        }
        created.push(
          new Polygon(
            points.map((p) => ({ x: p.x, y: p.y })),
            {
              fill: 'transparent',
              stroke: color || stroke,
              strokeWidth,
              strokeUniform: true,
            }
          )
        );
        const firstPoint = points[0];
        if (label && firstPoint) {
          created.push(
            new IText(label, {
              left: firstPoint.x,
              top: firstPoint.y - 22,
              fontSize: 15,
              fill: color || stroke,
            })
          );
        }
        break;
      }
      case 'draw_text': {
        const { x, y, text, fontSize, color, bold } = action.params;
        if (!Number.isFinite(x) || !Number.isFinite(y) || !text.trim()) {
          errors.push('draw_text: invalid coordinates or empty text.');
          return created;
        }
        created.push(
          new IText(text, {
            left: x,
            top: y,
            fontSize: fontSize && fontSize > 0 ? fontSize : 15,
            fontWeight: bold ? 'bold' : 'normal',
            fill: color || stroke,
          })
        );
        break;
      }
      case 'draw_freehand': {
        const obj = renderFreehandAction(action, stroke, strokeWidth, errors);
        if (obj) created.push(obj);
        break;
      }
      case 'draw_path': {
        const obj = renderPathAction(action, stroke, strokeWidth, errors);
        if (obj) created.push(obj);
        break;
      }
      case 'fill_shape': {
        const objects = this.fabricCanvas?.getObjects() ?? [];
        applyFillShapeAction(action, objects, errors);
        this.fabricCanvas?.requestRenderAll();
        break;
      }
      case 'draw_image': {
        if (!action.params.src || !action.params.src.trim()) {
          errors.push('draw_image: src is required.');
          break;
        }
        void this.insertImage(action.params.src).catch((err) => {
          console.error('Failed to insert generated image onto canvas:', err);
        });
        break;
      }
      default:
        break;
    }

    return created;
  }

  private alignLessonGroup(group: Group, alignment: LessonAlignment): void {
    if (!this.fabricCanvas) return;
    const canvasWidth = this.fabricCanvas.getWidth();
    const margin = 32;
    const groupWidth = group.getScaledWidth();

    let targetLeft = margin;
    if (alignment === 'center') {
      targetLeft = Math.max(margin, (canvasWidth - groupWidth) / 2);
    } else if (alignment === 'right') {
      targetLeft = Math.max(margin, canvasWidth - groupWidth - margin);
    }

    group.set({ left: targetLeft, top: Math.max(24, group.top ?? 24) });
    group.setCoords();
  }

  setLessonAlignment(alignment: LessonAlignment): void {
    this.activeLessonAlignment = alignment;
    if (!this.fabricCanvas || !this.activeLessonGroup) return;
    this.alignLessonGroup(this.activeLessonGroup, alignment);
    this.fabricCanvas.requestRenderAll();
  }

  renderLessonStep(
    lesson: TeachingLesson,
    stepIndex: number,
    showAll: boolean,
    alignment?: LessonAlignment
  ): { executedCount: number; errors: string[] } {
    if (!this.fabricCanvas) {
      return {
        executedCount: 0,
        errors: ['Whiteboard canvas is not ready yet.'],
      };
    }

    if (alignment) {
      this.activeLessonAlignment = alignment;
    }

    if (this.activeLessonGroup) {
      this.fabricCanvas.remove(this.activeLessonGroup);
      this.activeLessonGroup = null;
    }

    const errors: string[] = [];
    const contentObjects: FabricObject[] = [];
    const PADDING = 24;
    const STEP_INDENT = 14;
    const EQUATION_INDENT = 20;
    const TEXT_WIDTH = 460;
    let cursorY = PADDING;
    let maxContentRight = PADDING + TEXT_WIDTH;

    const addTextBlock = (
      text: string,
      opts: {
        left?: number;
        fontSize: number;
        fill: string;
        fontWeight?: 'normal' | 'bold';
        gapAfter?: number;
      }
    ) => {
      const left = opts.left ?? PADDING;
      const box = new Textbox(text, {
        originX: 'left',
        originY: 'top',
        left,
        top: cursorY,
        width: TEXT_WIDTH - (left - PADDING),
        fontSize: opts.fontSize,
        fontWeight: opts.fontWeight ?? 'normal',
        fill: opts.fill,
        splitByGrapheme: false,
      });
      box.initDimensions();
      box.setCoords();
      contentObjects.push(box);
      const height = Math.max(box.height ?? 0, box.calcTextHeight());
      maxContentRight = Math.max(maxContentRight, left + (box.width ?? 0));
      cursorY += height + (opts.gapAfter ?? 10);
    };

    addTextBlock(lesson.topic, {
      fontSize: 24,
      fill: '#0f172a',
      fontWeight: 'bold',
      gapAfter: 10,
    });

    if (lesson.summary?.trim()) {
      addTextBlock(lesson.summary, {
        fontSize: 15,
        fill: '#475569',
        gapAfter: 18,
      });
    }

    const endIdx = showAll
      ? lesson.steps.length - 1
      : Math.min(Math.max(stepIndex, 0), lesson.steps.length - 1);
    const hasConclusion = Boolean(
      lesson.conclusion?.trim() && (showAll || endIdx === lesson.steps.length - 1)
    );

    for (let i = 0; i <= endIdx; i++) {
      const step = lesson.steps[i];
      if (!step) continue;

      addTextBlock(`Step ${step.stepNumber}: ${step.title}`, {
        fontSize: 17,
        fill: '#1e293b',
        fontWeight: 'bold',
        gapAfter: 6,
      });

      if (step.explanation?.trim()) {
        addTextBlock(step.explanation, {
          left: PADDING + STEP_INDENT,
          fontSize: 14,
          fill: '#334155',
          gapAfter: 8,
        });
      }

      if (step.equation?.trim()) {
        addTextBlock(step.equation, {
          left: PADDING + EQUATION_INDENT,
          fontSize: 16,
          fill: '#0369a1',
          fontWeight: 'bold',
          gapAfter: 10,
        });
      }

      if (step.actions.length > 0) {
        const diagramObjects: FabricObject[] = [];
        for (const action of step.actions) {
          diagramObjects.push(...this.createDiagramObjectsForAction(action, errors));
        }

        if (diagramObjects.length > 0) {
          let minX = Infinity;
          let minY = Infinity;
          let maxX = -Infinity;
          let maxY = -Infinity;

          for (const obj of diagramObjects) {
            obj.setCoords();
            const rect = obj.getBoundingRect();
            minX = Math.min(minX, rect.left);
            minY = Math.min(minY, rect.top);
            maxX = Math.max(maxX, rect.left + rect.width);
            maxY = Math.max(maxY, rect.top + rect.height);
          }

          const diagWidth = Math.max(1, maxX - minX);
          const diagHeight = Math.max(1, maxY - minY);
          const maxDiagWidth = TEXT_WIDTH - STEP_INDENT * 2;
          const scale = diagWidth > maxDiagWidth ? maxDiagWidth / diagWidth : 1;

          const offsetX = PADDING + STEP_INDENT - minX * scale;
          const offsetY = cursorY + 4 - minY * scale;

          for (const obj of diagramObjects) {
            obj.set({
              left: (obj.left ?? 0) * scale + offsetX,
              top: (obj.top ?? 0) * scale + offsetY,
              scaleX: (obj.scaleX ?? 1) * scale,
              scaleY: (obj.scaleY ?? 1) * scale,
            });
            obj.setCoords();
            contentObjects.push(obj);
          }

          maxContentRight = Math.max(
            maxContentRight,
            PADDING + STEP_INDENT + diagWidth * scale
          );
          cursorY += diagHeight * scale + 16;
        }
      }

      if (i < endIdx || hasConclusion) {
        cursorY += 10;
      }
    }

    if (hasConclusion && lesson.conclusion) {
      addTextBlock(`Conclusion: ${lesson.conclusion}`, {
        fontSize: 16,
        fill: '#047857',
        fontWeight: 'bold',
        gapAfter: 4,
      });
    }

    const cardWidth = Math.max(TEXT_WIDTH + PADDING * 2, maxContentRight + PADDING);
    const cardHeight = cursorY + PADDING;

    const cardBg = new Rect({
      originX: 'left',
      originY: 'top',
      left: 0,
      top: 0,
      width: cardWidth,
      height: cardHeight,
      rx: 16,
      ry: 16,
      fill: 'rgba(255, 255, 255, 0.96)',
      stroke: '#cbd5e1',
      strokeWidth: 1.5,
    });

    const group = new Group([cardBg, ...contentObjects], {
      originX: 'left',
      originY: 'top',
      left: 32,
      top: 24,
      subTargetCheck: false,
      interactive: false,
      selectable: true,
      evented: true,
      hasControls: true,
      lockScalingFlip: true,
    });

    this.alignLessonGroup(group, this.activeLessonAlignment);
    this.activeLessonGroup = group;
    this.fabricCanvas.add(group);
    this.fabricCanvas.setActiveObject(group);
    this.fabricCanvas.requestRenderAll();
    this.notifySelectionListeners();
    this.commitHistorySnapshot();

    return { executedCount: contentObjects.length, errors };
  }

  renderAiAnswer(
    question: string,
    answer: string
  ): { executedCount: number; errors: string[] } {
    if (!this.fabricCanvas) {
      return {
        executedCount: 0,
        errors: ['Whiteboard canvas is not ready yet.'],
      };
    }

    const blocks = parseAiAnswerBlocks(question, answer);
    if (blocks.length === 0) {
      return { executedCount: 0, errors: [] };
    }

    const canvas = this.fabricCanvas;
    const canvasWidth = canvas.getWidth() || 960;
    const PADDING_X = 28;
    const PADDING_Y = 22;
    const SIDE_MARGIN = Math.min(36, Math.max(16, Math.round(canvasWidth * 0.04)));
    const CARD_GAP = 32;
    const DIAGRAM_GAP = 24;
    const INDENT = 18;

    const cardWidth = Math.min(760, Math.max(280, canvasWidth - SIDE_MARGIN * 2));
    const textWidth = cardWidth - PADDING_X * 2;
    const cardLeft = Math.max(
      SIDE_MARGIN,
      Math.round((canvasWidth - cardWidth) / 2)
    );

    // Append below any existing non-overlay whiteboard content to prevent overlap.
    const overlaySet = new Set(this.liveOverlayObjects.values());
    let maxExistingBottom = 0;
    for (const obj of canvas.getObjects()) {
      if (overlaySet.has(obj)) continue;
      obj.setCoords();
      const rect = obj.getBoundingRect();
      if (Number.isFinite(rect.top) && Number.isFinite(rect.height)) {
        maxExistingBottom = Math.max(maxExistingBottom, rect.top + rect.height);
      }
    }
    const cardTop = maxExistingBottom > 0 ? Math.round(maxExistingBottom + CARD_GAP) : 32;

    const selectable = this.activeTool === 'select';
    const evented = this.activeTool === 'select' || this.activeTool === 'eraser';
    const createdObjects: FabricObject[] = [];
    let cursorY = cardTop + PADDING_Y;

    const addBox = (
      text: string,
      opts: {
        leftOffset?: number;
        rightOffset?: number;
        fontSize: number;
        fontWeight?: 'normal' | 'bold';
        fontStyle?: 'normal' | 'italic';
        fontFamily?: string;
        fill: string;
        lineHeight?: number;
        gapAfter: number;
        textAlign?: 'left' | 'center' | 'right';
        backgroundColor?: string;
      }
    ): number => {
      const leftOffset = opts.leftOffset ?? 0;
      const rightOffset = opts.rightOffset ?? 0;
      const box = new Textbox(text, {
        originX: 'left',
        originY: 'top',
        left: cardLeft + PADDING_X + leftOffset,
        top: cursorY,
        width: Math.max(120, textWidth - leftOffset - rightOffset),
        fontSize: opts.fontSize,
        fontWeight: opts.fontWeight ?? 'normal',
        fontStyle: opts.fontStyle ?? 'normal',
        fontFamily: opts.fontFamily ?? TEACHING_TYPOGRAPHY.paragraph.fontFamily,
        fill: opts.fill,
        lineHeight: opts.lineHeight ?? 1.45,
        textAlign: opts.textAlign ?? 'left',
        backgroundColor: opts.backgroundColor ?? '',
        splitByGrapheme: false,
        selectable,
        evented,
      });
      box.initDimensions();
      box.setCoords();
      const height = Math.max(box.height ?? 0, box.calcTextHeight());
      createdObjects.push(box);
      cursorY += height + opts.gapAfter;
      return height;
    };

    for (const block of blocks) {
      switch (block.kind) {
        case 'question': {
          addBox(block.text, TEACHING_TYPOGRAPHY.question);
          // Subtle divider line below the question header
          const divider = new Line(
            [cardLeft + PADDING_X, cursorY - 5, cardLeft + cardWidth - PADDING_X, cursorY - 5],
            {
              stroke: '#cbd5e1',
              strokeWidth: 1.25,
              selectable,
              evented,
            }
          );
          createdObjects.push(divider);
          cursorY += 8;
          break;
        }
        case 'heading': {
          const style =
            block.level === 1
              ? TEACHING_TYPOGRAPHY.h1
              : block.level === 2
                ? TEACHING_TYPOGRAPHY.h2
                : TEACHING_TYPOGRAPHY.h3;
          addBox(block.text, style);
          break;
        }
        case 'equation': {
          const eqTop = cursorY;
          const eqHeight = addBox(block.text, {
            ...TEACHING_TYPOGRAPHY.equation,
            leftOffset: 10,
            rightOffset: 10,
            textAlign: 'center',
          });
          const eqBg = new Rect({
            originX: 'left',
            originY: 'top',
            left: cardLeft + PADDING_X,
            top: eqTop - 7,
            width: textWidth,
            height: eqHeight + 14,
            rx: 8,
            ry: 8,
            fill: '#f0f9ff',
            stroke: '#bae6fd',
            strokeWidth: 1.2,
            selectable,
            evented,
          });
          // Insert equation backdrop directly before the equation textbox
          createdObjects.splice(createdObjects.length - 1, 0, eqBg);
          break;
        }
        case 'step': {
          addBox(`${block.prefix ?? ''} ${block.text}`.trim(), {
            ...TEACHING_TYPOGRAPHY.step,
            leftOffset: INDENT,
          });
          break;
        }
        case 'definition': {
          const prefix = block.prefix ?? '';
          const isNoteOrTip = /^(note|tip):?$/i.test(prefix);
          const defTop = cursorY;
          const defHeight = addBox(`${prefix} ${block.text}`.trim(), {
            ...TEACHING_TYPOGRAPHY.definition,
            fill: isNoteOrTip ? '#92400e' : '#065f46',
            leftOffset: 14,
            rightOffset: 10,
          });
          const defBg = new Rect({
            originX: 'left',
            originY: 'top',
            left: cardLeft + PADDING_X,
            top: defTop - 5,
            width: textWidth,
            height: defHeight + 10,
            rx: 7,
            ry: 7,
            fill: isNoteOrTip ? '#fffbeb' : '#ecfdf5',
            stroke: isNoteOrTip ? '#fde68a' : '#a7f3d0',
            strokeWidth: 1,
            selectable,
            evented,
          });
          const accentBar = new Rect({
            originX: 'left',
            originY: 'top',
            left: cardLeft + PADDING_X,
            top: defTop - 5,
            width: 4,
            height: defHeight + 10,
            rx: 2,
            ry: 2,
            fill: isNoteOrTip ? '#f59e0b' : '#10b981',
            selectable,
            evented,
          });
          // Insert backdrop and accent bar directly before the definition textbox
          createdObjects.splice(createdObjects.length - 1, 0, defBg, accentBar);
          break;
        }
        case 'bullet': {
          addBox(`${block.prefix ?? '•'} ${block.text}`.trim(), {
            ...TEACHING_TYPOGRAPHY.bullet,
            leftOffset: INDENT,
          });
          break;
        }
        case 'paragraph': {
          addBox(block.text, TEACHING_TYPOGRAPHY.paragraph);
          break;
        }
      }
    }

    const cardHeight = Math.max(84, cursorY - cardTop + PADDING_Y - 6);
    const cardBg = new Rect({
      originX: 'left',
      originY: 'top',
      left: cardLeft,
      top: cardTop,
      width: cardWidth,
      height: cardHeight,
      rx: 14,
      ry: 14,
      fill: 'rgba(255, 255, 255, 0.97)',
      stroke: '#cbd5e1',
      strokeWidth: 1.5,
      selectable,
      evented,
    });

    canvas.add(cardBg);
    for (const obj of createdObjects) {
      canvas.add(obj);
    }

    let totalObjects = createdObjects.length + 1;
    const illustrationTopic = detectIllustrationTopic(question, answer);
    if (illustrationTopic) {
      const diagramTop = cardTop + cardHeight + DIAGRAM_GAP;
      const diagramWidth = 420;
      const scale = diagramWidth > cardWidth ? Math.max(0.62, cardWidth / diagramWidth) : 1;
      const renderedDiagramWidth = Math.round(diagramWidth * scale);
      const estimatedLeft = Math.max(
        SIDE_MARGIN,
        Math.round(cardLeft + (cardWidth - renderedDiagramWidth) / 2)
      );
      const { group } = buildEducationalIllustration(
        illustrationTopic,
        estimatedLeft,
        diagramTop,
        selectable,
        evented
      );
      if (scale < 1) {
        group.set({
          scaleX: scale,
          scaleY: scale,
        });
      }
      group.setCoords();
      canvas.add(group);
      totalObjects += 1;
    }

    canvas.requestRenderAll();
    this.commitHistorySnapshot();

    // Ensure any newly loaded webfonts redraw cleanly on the canvas.
    void ensureTeachingFontsLoaded().then(() => {
      if (this.fabricCanvas) {
        for (const obj of createdObjects) {
          if (obj instanceof Textbox) {
            obj.initDimensions();
            obj.setCoords();
          }
        }
        this.fabricCanvas.requestRenderAll();
      }
    });

    return { executedCount: totalObjects, errors: [] };
  }

  async insertImage(dataUrl: string): Promise<boolean> {
    if (!this.fabricCanvas) {
      return false;
    }

    const img = await FabricImage.fromURL(dataUrl);
    if (!this.fabricCanvas) {
      return false;
    }

    const maxWidth = Math.max(120, this.width * 0.55);
    const maxHeight = Math.max(120, this.height * 0.55);
    const imgWidth = img.width || 1;
    const imgHeight = img.height || 1;
    const scale = Math.min(1, maxWidth / imgWidth, maxHeight / imgHeight);

    img.set({
      originX: 'center',
      originY: 'center',
      left: this.width / 2,
      top: this.height / 2,
      scaleX: scale,
      scaleY: scale,
      selectable: this.activeTool === 'select',
      evented: this.activeTool === 'select' || this.activeTool === 'eraser',
    });

    this.fabricCanvas.add(img);
    if (this.activeTool === 'select') {
      this.fabricCanvas.setActiveObject(img);
    }
    this.fabricCanvas.requestRenderAll();
    this.notifySelectionListeners();
    this.commitHistorySnapshot();
    return true;
  }

  upsertOverlayDrawing(id: string, spec: InstrumentDrawingSpec): void {
    if (!this.fabricCanvas) {
      return;
    }

    const existing = this.liveOverlayObjects.get(id);
    if (existing) {
      this.fabricCanvas.remove(existing);
      this.liveOverlayObjects.delete(id);
    }

    const nextObj = createInstrumentFabricObject(spec, this.style);
    if (!nextObj) {
      this.fabricCanvas.requestRenderAll();
      return;
    }

    this.fabricCanvas.add(nextObj);
    this.liveOverlayObjects.set(id, nextObj);
    this.fabricCanvas.requestRenderAll();
  }

  commitOverlayDrawing(id: string): void {
    if (!this.fabricCanvas) {
      return;
    }

    const obj = this.liveOverlayObjects.get(id);
    if (!obj) {
      return;
    }

    this.liveOverlayObjects.delete(id);
    obj.set({
      selectable: this.activeTool === 'select',
      evented: this.activeTool === 'select' || this.activeTool === 'eraser',
    });
    obj.setCoords();
    this.fabricCanvas.requestRenderAll();
    this.commitHistorySnapshot();
  }

  cancelOverlayDrawing(id: string): void {
    if (!this.fabricCanvas) {
      return;
    }

    const obj = this.liveOverlayObjects.get(id);
    if (!obj) {
      return;
    }

    this.liveOverlayObjects.delete(id);
    this.fabricCanvas.remove(obj);
    this.fabricCanvas.requestRenderAll();
  }

  addInstrumentAnnotations(specs: InstrumentDrawingSpec[]): void {
    if (!this.fabricCanvas || specs.length === 0) {
      return;
    }

    let added = false;
    for (const spec of specs) {
      const obj = createInstrumentFabricObject(spec, this.style);
      if (!obj) {
        continue;
      }
      obj.set({
        selectable: this.activeTool === 'select',
        evented: this.activeTool === 'select' || this.activeTool === 'eraser',
      });
      obj.setCoords();
      this.fabricCanvas.add(obj);
      added = true;
    }

    if (added) {
      this.fabricCanvas.requestRenderAll();
      this.commitHistorySnapshot();
    }
  }

  getHistoryState(): WhiteboardHistoryState {
    return {
      canUndo: this.historyIndex > 0,
      canRedo:
        this.historyIndex >= 0 && this.historyIndex < this.history.length - 1,
    };
  }

  subscribeHistory(
    listener: (state: WhiteboardHistoryState) => void
  ): () => void {
    this.historyListeners.add(listener);
    listener(this.getHistoryState());
    return () => {
      this.historyListeners.delete(listener);
    };
  }

  subscribeSelection(listener: (hasSelection: boolean) => void): () => void {
    this.selectionListeners.add(listener);
    listener(this.hasActiveSelection());
    return () => {
      this.selectionListeners.delete(listener);
    };
  }

  exportAsPng(background: CanvasBackgroundType): string | null {
    if (!this.fabricCanvas || this.width <= 0 || this.height <= 0) {
      return null;
    }

    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = this.width;
    exportCanvas.height = this.height;
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) {
      return null;
    }

    paintBackgroundOnContext(ctx, this.width, this.height, background);
    const drawingLayer = this.fabricCanvas.toCanvasElement(1);
    ctx.drawImage(drawingLayer, 0, 0, this.width, this.height);
    return exportCanvas.toDataURL('image/png');
  }

  getDebugSnapshot(): {
    tool: WhiteboardTool;
    shape: ShapeVariant;
    background: CanvasBackgroundType;
    style: ToolStyleSettings;
    objectCount: number;
  } {
    return {
      tool: this.activeTool,
      shape: this.activeShape,
      background: this.background,
      style: { ...this.style },
      objectCount: this.fabricCanvas?.getObjects().length ?? 0,
    };
  }

  public exportJson(): Record<string, unknown> | null {
    if (!this.fabricCanvas) return null;
    return this.fabricCanvas.toJSON() as Record<string, unknown>;
  }

  public async loadJson(data: Record<string, unknown>): Promise<void> {
    if (!this.fabricCanvas) return;
    if (Object.keys(data).length === 0) {
      this.fabricCanvas.clear();
      this.fabricCanvas.renderAll();
      return;
    }
    await this.fabricCanvas.loadFromJSON(data);
    this.fabricCanvas.renderAll();
  }

  private hasActiveSelection(): boolean {
    if (!this.fabricCanvas || this.activeTool !== 'select') {
      return false;
    }
    return this.fabricCanvas.getActiveObjects().length > 0;
  }

  private attachCanvasListeners(canvas: Canvas): void {
    canvas.on('path:created', this.handlePathCreated);
    canvas.on('object:modified', this.handleObjectModified);
    canvas.on('text:editing:exited', this.handleTextEditingExited);
    canvas.on('selection:created', this.handleSelectionChange);
    canvas.on('selection:updated', this.handleSelectionChange);
    canvas.on('selection:cleared', this.handleSelectionChange);
    canvas.on('mouse:down', this.handleMouseDown);
    canvas.on('mouse:move', this.handleMouseMove);
    canvas.on('mouse:up', this.handleMouseUp);
  }

  private detachCanvasListeners(canvas: Canvas): void {
    canvas.off('path:created', this.handlePathCreated);
    canvas.off('object:modified', this.handleObjectModified);
    canvas.off('text:editing:exited', this.handleTextEditingExited);
    canvas.off('selection:created', this.handleSelectionChange);
    canvas.off('selection:updated', this.handleSelectionChange);
    canvas.off('selection:cleared', this.handleSelectionChange);
    canvas.off('mouse:down', this.handleMouseDown);
    canvas.off('mouse:move', this.handleMouseMove);
    canvas.off('mouse:up', this.handleMouseUp);
  }

  private attachWindowPointerListeners(): void {
    if (this.windowPointerListenersAttached || typeof window === 'undefined') {
      return;
    }
    window.addEventListener('pointerup', this.handleWindowPointerUp);
    window.addEventListener('pointercancel', this.handleWindowPointerUp);
    this.windowPointerListenersAttached = true;
  }

  private detachWindowPointerListeners(): void {
    if (!this.windowPointerListenersAttached || typeof window === 'undefined') {
      return;
    }
    window.removeEventListener('pointerup', this.handleWindowPointerUp);
    window.removeEventListener('pointercancel', this.handleWindowPointerUp);
    this.windowPointerListenersAttached = false;
  }

  private readonly handleWindowPointerUp = (): void => {
    this.finishActiveInteraction();
  };

  private readonly handleSelectionChange = (): void => {
    this.notifySelectionListeners();
  };

  private readonly handlePathCreated = (event: {
    path: FabricObject;
  }): void => {
    event.path.set({
      strokeUniform: true,
      selectable: this.activeTool === 'select',
      evented: this.activeTool === 'select' || this.activeTool === 'eraser',
    });
    this.commitHistorySnapshot();
  };

  private readonly handleObjectModified = (): void => {
    this.commitHistorySnapshot();
  };

  private readonly handleTextEditingExited = (event: {
    target: IText;
  }): void => {
    if (!this.fabricCanvas || this.isRestoringHistory) {
      return;
    }

    if (event.target.text.trim().length === 0) {
      this.fabricCanvas.remove(event.target);
      this.fabricCanvas.requestRenderAll();
    }
    this.commitHistorySnapshot();
  };

  private readonly handleMouseDown = (opt: TPointerEventInfo): void => {
    if (!this.fabricCanvas || this.isRestoringHistory) {
      return;
    }

    if ('button' in opt.e && opt.e.button !== 0) {
      return;
    }

    if (this.activeTool === 'shapes') {
      this.cancelActiveInteraction();
      this.startPoint = opt.scenePoint;
      const shape = createDrawingShape(
        this.activeShape,
        opt.scenePoint,
        this.style
      );
      this.drawingShape = shape;
      this.fabricCanvas.add(shape);
      this.fabricCanvas.requestRenderAll();
      this.attachWindowPointerListeners();
      return;
    }

    if (this.activeTool === 'eraser') {
      this.isErasing = true;
      this.erasedDuringGesture = false;
      this.lastEraserPoint = opt.scenePoint;
      this.eraseAtEvent(opt);
      this.attachWindowPointerListeners();
      return;
    }

    if (this.activeTool === 'text') {
      this.handleTextPointerDown(opt);
    }
  };

  private readonly handleMouseMove = (opt: TPointerEventInfo): void => {
    if (!this.fabricCanvas || this.isRestoringHistory) {
      return;
    }

    if (
      this.activeTool === 'shapes' &&
      this.drawingShape &&
      this.startPoint
    ) {
      const constrain = Boolean('shiftKey' in opt.e && opt.e.shiftKey);
      updateDrawingShape(
        this.drawingShape,
        this.activeShape,
        this.startPoint,
        opt.scenePoint,
        constrain
      );
      this.fabricCanvas.requestRenderAll();
      return;
    }

    if (this.activeTool === 'eraser' && this.isErasing) {
      this.eraseAtEvent(opt);
    }
  };

  private readonly handleMouseUp = (): void => {
    this.finishActiveInteraction();
  };

  private handleTextPointerDown(opt: TPointerEventInfo): void {
    if (!this.fabricCanvas) {
      return;
    }

    const activeObj = this.fabricCanvas.getActiveObject();
    if (activeObj instanceof IText && activeObj.isEditing) {
      return;
    }

    if (opt.target instanceof IText) {
      this.fabricCanvas.setActiveObject(opt.target);
      opt.target.enterEditing();
      this.fabricCanvas.requestRenderAll();
      return;
    }

    const text = new IText('', {
      originX: 'left',
      originY: 'top',
      left: opt.scenePoint.x,
      top: opt.scenePoint.y,
      fill: this.style.strokeColor,
      fontSize: Math.max(18, Math.min(36, 14 + this.style.strokeWidth * 2)),
      fontFamily: 'system-ui, -apple-system, sans-serif',
      selectable: true,
      evented: true,
    });

    this.fabricCanvas.add(text);
    this.fabricCanvas.setActiveObject(text);
    text.enterEditing();
    this.fabricCanvas.requestRenderAll();
  }

  private eraseAtEvent(opt: TPointerEventInfo): void {
    const canvas = this.fabricCanvas;
    if (!canvas) {
      return;
    }

    const eraserRadius = getEraserDiameter(this.style.strokeWidth) / 2;
    const currentPoint = opt.scenePoint;
    const prevPoint = this.lastEraserPoint ?? currentPoint;
    this.lastEraserPoint = currentPoint;

    const changed = applyPartialEraseOnCanvas(
      canvas,
      {
        a: prevPoint,
        b: currentPoint,
        radius: eraserRadius,
      },
      false,
      true
    );

    if (changed) {
      this.erasedDuringGesture = true;
      canvas.requestRenderAll();
    }
  }

  private finishActiveInteraction(): void {
    this.detachWindowPointerListeners();

    if (this.fabricCanvas && this.drawingShape) {
      let shape = this.drawingShape;
      const start = this.startPoint;
      this.drawingShape = null;
      this.startPoint = null;

      if (isShapeTooSmall(shape, this.activeShape) && start) {
        // Click-to-place at default size centered at click point
        const defaults = getDefaultShapeSize(this.activeShape);
        if (this.activeShape === 'line') {
          const half = defaults.width / 2;
          updateDrawingShape(
            shape,
            'line',
            new Point(start.x - half, start.y),
            new Point(start.x + half, start.y),
            false
          );
          if (shape instanceof Line) {
            shape.set({ x1: start.x - half, y1: start.y, x2: start.x + half, y2: start.y });
            shape.setCoords();
          }
        } else {
          const defaultStart = new Point(
            start.x - defaults.width / 2,
            start.y - defaults.height / 2
          );
          const defaultEnd = new Point(
            start.x + defaults.width / 2,
            start.y + defaults.height / 2
          );
          updateDrawingShape(
            shape,
            this.activeShape,
            defaultStart,
            defaultEnd,
            false
          );
        }
      }

      const scaledWidth = (shape.width ?? 0) * (shape.scaleX ?? 1);
      const scaledHeight = (shape.height ?? 0) * (shape.scaleY ?? 1);
      const finalized = finalizeCurvedOr3DShapeGeometry(
        shape,
        this.activeShape,
        shape.left ?? 0,
        shape.top ?? 0,
        scaledWidth,
        scaledHeight,
        this.style
      );

      if (finalized !== shape) {
        this.fabricCanvas.remove(shape);
        shape = finalized;
        this.fabricCanvas.add(shape);
      }

      shape.set({
        selectable: this.activeTool === 'select',
        evented: this.activeTool === 'select' || this.activeTool === 'eraser',
      });
      shape.setCoords();
      this.fabricCanvas.requestRenderAll();
      this.commitHistorySnapshot();
    } else {
      this.startPoint = null;
      this.drawingShape = null;
    }

    if (this.isErasing) {
      const hadErased = this.erasedDuringGesture;
      this.isErasing = false;
      this.erasedDuringGesture = false;
      this.lastEraserPoint = null;
      if (hadErased) {
        this.commitHistorySnapshot();
      }
    }
  }

  private cancelActiveInteraction(): void {
    this.detachWindowPointerListeners();

    if (this.fabricCanvas && this.drawingShape) {
      this.fabricCanvas.remove(this.drawingShape);
      this.fabricCanvas.requestRenderAll();
    }

    this.drawingShape = null;
    this.startPoint = null;
    this.isErasing = false;
    this.erasedDuringGesture = false;
    this.lastEraserPoint = null;
  }

  private syncToolMode(): void {
    const canvas = this.fabricCanvas;
    if (!canvas) {
      return;
    }

    if (this.activeTool !== 'select' && this.activeTool !== 'text') {
      canvas.discardActiveObject();
    }

    switch (this.activeTool) {
      case 'select':
        canvas.isDrawingMode = false;
        canvas.selection = true;
        canvas.skipTargetFind = false;
        canvas.perPixelTargetFind = false;
        canvas.defaultCursor = 'default';
        canvas.hoverCursor = 'move';
        canvas.moveCursor = 'move';
        break;
      case 'pen':
        canvas.isDrawingMode = true;
        canvas.selection = false;
        canvas.skipTargetFind = true;
        canvas.perPixelTargetFind = false;
        canvas.freeDrawingCursor = 'crosshair';
        canvas.defaultCursor = 'crosshair';
        if (this.brush) {
          this.brush.color = this.style.strokeColor;
          this.brush.width = this.style.strokeWidth;
          canvas.freeDrawingBrush = this.brush;
        }
        break;
      case 'eraser':
        canvas.isDrawingMode = false;
        canvas.selection = false;
        canvas.skipTargetFind = false;
        canvas.perPixelTargetFind = true;
        canvas.defaultCursor = 'none';
        canvas.hoverCursor = 'none';
        break;
      case 'shapes':
        canvas.isDrawingMode = false;
        canvas.selection = false;
        canvas.skipTargetFind = true;
        canvas.perPixelTargetFind = false;
        canvas.defaultCursor = 'crosshair';
        canvas.hoverCursor = 'crosshair';
        break;
      case 'text':
        canvas.isDrawingMode = false;
        canvas.selection = false;
        canvas.skipTargetFind = false;
        canvas.perPixelTargetFind = false;
        canvas.defaultCursor = 'text';
        canvas.hoverCursor = 'text';
        break;
      default:
        // Geometry instruments & action states do not trigger canvas freehand/selection
        canvas.isDrawingMode = false;
        canvas.selection = false;
        canvas.skipTargetFind = true;
        canvas.perPixelTargetFind = false;
        canvas.defaultCursor = 'default';
        canvas.hoverCursor = 'default';
        break;
    }

    const allowSelect = this.activeTool === 'select';
    const allowErase = this.activeTool === 'eraser';
    const allowText = this.activeTool === 'text';

    for (const obj of canvas.getObjects()) {
      const isTextObj = obj instanceof IText;
      obj.set({
        selectable: allowSelect || (allowText && isTextObj),
        evented: allowSelect || allowErase || (allowText && isTextObj),
      });
    }

    canvas.requestRenderAll();
  }

  private commitHistorySnapshot(): void {
    if (!this.fabricCanvas || this.isRestoringHistory) {
      return;
    }

    const snapshot = JSON.stringify(this.fabricCanvas.toJSON());
    if (this.history[this.historyIndex] === snapshot) {
      return;
    }

    this.history = this.history.slice(0, this.historyIndex + 1);
    this.history.push(snapshot);

    if (this.history.length > MAX_HISTORY_ENTRIES) {
      this.history = this.history.slice(
        this.history.length - MAX_HISTORY_ENTRIES
      );
    }

    this.historyIndex = this.history.length - 1;
    this.notifyHistoryListeners();
  }

  private restoreHistoryAt(targetIndex: number): void {
    if (
      !this.fabricCanvas ||
      targetIndex < 0 ||
      targetIndex >= this.history.length
    ) {
      return;
    }

    const snapshot = this.history[targetIndex];
    if (!snapshot) {
      return;
    }

    this.cancelActiveInteraction();
    this.liveOverlayObjects.clear();
    this.restoreAbortController?.abort();
    const controller = new AbortController();
    this.restoreAbortController = controller;
    const token = ++this.restoreToken;

    this.historyIndex = targetIndex;
    this.notifyHistoryListeners();
    this.isRestoringHistory = true;

    this.fabricCanvas.discardActiveObject();

    void this.fabricCanvas
      .loadFromJSON(snapshot, undefined, { signal: controller.signal })
      .then(() => {
        if (!this.fabricCanvas || token !== this.restoreToken) {
          return;
        }
        this.syncToolMode();
        this.notifySelectionListeners();
        this.fabricCanvas.requestRenderAll();
      })
      .catch(() => {
        // Aborted loadFromJSON calls are expected during rapid undo/redo.
      })
      .finally(() => {
        if (token === this.restoreToken) {
          this.isRestoringHistory = false;
        }
      });
  }

  private notifyHistoryListeners(): void {
    const state = this.getHistoryState();
    for (const listener of this.historyListeners) {
      listener(state);
    }
  }

  private notifySelectionListeners(): void {
    const selected = this.hasActiveSelection();
    for (const listener of this.selectionListeners) {
      listener(selected);
    }
  }
}

export function createWhiteboardEngine(): WhiteboardEngineAdapter {
  return new FabricWhiteboardEngine();
}
