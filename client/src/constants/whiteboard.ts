import type {
  CanvasBackgroundType,
  ShapeOptionDefinition,
  ToolbarItemDefinition,
  ToolStyleSettings,
} from '@/types/whiteboard';

export const PX_PER_CM = 40;

export function getEraserDiameter(strokeWidth: number): number {
  return Math.max(16, Math.min(56, strokeWidth * 2 + 12));
}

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
    description: 'Insert 2D and 3D educational geometry shapes',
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
    id: 'set-square',
    label: 'Set Square',
    shortcut: 'Q',
    description: 'Draw perpendicular and standard angled lines',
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
    label: 'Background',
    description: 'Configure canvas background grid and surface style',
    kind: 'popover',
  },
  {
    id: 'clear-canvas',
    label: 'Clear Canvas',
    description: 'Clear all drawings and shapes from the whiteboard',
    kind: 'action',
  },
];

export const SHAPE_2D_OPTIONS: ShapeOptionDefinition[] = [
  { id: 'line', label: 'Line', category: '2d' },
  { id: 'circle', label: 'Circle', category: '2d' },
  { id: 'oval', label: 'Oval', category: '2d' },
  { id: 'square', label: 'Square', category: '2d' },
  { id: 'rectangle', label: 'Rectangle', category: '2d' },
  { id: 'triangle', label: 'Triangle', category: '2d' },
  { id: 'equilateral-triangle', label: 'Equilateral', category: '2d' },
  { id: 'isosceles-triangle', label: 'Isosceles', category: '2d' },
  { id: 'scalene-triangle', label: 'Scalene', category: '2d' },
  { id: 'right-triangle', label: 'Right Triangle', category: '2d' },
  { id: 'parallelogram', label: 'Parallelogram', category: '2d' },
  { id: 'rhombus', label: 'Rhombus', category: '2d' },
  { id: 'trapezoid', label: 'Trapezoid', category: '2d' },
  { id: 'kite', label: 'Kite', category: '2d' },
  { id: 'pentagon', label: 'Pentagon', category: '2d' },
  { id: 'hexagon', label: 'Hexagon', category: '2d' },
  { id: 'heptagon', label: 'Heptagon', category: '2d' },
  { id: 'octagon', label: 'Octagon', category: '2d' },
  { id: 'regular-polygon', label: 'Regular Polygon', category: '2d' },
  { id: 'semicircle', label: 'Semicircle', category: '2d' },
  { id: 'sector', label: 'Sector', category: '2d' },
  { id: 'arc', label: 'Arc', category: '2d' },
];

export const SHAPE_3D_OPTIONS: ShapeOptionDefinition[] = [
  { id: 'cube', label: 'Cube', category: '3d' },
  { id: 'cuboid', label: 'Cuboid', category: '3d' },
  { id: 'sphere', label: 'Sphere', category: '3d' },
  { id: 'cylinder', label: 'Cylinder', category: '3d' },
  { id: 'cone', label: 'Cone', category: '3d' },
  { id: 'triangular-prism', label: 'Triangular Prism', category: '3d' },
  { id: 'square-pyramid', label: 'Square Pyramid', category: '3d' },
  { id: 'tetrahedron', label: 'Tetrahedron', category: '3d' },
];

export const SHAPE_OPTIONS: ShapeOptionDefinition[] = [
  ...SHAPE_2D_OPTIONS,
  ...SHAPE_3D_OPTIONS,
];

export const BACKGROUND_OPTIONS: Array<{
  id: CanvasBackgroundType;
  label: string;
  description: string;
}> = [
  {
    id: 'plain',
    label: 'Plain White',
    description: 'Clean blank white surface for uncluttered diagrams',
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
