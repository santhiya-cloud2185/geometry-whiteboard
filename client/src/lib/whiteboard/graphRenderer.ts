import {
  Circle,
  IText,
  Line,
  Path,
  Polygon,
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

export type TaggedGraphObject = FabricObject & {
  graphId?: string;
  graphRole?: 'ruler' | 'axis' | 'plot' | 'label';
};

export interface GraphRenderStages {
  graphId: string;
  layout: GraphLayout;
  rulerGuides: TaggedGraphObject[];
  stage1Axes: TaggedGraphObject[];
  stage2Plots: TaggedGraphObject[];
  stage3Labels: TaggedGraphObject[];
}

const WHITEBOARD_MINOR_GRID = 24;
const PADDING_LEFT = 56;
const PADDING_RIGHT = 40;
const PADDING_TOP = 52;
const PADDING_BOTTOM = 56;

function snapToGrid(value: number, gridSize = WHITEBOARD_MINOR_GRID): number {
  return Math.round(value / gridSize) * gridSize;
}

function tagObject(
  obj: FabricObject,
  graphId: string,
  role: 'ruler' | 'axis' | 'plot' | 'label'
): TaggedGraphObject {
  const tagged = obj as TaggedGraphObject;
  tagged.graphId = graphId;
  tagged.graphRole = role;
  return tagged;
}

/**
 * Pure coordinate layout calculator aligned to the whiteboard's 24px minor grid.
 * Positions the graph slightly toward the left/center on wide viewports so the
 * floating Ask AI panel on the bottom-right does not overlap plotted points.
 */
export function computeGraphLayout(
  spec: GraphSpec,
  canvasWidth: number,
  canvasHeight: number
): GraphLayout {
  const xSpan = Math.max(spec.xAxis.max - spec.xAxis.min, 1);
  const ySpan = Math.max(spec.yAxis.max - spec.yAxis.min, 1);

  // Reserve space on the right when viewport is wide enough for the Ask AI panel
  const rightReserve = canvasWidth >= 1024 ? 340 : 48;
  const availableW = Math.max(264, canvasWidth - rightReserve - PADDING_LEFT - PADDING_RIGHT);
  const availableH = Math.max(240, canvasHeight - 160 - PADDING_TOP - PADDING_BOTTOM);

  const maxPlotW = Math.min(576, availableW);
  const maxPlotH = Math.min(408, availableH);

  let plotWidth: number;
  let plotHeight: number;

  if (spec.type === 'bar') {
    plotWidth = Math.max(WHITEBOARD_MINOR_GRID * 10, snapToGrid(Math.min(maxPlotW, Math.max(360, xSpan * 72))));
    plotHeight = Math.max(WHITEBOARD_MINOR_GRID * 8, snapToGrid(Math.min(maxPlotH, 312)));
  } else {
    const rawScaleX = maxPlotW / xSpan;
    const rawScaleY = maxPlotH / ySpan;
    const uniformScale = Math.max(14, Math.min(rawScaleX, rawScaleY));
    const aspectRatio = xSpan / ySpan;
    if (aspectRatio >= 0.5 && aspectRatio <= 2.2) {
      plotWidth = Math.max(WHITEBOARD_MINOR_GRID * 8, snapToGrid(xSpan * uniformScale));
      plotHeight = Math.max(WHITEBOARD_MINOR_GRID * 8, snapToGrid(ySpan * uniformScale));
    } else {
      plotWidth = Math.max(WHITEBOARD_MINOR_GRID * 8, snapToGrid(maxPlotW));
      plotHeight = Math.max(WHITEBOARD_MINOR_GRID * 8, snapToGrid(maxPlotH));
    }
  }

  const scaleX = plotWidth / xSpan;
  const scaleY = plotHeight / ySpan;

  const totalWidth = plotWidth + PADDING_LEFT + PADDING_RIGHT;
  const totalHeight = plotHeight + PADDING_TOP + PADDING_BOTTOM;

  const usableCenterW = canvasWidth - (canvasWidth >= 1024 ? 300 : 0);
  const originX = Math.max(
    WHITEBOARD_MINOR_GRID,
    snapToGrid((usableCenterW - totalWidth) / 2)
  );
  const originY = Math.max(
    WHITEBOARD_MINOR_GRID * 2,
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
 * Liang-Barsky line segment clipper against the plot rectangle [xMin, xMax] x [yMin, yMax].
 * Ensures steep lines clip cleanly to axis boundaries instead of disappearing.
 */
export function clipLineToBounds(
  p1: GraphPoint,
  p2: GraphPoint,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number
): [GraphPoint, GraphPoint] | null {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  let t0 = 0;
  let t1 = 1;

  const checks: Array<[number, number]> = [
    [-dx, p1.x - xMin],
    [dx, xMax - p1.x],
    [-dy, p1.y - yMin],
    [dy, yMax - p1.y],
  ];

  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-12) {
      if (q < 0) return null;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return null;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return null;
        if (r < t1) t1 = r;
      }
    }
  }

  return [
    { x: p1.x + t0 * dx, y: p1.y + t0 * dy },
    { x: p1.x + t1 * dx, y: p1.y + t1 * dy },
  ];
}

function rectsOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number }
): boolean {
  return (
    a.x < b.x + b.w + 4 &&
    a.x + a.w + 4 > b.x &&
    a.y < b.y + b.h + 4 &&
    a.y + a.h + 4 > b.y
  );
}

/**
 * Build native, individually editable Fabric.js objects organized into progressive
 * animation stages directly on the whiteboard (NO flattened image or opaque Group).
 */
export function buildGraphStages(
  spec: GraphSpec,
  canvasWidth: number,
  canvasHeight: number
): GraphRenderStages {
  const layout = computeGraphLayout(spec, canvasWidth, canvasHeight);
  const { xAxis, yAxis } = spec;

  const rulerGuides: TaggedGraphObject[] = [];
  const stage1Axes: TaggedGraphObject[] = [];
  const stage2Plots: TaggedGraphObject[] = [];
  const stage3Labels: TaggedGraphObject[] = [];

  // Dedicated native-object renderer for Pie Charts (no Cartesian axes)
  if (spec.type === 'pie' && spec.slices && spec.slices.length > 0) {
    const cx = layout.plotLeft + layout.plotWidth / 2;
    const cy = layout.plotTop + layout.plotHeight / 2;
    const radius = Math.max(70, Math.min(layout.plotWidth, layout.plotHeight) * 0.42);
    const defaultColors = ['#2563eb', '#dc2626', '#059669', '#7c3aed', '#d97706', '#0891b2'];

    let startAngleDeg = -90; // Start from 12 o'clock
    spec.slices.forEach((slice, i) => {
      const sweep = Math.min(359.9, Math.max(0.5, slice.angleDeg));
      const endAngleDeg = startAngleDeg + sweep;
      const startRad = (startAngleDeg * Math.PI) / 180;
      const endRad = (endAngleDeg * Math.PI) / 180;
      const x1 = cx + radius * Math.cos(startRad);
      const y1 = cy + radius * Math.sin(startRad);
      const x2 = cx + radius * Math.cos(endRad);
      const y2 = cy + radius * Math.sin(endRad);
      const largeArcFlag = sweep > 180 ? 1 : 0;
      const color = slice.color ?? defaultColors[i % defaultColors.length]!;

      const d = `M ${cx.toFixed(1)} ${cy.toFixed(1)} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${radius.toFixed(1)} ${radius.toFixed(1)} 0 ${largeArcFlag} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`;
      stage2Plots.push(
        tagObject(
          new Path(d, {
            fill: color,
            stroke: '#ffffff',
            strokeWidth: 2,
          }),
          spec.id,
          'plot'
        )
      );

      const midRad = (((startAngleDeg + endAngleDeg) / 2) * Math.PI) / 180;
      const labelR = radius + 24;
      const lx = cx + labelR * Math.cos(midRad);
      const ly = cy + labelR * Math.sin(midRad);
      stage3Labels.push(
        tagObject(
          new IText(`${slice.label} (${slice.percentage}%)`, {
            left: lx,
            top: ly - 7,
            originX: Math.cos(midRad) >= 0 ? 'left' : 'right',
            fontSize: 11.5,
            fontWeight: 'bold',
            fill: '#0f172a',
            backgroundColor: 'rgba(255,255,255,0.88)',
          }),
          spec.id,
          'label'
        )
      );

      startAngleDeg = endAngleDeg;
    });

    stage3Labels.push(
      tagObject(
        new IText(spec.title, {
          left: cx,
          top: Math.max(12, cy - radius - 42),
          originX: 'center',
          fontSize: 16,
          fontWeight: 'bold',
          fill: '#0f172a',
          backgroundColor: 'rgba(255,255,255,0.88)',
        }),
        spec.id,
        'label'
      )
    );

    return {
      graphId: spec.id,
      layout,
      rulerGuides,
      stage1Axes,
      stage2Plots,
      stage3Labels,
    };
  }

  const yAxisMathX = xAxis.min <= 0 && xAxis.max >= 0 ? 0 : xAxis.min;
  const xAxisMathY = yAxis.min <= 0 && yAxis.max >= 0 ? 0 : yAxis.min;

  const xLeft = mathToCanvas({ x: xAxis.min, y: xAxisMathY }, layout);
  const xRight = mathToCanvas({ x: xAxis.max, y: xAxisMathY }, layout);
  const yBot = mathToCanvas({ x: yAxisMathX, y: yAxis.min }, layout);
  const yTop = mathToCanvas({ x: yAxisMathX, y: yAxis.max }, layout);

  // Temporary ruler / scale alignment guide (removed after Stage 1)
  rulerGuides.push(
    tagObject(
      new Rect({
        left: layout.plotLeft - 6,
        top: xLeft.y - 10,
        width: layout.plotWidth + 12,
        height: 20,
        fill: 'rgba(59, 130, 246, 0.10)',
        stroke: 'rgba(59, 130, 246, 0.45)',
        strokeWidth: 1,
        strokeDashArray: [6, 4],
        rx: 4,
        ry: 4,
      }),
      spec.id,
      'ruler'
    ),
    tagObject(
      new Rect({
        left: yTop.x - 10,
        top: layout.plotTop - 6,
        width: 20,
        height: layout.plotHeight + 12,
        fill: 'rgba(59, 130, 246, 0.10)',
        stroke: 'rgba(59, 130, 246, 0.45)',
        strokeWidth: 1,
        strokeDashArray: [6, 4],
        rx: 4,
        ry: 4,
      }),
      spec.id,
      'ruler'
    )
  );

  // --- Stage 1: Coordinate Axes, Arrowheads, Ticks & Scale Numbers ---
  stage1Axes.push(
    tagObject(
      new Line([xLeft.x, xLeft.y, xRight.x, xRight.y], {
        stroke: '#1e293b',
        strokeWidth: 2,
      }),
      spec.id,
      'axis'
    ),
    tagObject(
      new Line([yBot.x, yBot.y, yTop.x, yTop.y], {
        stroke: '#1e293b',
        strokeWidth: 2,
      }),
      spec.id,
      'axis'
    ),
    // Arrowheads
    tagObject(
      new Path(
        `M ${xRight.x - 8} ${xRight.y - 5} L ${xRight.x} ${xRight.y} L ${xRight.x - 8} ${xRight.y + 5}`,
        { fill: 'transparent', stroke: '#1e293b', strokeWidth: 1.8 }
      ),
      spec.id,
      'axis'
    ),
    tagObject(
      new Path(
        `M ${yTop.x - 5} ${yTop.y + 8} L ${yTop.x} ${yTop.y} L ${yTop.x + 5} ${yTop.y + 8}`,
        { fill: 'transparent', stroke: '#1e293b', strokeWidth: 1.8 }
      ),
      spec.id,
      'axis'
    )
  );

  const placedLabelBoxes: Array<{ x: number; y: number; w: number; h: number }> = [];

  // Explicit origin "0" label when both axes pass through (0, 0) on coordinate graphs
  if (
    spec.type !== 'bar' &&
    xAxis.min <= 0 &&
    xAxis.max >= 0 &&
    yAxis.min <= 0 &&
    yAxis.max >= 0
  ) {
    const originPt = mathToCanvas({ x: 0, y: 0 }, layout);
    const ox = originPt.x - 10;
    const oy = originPt.y + 6;
    stage1Axes.push(
      tagObject(
        new IText('0', {
          left: ox,
          top: oy,
          originX: 'right',
          fontSize: 11,
          fontWeight: 'bold',
          fill: '#334155',
          backgroundColor: 'rgba(255,255,255,0.75)',
        }),
        spec.id,
        'axis'
      )
    );
    placedLabelBoxes.push({ x: ox - 10, y: oy, w: 12, h: 14 });
  }

  // X-axis ticks (coordinate graphs only; bar graph uses category labels)
  if (spec.type !== 'bar') {
    const xMinorStep = xAxis.step / 2;
    for (let x = xAxis.min; x <= xAxis.max + 1e-9; x += xMinorStep) {
      const pt = mathToCanvas({ x, y: xAxisMathY }, layout);
      const isMajor = Math.abs(((x - xAxis.min) / xAxis.step) % 1) < 1e-4 || Math.abs(Math.abs(((x - xAxis.min) / xAxis.step) % 1) - 1) < 1e-4;
      const tickLen = isMajor ? 5 : 2.5;
      stage1Axes.push(
        tagObject(
          new Line([pt.x, pt.y - tickLen, pt.x, pt.y + tickLen], {
            stroke: isMajor ? '#1e293b' : '#64748b',
            strokeWidth: isMajor ? 1.4 : 1,
          }),
          spec.id,
          'axis'
        )
      );
      const rounded = Math.round(x * 100) / 100;
      if (isMajor && rounded !== 0) {
        const text = String(rounded);
        const lx = pt.x;
        const ly = pt.y + 8;
        stage1Axes.push(
          tagObject(
            new IText(text, {
              left: lx,
              top: ly,
              originX: 'center',
              fontSize: 11,
              fill: '#334155',
              backgroundColor: 'rgba(255,255,255,0.75)',
            }),
            spec.id,
            'axis'
          )
        );
        placedLabelBoxes.push({ x: lx - text.length * 3.5, y: ly, w: text.length * 7, h: 14 });
      }
    }
  }

  // Y-axis ticks & numbers
  const yMinorStep = yAxis.step / 2;
  for (let y = yAxis.min; y <= yAxis.max + 1e-9; y += yMinorStep) {
    const pt = mathToCanvas({ x: yAxisMathX, y }, layout);
    const isMajor = Math.abs(((y - yAxis.min) / yAxis.step) % 1) < 1e-4 || Math.abs(Math.abs(((y - yAxis.min) / yAxis.step) % 1) - 1) < 1e-4;
    const tickLen = isMajor ? 5 : 2.5;
    stage1Axes.push(
      tagObject(
        new Line([pt.x - tickLen, pt.y, pt.x + tickLen, pt.y], {
          stroke: isMajor ? '#1e293b' : '#64748b',
          strokeWidth: isMajor ? 1.4 : 1,
        }),
        spec.id,
        'axis'
      )
    );
    const rounded = Math.round(y * 100) / 100;
    if (isMajor && (rounded !== 0 || spec.type === 'bar')) {
      const text = String(rounded);
      const lx = pt.x - 9;
      const ly = pt.y - 6;
      stage1Axes.push(
        tagObject(
          new IText(text, {
            left: lx,
            top: ly,
            originX: 'right',
            fontSize: 11,
            fill: '#334155',
            backgroundColor: 'rgba(255,255,255,0.75)',
          }),
          spec.id,
          'axis'
        )
      );
      placedLabelBoxes.push({ x: lx - text.length * 7, y: ly, w: text.length * 7, h: 14 });
    }
  }

  // --- Stage 2: Plotting (Points, Lines, Curves, Bars) ---
  if (spec.type === 'bar' && spec.bars && spec.bars.length > 0) {
    const barCount = spec.bars.length;
    const slotWidth = layout.plotWidth / barCount;
    const barWidth = Math.max(18, Math.min(64, slotWidth * 0.62));
    const baselineY = mathToCanvas({ x: 0, y: 0 }, layout).y;

    spec.bars.forEach((bar, i) => {
      const centerX = layout.plotLeft + slotWidth * (i + 0.5);
      const topPt = mathToCanvas({ x: i + 0.5, y: bar.value }, layout);
      const rectTop = Math.min(topPt.y, baselineY);
      const rectHeight = Math.max(2, Math.abs(baselineY - topPt.y));
      const color = bar.color ?? '#2563eb';

      stage2Plots.push(
        tagObject(
          new Rect({
            left: centerX - barWidth / 2,
            top: rectTop,
            width: barWidth,
            height: rectHeight,
            fill: color,
            stroke: '#1e293b',
            strokeWidth: 1,
            rx: 3,
            ry: 3,
          }),
          spec.id,
          'plot'
        )
      );

      // Value label above/below bar
      const valText = String(bar.value);
      stage3Labels.push(
        tagObject(
          new IText(valText, {
            left: centerX,
            top: bar.value >= 0 ? rectTop - 18 : rectTop + rectHeight + 4,
            originX: 'center',
            fontSize: 11,
            fontWeight: 'bold',
            fill: '#0f172a',
            backgroundColor: 'rgba(255,255,255,0.82)',
          }),
          spec.id,
          'label'
        )
      );

      // Category label along X-axis
      stage3Labels.push(
        tagObject(
          new IText(bar.label, {
            left: centerX,
            top: xLeft.y + 10,
            originX: 'center',
            fontSize: 11,
            fill: '#334155',
            backgroundColor: 'rgba(255,255,255,0.82)',
          }),
          spec.id,
          'label'
        )
      );
    });
  } else {
    for (const s of spec.series) {
      // Points plotted first for clear educational sequence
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
        stage2Plots.push(
          tagObject(
            new Circle({
              left: c.x - 4.5,
              top: c.y - 4.5,
              radius: 4.5,
              fill: s.color,
              stroke: '#ffffff',
              strokeWidth: 1.5,
            }),
            spec.id,
            'plot'
          )
        );
      }

      // Lines clipped properly via Liang-Barsky so steep lines never disappear
      const rawLinePts =
        s.curvePoints && s.curvePoints.length >= 2 ? s.curvePoints : s.points;

      if (s.kind === 'inequality' && spec.inequality && rawLinePts.length >= 2) {
        const { operator, slope, intercept, dashed } = spec.inequality;
        const shadeAbove = operator === '>' || operator === '>=';
        const corners: GraphPoint[] = [
          { x: xAxis.min, y: yAxis.min },
          { x: xAxis.max, y: yAxis.min },
          { x: xAxis.max, y: yAxis.max },
          { x: xAxis.min, y: yAxis.max },
        ];
        const clippedBoundary = clipLineToBounds(
          rawLinePts[0]!,
          rawLinePts[1]!,
          xAxis.min,
          xAxis.max,
          yAxis.min,
          yAxis.max
        );
        const insideCorners = corners.filter((pt) => {
          const lineY = slope * pt.x + intercept;
          return shadeAbove ? pt.y >= lineY - 1e-6 : pt.y <= lineY + 1e-6;
        });
        const polyMathPts = [
          ...insideCorners,
          ...(clippedBoundary ? [clippedBoundary[0], clippedBoundary[1]] : []),
        ];
        if (polyMathPts.length >= 3) {
          const cx = polyMathPts.reduce((acc, p) => acc + p.x, 0) / polyMathPts.length;
          const cy = polyMathPts.reduce((acc, p) => acc + p.y, 0) / polyMathPts.length;
          polyMathPts.sort(
            (a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx)
          );
          const canvasPolyPts = polyMathPts.map((p) => mathToCanvas(p, layout));
          stage2Plots.push(
            tagObject(
              new Polygon(canvasPolyPts, {
                fill: 'rgba(37, 99, 235, 0.16)',
                stroke: 'transparent',
                strokeWidth: 0,
              }),
              spec.id,
              'plot'
            )
          );
        }
        if (clippedBoundary) {
          const p1 = mathToCanvas(clippedBoundary[0], layout);
          const p2 = mathToCanvas(clippedBoundary[1], layout);
          stage2Plots.push(
            tagObject(
              new Line([p1.x, p1.y, p2.x, p2.y], {
                stroke: s.color,
                strokeWidth: 2.6,
                ...(dashed ? { strokeDashArray: [8, 6] } : {}),
              }),
              spec.id,
              'plot'
            )
          );
        }
      } else if (s.kind === 'line' && rawLinePts.length >= 2) {
        if (rawLinePts.length === 2) {
          const clipped = clipLineToBounds(
            rawLinePts[0]!,
            rawLinePts[1]!,
            xAxis.min,
            xAxis.max,
            yAxis.min,
            yAxis.max
          );
          if (clipped) {
            const p1 = mathToCanvas(clipped[0], layout);
            const p2 = mathToCanvas(clipped[1], layout);
            stage2Plots.push(
              tagObject(
                new Line([p1.x, p1.y, p2.x, p2.y], {
                  stroke: s.color,
                  strokeWidth: 2.6,
                }),
                spec.id,
                'plot'
              )
            );
          }
        } else {
          // Segmented polyline for tables of values
          for (let i = 0; i < rawLinePts.length - 1; i++) {
            const clipped = clipLineToBounds(
              rawLinePts[i]!,
              rawLinePts[i + 1]!,
              xAxis.min,
              xAxis.max,
              yAxis.min,
              yAxis.max
            );
            if (!clipped) continue;
            const p1 = mathToCanvas(clipped[0], layout);
            const p2 = mathToCanvas(clipped[1], layout);
            stage2Plots.push(
              tagObject(
                new Line([p1.x, p1.y, p2.x, p2.y], {
                  stroke: s.color,
                  strokeWidth: 2.6,
                }),
                spec.id,
                'plot'
              )
            );
          }
        }
      } else if (s.kind === 'curve' && rawLinePts.length >= 2) {
        // Clip curve segment-by-segment into continuous SVG subpaths
        const subPaths: string[] = [];
        let currentCmd = '';
        for (let i = 0; i < rawLinePts.length - 1; i++) {
          const clipped = clipLineToBounds(
            rawLinePts[i]!,
            rawLinePts[i + 1]!,
            xAxis.min,
            xAxis.max,
            yAxis.min,
            yAxis.max
          );
          if (!clipped) {
            if (currentCmd) {
              subPaths.push(currentCmd);
              currentCmd = '';
            }
            continue;
          }
          const c1 = mathToCanvas(clipped[0], layout);
          const c2 = mathToCanvas(clipped[1], layout);
          if (!currentCmd) {
            currentCmd = `M ${c1.x.toFixed(1)} ${c1.y.toFixed(1)} L ${c2.x.toFixed(1)} ${c2.y.toFixed(1)}`;
          } else {
            currentCmd += ` L ${c2.x.toFixed(1)} ${c2.y.toFixed(1)}`;
          }
        }
        if (currentCmd) subPaths.push(currentCmd);

        for (const d of subPaths) {
          stage2Plots.push(
            tagObject(
              new Path(d, {
                fill: 'transparent',
                stroke: s.color,
                strokeWidth: 2.6,
              }),
              spec.id,
              'plot'
            )
          );
        }
      }

      // Stage 3 coordinate labels with basic collision avoidance
      if (spec.series.length === 1 || s.kind === 'points') {
        for (const pt of s.points) {
          if (
            !pt.label ||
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
          const estW = pt.label.length * 6.5;
          const estH = 14;
          const candidates = [
            { x: c.x + 8, y: c.y - 16 },
            { x: c.x - estW - 8, y: c.y - 16 },
            { x: c.x + 8, y: c.y + 8 },
            { x: c.x - estW - 8, y: c.y + 8 },
          ];
          const chosen =
            candidates.find(
              (cand) =>
                !placedLabelBoxes.some((box) =>
                  rectsOverlap(
                    { x: cand.x, y: cand.y, w: estW, h: estH },
                    box
                  )
                )
            ) ?? candidates[0]!;

          placedLabelBoxes.push({ x: chosen.x, y: chosen.y, w: estW, h: estH });
          stage3Labels.push(
            tagObject(
              new IText(pt.label, {
                left: chosen.x,
                top: chosen.y,
                fontSize: 10.5,
                fill: '#0f172a',
                backgroundColor: 'rgba(255,255,255,0.85)',
              }),
              spec.id,
              'label'
            )
          );
        }
      }
    }
  }

  // Highlight intersection / solution points for simultaneous equations
  if (spec.intersections && spec.intersections.length > 0) {
    for (const pt of spec.intersections) {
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
      stage2Plots.push(
        tagObject(
          new Circle({
            left: c.x - 7,
            top: c.y - 7,
            radius: 7,
            fill: '#f59e0b',
            stroke: '#1e293b',
            strokeWidth: 2,
          }),
          spec.id,
          'plot'
        )
      );
      const labelText = pt.label ?? `(${pt.x}, ${pt.y})`;
      stage3Labels.push(
        tagObject(
          new IText(labelText, {
            left: c.x + 12,
            top: c.y - 12,
            fontSize: 12,
            fontWeight: 'bold',
            fill: '#92400e',
            backgroundColor: 'rgba(254,243,199,0.95)',
          }),
          spec.id,
          'label'
        )
      );
    }
  }

  // --- Stage 3: Title, Axis Labels & Wrapped Legend ---
  stage3Labels.push(
    tagObject(
      new IText(spec.title, {
        left: layout.plotLeft + layout.plotWidth / 2,
        top: Math.max(12, layout.originY + 8),
        originX: 'center',
        fontSize: 16,
        fontWeight: 'bold',
        fill: '#0f172a',
        backgroundColor: 'rgba(255,255,255,0.85)',
      }),
      spec.id,
      'label'
    ),
    tagObject(
      new IText(xAxis.label, {
        left: xRight.x + 10,
        top: xRight.y - 8,
        fontSize: 13,
        fontWeight: 'bold',
        fill: '#0f172a',
        backgroundColor: 'rgba(255,255,255,0.8)',
      }),
      spec.id,
      'label'
    ),
    tagObject(
      new IText(yAxis.label, {
        left: yTop.x - 16,
        top: yTop.y - 16,
        fontSize: 13,
        fontWeight: 'bold',
        fill: '#0f172a',
        backgroundColor: 'rgba(255,255,255,0.8)',
      }),
      spec.id,
      'label'
    )
  );

  // Wrapped legend for multiple equations
  if (spec.series.length > 1) {
    let lx = layout.plotLeft;
    let ly = layout.plotTop + layout.plotHeight + 28;
    const maxRight = layout.plotLeft + layout.plotWidth;
    for (const s of spec.series) {
      const itemWidth = Math.max(104, s.label.length * 7.5 + 32);
      if (lx + itemWidth > maxRight && lx > layout.plotLeft) {
        lx = layout.plotLeft;
        ly += 20;
      }
      stage3Labels.push(
        tagObject(
          new Rect({
            left: lx,
            top: ly + 5,
            width: 14,
            height: 4,
            fill: s.color,
            rx: 2,
            ry: 2,
          }),
          spec.id,
          'label'
        ),
        tagObject(
          new IText(s.label, {
            left: lx + 19,
            top: ly - 1,
            fontSize: 12,
            fontWeight: 'bold',
            fill: '#0f172a',
            backgroundColor: 'rgba(255,255,255,0.85)',
          }),
          spec.id,
          'label'
        )
      );
      lx += itemWidth;
    }
  }

  return {
    graphId: spec.id,
    layout,
    rulerGuides,
    stage1Axes,
    stage2Plots,
    stage3Labels,
  };
}
