import {
  Canvas,
  Circle,
  FabricImage,
  FabricObject,
  IText,
  Line,
  Path,
  PencilBrush,
  Point,
  util,
  type TPointerEventInfo,
} from 'fabric';
import {
  DEFAULT_TOOL_STYLE,
  getEraserDiameter,
} from '@/constants/whiteboard';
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
  private background: CanvasBackgroundType = 'graph';

  private startPoint: Point | null = null;
  private drawingShape: FabricObject | null = null;
  private isErasing = false;
  private erasedDuringGesture = false;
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
    const hitTargets = new Set<FabricObject>();

    const { target } = canvas.findTarget(opt.e);
    if (target) {
      hitTargets.add(target);
    }

    // Check additional objects intersected by the circular eraser perimeter
    const center = opt.scenePoint;
    const sampleAngles = [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4, Math.PI, (5 * Math.PI) / 4, (3 * Math.PI) / 2, (7 * Math.PI) / 4];
    const samplePoints = [
      center,
      ...sampleAngles.map(
        (angle) =>
          new Point(
            center.x + eraserRadius * 0.72 * Math.cos(angle),
            center.y + eraserRadius * 0.72 * Math.sin(angle)
          )
      ),
    ];

    const objects = [...canvas.getObjects()];
    for (const obj of objects) {
      if (hitTargets.has(obj)) {
        continue;
      }

      const rect = obj.getBoundingRect();
      const intersects =
        center.x + eraserRadius >= rect.left &&
        center.x - eraserRadius <= rect.left + rect.width &&
        center.y + eraserRadius >= rect.top &&
        center.y - eraserRadius <= rect.top + rect.height;

      if (!intersects) {
        continue;
      }

      for (const sample of samplePoints) {
        const vp = util.transformPoint(sample, canvas.viewportTransform);
        if (!canvas.isTargetTransparent(obj, vp.x, vp.y)) {
          hitTargets.add(obj);
          break;
        }
      }
    }

    if (hitTargets.size === 0) {
      return;
    }

    for (const hit of hitTargets) {
      canvas.remove(hit);
    }
    this.erasedDuringGesture = true;
    canvas.requestRenderAll();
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
