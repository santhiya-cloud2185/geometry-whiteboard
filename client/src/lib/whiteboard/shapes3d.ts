import {
  Circle,
  Ellipse,
  FabricObject,
  Group,
  Line,
  Path,
  Polygon,
} from 'fabric';
import type { ShapeVariant, ToolStyleSettings } from '@/types/whiteboard';

export type Shape3DVariant = Extract<
  ShapeVariant,
  | 'cube'
  | 'cuboid'
  | 'sphere'
  | 'cylinder'
  | 'cone'
  | 'triangular-prism'
  | 'square-pyramid'
  | 'tetrahedron'
>;

export function is3DShape(variant: ShapeVariant): variant is Shape3DVariant {
  return (
    variant === 'cube' ||
    variant === 'cuboid' ||
    variant === 'sphere' ||
    variant === 'cylinder' ||
    variant === 'cone' ||
    variant === 'triangular-prism' ||
    variant === 'square-pyramid' ||
    variant === 'tetrahedron'
  );
}

function makeFacePolygon(
  points: Array<{ x: number; y: number }>,
  fill: string
): Polygon {
  return new Polygon(points, {
    fill,
    stroke: null,
    strokeWidth: 0,
    strokeUniform: true,
  });
}

function makeFacePath(d: string, fill: string): Path {
  return new Path(d, {
    fill,
    stroke: null,
    strokeWidth: 0,
    strokeUniform: true,
  });
}

function makeEdgeLine(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  stroke: string,
  strokeWidth: number,
  hidden = false
): Line {
  return new Line([x1, y1, x2, y2], {
    fill: null,
    stroke,
    strokeWidth: hidden ? Math.max(1, strokeWidth * 0.75) : strokeWidth,
    strokeDashArray: hidden ? [5, 4] : null,
    strokeLineCap: 'round',
    opacity: hidden ? 0.55 : 1,
    strokeUniform: true,
  });
}

function makeEdgePath(
  d: string,
  stroke: string,
  strokeWidth: number,
  hidden = false
): Path {
  return new Path(d, {
    fill: 'transparent',
    stroke,
    strokeWidth: hidden ? Math.max(1, strokeWidth * 0.75) : strokeWidth,
    strokeDashArray: hidden ? [5, 4] : null,
    strokeLineCap: 'round',
    opacity: hidden ? 0.55 : 1,
    strokeUniform: true,
  });
}

function buildPolyhedron(
  facePoints: Array<{ x: number; y: number }>,
  hiddenEdges: Array<[number, number, number, number]>,
  solidEdges: Array<[number, number, number, number]>,
  fill: string,
  stroke: string,
  strokeWidth: number
): FabricObject[] {
  return [
    makeFacePolygon(facePoints, fill),
    ...hiddenEdges.map(([x1, y1, x2, y2]) =>
      makeEdgeLine(x1, y1, x2, y2, stroke, strokeWidth, true)
    ),
    ...solidEdges.map(([x1, y1, x2, y2]) =>
      makeEdgeLine(x1, y1, x2, y2, stroke, strokeWidth, false)
    ),
  ];
}

export function create3DShapeGroup(
  variant: Shape3DVariant,
  left: number,
  top: number,
  style: ToolStyleSettings
): Group {
  const fill = style.fillColor === 'transparent' ? 'transparent' : style.fillColor;
  const stroke = style.strokeColor;
  const strokeWidth = style.strokeWidth;

  let children: FabricObject[];

  switch (variant) {
    case 'cube':
      children = buildPolyhedron(
        [
          { x: 14, y: 34 },
          { x: 34, y: 14 },
          { x: 92, y: 14 },
          { x: 92, y: 72 },
          { x: 72, y: 92 },
          { x: 14, y: 92 },
        ],
        [
          [34, 14, 34, 72],
          [34, 72, 92, 72],
          [14, 92, 34, 72],
        ],
        [
          [14, 34, 72, 34],
          [72, 34, 72, 92],
          [72, 92, 14, 92],
          [14, 92, 14, 34],
          [34, 14, 92, 14],
          [92, 14, 92, 72],
          [14, 34, 34, 14],
          [72, 34, 92, 14],
          [72, 92, 92, 72],
        ],
        fill,
        stroke,
        strokeWidth
      );
      break;

    case 'cuboid':
      children = buildPolyhedron(
        [
          { x: 8, y: 34 },
          { x: 28, y: 16 },
          { x: 92, y: 16 },
          { x: 92, y: 64 },
          { x: 72, y: 82 },
          { x: 8, y: 82 },
        ],
        [
          [28, 16, 28, 64],
          [28, 64, 92, 64],
          [8, 82, 28, 64],
        ],
        [
          [8, 34, 72, 34],
          [72, 34, 72, 82],
          [72, 82, 8, 82],
          [8, 82, 8, 34],
          [28, 16, 92, 16],
          [92, 16, 92, 64],
          [8, 34, 28, 16],
          [72, 34, 92, 16],
          [72, 82, 92, 64],
        ],
        fill,
        stroke,
        strokeWidth
      );
      break;

    case 'sphere':
      children = [
        new Circle({
          originX: 'left',
          originY: 'top',
          left: 8,
          top: 8,
          radius: 42,
          fill,
          stroke: null,
          strokeWidth: 0,
          strokeUniform: true,
        }),
        makeEdgePath('M 8 50 A 42 14 0 0 1 92 50', stroke, strokeWidth, true),
        makeEdgePath('M 8 50 A 42 14 0 0 0 92 50', stroke, strokeWidth, false),
        new Circle({
          originX: 'left',
          originY: 'top',
          left: 8,
          top: 8,
          radius: 42,
          fill: 'transparent',
          stroke,
          strokeWidth,
          strokeUniform: true,
        }),
      ];
      break;

    case 'cylinder':
      children = [
        makeFacePath(
          'M 16 22 A 34 12 0 1 1 84 22 L 84 78 A 34 12 0 0 1 16 78 Z',
          fill
        ),
        makeEdgePath('M 16 78 A 34 12 0 0 1 84 78', stroke, strokeWidth, true),
        new Ellipse({
          originX: 'left',
          originY: 'top',
          left: 16,
          top: 10,
          rx: 34,
          ry: 12,
          fill: 'transparent',
          stroke,
          strokeWidth,
          strokeUniform: true,
        }),
        makeEdgeLine(16, 22, 16, 78, stroke, strokeWidth, false),
        makeEdgeLine(84, 22, 84, 78, stroke, strokeWidth, false),
        makeEdgePath('M 16 78 A 34 12 0 0 0 84 78', stroke, strokeWidth, false),
      ];
      break;

    case 'cone':
      children = [
        makeFacePath('M 50 10 L 86 78 A 36 12 0 0 1 14 78 Z', fill),
        makeEdgePath('M 14 78 A 36 12 0 0 1 86 78', stroke, strokeWidth, true),
        makeEdgeLine(50, 10, 14, 78, stroke, strokeWidth, false),
        makeEdgeLine(50, 10, 86, 78, stroke, strokeWidth, false),
        makeEdgePath('M 14 78 A 36 12 0 0 0 86 78', stroke, strokeWidth, false),
      ];
      break;

    case 'triangular-prism':
      children = buildPolyhedron(
        [
          { x: 12, y: 82 },
          { x: 36, y: 26 },
          { x: 64, y: 10 },
          { x: 88, y: 66 },
          { x: 60, y: 82 },
        ],
        [
          [12, 82, 40, 66],
          [40, 66, 64, 10],
          [40, 66, 88, 66],
        ],
        [
          [12, 82, 36, 26],
          [36, 26, 60, 82],
          [60, 82, 12, 82],
          [36, 26, 64, 10],
          [64, 10, 88, 66],
          [60, 82, 88, 66],
        ],
        fill,
        stroke,
        strokeWidth
      );
      break;

    case 'square-pyramid':
      children = buildPolyhedron(
        [
          { x: 50, y: 10 },
          { x: 88, y: 64 },
          { x: 68, y: 84 },
          { x: 14, y: 84 },
        ],
        [
          [50, 10, 34, 64],
          [14, 84, 34, 64],
          [34, 64, 88, 64],
        ],
        [
          [50, 10, 14, 84],
          [50, 10, 68, 84],
          [50, 10, 88, 64],
          [14, 84, 68, 84],
          [68, 84, 88, 64],
        ],
        fill,
        stroke,
        strokeWidth
      );
      break;

    case 'tetrahedron':
      children = buildPolyhedron(
        [
          { x: 50, y: 10 },
          { x: 86, y: 68 },
          { x: 56, y: 90 },
          { x: 16, y: 80 },
        ],
        [[16, 80, 86, 68]],
        [
          [50, 10, 16, 80],
          [50, 10, 56, 90],
          [50, 10, 86, 68],
          [16, 80, 56, 90],
          [56, 90, 86, 68],
        ],
        fill,
        stroke,
        strokeWidth
      );
      break;
  }

  return new Group(children, {
    originX: 'left',
    originY: 'top',
    left,
    top,
    selectable: false,
    evented: false,
    strokeUniform: true,
  });
}
