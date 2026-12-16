import {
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
  Polyline,
  Rect,
  Triangle,
  util,
  type Canvas,
} from 'fabric';

export interface EraserCapsule {
  a: Point;
  b: Point;
  radius: number;
}

interface ExtractedPolyline {
  points: Point[];
  isClosed: boolean;
  preferLine?: boolean;
}

const EPSILON = 1e-6;
const MIN_FRAGMENT_LENGTH_PX = 1.5;

function distanceSq(p1: Point, p2: Point): number {
  const dx = p1.x - p2.x;
  const dy = p1.y - p2.y;
  return dx * dx + dy * dy;
}

function lerpPoint(p0: Point, p1: Point, t: number): Point {
  return new Point(p0.x + (p1.x - p0.x) * t, p0.y + (p1.y - p0.y) * t);
}

function polylineLength(points: Point[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    if (prev && curr) {
      len += Math.hypot(curr.x - prev.x, curr.y - prev.y);
    }
  }
  return len;
}

function hasVisibleFill(obj: FabricObject): boolean {
  const fill = obj.fill;
  if (typeof fill !== 'string') {
    return Boolean(fill);
  }
  const normalized = fill.trim().toLowerCase();
  return normalized !== '' && normalized !== 'transparent' && normalized !== 'none';
}

function getEffectiveStrokeWidth(obj: FabricObject): number {
  const baseWidth = typeof obj.strokeWidth === 'number' ? obj.strokeWidth : 0;
  if (obj.strokeUniform) {
    return baseWidth;
  }
  const scale = Math.max(Math.abs(obj.scaleX ?? 1), Math.abs(obj.scaleY ?? 1));
  return baseWidth * scale;
}

function intersectSegmentWithDisk(
  p0: Point,
  d: Point,
  center: Point,
  radius: number
): [number, number] | null {
  const fx = p0.x - center.x;
  const fy = p0.y - center.y;
  const a = d.x * d.x + d.y * d.y;
  const rSq = radius * radius;

  if (a < EPSILON) {
    return fx * fx + fy * fy <= rSq ? [0, 1] : null;
  }

  const b = 2 * (fx * d.x + fy * d.y);
  const c = fx * fx + fy * fy - rSq;
  const disc = b * b - 4 * a * c;
  if (disc < 0) {
    return null;
  }

  const sqrtDisc = Math.sqrt(disc);
  const t1 = (-b - sqrtDisc) / (2 * a);
  const t2 = (-b + sqrtDisc) / (2 * a);
  const s0 = Math.max(0, Math.min(t1, t2));
  const s1 = Math.min(1, Math.max(t1, t2));
  return s0 <= s1 ? [s0, s1] : null;
}

function clipLinearConstraint(
  alpha: number,
  beta: number,
  minVal: number,
  maxVal: number,
  tRange: [number, number]
): [number, number] | null {
  if (Math.abs(beta) < EPSILON) {
    return alpha >= minVal - EPSILON && alpha <= maxVal + EPSILON ? tRange : null;
  }
  const tA = (minVal - alpha) / beta;
  const tB = (maxVal - alpha) / beta;
  const low = Math.min(tA, tB);
  const high = Math.max(tA, tB);
  const nextStart = Math.max(tRange[0], low);
  const nextEnd = Math.min(tRange[1], high);
  return nextStart <= nextEnd ? [nextStart, nextEnd] : null;
}

function intersectSegmentWithSlab(
  p0: Point,
  d: Point,
  a: Point,
  b: Point,
  radius: number
): [number, number] | null {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const len = Math.hypot(abx, aby);
  if (len < 1e-4) {
    return null;
  }

  const ux = abx / len;
  const uy = aby / len;
  const nx = -uy;
  const ny = ux;

  const rx = p0.x - a.x;
  const ry = p0.y - a.y;

  const alphaU = rx * ux + ry * uy;
  const betaU = d.x * ux + d.y * uy;
  const rangeAfterU = clipLinearConstraint(alphaU, betaU, 0, len, [0, 1]);
  if (!rangeAfterU) {
    return null;
  }

  const alphaN = rx * nx + ry * ny;
  const betaN = d.x * nx + d.y * ny;
  return clipLinearConstraint(alphaN, betaN, -radius, radius, rangeAfterU);
}

/**
 * Computes the exact parameter interval [t0, t1] in [0, 1] along segment p0->p1
 * that lies inside the convex eraser capsule (swept disk along segment a->b).
 */
export function intersectSegmentWithCapsule(
  p0: Point,
  p1: Point,
  capsule: EraserCapsule
): [number, number] | null {
  const d = new Point(p1.x - p0.x, p1.y - p0.y);
  const intervals: Array<[number, number]> = [];

  const diskA = intersectSegmentWithDisk(p0, d, capsule.a, capsule.radius);
  if (diskA) {
    intervals.push(diskA);
  }
  const diskB = intersectSegmentWithDisk(p0, d, capsule.b, capsule.radius);
  if (diskB) {
    intervals.push(diskB);
  }
  const slab = intersectSegmentWithSlab(
    p0,
    d,
    capsule.a,
    capsule.b,
    capsule.radius
  );
  if (slab) {
    intervals.push(slab);
  }

  const firstInterval = intervals[0];
  if (!firstInterval) {
    return null;
  }

  let minT = firstInterval[0];
  let maxT = firstInterval[1];
  for (let i = 1; i < intervals.length; i += 1) {
    const interval = intervals[i];
    if (!interval) {
      continue;
    }
    if (interval[0] < minT) {
      minT = interval[0];
    }
    if (interval[1] > maxT) {
      maxT = interval[1];
    }
  }
  return [minT, maxT];
}

function splitPolylineWithCapsule(
  polyline: ExtractedPolyline,
  capsule: EraserCapsule
): { touched: boolean; surviving: ExtractedPolyline[] } {
  const pts = [...polyline.points];
  const firstPt = pts[0];
  const lastPt = pts[pts.length - 1];
  if (!firstPt || !lastPt) {
    return { touched: false, surviving: [] };
  }

  // Handle single-point/degenerate strokes (e.g. a single pen tap dot)
  if (pts.length === 1 || polylineLength(pts) < MIN_FRAGMENT_LENGTH_PX) {
    const hit = intersectSegmentWithCapsule(firstPt, lastPt, capsule);
    return hit
      ? { touched: true, surviving: [] }
      : { touched: false, surviving: [polyline] };
  }

  if (polyline.isClosed && distanceSq(firstPt, lastPt) > 1e-4) {
    pts.push(new Point(firstPt.x, firstPt.y));
  }

  let runs: Point[][] = [];
  let currentRun: Point[] = [];
  let touched = false;

  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    if (!p0 || !p1) {
      continue;
    }
    const hit = intersectSegmentWithCapsule(p0, p1, capsule);

    if (!hit) {
      if (currentRun.length === 0) {
        currentRun.push(p0);
      }
      currentRun.push(p1);
      continue;
    }

    touched = true;
    const [t0, t1] = hit;

    if (t0 > 1e-4) {
      const enterPt = lerpPoint(p0, p1, t0);
      if (currentRun.length === 0) {
        currentRun.push(p0);
      }
      currentRun.push(enterPt);
    }

    if (currentRun.length >= 2) {
      runs.push(currentRun);
    }
    currentRun = [];

    if (t1 < 1 - 1e-4) {
      const exitPt = lerpPoint(p0, p1, t1);
      currentRun.push(exitPt, p1);
    }
  }

  if (currentRun.length >= 2) {
    runs.push(currentRun);
  }

  if (!touched) {
    return { touched: false, surviving: [polyline] };
  }

  // Merge wrap-around seam for closed contours (e.g. Compass circle split once)
  if (polyline.isClosed && runs.length >= 2) {
    const firstRun = runs[0];
    const lastRun = runs[runs.length - 1];
    const firstStart = firstRun?.[0];
    const lastEnd = lastRun?.[lastRun.length - 1];
    if (firstRun && lastRun && firstStart && lastEnd && distanceSq(firstStart, lastEnd) < 1e-2) {
      const merged = [...lastRun, ...firstRun.slice(1)];
      runs = [merged, ...runs.slice(1, -1)];
    }
  }

  const surviving = runs
    .filter((run) => run.length >= 2 && polylineLength(run) >= MIN_FRAGMENT_LENGTH_PX)
    .map((run) => ({
      points: run,
      isClosed: false,
      preferLine: polyline.preferLine && run.length === 2,
    }));

  return { touched: true, surviving };
}

function sampleQuadraticBezier(
  p0: Point,
  cp: Point,
  p1: Point
): Point[] {
  const approxLen =
    Math.hypot(cp.x - p0.x, cp.y - p0.y) + Math.hypot(p1.x - cp.x, p1.y - cp.y);
  const steps = Math.max(4, Math.min(48, Math.ceil(approxLen / 2.5)));
  const out: Point[] = [];
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const mt = 1 - t;
    out.push(
      new Point(
        mt * mt * p0.x + 2 * mt * t * cp.x + t * t * p1.x,
        mt * mt * p0.y + 2 * mt * t * cp.y + t * t * p1.y
      )
    );
  }
  return out;
}

function sampleCubicBezier(
  p0: Point,
  cp1: Point,
  cp2: Point,
  p1: Point
): Point[] {
  const approxLen =
    Math.hypot(cp1.x - p0.x, cp1.y - p0.y) +
    Math.hypot(cp2.x - cp1.x, cp2.y - cp1.y) +
    Math.hypot(p1.x - cp2.x, p1.y - cp2.y);
  const steps = Math.max(6, Math.min(64, Math.ceil(approxLen / 2.5)));
  const out: Point[] = [];
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const mt = 1 - t;
    const mt2 = mt * mt;
    const t2 = t * t;
    out.push(
      new Point(
        mt2 * mt * p0.x +
          3 * mt2 * t * cp1.x +
          3 * mt * t2 * cp2.x +
          t2 * t * p1.x,
        mt2 * mt * p0.y +
          3 * mt2 * t * cp1.y +
          3 * mt * t2 * cp2.y +
          t2 * t * p1.y
      )
    );
  }
  return out;
}

function extractRectPolylines(rect: Rect): ExtractedPolyline[] {
  const m = rect.calcTransformMatrix();
  const w = rect.width ?? 0;
  const h = rect.height ?? 0;
  const x = -w / 2;
  const y = -h / 2;
  const rx = rect.rx ? Math.min(rect.rx, w / 2) : 0;
  const ry = rect.ry ? Math.min(rect.ry, h / 2) : 0;

  if (rx === 0 && ry === 0) {
    const corners = [
      new Point(x, y),
      new Point(x + w, y),
      new Point(x + w, y + h),
      new Point(x, y + h),
    ].map((pt) => util.transformPoint(pt, m));
    return [{ points: corners, isClosed: true }];
  }

  const k = 0.4477152502;
  const localPts: Point[] = [
    new Point(x + rx, y),
    new Point(x + w - rx, y),
    ...sampleCubicBezier(
      new Point(x + w - rx, y),
      new Point(x + w - k * rx, y),
      new Point(x + w, y + k * ry),
      new Point(x + w, y + ry)
    ),
    new Point(x + w, y + h - ry),
    ...sampleCubicBezier(
      new Point(x + w, y + h - ry),
      new Point(x + w, y + h - k * ry),
      new Point(x + w - k * rx, y + h),
      new Point(x + w - rx, y + h)
    ),
    new Point(x + rx, y + h),
    ...sampleCubicBezier(
      new Point(x + rx, y + h),
      new Point(x + k * rx, y + h),
      new Point(x, y + h - k * ry),
      new Point(x, y + h - ry)
    ),
    new Point(x, y + ry),
    ...sampleCubicBezier(
      new Point(x, y + ry),
      new Point(x, y + k * ry),
      new Point(x + k * rx, y),
      new Point(x + rx, y)
    ),
  ];

  return [
    {
      points: localPts.map((pt) => util.transformPoint(pt, m)),
      isClosed: true,
    },
  ];
}

function extractCirclePolylines(circle: Circle): ExtractedPolyline[] {
  const m = circle.calcTransformMatrix();
  const r = circle.radius ?? 0;
  if (r <= 0) {
    return [];
  }

  const startDeg = circle.startAngle ?? 0;
  const endDeg = circle.endAngle ?? 360;
  const rawSweep = endDeg - startDeg;
  const isFullCircle =
    Math.abs(rawSweep) > 0 && Math.abs(rawSweep % 360) < 1e-3;
  const sweepDeg = isFullCircle
    ? 360
    : circle.counterClockwise
      ? -((360 - ((rawSweep % 360) + 360) % 360) || 360)
      : ((rawSweep % 360) + 360) % 360;

  const rMax = Math.max(circle.getRadiusX(), circle.getRadiusY(), 1);
  const arcFraction = Math.max(0.05, Math.abs(sweepDeg) / 360);
  const steps = Math.max(
    64,
    Math.min(360, Math.ceil((2 * Math.PI * rMax * arcFraction) / 2.5))
  );

  const startRad = util.degreesToRadians(startDeg);
  const sweepRad = util.degreesToRadians(sweepDeg);
  const points: Point[] = [];
  const limit = isFullCircle ? steps - 1 : steps;

  for (let i = 0; i <= limit; i += 1) {
    const angle = startRad + (sweepRad * i) / steps;
    const localPt = new Point(r * Math.cos(angle), r * Math.sin(angle));
    points.push(util.transformPoint(localPt, m));
  }

  return [{ points, isClosed: isFullCircle }];
}

function extractEllipsePolylines(ellipse: Ellipse): ExtractedPolyline[] {
  const m = ellipse.calcTransformMatrix();
  const rx = ellipse.rx ?? 0;
  const ry = ellipse.ry ?? 0;
  if (rx <= 0 && ry <= 0) {
    return [];
  }

  const rMax = Math.max(ellipse.getRx(), ellipse.getRy(), 1);
  const steps = Math.max(64, Math.min(360, Math.ceil((2 * Math.PI * rMax) / 2.5)));
  const points: Point[] = [];

  for (let i = 0; i < steps; i += 1) {
    const angle = (Math.PI * 2 * i) / steps;
    const localPt = new Point(rx * Math.cos(angle), ry * Math.sin(angle));
    points.push(util.transformPoint(localPt, m));
  }

  return [{ points, isClosed: true }];
}

function extractPathPolylines(pathObj: Path): ExtractedPolyline[] {
  const sceneCommands = util.transformPath(
    pathObj.path,
    pathObj.calcTransformMatrix(),
    pathObj.pathOffset
  );

  const polylines: ExtractedPolyline[] = [];
  let current: Point[] = [];
  let cursor = new Point(0, 0);
  let subpathStart = new Point(0, 0);

  const flushSubpath = (closed: boolean) => {
    if (current.length > 0) {
      polylines.push({
        points: current,
        isClosed: closed,
      });
    }
    current = [];
  };

  for (const cmd of sceneCommands) {
    switch (cmd[0]) {
      case 'M': {
        flushSubpath(false);
        const pt = new Point(cmd[1], cmd[2]);
        current = [pt];
        cursor = pt;
        subpathStart = pt;
        break;
      }
      case 'L': {
        const next = new Point(cmd[1], cmd[2]);
        if (current.length === 0) {
          current.push(cursor);
        }
        current.push(next);
        cursor = next;
        break;
      }
      case 'Q': {
        const cp = new Point(cmd[1], cmd[2]);
        const end = new Point(cmd[3], cmd[4]);
        if (current.length === 0) {
          current.push(cursor);
        }
        current.push(...sampleQuadraticBezier(cursor, cp, end));
        cursor = end;
        break;
      }
      case 'C': {
        const cp1 = new Point(cmd[1], cmd[2]);
        const cp2 = new Point(cmd[3], cmd[4]);
        const end = new Point(cmd[5], cmd[6]);
        if (current.length === 0) {
          current.push(cursor);
        }
        current.push(...sampleCubicBezier(cursor, cp1, cp2, end));
        cursor = end;
        break;
      }
      case 'Z': {
        flushSubpath(true);
        cursor = subpathStart;
        break;
      }
    }
  }

  flushSubpath(false);
  return polylines;
}

function extractStrokePolylines(obj: FabricObject): ExtractedPolyline[] | null {
  if (obj instanceof Line) {
    const lp = obj.calcLinePoints();
    const m = obj.calcTransformMatrix();
    return [
      {
        points: [
          util.transformPoint(new Point(lp.x1, lp.y1), m),
          util.transformPoint(new Point(lp.x2, lp.y2), m),
        ],
        isClosed: false,
        preferLine: true,
      },
    ];
  }

  if (hasVisibleFill(obj)) {
    return null;
  }

  if (obj instanceof Circle) {
    return extractCirclePolylines(obj);
  }

  if (obj instanceof Ellipse) {
    return extractEllipsePolylines(obj);
  }

  if (obj instanceof Rect) {
    return extractRectPolylines(obj);
  }

  if (obj instanceof Triangle) {
    const m = obj.calcTransformMatrix();
    const w2 = (obj.width ?? 0) / 2;
    const h2 = (obj.height ?? 0) / 2;
    return [
      {
        points: [
          util.transformPoint(new Point(-w2, h2), m),
          util.transformPoint(new Point(0, -h2), m),
          util.transformPoint(new Point(w2, h2), m),
        ],
        isClosed: true,
      },
    ];
  }

  if (obj instanceof Polygon || obj instanceof Polyline) {
    const m = obj.calcTransformMatrix();
    const ox = obj.pathOffset?.x ?? 0;
    const oy = obj.pathOffset?.y ?? 0;
    const points = (obj.points ?? []).map((pt) =>
      util.transformPoint(new Point(pt.x - ox, pt.y - oy), m)
    );
    return [
      {
        points,
        isClosed: obj instanceof Polygon,
      },
    ];
  }

  if (obj instanceof Path) {
    return extractPathPolylines(obj);
  }

  return null;
}

function buildPolylineFabricObject(
  poly: ExtractedPolyline,
  source: FabricObject,
  selectable: boolean,
  evented: boolean
): FabricObject {
  const strokeWidth = getEffectiveStrokeWidth(source);
  const commonProps = {
    stroke: source.stroke,
    strokeWidth,
    strokeDashArray: source.strokeDashArray
      ? [...source.strokeDashArray]
      : null,
    strokeDashOffset: source.strokeDashOffset,
    strokeLineCap: source.strokeLineCap || 'round',
    strokeLineJoin: source.strokeLineJoin || 'round',
    opacity: source.opacity,
    strokeUniform: true,
    selectable,
    evented,
  };

  if (poly.preferLine && poly.points.length === 2) {
    const [p0, p1] = poly.points;
    if (p0 && p1) {
      const line = new Line([p0.x, p0.y, p1.x, p1.y], {
        ...commonProps,
        fill: null,
      });
      line.setCoords();
      return line;
    }
  }

  const commands: string[] = [];
  for (let i = 0; i < poly.points.length; i += 1) {
    const pt = poly.points[i];
    if (!pt) {
      continue;
    }
    const cmd = i === 0 ? 'M' : 'L';
    commands.push(`${cmd} ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`);
  }
  if (poly.isClosed) {
    commands.push('Z');
  }

  const path = new Path(commands.join(' '), {
    ...commonProps,
    fill: 'transparent',
  });
  path.setCoords();
  return path;
}

function buildCapsulePolygonPoints(capsule: EraserCapsule): Point[] {
  const { a, b, radius } = capsule;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const arcSteps = 12;

  if (len < 1e-4) {
    const pts: Point[] = [];
    for (let i = 0; i < arcSteps * 2; i += 1) {
      const ang = (Math.PI * 2 * i) / (arcSteps * 2);
      pts.push(
        new Point(
          a.x + radius * Math.cos(ang),
          a.y + radius * Math.sin(ang)
        )
      );
    }
    return pts;
  }

  const baseAngle = Math.atan2(dy, dx);
  const pts: Point[] = [];

  for (let i = 0; i <= arcSteps; i += 1) {
    const ang = baseAngle - Math.PI / 2 + (Math.PI * i) / arcSteps;
    pts.push(
      new Point(
        b.x + radius * Math.cos(ang),
        b.y + radius * Math.sin(ang)
      )
    );
  }
  for (let i = 0; i <= arcSteps; i += 1) {
    const ang = baseAngle + Math.PI / 2 + (Math.PI * i) / arcSteps;
    pts.push(
      new Point(
        a.x + radius * Math.cos(ang),
        a.y + radius * Math.sin(ang)
      )
    );
  }

  return pts;
}

function isObjectFullyTransparent(canvas: Canvas, obj: FabricObject): boolean {
  const rect = obj.getBoundingRect();
  if (rect.width <= 0 || rect.height <= 0) {
    return true;
  }

  const samples = 5;
  for (let ix = 0; ix < samples; ix += 1) {
    for (let iy = 0; iy < samples; iy += 1) {
      const sx = rect.left + ((ix + 0.5) / samples) * rect.width;
      const sy = rect.top + ((iy + 0.5) / samples) * rect.height;
      const vp = util.transformPoint(new Point(sx, sy), canvas.viewportTransform);
      if (!canvas.isTargetTransparent(obj, vp.x, vp.y)) {
        return false;
      }
    }
  }
  return true;
}

function isCapsuleIntersectingObjectPixels(
  canvas: Canvas,
  obj: FabricObject,
  capsule: EraserCapsule
): boolean {
  const rect = obj.getBoundingRect();
  const minX = Math.min(capsule.a.x, capsule.b.x) - capsule.radius;
  const maxX = Math.max(capsule.a.x, capsule.b.x) + capsule.radius;
  const minY = Math.min(capsule.a.y, capsule.b.y) - capsule.radius;
  const maxY = Math.max(capsule.a.y, capsule.b.y) + capsule.radius;

  if (
    maxX < rect.left ||
    minX > rect.left + rect.width ||
    maxY < rect.top ||
    minY > rect.top + rect.height
  ) {
    return false;
  }

  const samples: Point[] = [];
  const steps = Math.max(
    1,
    Math.ceil(Math.hypot(capsule.b.x - capsule.a.x, capsule.b.y - capsule.a.y) / Math.max(4, capsule.radius * 0.5))
  );
  const angles = [0, Math.PI / 3, (2 * Math.PI) / 3, Math.PI, (4 * Math.PI) / 3, (5 * Math.PI) / 3];

  for (let s = 0; s <= steps; s += 1) {
    const c = lerpPoint(capsule.a, capsule.b, s / steps);
    samples.push(c);
    for (const ang of angles) {
      samples.push(
        new Point(
          c.x + capsule.radius * 0.72 * Math.cos(ang),
          c.y + capsule.radius * 0.72 * Math.sin(ang)
        )
      );
    }
  }

  for (const pt of samples) {
    const vp = util.transformPoint(pt, canvas.viewportTransform);
    if (!canvas.isTargetTransparent(obj, vp.x, vp.y)) {
      return true;
    }
  }
  return false;
}

function applyInvertedClipPathErase(
  canvas: Canvas,
  obj: FabricObject,
  capsule: EraserCapsule
): 'untouched' | 'clipped' | 'removed' {
  if (!isCapsuleIntersectingObjectPixels(canvas, obj, capsule)) {
    return 'untouched';
  }

  const invMatrix = util.invertTransform(obj.calcTransformMatrix());
  const localCapsulePts = buildCapsulePolygonPoints(capsule).map((pt) =>
    util.transformPoint(pt, invMatrix)
  );
  const newPathD =
    localCapsulePts
      .map(
        (pt, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`
      )
      .join(' ') + ' Z';

  let combinedCommands = newPathD;
  if (obj.clipPath instanceof Path) {
    const existingLocal = util.transformPath(
      obj.clipPath.path,
      obj.clipPath.calcOwnMatrix(),
      obj.clipPath.pathOffset
    );
    const existingD = util.joinPath(existingLocal, 2);
    combinedCommands = `${existingD} ${newPathD}`;
  }

  const nextClip = new Path(combinedCommands, {
    fill: '#000000',
    strokeWidth: 0,
    inverted: true,
    absolutePositioned: false,
  });

  obj.set({
    clipPath: nextClip,
    dirty: true,
  });
  obj.setCoords();

  if (isObjectFullyTransparent(canvas, obj)) {
    return 'removed';
  }
  return 'clipped';
}

function cloneTransformedObjectToScene(
  child: FabricObject,
  selectable: boolean,
  evented: boolean
): FabricObject | null {
  const matrix = child.calcTransformMatrix();

  if (child instanceof Line) {
    const lp = child.calcLinePoints();
    const p1 = util.transformPoint(new Point(lp.x1, lp.y1), matrix);
    const p2 = util.transformPoint(new Point(lp.x2, lp.y2), matrix);
    const line = new Line([p1.x, p1.y, p2.x, p2.y], {
      stroke: child.stroke,
      strokeWidth: getEffectiveStrokeWidth(child),
      strokeDashArray: child.strokeDashArray ? [...child.strokeDashArray] : null,
      strokeLineCap: child.strokeLineCap || 'round',
      opacity: child.opacity,
      fill: null,
      strokeUniform: true,
      selectable,
      evented,
    });
    line.setCoords();
    return line;
  }

  if (child instanceof Path) {
    const sceneCmds = util.transformPath(
      child.path,
      matrix,
      child.pathOffset
    );
    const path = new Path(sceneCmds, {
      stroke: child.stroke,
      strokeWidth: getEffectiveStrokeWidth(child),
      strokeDashArray: child.strokeDashArray ? [...child.strokeDashArray] : null,
      strokeLineCap: child.strokeLineCap || 'round',
      strokeLineJoin: child.strokeLineJoin || 'round',
      fill: child.fill ?? 'transparent',
      opacity: child.opacity,
      strokeUniform: true,
      selectable,
      evented,
    });
    path.setCoords();
    return path;
  }

  if (child instanceof Polygon || child instanceof Polyline) {
    const ox = child.pathOffset?.x ?? 0;
    const oy = child.pathOffset?.y ?? 0;
    const pts = (child.points ?? []).map((pt) =>
      util.transformPoint(new Point(pt.x - ox, pt.y - oy), matrix)
    );
    const Ctor = child instanceof Polygon ? Polygon : Polyline;
    const poly = new Ctor(pts, {
      stroke: child.stroke,
      strokeWidth: getEffectiveStrokeWidth(child),
      strokeDashArray: child.strokeDashArray ? [...child.strokeDashArray] : null,
      fill: child.fill ?? 'transparent',
      opacity: child.opacity,
      strokeUniform: true,
      selectable,
      evented,
    });
    poly.setCoords();
    return poly;
  }

  const decomp = util.qrDecompose(matrix);
  if (child instanceof Circle) {
    const circle = new Circle({
      originX: 'center',
      originY: 'center',
      left: decomp.translateX,
      top: decomp.translateY,
      scaleX: decomp.scaleX,
      scaleY: decomp.scaleY,
      angle: decomp.angle,
      skewX: decomp.skewX,
      skewY: decomp.skewY,
      radius: child.radius,
      startAngle: child.startAngle,
      endAngle: child.endAngle,
      counterClockwise: child.counterClockwise,
      stroke: child.stroke,
      strokeWidth: getEffectiveStrokeWidth(child),
      strokeDashArray: child.strokeDashArray ? [...child.strokeDashArray] : null,
      fill: child.fill ?? 'transparent',
      opacity: child.opacity,
      strokeUniform: true,
      selectable,
      evented,
    });
    circle.setCoords();
    return circle;
  }

  if (child instanceof Ellipse) {
    const ellipse = new Ellipse({
      originX: 'center',
      originY: 'center',
      left: decomp.translateX,
      top: decomp.translateY,
      scaleX: decomp.scaleX,
      scaleY: decomp.scaleY,
      angle: decomp.angle,
      skewX: decomp.skewX,
      skewY: decomp.skewY,
      rx: child.rx,
      ry: child.ry,
      stroke: child.stroke,
      strokeWidth: getEffectiveStrokeWidth(child),
      strokeDashArray: child.strokeDashArray ? [...child.strokeDashArray] : null,
      fill: child.fill ?? 'transparent',
      opacity: child.opacity,
      strokeUniform: true,
      selectable,
      evented,
    });
    ellipse.setCoords();
    return ellipse;
  }

  return null;
}

function eraseGroupPartially(
  canvas: Canvas,
  group: Group,
  capsule: EraserCapsule,
  selectable: boolean,
  evented: boolean
): { changed: boolean; replacements: FabricObject[] } {
  const children = group.getObjects();
  const visibleChildren = children.filter(
    (child) =>
      hasVisibleFill(child) ||
      (Boolean(child.stroke) && getEffectiveStrokeWidth(child) > 0)
  );

  // Check whether the capsule actually touches any child before ungrouping
  let anyChildTouched = false;
  for (const child of visibleChildren) {
    const strokePolys = extractStrokePolylines(child);
    if (strokePolys) {
      const cutRadius =
        capsule.radius + Math.min(getEffectiveStrokeWidth(child) * 0.35, 3);
      for (const poly of strokePolys) {
        const res = splitPolylineWithCapsule(poly, {
          ...capsule,
          radius: cutRadius,
        });
        if (res.touched) {
          anyChildTouched = true;
          break;
        }
      }
      if (anyChildTouched) {
        break;
      }
    } else if (hasVisibleFill(child)) {
      if (isCapsuleIntersectingObjectPixels(canvas, group, capsule)) {
        anyChildTouched = true;
        break;
      }
    }
  }

  if (!anyChildTouched) {
    return { changed: false, replacements: [group] };
  }

  const replacements: FabricObject[] = [];
  for (const child of visibleChildren) {
    const strokePolys = extractStrokePolylines(child);
    if (strokePolys) {
      const cutRadius =
        capsule.radius + Math.min(getEffectiveStrokeWidth(child) * 0.35, 3);
      for (const poly of strokePolys) {
        const res = splitPolylineWithCapsule(poly, {
          ...capsule,
          radius: cutRadius,
        });
        const pieces = res.touched ? res.surviving : [poly];
        for (const piece of pieces) {
          replacements.push(
            buildPolylineFabricObject(piece, child, selectable, evented)
          );
        }
      }
      continue;
    }

    const sceneChild = cloneTransformedObjectToScene(child, selectable, evented);
    if (!sceneChild) {
      continue;
    }
    replacements.push(sceneChild);
  }

  return { changed: true, replacements };
}

/**
 * Applies partial erasing to all canvas objects intersected by the eraser capsule.
 * Returns true if any object on the canvas was modified or removed.
 */
export function applyPartialEraseOnCanvas(
  canvas: Canvas,
  capsule: EraserCapsule,
  selectable: boolean,
  evented: boolean
): boolean {
  const minX = Math.min(capsule.a.x, capsule.b.x) - capsule.radius - 12;
  const maxX = Math.max(capsule.a.x, capsule.b.x) + capsule.radius + 12;
  const minY = Math.min(capsule.a.y, capsule.b.y) - capsule.radius - 12;
  const maxY = Math.max(capsule.a.y, capsule.b.y) + capsule.radius + 12;

  const objects = [...canvas.getObjects()];
  let anyChanged = false;

  for (const obj of objects) {
    const rect = obj.getBoundingRect();
    if (
      maxX < rect.left ||
      minX > rect.left + rect.width ||
      maxY < rect.top ||
      minY > rect.top + rect.height
    ) {
      continue;
    }

    const objIndex = canvas.getObjects().indexOf(obj);
    if (objIndex === -1) {
      continue;
    }

    // 1. Groups (e.g. 3D geometric solids): split touched edges independently
    if (obj instanceof Group) {
      const result = eraseGroupPartially(
        canvas,
        obj,
        capsule,
        selectable,
        evented
      );
      if (result.changed) {
        canvas.remove(obj);
        if (result.replacements.length > 0) {
          canvas.insertAt(objIndex, ...result.replacements);
          for (const rep of result.replacements) {
            if (hasVisibleFill(rep) && !rep.stroke) {
              const clipRes = applyInvertedClipPathErase(canvas, rep, capsule);
              if (clipRes === 'removed') {
                canvas.remove(rep);
              }
            }
          }
        }
        anyChanged = true;
      }
      continue;
    }

    // 2. Stroke-only shapes & paths (freehand pen, compass circle/arc, lines, unfilled polygons)
    const strokePolylines = extractStrokePolylines(obj);
    if (strokePolylines) {
      const effectiveStroke = getEffectiveStrokeWidth(obj);
      const cutRadius = capsule.radius + Math.min(effectiveStroke * 0.35, 3);
      const cutCapsule: EraserCapsule = { ...capsule, radius: cutRadius };

      let touched = false;
      const replacements: FabricObject[] = [];

      for (const poly of strokePolylines) {
        const res = splitPolylineWithCapsule(poly, cutCapsule);
        if (res.touched) {
          touched = true;
        }
        const pieces = res.touched ? res.surviving : [poly];
        for (const piece of pieces) {
          replacements.push(
            buildPolylineFabricObject(piece, obj, selectable, evented)
          );
        }
      }

      if (touched) {
        canvas.remove(obj);
        if (replacements.length > 0) {
          canvas.insertAt(objIndex, ...replacements);
        }
        anyChanged = true;
      }
      continue;
    }

    // 3. Text labels: remove when eraser touches text pixels
    if (obj instanceof IText) {
      if (isCapsuleIntersectingObjectPixels(canvas, obj, capsule)) {
        canvas.remove(obj);
        anyChanged = true;
      }
      continue;
    }

    // 4. Filled 2D shapes & images: apply inverted clipPath for partial erasing
    if (hasVisibleFill(obj) || obj instanceof FabricImage) {
      const outcome = applyInvertedClipPathErase(canvas, obj, capsule);
      if (outcome === 'removed') {
        canvas.remove(obj);
        anyChanged = true;
      } else if (outcome === 'clipped') {
        anyChanged = true;
      }
    }
  }

  return anyChanged;
}
