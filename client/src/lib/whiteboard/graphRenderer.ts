import {
  Circle,
  Group,
  IText,
  Line,
  Path,
  Rect,
  type FabricObject,
} from 'fabric';
import type { GraphPoint, GraphSpec } from '@geometry-whiteboard/shared';

export interface GraphLayout {
  originX: number;
  originY: number;
  width: number;
  height: number;
  plotLeft: number;
  plotTop: number;
  plotWidth: number;
  plotHeight: number;
  scaleX: number;
  scaleY: number;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

const WHITEBOARD_MINOR_GRID = 24;
const PADDING_LEFT = 48;
const PADDING_RIGHT = 32;
const PADDING_TOP = 44;
const PADDING_BOTTOM = 44;

function snapToGrid(value: number, gridSize = WHITEBOARD_MINOR_GRID): number {
  return Math.round(value / gridSize) * gridSize;
}

/**
 * Pure coordinate layout calculator aligned to the whiteboard's 24px minor grid.
 */
export function computeGraphLayout(
  spec: GraphSpec,
  canvasWidth: number,
  canvasHeight: number
): GraphLayout {
  const xSpan = Math.max(spec.xAxis.max - spec.xAxis.min, 1);
  const ySpan = Math.max(spec.yAxis.max - spec.yAxis.min, 1);

  const maxPlotW = Math.max(240, Math.min(528, canvasWidth - 160));
  const maxPlotH = Math.max(240, Math.min(384, canvasHeight - 180));

  // Snap cell size to a clean multiple of the whiteboard grid when possible
  const rawScaleX = maxPlotW / xSpan;
  const rawScaleY = maxPlotH / ySpan;
  const uniformScale = Math.max(12, Math.min(rawScaleX, rawScaleY));

  // Align plot dimensions to the whiteboard's minor grid
  const plotWidth = Math.max(WHITEBOARD_MINOR_GRID * 8, snapToGrid(xSpan * uniformScale));
  const plotHeight = Math.max(WHITEBOARD_MINOR_GRID * 8, snapToGrid(ySpan * uniformScale));

  const scaleX = plotWidth / xSpan;
  const scaleY = plotHeight / ySpan;

  const totalWidth = plotWidth + PADDING_LEFT + PADDING_RIGHT;
  const totalHeight = plotHeight + PADDING_TOP + PADDING_BOTTOM;

  const originX = Math.max(
    WHITEBOARD_MINOR_GRID,
    snapToGrid((canvasWidth - totalWidth) / 2)
  );
  const originY = Math.max(
    WHITEBOARD_MINOR_GRID,
    snapToGrid((canvasHeight - totalHeight) / 2)
  );

  return {
    originX,
    originY,
    width: totalWidth,
    height: totalHeight,
    plotLeft: originX + PADDING_LEFT,
    plotTop: originY + PADDING_TOP,
    plotWidth,
    plotHeight,
    scaleX,
    scaleY,
    xMin: spec.xAxis.min,
    xMax: spec.xAxis.max,
    yMin: spec.yAxis.min,
    yMax: spec.yAxis.max,
  };
}

/**
 * Convert a mathematical coordinate (x, y) into canvas pixel coordinates (cx, cy).
 */
export function mathToCanvas(
  point: GraphPoint,
  layout: GraphLayout
): { x: number; y: number } {
  const cx = layout.plotLeft + (point.x - layout.xMin) * layout.scaleX;
  const cy = layout.plotTop + (layout.yMax - point.y) * layout.scaleY;
  return { x: cx, y: cy };
}

/**
 * Build a Fabric.js Group representing a structured GraphSpec.
 * Marks the group with `graphId` so repeated identical requests do not duplicate it.
 */
export function buildGraphGroup(
  spec: GraphSpec,
  canvasWidth: number,
  canvasHeight: number
): Group {
  const layout = computeGraphLayout(spec, canvasWidth, canvasHeight);
  const objects: FabricObject[] = [];

  // Subtle backdrop card so axes and labels remain readable
  objects.push(
    new Rect({
      left: layout.originX,
      top: layout.originY,
      width: layout.width,
      height: layout.height,
      fill: 'rgba(255, 255, 255, 0.94)',
      stroke: '#cbd5e1',
      strokeWidth: 1.2,
      rx: 10,
      ry: 10,
    })
  );

  // Title
  objects.push(
    new IText(spec.title, {
      left: layout.originX + layout.width / 2,
      top: layout.originY + 12,
      originX: 'center',
      fontSize: 15,
      fontWeight: 'bold',
      fill: '#0f172a',
    })
  );

  // Internal grid lines matching the axis ticks
  const { xAxis, yAxis } = spec;
  for (let x = xAxis.min; x <= xAxis.max + 1e-9; x += xAxis.step) {
    const pTop = mathToCanvas({ x, y: yAxis.max }, layout);
    const pBot = mathToCanvas({ x, y: yAxis.min }, layout);
    objects.push(
      new Line([pTop.x, pTop.y, pBot.x, pBot.y], {
        stroke: 'rgba(148, 163, 184, 0.35)',
        strokeWidth: 1,
      })
    );
  }
  for (let y = yAxis.min; y <= yAxis.max + 1e-9; y += yAxis.step) {
    const pLeft = mathToCanvas({ x: xAxis.min, y }, layout);
    const pRight = mathToCanvas({ x: xAxis.max, y }, layout);
    objects.push(
      new Line([pLeft.x, pLeft.y, pRight.x, pRight.y], {
        stroke: 'rgba(148, 163, 184, 0.35)',
        strokeWidth: 1,
      })
    );
  }

  // Clamp axis lines into visible plot area if 0 is outside range
  const yAxisMathX = xAxis.min <= 0 && xAxis.max >= 0 ? 0 : xAxis.min;
  const xAxisMathY = yAxis.min <= 0 && yAxis.max >= 0 ? 0 : yAxis.min;

  const xLeft = mathToCanvas({ x: xAxis.min, y: xAxisMathY }, layout);
  const xRight = mathToCanvas({ x: xAxis.max, y: xAxisMathY }, layout);
  const yBot = mathToCanvas({ x: yAxisMathX, y: yAxis.min }, layout);
  const yTop = mathToCanvas({ x: yAxisMathX, y: yAxis.max }, layout);

  // X-axis & Y-axis lines
  objects.push(
    new Line([xLeft.x, xLeft.y, xRight.x, xRight.y], {
      stroke: '#334155',
      strokeWidth: 1.8,
    })
  );
  objects.push(
    new Line([yBot.x, yBot.y, yTop.x, yTop.y], {
      stroke: '#334155',
      strokeWidth: 1.8,
    })
  );

  // Axis arrowheads
  objects.push(
    new Path(`M ${xRight.x - 6} ${xRight.y - 4} L ${xRight.x} ${xRight.y} L ${xRight.x - 6} ${xRight.y + 4}`, {
      fill: 'transparent',
      stroke: '#334155',
      strokeWidth: 1.6,
    })
  );
  objects.push(
    new Path(`M ${yTop.x - 4} ${yTop.y + 6} L ${yTop.x} ${yTop.y} L ${yTop.x + 4} ${yTop.y + 6}`, {
      fill: 'transparent',
      stroke: '#334155',
      strokeWidth: 1.6,
    })
  );

  // Axis labels
  objects.push(
    new IText(xAxis.label, {
      left: xRight.x + 8,
      top: xRight.y - 7,
      fontSize: 12,
      fontWeight: 'bold',
      fill: '#1e293b',
    })
  );
  objects.push(
    new IText(yAxis.label, {
      left: yTop.x - 16,
      top: yTop.y - 12,
      fontSize: 12,
      fontWeight: 'bold',
      fill: '#1e293b',
    })
  );

  // Tick labels (skip 0 if both axes cross at origin to reduce clutter)
  for (let x = xAxis.min; x <= xAxis.max + 1e-9; x += xAxis.step) {
    const rounded = Math.round(x * 100) / 100;
    if (rounded === 0) continue;
    const pt = mathToCanvas({ x: rounded, y: xAxisMathY }, layout);
    objects.push(
      new Line([pt.x, pt.y - 3, pt.x, pt.y + 3], {
        stroke: '#334155',
        strokeWidth: 1.2,
      })
    );
    objects.push(
      new IText(String(rounded), {
        left: pt.x,
        top: pt.y + 6,
        originX: 'center',
        fontSize: 10,
        fill: '#475569',
      })
    );
  }
  for (let y = yAxis.min; y <= yAxis.max + 1e-9; y += yAxis.step) {
    const rounded = Math.round(y * 100) / 100;
    if (rounded === 0) continue;
    const pt = mathToCanvas({ x: yAxisMathX, y: rounded }, layout);
    objects.push(
      new Line([pt.x - 3, pt.y, pt.x + 3, pt.y], {
        stroke: '#334155',
        strokeWidth: 1.2,
      })
    );
    objects.push(
      new IText(String(rounded), {
        left: pt.x - 7,
        top: pt.y - 6,
        originX: 'right',
        fontSize: 10,
        fill: '#475569',
      })
    );
  }

  // Series lines/curves and plotted points
  for (const s of spec.series) {
    const linePts = (s.curvePoints && s.curvePoints.length >= 2 ? s.curvePoints : s.points)
      .filter(
        (p) =>
          Number.isFinite(p.x) &&
          Number.isFinite(p.y) &&
          p.x >= xAxis.min - 0.01 &&
          p.x <= xAxis.max + 0.01 &&
          p.y >= yAxis.min - 0.01 &&
          p.y <= yAxis.max + 0.01
      );

    if (s.kind === 'line' && linePts.length >= 2) {
      if (linePts.length === 2) {
        const p1 = mathToCanvas(linePts[0]!, layout);
        const p2 = mathToCanvas(linePts[1]!, layout);
        objects.push(
          new Line([p1.x, p1.y, p2.x, p2.y], {
            stroke: s.color,
            strokeWidth: 2.5,
          })
        );
      } else {
        const d = linePts
          .map((pt, i) => {
            const c = mathToCanvas(pt, layout);
            return `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`;
          })
          .join(' ');
        objects.push(
          new Path(d, {
            fill: 'transparent',
            stroke: s.color,
            strokeWidth: 2.5,
          })
        );
      }
    } else if (s.kind === 'curve' && linePts.length >= 2) {
      const d = linePts
        .map((pt, i) => {
          const c = mathToCanvas(pt, layout);
          return `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`;
        })
        .join(' ');
      objects.push(
        new Path(d, {
          fill: 'transparent',
          stroke: s.color,
          strokeWidth: 2.5,
        })
      );
    }

    // Plot key points with labels
    for (const pt of s.points) {
      if (
        !Number.isFinite(pt.x) ||
        !Number.isFinite(pt.y) ||
        pt.x < xAxis.min - 0.01 ||
        pt.x > xAxis.max + 0.01 ||
        pt.y < yAxis.min - 0.01 ||
        pt.y > yAxis.max + 0.01
      ) {
        continue;
      }
      const c = mathToCanvas(pt, layout);
      objects.push(
        new Circle({
          left: c.x - 4,
          top: c.y - 4,
          radius: 4,
          fill: s.color,
          stroke: '#ffffff',
          strokeWidth: 1.5,
        })
      );
      if (pt.label && (spec.series.length === 1 || s.kind === 'points')) {
        objects.push(
          new IText(pt.label, {
            left: c.x + 6,
            top: c.y - 14,
            fontSize: 10,
            fill: '#1e293b',
          })
        );
      }
    }
  }

  // Legend for multiple equations
  if (spec.series.length > 1) {
    let legendX = layout.plotLeft;
    const legendY = layout.originY + layout.height - 20;
    for (const s of spec.series) {
      objects.push(
        new Rect({
          left: legendX,
          top: legendY + 2,
          width: 12,
          height: 4,
          fill: s.color,
          rx: 2,
          ry: 2,
        })
      );
      objects.push(
        new IText(s.label, {
          left: legendX + 16,
          top: legendY - 2,
          fontSize: 11,
          fontWeight: 'bold',
          fill: '#1e293b',
        })
      );
      legendX += Math.max(92, s.label.length * 7 + 28);
    }
  }

  const group = new Group(objects, {
    subTargetCheck: false,
  });
  (group as FabricObject & { graphId?: string }).graphId = spec.id;
  return group;
}
