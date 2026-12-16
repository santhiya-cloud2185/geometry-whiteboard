import type {
  CanvasBackgroundType,
  ShapeVariant,
  ToolbarItemDefinition,
  ToolStyleSettings,
} from '@/types/whiteboard';

export const LEFT_TOOLBAR_ITEMS: ToolbarItemDefinition[] = [
  {
    id: 'select',
    label: 'Select',
    shortcut: 'V',
    description: 'Select, move, and transform objects on the board',
    kind: 'tool',
  },
  {
    id: 'pen',
    label: 'Pen',
    shortcut: 'P',
    description: 'Freehand mathematical annotation and sketching',
    kind: 'tool',
  },
  {
    id: 'eraser',
    label: 'Eraser',
    shortcut: 'E',
    description: 'Erase strokes or remove geometry elements',
    kind: 'tool',
  },
  {
    id: 'shapes',
    label: 'Shapes',
    shortcut: 'S',
    description: 'Insert lines, polygons, circles, and rectangles',
    kind: 'tool',
  },
  {
    id: 'text',
    label: 'Text',
    shortcut: 'T',
    description: 'Add labels, equations, and theorem notes',
    kind: 'tool',
  },
  {
    id: 'compass',
    label: 'Compass',
    shortcut: 'C',
    description: 'Construct arcs and circles with fixed radius',
    kind: 'tool',
  },
  {
    id: 'ruler',
    label: 'Ruler',
    shortcut: 'R',
    description: 'Measure lengths and draw aligned straight edges',
    kind: 'tool',
  },
  {
    id: 'protractor',
    label: 'Protractor',
    shortcut: 'G',
    description: 'Measure and construct precise angles in degrees',
    kind: 'tool',
  },
  {
    id: 'image',
    label: 'Insert Image',
    shortcut: 'I',
    description: 'Import reference diagrams or worksheet images',
    kind: 'action',
  },
  {
    id: 'canvas-settings',
    label: 'Canvas Settings',
    description: 'Configure canvas background grid and surface style',
    kind: 'popover',
  },
];

export const SHAPE_OPTIONS: Array<{
  id: ShapeVariant;
  label: string;
}> = [
  { id: 'line', label: 'Line' },
  { id: 'rectangle', label: 'Rectangle' },
  { id: 'circle', label: 'Circle' },
  { id: 'triangle', label: 'Triangle' },
  { id: 'polygon', label: 'Polygon' },
];

export const BACKGROUND_OPTIONS: Array<{
  id: CanvasBackgroundType;
  label: string;
  description: string;
}> = [
  {
    id: 'plain',
    label: 'Plain',
    description: 'Clean blank surface for uncluttered diagrams',
  },
  {
    id: 'dotted',
    label: 'Dotted',
    description: 'Evenly spaced dot matrix for geometric sketching',
  },
  {
    id: 'graph',
    label: 'Graph Grid',
    description: 'Coordinate grid with major and minor rulings',
  },
];

export const STROKE_COLOR_SWATCHES: Array<{ label: string; value: string }> = [
  { label: 'Slate Ink', value: '#0f172a' },
  { label: 'Indigo', value: '#4f46e5' },
  { label: 'Cobalt Blue', value: '#2563eb' },
  { label: 'Emerald', value: '#059669' },
  { label: 'Amber', value: '#d97706' },
  { label: 'Crimson', value: '#dc2626' },
  { label: 'Violet', value: '#7c3aed' },
];

export const FILL_COLOR_SWATCHES: Array<{ label: string; value: string }> = [
  { label: 'No Fill', value: 'transparent' },
  { label: 'Soft Indigo', value: '#e0e7ff' },
  { label: 'Soft Sky', value: '#dbeafe' },
  { label: 'Soft Mint', value: '#d1fae5' },
  { label: 'Soft Amber', value: '#fef3c7' },
  { label: 'Soft Rose', value: '#ffe4e6' },
  { label: 'Pure White', value: '#ffffff' },
];

export const THICKNESS_PRESETS = [2, 4, 8, 12] as const;

export const DEFAULT_TOOL_STYLE: ToolStyleSettings = {
  strokeColor: '#0f172a',
  fillColor: 'transparent',
  strokeWidth: 3,
};
