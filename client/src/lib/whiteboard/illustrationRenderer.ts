import { Path, Polyline, type FabricObject } from 'fabric';
import type {
  DrawFreehandAction,
  DrawPathAction,
  FillShapeAction,
} from '@geometry-whiteboard/shared';

export function renderFreehandAction(
  action: DrawFreehandAction,
  defaultStroke: string,
  defaultStrokeWidth: number,
  errors: string[]
): FabricObject | null {
  const { points, strokeColor, strokeWidth, style, opacity } = action.params;
  if (!Array.isArray(points) || points.length < 2) {
    errors.push('draw_freehand: at least 2 points are required.');
    return null;
  }

  const isPencil = style === 'pencil';
  return new Polyline(points, {
    fill: 'transparent',
    stroke: strokeColor || defaultStroke,
    strokeWidth: strokeWidth ?? defaultStrokeWidth,
    opacity: opacity ?? (isPencil ? 0.85 : 1),
    strokeLineCap: 'round',
    strokeLineJoin: 'round',
    ...(isPencil ? { strokeDashArray: [2, 1.5] } : {}),
    strokeUniform: true,
  });
}

export function renderPathAction(
  action: DrawPathAction,
  defaultStroke: string,
  defaultStrokeWidth: number,
  errors: string[]
): FabricObject | null {
  const { pathData, strokeColor, fillColor, strokeWidth, opacity, style } = action.params;
  if (!pathData || !pathData.trim()) {
    errors.push('draw_path: pathData is required.');
    return null;
  }

  const isPencil = style === 'pencil';
  return new Path(pathData, {
    stroke: strokeColor || defaultStroke,
    fill: fillColor || 'transparent',
    strokeWidth: strokeWidth ?? defaultStrokeWidth,
    opacity: opacity ?? (isPencil ? 0.88 : 1),
    strokeLineCap: 'round',
    strokeLineJoin: 'round',
    ...(isPencil ? { strokeDashArray: [2, 1.5] } : {}),
    strokeUniform: true,
  });
}

export function applyFillShapeAction(
  action: FillShapeAction,
  objects: FabricObject[],
  errors: string[]
): FabricObject | null {
  const { fillColor, opacity } = action.params;
  if (!fillColor || !fillColor.trim()) {
    errors.push('fill_shape: fillColor is required.');
    return null;
  }

  const target = [...objects].reverse().find((obj) => obj.type !== 'i-text');
  if (!target) {
    errors.push('fill_shape: no target shape found on the canvas.');
    return null;
  }

  target.set({
    fill: fillColor.trim(),
    ...(opacity !== undefined ? { opacity } : {}),
  });
  return target;
}
