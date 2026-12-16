import {
  ActiveSelection,
  Circle,
  Ellipse,
  FabricImage,
  FabricObject,
  Group,
  IText,
  Line,
  Path,
  Point,
  Polygon,
  Rect,
  Triangle,
} from 'fabric';
import { create3DShapeGroup, is3DShape } from '@/lib/whiteboard/shapes3d';
import type { ShapeVariant, ToolStyleSettings } from '@/types/whiteboard';

const MIN_SHAPE_SIZE_PX = 6;
const MIN_CIRCLE_RADIUS_PX = 3;

function resolveFillColor(fillColor: string): string {
  return fillColor === 'transparent' ? 'transparent' : fillColor;
}

function buildRegularPolygonPoints(
  sides: number,
  width: number,
  height: number
): Array<{ x: number; y: number }> {
  const rx = Math.max(width, 1) / 2;
  const ry = Math.max(height, 1) / 2;

  return Array.from({ length: sides }, (_, index) => {
    const angle = (Math.PI * 2 * index) / sides - Math.PI / 2;
    return {
      x: rx + rx * Math.cos(angle),
      y: ry + ry * Math.sin(angle),
    };
  });
}

function build2DPolygonPoints(
  variant: ShapeVariant,
  width: number,
  height: number
): Array<{ x: number; y: number }> {
  const w = Math.max(width, 1);
  const h = Math.max(height, 1);

  switch (variant) {
    case 'equilateral-triangle':
      return [
        { x: w * 0.5, y: 0 },
        { x: w, y: h },
        { x: 0, y: h },
      ];
    case 'isosceles-triangle':
      return [
        { x: w * 0.5, y: 0 },
        { x: w * 0.88, y: h },
        { x: w * 0.12, y: h },
      ];
    case 'scalene-triangle':
      return [
        { x: w * 0.25, y: 0 },
        { x: w, y: h * 0.86 },
        { x: 0, y: h },
      ];
    case 'right-triangle':
      return [
        { x: 0, y: 0 },
        { x: w, y: h },
        { x: 0, y: h },
      ];
    case 'parallelogram':
      return [
        { x: w * 0.22, y: 0 },
        { x: w, y: 0 },
        { x: w * 0.78, y: h },
        { x: 0, y: h },
      ];
    case 'rhombus':
      return [
        { x: w * 0.5, y: 0 },
        { x: w, y: h * 0.5 },
        { x: w * 0.5, y: h },
        { x: 0, y: h * 0.5 },
      ];
    case 'trapezoid':
      return [
        { x: w * 0.2, y: 0 },
        { x: w * 0.8, y: 0 },
        { x: w, y: h },
        { x: 0, y: h },
      ];
    case 'kite':
      return [
        { x: w * 0.5, y: 0 },
        { x: w * 0.9, y: h * 0.36 },
        { x: w * 0.5, y: h },
        { x: w * 0.1, y: h * 0.36 },
      ];
    case 'pentagon':
      return buildRegularPolygonPoints(5, w, h);
    case 'hexagon':
      return buildRegularPolygonPoints(6, w, h);
    case 'heptagon':
      return buildRegularPolygonPoints(7, w, h);
    case 'octagon':
      return buildRegularPolygonPoints(8, w, h);
    case 'regular-polygon':
      return buildRegularPolygonPoints(10, w, h);
    default:
      return buildRegularPolygonPoints(6, w, h);
  }
}

function buildCurvedShapePathData(
  variant: 'semicircle' | 'sector' | 'arc',
  width: number,
  height: number
): string {
  const w = Math.max(width, 2);
  const h = Math.max(height, 2);

  if (variant === 'semicircle') {
    const rx = w / 2;
    const ry = h;
    return `M 0 ${ry} A ${rx} ${ry} 0 0 1 ${w} ${ry} Z`;
  }

  if (variant === 'sector') {
    const startX = w * 0.5;
    const startY = h * (1 - Math.sqrt(3) / 2);
    return `M 0 ${h} L ${startX.toFixed(2)} ${startY.toFixed(2)} A ${w} ${h} 0 0 1 ${w} ${h} Z`;
  }

  // Open circular/elliptical arc spanning bottom-left to bottom-right
  const rx = w / 2;
  const ry = h;
  return `M 0 ${ry} A ${rx} ${ry} 0 0 1 ${w} ${ry}`;
}

function isCurvedPathVariant(
  variant: ShapeVariant
): variant is 'semicircle' | 'sector' | 'arc' {
  return variant === 'semicircle' || variant === 'sector' || variant === 'arc';
}

function isAspectLockedByDefault(variant: ShapeVariant): boolean {
  return (
    variant === 'square' ||
    variant === 'circle' ||
    variant === 'equilateral-triangle'
  );
}

function getConstrainedEndPoint(
  start: Point,
  current: Point,
  constrain: boolean
): Point {
  if (!constrain) {
    return current;
  }

  const dx = current.x - start.x;
  const dy = current.y - start.y;
  const size = Math.max(Math.abs(dx), Math.abs(dy));
  return new Point(
    start.x + (dx >= 0 ? size : -size),
    start.y + (dy >= 0 ? size : -size)
  );
}

function getConstrainedLineEndPoint(
  start: Point,
  current: Point,
  constrain: boolean
): Point {
  if (!constrain) {
    return current;
  }

  const dx = current.x - start.x;
  const dy = current.y - start.y;
  const length = Math.hypot(dx, dy);
  const snappedAngle =
    Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
  return new Point(
    start.x + Math.cos(snappedAngle) * length,
    start.y + Math.sin(snappedAngle) * length
  );
}

export function getDefaultShapeSize(variant: ShapeVariant): {
  width: number;
  height: number;
} {
  switch (variant) {
    case 'line':
      return { width: 150, height: 0 };
    case 'oval':
    case 'rectangle':
    case 'parallelogram':
    case 'trapezoid':
    case 'cuboid':
      return { width: 148, height: 98 };
    case 'semicircle':
    case 'arc':
      return { width: 148, height: 74 };
    case 'equilateral-triangle':
      return { width: 128, height: 111 };
    case 'isosceles-triangle':
      return { width: 108, height: 136 };
    default:
      return { width: 120, height: 120 };
  }
}

export function createDrawingShape(
  variant: ShapeVariant,
  start: Point,
  style: ToolStyleSettings
): FabricObject {
  const commonProps = {
    stroke: style.strokeColor,
    strokeWidth: style.strokeWidth,
    strokeUniform: true,
    selectable: false,
    evented: false,
  };

  if (variant === 'line') {
    return new Line([start.x, start.y, start.x, start.y], {
      ...commonProps,
      strokeLineCap: 'round',
      fill: null,
    });
  }

  if (is3DShape(variant)) {
    const group = create3DShapeGroup(variant, start.x, start.y, style);
    group.set({ scaleX: 0.01, scaleY: 0.01 });
    group.setCoords();
    return group;
  }

  const fill = resolveFillColor(style.fillColor);

  switch (variant) {
    case 'square':
    case 'rectangle':
      return new Rect({
        ...commonProps,
        originX: 'left',
        originY: 'top',
        left: start.x,
        top: start.y,
        width: 0,
        height: 0,
        fill,
      });
    case 'circle':
      return new Circle({
        ...commonProps,
        originX: 'left',
        originY: 'top',
        left: start.x,
        top: start.y,
        radius: 0,
        fill,
      });
    case 'oval':
      return new Ellipse({
        ...commonProps,
        originX: 'left',
        originY: 'top',
        left: start.x,
        top: start.y,
        rx: 0,
        ry: 0,
        fill,
      });
    case 'triangle':
      return new Triangle({
        ...commonProps,
        originX: 'left',
        originY: 'top',
        left: start.x,
        top: start.y,
        width: 0,
        height: 0,
        fill,
      });
    case 'semicircle':
    case 'sector':
    case 'arc':
      return new Path(buildCurvedShapePathData(variant, 2, 2), {
        ...commonProps,
        originX: 'left',
        originY: 'top',
        left: start.x,
        top: start.y,
        strokeLineCap: 'round',
        fill: variant === 'arc' ? 'transparent' : fill,
      });
    default:
      return new Polygon(build2DPolygonPoints(variant, 2, 2), {
        ...commonProps,
        originX: 'left',
        originY: 'top',
        left: start.x,
        top: start.y,
        fill,
      });
  }
}

export function updateDrawingShape(
  shape: FabricObject,
  variant: ShapeVariant,
  start: Point,
  current: Point,
  constrain: boolean
): void {
  if (variant === 'line' && shape instanceof Line) {
    const end = getConstrainedLineEndPoint(start, current, constrain);
    shape.set({ x2: end.x, y2: end.y });
    shape.setCoords();
    return;
  }

  const end = getConstrainedEndPoint(
    start,
    current,
    constrain || isAspectLockedByDefault(variant)
  );
  const left = Math.min(start.x, end.x);
  const top = Math.min(start.y, end.y);
  const width = Math.abs(end.x - start.x);
  const height =
    variant === 'equilateral-triangle'
      ? (width * Math.sqrt(3)) / 2
      : Math.abs(end.y - start.y);

  if (variant === 'circle' && shape instanceof Circle) {
    const radius = Math.max(width, height) / 2;
    shape.set({ left, top, radius });
    shape.setCoords();
    return;
  }

  if (variant === 'oval' && shape instanceof Ellipse) {
    shape.set({
      left,
      top,
      rx: width / 2,
      ry: height / 2,
    });
    shape.setCoords();
    return;
  }

  if (is3DShape(variant) && shape instanceof Group) {
    const baseW = Math.max(shape.width || 1, 1);
    const baseH = Math.max(shape.height || 1, 1);
    shape.set({
      left,
      top,
      scaleX: Math.max(width, 1) / baseW,
      scaleY: Math.max(height, 1) / baseH,
    });
    shape.setCoords();
    return;
  }

  if (isCurvedPathVariant(variant) && shape instanceof Path) {
    // Scale the normalized path cleanly via scaleX/scaleY or rebuild bounding dimensions
    const baseW = Math.max(shape.width || 2, 1);
    const baseH = Math.max(shape.height || 2, 1);
    shape.set({
      left,
      top,
      scaleX: Math.max(width, 2) / baseW,
      scaleY: Math.max(height, 2) / baseH,
    });
    shape.setCoords();
    return;
  }

  if (shape instanceof Polygon) {
    shape.set({ points: build2DPolygonPoints(variant, width, height) });
    shape.setBoundingBox(true);
    shape.set({ left, top });
    shape.setCoords();
    return;
  }

  shape.set({ left, top, width, height });
  shape.setCoords();
}

export function finalizeCurvedOr3DShapeGeometry(
  shape: FabricObject,
  variant: ShapeVariant,
  left: number,
  top: number,
  width: number,
  height: number,
  style: ToolStyleSettings
): FabricObject {
  if (!isCurvedPathVariant(variant)) {
    return shape;
  }
  const fill =
    variant === 'arc' ? 'transparent' : resolveFillColor(style.fillColor);
  return new Path(buildCurvedShapePathData(variant, width, height), {
    originX: 'left',
    originY: 'top',
    left,
    top,
    stroke: style.strokeColor,
    strokeWidth: style.strokeWidth,
    strokeLineCap: 'round',
    strokeUniform: true,
    fill,
    selectable: false,
    evented: false,
  });
}

export function isShapeTooSmall(
  shape: FabricObject,
  variant: ShapeVariant
): boolean {
  if (variant === 'line' && shape instanceof Line) {
    return (
      Math.hypot(shape.x2 - shape.x1, shape.y2 - shape.y1) < MIN_SHAPE_SIZE_PX
    );
  }

  if (variant === 'circle' && shape instanceof Circle) {
    return shape.radius < MIN_CIRCLE_RADIUS_PX;
  }

  if (variant === 'oval' && shape instanceof Ellipse) {
    return shape.rx < MIN_CIRCLE_RADIUS_PX && shape.ry < MIN_CIRCLE_RADIUS_PX;
  }

  const scaledWidth = (shape.width ?? 0) * (shape.scaleX ?? 1);
  const scaledHeight = (shape.height ?? 0) * (shape.scaleY ?? 1);
  return scaledWidth < MIN_SHAPE_SIZE_PX && scaledHeight < MIN_SHAPE_SIZE_PX;
}

export function applyStyleToFabricObject(
  target: FabricObject,
  style: Partial<ToolStyleSettings>
): boolean {
  if (target instanceof ActiveSelection) {
    let changed = false;
    for (const child of target.getObjects()) {
      if (applyStyleToFabricObject(child, style)) {
        changed = true;
      }
    }
    if (changed) {
      target.setCoords();
    }
    return changed;
  }

  if (target instanceof Group) {
    let changed = false;
    for (const child of target.getObjects()) {
      const isFaceLayer =
        child.strokeWidth === 0 && !(child instanceof Line);
      if (isFaceLayer) {
        if (style.fillColor !== undefined) {
          const nextFill = resolveFillColor(style.fillColor);
          if (child.fill !== nextFill) {
            child.set('fill', nextFill);
            changed = true;
          }
        }
        continue;
      }

      if (style.strokeColor !== undefined && child.stroke !== style.strokeColor) {
        child.set('stroke', style.strokeColor);
        changed = true;
      }

      if (style.strokeWidth !== undefined) {
        const isHiddenEdge =
          Array.isArray(child.strokeDashArray) &&
          child.strokeDashArray.length > 0;
        const nextWidth = isHiddenEdge
          ? Math.max(1, style.strokeWidth * 0.75)
          : style.strokeWidth;
        if (child.strokeWidth !== nextWidth) {
          child.set('strokeWidth', nextWidth);
          changed = true;
        }
      }
    }
    if (changed) {
      target.set('dirty', true);
      target.setCoords();
    }
    return changed;
  }

  if (target instanceof FabricImage) {
    return false;
  }

  let changed = false;

  if (target instanceof IText) {
    if (style.strokeColor !== undefined && target.fill !== style.strokeColor) {
      target.set('fill', style.strokeColor);
      changed = true;
    }
    if (changed) {
      target.setCoords();
    }
    return changed;
  }

  if (style.strokeColor !== undefined && target.stroke !== style.strokeColor) {
    target.set('stroke', style.strokeColor);
    changed = true;
  }

  if (
    style.strokeWidth !== undefined &&
    target.strokeWidth !== style.strokeWidth
  ) {
    target.set('strokeWidth', style.strokeWidth);
    changed = true;
  }

  const isOpenPath =
    target instanceof Path &&
    target.fill === 'transparent' &&
    Array.isArray(target.path) &&
    target.path.length > 0 &&
    target.path[target.path.length - 1]?.[0] !== 'Z';

  const supportsFill =
    !(target instanceof Line) && !isOpenPath;

  if (supportsFill && style.fillColor !== undefined) {
    const nextFill = resolveFillColor(style.fillColor);
    if (target.fill !== nextFill) {
      target.set('fill', nextFill);
      changed = true;
    }
  }

  if (changed) {
    target.setCoords();
  }
  return changed;
}
