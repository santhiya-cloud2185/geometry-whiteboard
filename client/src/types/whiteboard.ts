/**
 * Primary tools available in the left vertical whiteboard toolbar.
 */
import type {
  TeachingLesson,
  WhiteboardAction,
} from '@geometry-whiteboard/shared';

export type WhiteboardTool =
  | 'select'
  | 'pen'
  | 'eraser'
  | 'shapes'
  | 'text'
  | 'compass'
  | 'ruler'
  | 'protractor'
  | 'set-square'
  | 'image'
  | 'canvas-settings'
  | 'clear-canvas';

/**
 * Geometric 2D and 3D shape presets selectable from the Shapes tool menu.
 */
export type ShapeVariant =
  // 2D Shapes
  | 'line'
  | 'circle'
  | 'oval'
  | 'square'
  | 'rectangle'
  | 'triangle'
  | 'equilateral-triangle'
  | 'isosceles-triangle'
  | 'scalene-triangle'
  | 'right-triangle'
  | 'parallelogram'
  | 'rhombus'
  | 'trapezoid'
  | 'kite'
  | 'pentagon'
  | 'hexagon'
  | 'heptagon'
  | 'octagon'
  | 'regular-polygon'
  | 'semicircle'
  | 'sector'
  | 'arc'
  // 3D Shapes
  | 'cube'
  | 'cuboid'
  | 'sphere'
  | 'cylinder'
  | 'cone'
  | 'triangular-prism'
  | 'square-pyramid'
  | 'tetrahedron';

export type ShapeCategory = '2d' | '3d';

export interface ShapeOptionDefinition {
  id: ShapeVariant;
  label: string;
  category: ShapeCategory;
}

export type SetSquareVariant = '45' | '30-60';

/**
 * Supported whiteboard canvas background patterns.
 */
export type CanvasBackgroundType = 'plain' | 'dotted' | 'graph';

/**
 * Active drawing/object style attributes managed by the floating style panel.
 */
export interface ToolStyleSettings {
  strokeColor: string;
  fillColor: string;
  strokeWidth: number;
}

/**
 * Undo/redo history availability reported by the canvas engine.
 */
export interface WhiteboardHistoryState {
  canUndo: boolean;
  canRedo: boolean;
}

/**
 * Metadata describing a toolbar item in the left vertical rail.
 */
export interface ToolbarItemDefinition {
  id: WhiteboardTool;
  label: string;
  shortcut?: string;
  description: string;
  kind: 'tool' | 'action' | 'popover';
}

/**
 * Vector drawing primitives committed onto the Fabric.js canvas by geometry instruments.
 */
export type InstrumentDrawingSpec =
  | {
      kind: 'line';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
    }
  | {
      kind: 'circle';
      cx: number;
      cy: number;
      radius: number;
    }
  | {
      kind: 'arc';
      cx: number;
      cy: number;
      radius: number;
      startAngleRad: number;
      sweepAngleRad: number;
    }
  | {
      kind: 'label';
      x: number;
      y: number;
      text: string;
    };

/**
 * Contract for the canvas rendering engine so Fabric.js is mounted
 * behind a clean lifecycle and command interface.
 */
export type LessonAlignment = 'left' | 'center' | 'right';

export interface WhiteboardEngineAdapter {
  mount(canvas: HTMLCanvasElement, container: HTMLElement): void;
  dispose(): void;
  resize(width: number, height: number): void;
  setTool(tool: WhiteboardTool, shape?: ShapeVariant): void;
  setStyle(style: ToolStyleSettings): void;
  applyStyleToSelection(style: Partial<ToolStyleSettings>): void;
  setBackground(background: CanvasBackgroundType): void;
  undo(): void;
  redo(): void;
  deleteSelected(): boolean;
  clearCanvas(): void;
  insertImage(dataUrl: string): Promise<boolean>;
  upsertOverlayDrawing(id: string, spec: InstrumentDrawingSpec): void;
  commitOverlayDrawing(id: string): void;
  cancelOverlayDrawing(id: string): void;
  addInstrumentAnnotations(specs: InstrumentDrawingSpec[]): void;
  getHistoryState(): WhiteboardHistoryState;
  subscribeHistory(listener: (state: WhiteboardHistoryState) => void): () => void;
  subscribeSelection(listener: (hasSelection: boolean) => void): () => void;
  exportAsPng(background: CanvasBackgroundType): string | null;
  exportJson(): Record<string, unknown>;
  loadJson(json: Record<string, unknown>): Promise<void>;
  resetSession(): void;
  hasContent(): boolean;
  renderAiAnswer(text: string, question?: string): { rendered: boolean; error?: string };
  cancelGraphAnimation(): void;
  executeAiActions(actions: WhiteboardAction[]): {
    executedCount: number;
    errors: string[];
  };
  renderLessonStep(
    lesson: TeachingLesson,
    stepIndex: number,
    showAll: boolean,
    alignment?: LessonAlignment
  ): { executedCount: number; errors: string[] };
  setLessonAlignment(alignment: LessonAlignment): void;
}
