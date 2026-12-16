/**
 * Primary tools available in the left vertical whiteboard toolbar.
 */
export type WhiteboardTool =
  | 'select'
  | 'pen'
  | 'eraser'
  | 'shapes'
  | 'text'
  | 'compass'
  | 'ruler'
  | 'protractor'
  | 'image'
  | 'canvas-settings';

/**
 * Geometric shape presets selectable from the Shapes tool menu.
 */
export type ShapeVariant =
  | 'line'
  | 'rectangle'
  | 'circle'
  | 'triangle'
  | 'polygon';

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
 * Contract for the canvas rendering engine so Fabric.js can be mounted
 * behind a clean lifecycle and command interface in a subsequent milestone.
 */
export interface WhiteboardEngineAdapter {
  mount(canvas: HTMLCanvasElement, container: HTMLElement): void;
  dispose(): void;
  resize(width: number, height: number): void;
  setTool(tool: WhiteboardTool, shape?: ShapeVariant): void;
  setStyle(style: ToolStyleSettings): void;
  setBackground(background: CanvasBackgroundType): void;
  undo(): void;
  redo(): void;
  getHistoryState(): WhiteboardHistoryState;
  exportAsPng(background: CanvasBackgroundType): string | null;
}
