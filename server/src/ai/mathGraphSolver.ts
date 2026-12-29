import type {
  GraphAxisConfig,
  GraphBarDatum,
  GraphInequalityConfig,
  GraphPieSlice,
  GraphPoint,
  GraphSeries,
  GraphSpec,
  GraphType,
} from '@geometry-whiteboard/shared';

export type MathGraphSolveResult =
  | { status: 'none' }
  | { status: 'clarify'; message: string }
  | { status: 'solved'; graph: GraphSpec; explanation: string };

interface ParsedLinear {
  kind: 'linear';
  /** Equation represented in standard form: a*x + b*y = c */
  a: number;
  b: number;
  c: number;
  display: string;
}

interface ParsedQuadratic {
  kind: 'quadratic';
  /** Equation represented as: y = a*x^2 + b*x + c */
  a: number;
  b: number;
  c: number;
  display: string;
}

type ParsedEquation = ParsedLinear | ParsedQuadratic;

const SERIES_COLORS = [
  '#2563eb', // blue
  '#dc2626', // red
  '#059669', // emerald
  '#7c3aed', // violet
  '#d97706', // amber
];

const GRAPH_REQUEST_PATTERN =
  /\b(graph|bar\s+(graph|chart)|pie\s+chart|line\s+graph|distance[- ]time|speed[- ]time|plot|sketch\s+(the\s+)?graph|draw\s+(the\s+)?(graph|line)|coordinate\s+plane|table\s+of\s+values)\b/i;

const BAR_GRAPH_PATTERN = /\b(bar\s+(graph|chart)|column\s+(graph|chart))\b/i;
const PIE_CHART_PATTERN = /\b(pie\s+chart|circle\s+graph)\b/i;
const LINE_GRAPH_PATTERN = /\b(line\s+graph|distance[- ]time|speed[- ]time)\b/i;
const DISTANCE_TIME_PATTERN = /\bdistance[- ]time\b/i;
const SPEED_TIME_PATTERN = /\bspeed[- ]time\b/i;
const LINE_THROUGH_POINTS_PATTERN =
  /\b(line|straight\s+line)\b.*\b(through|passing\s+through|joining|connecting|between)\b/i;
const INEQUALITY_PATTERN = /^\s*(?:please\s+)?(?:(?:plot|graph|draw|sketch)\s+(?:the\s+)?(?:inequality\s+)?)?y\s*(<=|>=|≤|≥|<|>)\s*(.+?)\s*[.?!]*$/i;

const ORDINARY_NON_GRAPH_PATTERN =
  /^\s*(what\s+is|define|explain|prove|calculate|find\s+the\s+(area|perimeter|circumference|volume|angle|sum|product|value)|how\s+(to|do\s+i|can\s+i))\b/i;

const INTERSECTION_REQUEST_PATTERN =
  /\b(intersection|simultaneous|system\s+of\s+equations?|find\s+their\s+solution|solve\s+graphically)\b/i;

const TABLE_XY_LINE_PATTERN =
  /x\s*[:=]\s*([-\d.,\s]+?)\s*(?:;|\n|\band\b)\s*y\s*[:=]\s*([-\d.,\s]+)/i;

const COORD_PAIR_PATTERN =
  /\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)/g;

const EQUATION_LIKE_PATTERN =
  /(?:[xy]\s*[=]|[=]\s*[^=]*[xy]|[+-]?\s*\d*(?:\.\d+)?\s*x\s*[+-]\s*\d*(?:\.\d+)?\s*y\s*=|y\s*=\s*-?\d+(?:\.\d+)?)/i;

function normalizeMathText(raw: string): string {
  return raw
    .replace(/²/g, '^2')
    .replace(/−|–|—/g, '-')
    .replace(/×/g, '*')
    .replace(/\s+/g, ' ')
    .trim();
}

function roundClean(value: number, decimals = 4): number {
  if (Object.is(value, -0)) return 0;
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function formatNumber(n: number): string {
  const clean = roundClean(n, 2);
  return Number.isInteger(clean) ? String(clean) : String(clean);
}

function computeGraphId(key: string): string {
  let hash = 5381;
  for (let i = 0; i < key.length; i++) {
    hash = ((hash << 5) + hash + key.charCodeAt(i)) | 0;
  }
  return `graph-${(hash >>> 0).toString(36)}`;
}

/**
 * Parse a simple coefficient string (e.g. "", "+", "-", "2", "-0.5", "1/2").
 */
function parseCoefficient(raw: string): number | null {
  const s = raw.replace(/\s+/g, '').replace(/[()]/g, '');
  if (s === '' || s === '+') return 1;
  if (s === '-') return -1;
  const fracMatch = /^([+-]?\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/.exec(s);
  if (fracMatch) {
    const num = Number(fracMatch[1]);
    const den = Number(fracMatch[2]);
    if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return null;
    return num / den;
  }
  const value = Number(s);
  return Number.isFinite(value) ? value : null;
}

/**
 * Extract polynomial terms for x^2, x, y, and constant from one side of an equation.
 * Returns null if any unsupported syntax or variable appears.
 */
function parseLinearOrQuadraticSide(
  side: string
): { x2: number; x: number; y: number; c: number } | null {
  const cleaned = side
    .replace(/\s+/g, '')
    .replace(/^\+/, '')
    .replace(/(\d|\))\*([xy])/gi, '$1$2');
  if (!cleaned) return null;

  // Reject unsupported functions or higher exponents
  if (/\^([3-9]|\d{2,})|x\^[^2]|y\^|sin|cos|tan|log|ln|sqrt|abs|\*/i.test(cleaned)) {
    return null;
  }

  // Split into signed terms while preserving fractions in parentheses like (1/2)x
  const terms: string[] = [];
  let current = '';
  let parenDepth = 0;
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i]!;
    if (ch === '(') parenDepth++;
    if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
    if ((ch === '+' || ch === '-') && i > 0 && parenDepth === 0) {
      terms.push(current);
      current = ch;
    } else {
      current += ch;
    }
  }
  if (current) terms.push(current);

  let x2 = 0;
  let x = 0;
  let y = 0;
  let c = 0;

  for (const term of terms) {
    if (!term) continue;
    if (/^[+-]?(?:\d+(?:\.\d+)?|\(\s*[+-]?\d+(?:\.\d+)?\/\d+(?:\.\d+)?\s*\)|[+-]?\d+(?:\.\d+)?\/\d+(?:\.\d+)?)?x\^2$/i.test(term)) {
      const coeffStr = term.replace(/x\^2$/i, '');
      const coeff = parseCoefficient(coeffStr);
      if (coeff === null) return null;
      x2 += coeff;
    } else if (/^[+-]?(?:\d+(?:\.\d+)?|\(\s*[+-]?\d+(?:\.\d+)?\/\d+(?:\.\d+)?\s*\)|[+-]?\d+(?:\.\d+)?\/\d+(?:\.\d+)?)?x$/i.test(term)) {
      const coeffStr = term.replace(/x$/i, '');
      const coeff = parseCoefficient(coeffStr);
      if (coeff === null) return null;
      x += coeff;
    } else if (/^[+-]?(?:\d+(?:\.\d+)?|\(\s*[+-]?\d+(?:\.\d+)?\/\d+(?:\.\d+)?\s*\)|[+-]?\d+(?:\.\d+)?\/\d+(?:\.\d+)?)?y$/i.test(term)) {
      const coeffStr = term.replace(/y$/i, '');
      const coeff = parseCoefficient(coeffStr);
      if (coeff === null) return null;
      y += coeff;
    } else {
      const num = parseCoefficient(term);
      if (num === null) return null;
      c += num;
    }
  }

  return { x2, x, y, c };
}

function formatLinearDisplay(a: number, b: number, c: number): string {
  // If b != 0 and equation is standard slope-intercept friendly, show y = mx + k
  if (Math.abs(b) > 1e-9) {
    const m = roundClean(-a / b);
    const k = roundClean(c / b);
    if (m === 0) return `y = ${formatNumber(k)}`;
    const xPart =
      m === 1 ? 'x' : m === -1 ? '-x' : `${formatNumber(m)}x`;
    if (k === 0) return `y = ${xPart}`;
    return `y = ${xPart} ${k > 0 ? '+' : '-'} ${formatNumber(Math.abs(k))}`;
  }
  const xVal = roundClean(c / a);
  return `x = ${formatNumber(xVal)}`;
}

function formatQuadraticDisplay(a: number, b: number, c: number): string {
  const parts: string[] = [];
  const ac = roundClean(a);
  const bc = roundClean(b);
  const cc = roundClean(c);
  parts.push(ac === 1 ? 'x²' : ac === -1 ? '-x²' : `${formatNumber(ac)}x²`);
  if (bc !== 0) {
    const sign = bc > 0 ? '+' : '-';
    const absB = Math.abs(bc);
    parts.push(`${sign} ${absB === 1 ? 'x' : `${formatNumber(absB)}x`}`);
  }
  if (cc !== 0) {
    parts.push(`${cc > 0 ? '+' : '-'} ${formatNumber(Math.abs(cc))}`);
  }
  return `y = ${parts.join(' ')}`;
}

export function parseEquation(raw: string): ParsedEquation | null {
  const normalized = normalizeMathText(raw)
    .replace(/^(?:plot|graph|draw|sketch)\s+(?:the\s+)?(?:graph\s+(?:of|for)\s+|equation\s+|line\s+|curve\s+)?/i, '')
    .replace(/[.?!]+$/, '')
    .trim();

  const eqParts = normalized.split('=');
  if (eqParts.length !== 2) return null;

  const lhs = parseLinearOrQuadraticSide(eqParts[0]!);
  const rhs = parseLinearOrQuadraticSide(eqParts[1]!);
  if (!lhs || !rhs) return null;

  // Move everything to: x2*x^2 + x*x + y*y + c = 0
  const x2 = lhs.x2 - rhs.x2;
  const x = lhs.x - rhs.x;
  const y = lhs.y - rhs.y;
  const c = lhs.c - rhs.c;

  // Require at least one variable x or y
  if (Math.abs(x2) < 1e-9 && Math.abs(x) < 1e-9 && Math.abs(y) < 1e-9) {
    return null;
  }

  // Quadratic: requires nonzero x2 and nonzero y
  if (Math.abs(x2) > 1e-9) {
    if (Math.abs(y) < 1e-9) return null;
    const qa = -x2 / y;
    const qb = -x / y;
    const qc = -c / y;
    if (!Number.isFinite(qa) || !Number.isFinite(qb) || !Number.isFinite(qc)) {
      return null;
    }
    return {
      kind: 'quadratic',
      a: qa,
      b: qb,
      c: qc,
      display: formatQuadraticDisplay(qa, qb, qc),
    };
  }

  // Linear: a*x + b*y = rhsConst
  const rhsConst = -c;
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(rhsConst)) {
    return null;
  }
  return {
    kind: 'linear',
    a: x,
    b: y,
    c: rhsConst,
    display: formatLinearDisplay(x, y, rhsConst),
  };
}

function parseExplicitPoints(text: string): { points: GraphPoint[]; hasInvalid: boolean } {
  const normalized = normalizeMathText(text);
  // Detect malformed coordinate tuples like (1, abc)
  const hasMalformedTuple = /\(\s*[^()]*,\s*[^()]*[a-zA-Z][^()]*\)/.test(normalized);
  const points: GraphPoint[] = [];
  let match: RegExpExecArray | null;
  COORD_PAIR_PATTERN.lastIndex = 0;
  while ((match = COORD_PAIR_PATTERN.exec(normalized)) !== null) {
    const x = Number(match[1]);
    const y = Number(match[2]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      return { points: [], hasInvalid: true };
    }
    points.push({
      x: roundClean(x),
      y: roundClean(y),
      label: `(${formatNumber(x)}, ${formatNumber(y)})`,
    });
  }
  return { points, hasInvalid: hasMalformedTuple };
}

function parseTableOfValues(
  text: string
): { points: GraphPoint[]; error?: string } | null {
  const normalized = text.replace(/−|–|—/g, '-').trim();

  // Pattern 1: x: -2, -1, 0, 1, 2; y: -3, -1, 1, 3, 5
  const xyMatch = TABLE_XY_LINE_PATTERN.exec(normalized);
  if (xyMatch) {
    const xs = xyMatch[1]!
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    const ys = xyMatch[2]!
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    if (xs.length === 0 || ys.length === 0 || xs.some((n) => !Number.isFinite(n)) || ys.some((n) => !Number.isFinite(n))) {
      return { points: [], error: 'The table contains invalid numeric values. Please provide numeric x and y values.' };
    }
    if (xs.length !== ys.length) {
      return {
        points: [],
        error: `The table has ${xs.length} x-values and ${ys.length} y-values. Please provide an equal number of x and y values.`,
      };
    }
    const points = xs.map((x, i) => ({
      x: roundClean(x),
      y: roundClean(ys[i]!),
      label: `(${formatNumber(x)}, ${formatNumber(ys[i]!)})`,
    }));
    return { points };
  }

  // Pattern 2: pipe-separated table rows:
  // x | y
  // -2 | -3
  const lines = normalized
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.includes('|'));
  if (lines.length >= 2) {
    const dataPoints: GraphPoint[] = [];
    for (const line of lines) {
      const cols = line
        .split('|')
        .map((c) => c.trim())
        .filter(Boolean);
      if (cols.length !== 2) continue;
      if (/^x$/i.test(cols[0]!) && /^y$/i.test(cols[1]!)) continue;
      if (/^-+$/.test(cols[0]!) && /^-+$/.test(cols[1]!)) continue;
      const x = Number(cols[0]);
      const y = Number(cols[1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        return { points: [], error: 'Could not read all numbers from the table. Please use numeric values for x and y.' };
      }
      dataPoints.push({
        x: roundClean(x),
        y: roundClean(y),
        label: `(${formatNumber(x)}, ${formatNumber(y)})`,
      });
    }
    if (dataPoints.length >= 2) {
      return { points: dataPoints };
    }
  }

  return null;
}

function splitEquationCandidates(raw: string): string[] {
  const cleaned = normalizeMathText(raw)
    .replace(/^(?:please\s+)?(?:find\s+the\s+intersection\s+(?:of|between)\s+|solve\s+(?:the\s+system\s+(?:of\s+equations?\s+)?|simultaneously\s+|graphically\s+)?)/i, '')
    .replace(/^(?:please\s+)?(?:plot|graph|draw|sketch)\s+(?:the\s+)?(?:graphs?\s+(?:of|for)\s+|equations?\s+|lines?\s+|curves?\s+)?/i, '')
    .replace(/\s+on\s+the\s+(?:same\s+)?(?:graph|coordinate\s+plane|axes|grid)\.?$/i, '')
    .replace(/[.?!]+$/, '')
    .trim();

  return cleaned
    .split(/\s+(?:and|&)\s+|;|\n|,\s*(?=[xy\d+-][^,=]*=)/i)
    .map((part) => part.trim())
    .filter(Boolean);
}

function computeNiceStep(range: number): number {
  const targetTicks = 8;
  const raw = Math.max(range, 1) / targetTicks;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const scaled = raw / pow;
  if (scaled <= 1) return pow;
  if (scaled <= 2) return 2 * pow;
  if (scaled <= 5) return 5 * pow;
  return 10 * pow;
}

function buildAxisConfig(
  label: string,
  values: number[],
  fallbackMin = -5,
  fallbackMax = 5
): GraphAxisConfig {
  const finite = values.filter(Number.isFinite);
  if (finite.length === 0) {
    return { label, min: fallbackMin, max: fallbackMax, step: 1 };
  }
  const rawMin = Math.min(...finite, -1);
  const rawMax = Math.max(...finite, 1);
  const span = Math.max(rawMax - rawMin, 4);
  const pad = Math.max(1, Math.ceil(span * 0.12));
  let min = Math.floor(rawMin - pad);
  let max = Math.ceil(rawMax + pad);
  if (max - min < 6) {
    const center = Math.round((min + max) / 2);
    min = center - 3;
    max = center + 3;
  }
  // Keep bounds symmetric/clean when close to origin
  if (min > -2 && max <= 8) min = Math.min(min, -2);
  if (max < 2 && min >= -8) max = Math.max(max, 2);
  const step = computeNiceStep(max - min);
  // Snap min/max to multiples of step
  min = Math.floor(min / step) * step;
  max = Math.ceil(max / step) * step;
  return { label, min, max, step };
}

function evaluateEquationSeries(
  eq: ParsedEquation,
  index: number,
  color: string,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number
): { series: GraphSeries; samplePoints: GraphPoint[] } {
  const samplePoints: GraphPoint[] = [];

  if (eq.kind === 'linear') {
    if (Math.abs(eq.b) > 1e-9) {
      const m = -eq.a / eq.b;
      const k = eq.c / eq.b;
      const xCandidates = [-2, -1, 0, 1, 2].filter((xv) => xv >= xMin && xv <= xMax);
      for (const xv of xCandidates) {
        const yv = roundClean(m * xv + k);
        samplePoints.push({
          x: xv,
          y: yv,
          label: `(${formatNumber(xv)}, ${formatNumber(yv)})`,
        });
      }
      const p1 = { x: xMin, y: roundClean(m * xMin + k) };
      const p2 = { x: xMax, y: roundClean(m * xMax + k) };
      return {
        series: {
          id: `s-${index}`,
          label: eq.display,
          kind: 'line',
          equation: eq.display,
          color,
          points: samplePoints,
          curvePoints: [p1, p2],
        },
        samplePoints,
      };
    } else {
      // Vertical line x = c/a
      const xv = roundClean(eq.c / eq.a);
      const ySamples = [-2, 0, 2].filter((yv) => yv >= yMin && yv <= yMax);
      for (const yv of ySamples) {
        samplePoints.push({
          x: xv,
          y: yv,
          label: `(${formatNumber(xv)}, ${formatNumber(yv)})`,
        });
      }
      return {
        series: {
          id: `s-${index}`,
          label: eq.display,
          kind: 'line',
          equation: eq.display,
          color,
          points: samplePoints,
          curvePoints: [
            { x: xv, y: yMin },
            { x: xv, y: yMax },
          ],
        },
        samplePoints,
      };
    }
  }

  // Quadratic curve
  const vertexX = roundClean(-eq.b / (2 * eq.a));
  const startSample = Math.round(vertexX) - 2;
  for (let i = 0; i < 5; i++) {
    const xv = startSample + i;
    const yv = roundClean(eq.a * xv * xv + eq.b * xv + eq.c);
    samplePoints.push({
      x: xv,
      y: yv,
      label: `(${formatNumber(xv)}, ${formatNumber(yv)})`,
    });
  }

  const curvePoints: GraphPoint[] = [];
  const steps = 60;
  const dx = (xMax - xMin) / steps;
  for (let i = 0; i <= steps; i++) {
    const xv = xMin + i * dx;
    const yv = eq.a * xv * xv + eq.b * xv + eq.c;
    if (Number.isFinite(yv) && yv >= yMin - (yMax - yMin) * 0.25 && yv <= yMax + (yMax - yMin) * 0.25) {
      curvePoints.push({ x: roundClean(xv, 3), y: roundClean(yv, 3) });
    }
  }

  return {
    series: {
      id: `s-${index}`,
      label: eq.display,
      kind: 'curve',
      equation: eq.display,
      color,
      points: samplePoints,
      curvePoints,
    },
    samplePoints,
  };
}

function formatMarkdownTable(points: GraphPoint[]): string {
  if (points.length === 0) return '';
  const rows = points.map((p) => `| ${formatNumber(p.x)} | ${formatNumber(p.y)} |`);
  return ['| x | y |', '|---|---|', ...rows].join('\n');
}

function computeLinearIntersections(equations: ParsedEquation[]): GraphPoint[] {
  const intersections: GraphPoint[] = [];
  for (let i = 0; i < equations.length; i++) {
    for (let j = i + 1; j < equations.length; j++) {
      const e1 = equations[i]!;
      const e2 = equations[j]!;
      if (e1.kind !== 'linear' || e2.kind !== 'linear') continue;
      // Solve: a1*x + b1*y = c1, a2*x + b2*y = c2
      const det = e1.a * e2.b - e2.a * e1.b;
      if (Math.abs(det) < 1e-9) continue; // parallel or coincident
      const x = roundClean((e1.c * e2.b - e2.c * e1.b) / det);
      const y = roundClean((e1.a * e2.c - e2.a * e1.c) / det);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      const alreadyAdded = intersections.some(
        (p) => Math.abs(p.x - x) < 1e-6 && Math.abs(p.y - y) < 1e-6
      );
      if (!alreadyAdded) {
        intersections.push({
          x,
          y,
          label: `Solution (${formatNumber(x)}, ${formatNumber(y)})`,
        });
      }
    }
  }
  return intersections;
}

function buildEquationExplanation(
  equations: ParsedEquation[],
  allPoints: GraphPoint[][],
  intersections: GraphPoint[]
): string {
  const lines: string[] = [];
  lines.push(`**Given:** ${equations.map((e) => `\`${e.display}\``).join(', ')}`);
  lines.push('');
  lines.push('**Calculation:**');
  equations.forEach((eq, idx) => {
    if (eq.kind === 'linear') {
      if (Math.abs(eq.b) > 1e-9) {
        const m = roundClean(-eq.a / eq.b);
        const k = roundClean(eq.c / eq.b);
        lines.push(
          `- **${eq.display}**: slope $m = ${formatNumber(m)}$, y-intercept $(0, ${formatNumber(k)})$.`
        );
      } else {
        const xv = roundClean(eq.c / eq.a);
        lines.push(`- **${eq.display}**: vertical line passing through $x = ${formatNumber(xv)}$.`);
      }
    } else {
      const vx = roundClean(-eq.b / (2 * eq.a));
      const vy = roundClean(eq.a * vx * vx + eq.b * vx + eq.c);
      const direction = eq.a > 0 ? 'upward' : 'downward';
      lines.push(
        `- **${eq.display}**: parabola opening ${direction} with vertex at $(${formatNumber(vx)}, ${formatNumber(vy)})$.`
      );
    }

    const pts = allPoints[idx] ?? [];
    if (pts.length > 0 && equations.length === 1) {
      lines.push('');
      lines.push('**Coordinate Table:**');
      lines.push(formatMarkdownTable(pts));
    }
  });

  if (equations.length > 1) {
    lines.push('');
    lines.push('**Coordinate Tables:**');
    equations.forEach((eq, idx) => {
      const pts = allPoints[idx] ?? [];
      if (pts.length > 0) {
        lines.push(`*${eq.display}:*`);
        lines.push(formatMarkdownTable(pts));
      }
    });
  }

  if (intersections.length > 0) {
    lines.push('');
    lines.push('**Algebraic Solution (Intersection):**');
    for (const pt of intersections) {
      lines.push(
        `- Solving the equations simultaneously gives the intersection point **$(${formatNumber(pt.x)}, ${formatNumber(pt.y)})$** ($x = ${formatNumber(pt.x)},\\; y = ${formatNumber(pt.y)}$).`
      );
    }
  }

  lines.push('');
  lines.push('**How the graph is formed:**');
  if (equations.length > 1) {
    lines.push(
      'Each equation is plotted using its calculated points on the same coordinate plane so you can compare them directly.'
    );
  } else if (equations[0]?.kind === 'quadratic') {
    lines.push(
      'Plot the vertex and symmetric sample points from the table, then join them with a smooth parabolic curve.'
    );
  } else {
    lines.push(
      'Plot the calculated points from the table on the coordinate grid and connect them with a straight line.'
    );
  }

  lines.push('');
  lines.push('The graph has been drawn automatically on the whiteboard.');
  return lines.join('\n');
}

function buildPointsExplanation(kind: 'points' | 'table', points: GraphPoint[]): string {
  const lines: string[] = [];
  const label = kind === 'table' ? 'Given table of values' : 'Given coordinates';
  lines.push(
    `**${label}:** ${points.map((p) => `(${formatNumber(p.x)}, ${formatNumber(p.y)})`).join(', ')}`
  );
  lines.push('');
  lines.push('**Coordinate Table:**');
  lines.push(formatMarkdownTable(points));
  lines.push('**How the graph is formed:**');
  lines.push(
    kind === 'table'
      ? 'Each (x, y) pair from the table is plotted on the grid and connected in order of x.'
      : 'Each point is located by moving horizontally to its x-coordinate and vertically to its y-coordinate.'
  );
  lines.push('');
  lines.push('The graph has been drawn automatically on the whiteboard.');
  return lines.join('\n');
}

function parseBarGraphData(
  text: string
): { bars: GraphBarDatum[]; error?: string } | null {
  if (!BAR_GRAPH_PATTERN.test(text)) return null;

  const cleaned = text
    .replace(/\b(please\s+)?(draw|create|make|plot|show|build)\s+(a\s+|an\s+|the\s+)?(bar\s+(graph|chart)|column\s+(graph|chart))\s*(with|using|for|of|from|:)?/i, '')
    .replace(/[.?!]+$/, '')
    .trim();

  // Pattern A: "categories: A, B, C; values: 5, 12, 8"
  const catValMatch =
    /categories?\s*[:=]\s*([^;\n]+?)\s*(?:;|\n|\band\b)\s*values?\s*[:=]\s*([^;\n]+)/i.exec(cleaned);
  if (catValMatch) {
    const labels = catValMatch[1]!
      .split(/\s*,\s*|\s+and\s+/i)
      .map((s) => s.trim())
      .filter(Boolean);
    const values = catValMatch[2]!
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    if (labels.length === 0 || values.length === 0 || values.some((v) => !Number.isFinite(v))) {
      return { bars: [], error: 'Please provide valid category names and numeric values for the bar graph.' };
    }
    if (labels.length !== values.length) {
      return {
        bars: [],
        error: `You provided ${labels.length} categories and ${values.length} values. Please provide an equal number of categories and values.`,
      };
    }
    return {
      bars: labels.map((label, i) => ({
        label,
        value: roundClean(values[i]!),
        color: SERIES_COLORS[i % SERIES_COLORS.length],
      })),
    };
  }

  // Pattern B: "Apples: 10, Bananas: 15, Oranges: 8" or "Apples 10, Bananas 15, Oranges 8"
  const rawItems = cleaned
    .split(/\s*(?:,|;|\n|\band\b)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const bars: GraphBarDatum[] = [];
  for (const item of rawItems) {
    const m = /^([A-Za-z][A-Za-z0-9\s/]{0,24}?)\s*[:=]?\s*(-?\d+(?:\.\d+)?)$/.exec(item);
    if (!m) continue;
    const label = m[1]!.trim();
    const value = Number(m[2]);
    if (!label || !Number.isFinite(value)) continue;
    bars.push({
      label,
      value: roundClean(value),
      color: SERIES_COLORS[bars.length % SERIES_COLORS.length],
    });
  }

  if (bars.length >= 2) {
    return { bars };
  }

  return {
    bars: [],
    error:
      'Please provide categories and values for the bar graph (for example: "Draw a bar graph: Apples 10, Bananas 15, Oranges 8").',
  };
}

function buildBarExplanation(bars: GraphBarDatum[]): string {
  const lines: string[] = [];
  lines.push('**Given bar graph data:**');
  lines.push('');
  lines.push('| Category | Value |');
  lines.push('|---|---|');
  for (const bar of bars) {
    lines.push(`| ${bar.label} | ${formatNumber(bar.value)} |`);
  }
  lines.push('**How the graph is formed:**');
  lines.push(
    'Each category is placed along the horizontal axis with a vertical bar whose height equals its value on the vertical scale.'
  );
  lines.push('');
  lines.push('The bar graph is drawn directly on the whiteboard using editable shapes and labels.');
  return lines.join('\n');
}

function parsePieChartData(
  text: string
): { slices: GraphPieSlice[]; error?: string } | null {
  if (!PIE_CHART_PATTERN.test(text)) return null;

  const cleaned = text
    .replace(/\b(please\s+)?(draw|create|make|plot|show|build)\s+(a\s+|an\s+|the\s+)?(pie\s+chart|circle\s+graph)\s*(with|using|for|of|from|:)?/i, '')
    .replace(/[.?!]+$/, '')
    .trim();

  const items: Array<{ label: string; value: number }> = [];

  const catValMatch =
    /categories?\s*[:=]\s*([^;\n]+?)\s*(?:;|\n|\band\b)\s*values?\s*[:=]\s*([^;\n]+)/i.exec(cleaned);
  if (catValMatch) {
    const labels = catValMatch[1]!
      .split(/\s*,\s*|\s+and\s+/i)
      .map((s) => s.trim())
      .filter(Boolean);
    const values = catValMatch[2]!
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    if (labels.length === 0 || values.length === 0 || values.some((v) => !Number.isFinite(v) || v < 0)) {
      return { slices: [], error: 'Pie chart values must be non-negative numbers.' };
    }
    if (labels.length !== values.length) {
      return {
        slices: [],
        error: `You provided ${labels.length} categories and ${values.length} values. Please provide an equal number of categories and values.`,
      };
    }
    labels.forEach((label, i) => items.push({ label, value: values[i]! }));
  } else {
    const rawItems = cleaned
      .split(/\s*(?:,|;|\n|\band\b)\s*/i)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const item of rawItems) {
      const m = /^([A-Za-z][A-Za-z0-9\s/]{0,24}?)\s*[:=]?\s*(-?\d+(?:\.\d+)?)$/.exec(item);
      if (!m) continue;
      const value = Number(m[2]);
      if (!Number.isFinite(value)) continue;
      if (value < 0) {
        return { slices: [], error: 'Pie chart values must be non-negative numbers.' };
      }
      items.push({ label: m[1]!.trim(), value });
    }
  }

  if (items.length < 2) {
    return {
      slices: [],
      error: 'Please provide at least two categories and values (for example: "Draw a pie chart: Apples 40, Bananas 30, Oranges 30").',
    };
  }

  const total = items.reduce((sum, it) => sum + it.value, 0);
  if (total <= 0) {
    return { slices: [], error: 'The total of pie chart values must be greater than zero.' };
  }

  return {
    slices: items.map((it, i) => ({
      label: it.label,
      value: roundClean(it.value),
      percentage: roundClean((it.value / total) * 100, 1),
      angleDeg: roundClean((it.value / total) * 360, 1),
      color: SERIES_COLORS[i % SERIES_COLORS.length],
    })),
  };
}

function buildPieExplanation(slices: GraphPieSlice[]): string {
  const lines: string[] = [];
  const total = roundClean(slices.reduce((s, x) => s + x.value, 0));
  lines.push(`**Given pie chart data** (Total = ${formatNumber(total)}):`);
  lines.push('');
  lines.push('| Category | Value | Percentage | Angle |');
  lines.push('|---|---|---|---|');
  for (const s of slices) {
    lines.push(`| ${s.label} | ${formatNumber(s.value)} | ${formatNumber(s.percentage)}% | ${formatNumber(s.angleDeg)}° |`);
  }
  lines.push('');
  lines.push('**How the chart is formed:**');
  lines.push('Each sector angle is calculated as `(value ÷ total) × 360°`.');
  lines.push('');
  lines.push('The pie chart is drawn directly on the whiteboard using editable sector shapes and labels.');
  return lines.join('\n');
}

function parseLinearInequality(
  text: string
): { inequality: GraphInequalityConfig; display: string } | null {
  const normalized = normalizeMathText(text);
  const m = INEQUALITY_PATTERN.exec(normalized);
  if (!m) return null;

  const rawOp = m[1]!;
  const op: GraphInequalityConfig['operator'] =
    rawOp === '≤' ? '<=' : rawOp === '≥' ? '>=' : (rawOp as GraphInequalityConfig['operator']);
  const rhsText = m[2]!;
  const parsed = parseEquation(`y = ${rhsText}`);
  if (!parsed || parsed.kind !== 'linear' || Math.abs(parsed.b) < 1e-9) {
    return null;
  }
  const slope = roundClean(-parsed.a / parsed.b);
  const intercept = roundClean(parsed.c / parsed.b);
  const dashed = op === '<' || op === '>';
  const rhsDisplay = parsed.display.replace(/^y\s*=\s*/, '');
  const opSymbol = op === '<=' ? '≤' : op === '>=' ? '≥' : op;
  return {
    inequality: { operator: op, slope, intercept, dashed },
    display: `y ${opSymbol} ${rhsDisplay}`,
  };
}

function buildInequalityExplanation(
  ineq: GraphInequalityConfig,
  display: string,
  samplePoints: GraphPoint[]
): string {
  const boundaryType = ineq.dashed ? 'dashed line (boundary excluded)' : 'solid line (boundary included)';
  const shadeDir = ineq.operator === '>' || ineq.operator === '>=' ? 'above' : 'below';
  const lines: string[] = [];
  lines.push(`**Given inequality:** \`${display}\``);
  lines.push('');
  lines.push('**Calculation:**');
  lines.push(`- Boundary line: slope $m = ${formatNumber(ineq.slope)}$, y-intercept $(0, ${formatNumber(ineq.intercept)})$.`);
  lines.push(`- Boundary style: **${boundaryType}**.`);
  lines.push(`- Shaded region: **${shadeDir}** the boundary line.`);
  if (samplePoints.length > 0) {
    lines.push('');
    lines.push('**Boundary Coordinate Table:**');
    lines.push(formatMarkdownTable(samplePoints));
  }
  lines.push('');
  lines.push('The inequality graph has been drawn directly on the whiteboard.');
  return lines.join('\n');
}

/**
 * Detects whether a user question requires graph plotting and, if so,
 * solves it deterministically into a structured GraphSpec + explanation.
 */
export function solveMathGraph(instruction: string): MathGraphSolveResult {
  const trimmed = instruction.trim();
  if (!trimmed) return { status: 'none' };

  const normalized = normalizeMathText(trimmed);
  const explicitlyAsksGraph =
    GRAPH_REQUEST_PATTERN.test(normalized) ||
    INTERSECTION_REQUEST_PATTERN.test(normalized);
  const looksLikeOrdinaryNonGraph =
    !explicitlyAsksGraph && ORDINARY_NON_GRAPH_PATTERN.test(normalized);

  if (looksLikeOrdinaryNonGraph) {
    return { status: 'none' };
  }

  // -1. Basic linear inequality (e.g., "Graph y > 2x + 1", "Plot y <= -x + 3")
  const ineqResult = parseLinearInequality(trimmed);
  if (ineqResult) {
    const { inequality, display } = ineqResult;
    const sampleXs = [-4, -2, 0, 2, 4];
    const sampleYs = sampleXs.map((x) => roundClean(inequality.slope * x + inequality.intercept));
    const xAxis = buildAxisConfig('x', sampleXs, -5, 5);
    const yAxis = buildAxisConfig('y', sampleYs, -5, 5);
    const tablePts = [-2, -1, 0, 1, 2]
      .filter((x) => x >= xAxis.min && x <= xAxis.max)
      .map((x) => {
        const y = roundClean(inequality.slope * x + inequality.intercept);
        return { x, y, label: `(${formatNumber(x)}, ${formatNumber(y)})` };
      });
    const id = computeGraphId(`ineq:${display}`);
    const graph: GraphSpec = {
      id,
      type: 'inequality',
      title: `Inequality: ${display}`,
      equations: [display],
      xAxis,
      yAxis,
      gridScale: 24,
      series: [
        {
          id: 's-0',
          label: display,
          kind: 'inequality',
          equation: display,
          color: SERIES_COLORS[0]!,
          points: tablePts,
          curvePoints: [
            { x: xAxis.min, y: roundClean(inequality.slope * xAxis.min + inequality.intercept) },
            { x: xAxis.max, y: roundClean(inequality.slope * xAxis.max + inequality.intercept) },
          ],
        },
      ],
      tablePoints: tablePts,
      inequality,
    };
    return {
      status: 'solved',
      graph,
      explanation: buildInequalityExplanation(inequality, display, tablePts),
    };
  }

  // -0.5. Pie chart (e.g., "Draw a pie chart: Apples 40, Bananas 30, Oranges 30")
  const pieResult = parsePieChartData(trimmed);
  if (pieResult) {
    if (pieResult.error) {
      return { status: 'clarify', message: pieResult.error };
    }
    const slices = pieResult.slices;
    const id = computeGraphId(`pie:${slices.map((s) => `${s.label}=${s.value}`).join(';')}`);
    const graph: GraphSpec = {
      id,
      type: 'pie',
      title: 'Pie Chart',
      equations: [],
      xAxis: { label: '', min: -5, max: 5, step: 1 },
      yAxis: { label: '', min: -5, max: 5, step: 1 },
      gridScale: 24,
      series: [
        {
          id: 's-0',
          label: 'Slices',
          kind: 'pie',
          color: SERIES_COLORS[0]!,
          points: slices.map((s, i) => ({
            x: i + 1,
            y: s.value,
            label: `${s.label} (${formatNumber(s.percentage)}%)`,
          })),
        },
      ],
      slices,
    };
    return {
      status: 'solved',
      graph,
      explanation: buildPieExplanation(slices),
    };
  }

  // 0. Bar graph (e.g., "Draw a bar graph: Apples 10, Bananas 15, Oranges 8")
  const barResult = parseBarGraphData(trimmed);
  if (barResult) {
    if (barResult.error) {
      return { status: 'clarify', message: barResult.error };
    }
    const bars = barResult.bars;
    const minVal = Math.min(0, ...bars.map((b) => b.value));
    const maxVal = Math.max(1, ...bars.map((b) => b.value));
    const step = computeNiceStep(maxVal - minVal);
    const yMin = Math.floor(minVal / step) * step;
    const yMax = Math.ceil(maxVal / step) * step;
    const id = computeGraphId(`bar:${bars.map((b) => `${b.label}=${b.value}`).join(';')}`);
    const graph: GraphSpec = {
      id,
      type: 'bar',
      title: 'Bar Graph',
      equations: [],
      xAxis: { label: 'Category', min: 0, max: bars.length, step: 1 },
      yAxis: { label: 'Value', min: yMin, max: yMax, step },
      gridScale: 24,
      series: [
        {
          id: 's-0',
          label: 'Values',
          kind: 'bar',
          color: SERIES_COLORS[0]!,
          points: bars.map((b, i) => ({
            x: i + 1,
            y: b.value,
            label: `${b.label}: ${formatNumber(b.value)}`,
          })),
        },
      ],
      bars,
    };
    return {
      status: 'solved',
      graph,
      explanation: buildBarExplanation(bars),
    };
  }

  // 1. Table of values (e.g., "x: -2, -1, 0, 1, 2; y: -3, -1, 1, 3, 5")
  const tableResult = parseTableOfValues(trimmed);
  if (tableResult) {
    if (tableResult.error) {
      return { status: 'clarify', message: tableResult.error };
    }
    const points = [...tableResult.points].sort((a, b) => a.x - b.x);
    const xAxis = buildAxisConfig('x', points.map((p) => p.x));
    const yAxis = buildAxisConfig('y', points.map((p) => p.y));
    const id = computeGraphId(`table:${points.map((p) => `${p.x},${p.y}`).join(';')}`);
    const graph: GraphSpec = {
      id,
      type: 'table',
      title: 'Graph from Table of Values',
      equations: [],
      xAxis,
      yAxis,
      gridScale: 24,
      series: [
        {
          id: 's-0',
          label: 'Table Values',
          kind: 'line',
          color: SERIES_COLORS[0]!,
          points,
          curvePoints: points,
        },
      ],
      tablePoints: points,
    };
    return {
      status: 'solved',
      graph,
      explanation: buildPointsExplanation('table', points),
    };
  }

  // 2. Explicit coordinate points: distinguish
  //    (a) straight line through 2 points -> derive linear equation
  //    (b) line graph / distance-time / speed-time -> connect ordered points
  //    (c) plot points only -> unconnected dots
  if (explicitlyAsksGraph || /\(\s*-?\d/.test(normalized)) {
    const { points, hasInvalid } = parseExplicitPoints(normalized);
    if (hasInvalid) {
      return {
        status: 'clarify',
        message:
          'Some coordinates are unclear or non-numeric. Please provide numeric pairs like (1, 2), (3, 4).',
      };
    }
    if (points.length >= 1 && !EQUATION_LIKE_PATTERN.test(normalized)) {
      // (a) Straight line passing through exactly 2 points
      if (points.length === 2 && LINE_THROUGH_POINTS_PATTERN.test(normalized)) {
        const p1 = points[0]!;
        const p2 = points[1]!;
        if (Math.abs(p2.x - p1.x) < 1e-9 && Math.abs(p2.y - p1.y) < 1e-9) {
          return {
            status: 'clarify',
            message: 'Please provide two distinct points to determine a unique straight line.',
          };
        }
        const eq: ParsedLinear =
          Math.abs(p2.x - p1.x) < 1e-9
            ? {
                kind: 'linear',
                a: 1,
                b: 0,
                c: p1.x,
                display: formatLinearDisplay(1, 0, p1.x),
              }
            : (() => {
                const m = (p2.y - p1.y) / (p2.x - p1.x);
                const b = p1.y - m * p1.x;
                return {
                  kind: 'linear' as const,
                  a: -m,
                  b: 1,
                  c: b,
                  display: formatLinearDisplay(-m, 1, b),
                };
              })();
        const xAxis = buildAxisConfig('x', [p1.x, p2.x, -2, 2]);
        const yAxis = buildAxisConfig('y', [p1.y, p2.y, -2, 2]);
        const built = evaluateEquationSeries(
          eq,
          0,
          SERIES_COLORS[0]!,
          xAxis.min,
          xAxis.max,
          yAxis.min,
          yAxis.max
        );
        // Ensure both explicitly requested points are included
        const combinedPts = [...points];
        for (const sp of built.samplePoints) {
          if (!combinedPts.some((p) => Math.abs(p.x - sp.x) < 1e-6 && Math.abs(p.y - sp.y) < 1e-6)) {
            combinedPts.push(sp);
          }
        }
        const id = computeGraphId(`line2pt:${eq.display}`);
        const graph: GraphSpec = {
          id,
          type: 'linear',
          title: `Line through (${formatNumber(p1.x)}, ${formatNumber(p1.y)}) & (${formatNumber(p2.x)}, ${formatNumber(p2.y)})`,
          equations: [eq.display],
          xAxis,
          yAxis,
          gridScale: 24,
          series: [{ ...built.series, points: combinedPts }],
          tablePoints: combinedPts,
        };
        return {
          status: 'solved',
          graph,
          explanation: buildEquationExplanation([eq], [combinedPts], []),
        };
      }

      // (b) Connected line graph / distance-time / speed-time
      if (LINE_GRAPH_PATTERN.test(normalized) && points.length >= 2) {
        const ordered = [...points].sort((a, b) => a.x - b.x);
        const xLabel = DISTANCE_TIME_PATTERN.test(normalized) || SPEED_TIME_PATTERN.test(normalized)
          ? 'Time (s)'
          : 'x';
        const yLabel = DISTANCE_TIME_PATTERN.test(normalized)
          ? 'Distance (m)'
          : SPEED_TIME_PATTERN.test(normalized)
            ? 'Speed (m/s)'
            : 'y';
        const title = DISTANCE_TIME_PATTERN.test(normalized)
          ? 'Distance-Time Graph'
          : SPEED_TIME_PATTERN.test(normalized)
            ? 'Speed-Time Graph'
            : 'Line Graph';
        const xAxis = buildAxisConfig(xLabel, ordered.map((p) => p.x));
        const yAxis = buildAxisConfig(yLabel, ordered.map((p) => p.y));
        const id = computeGraphId(`linegraph:${ordered.map((p) => `${p.x},${p.y}`).join(';')}`);
        const graph: GraphSpec = {
          id,
          type: 'line_graph',
          title,
          equations: [],
          xAxis,
          yAxis,
          gridScale: 24,
          series: [
            {
              id: 's-0',
              label: title,
              kind: 'line',
              color: SERIES_COLORS[0]!,
              points: ordered,
              curvePoints: ordered,
            },
          ],
          tablePoints: ordered,
        };
        return {
          status: 'solved',
          graph,
          explanation: buildPointsExplanation('table', ordered),
        };
      }

      // (c) Independent points ONLY (do NOT connect!)
      const xAxis = buildAxisConfig('x', points.map((p) => p.x));
      const yAxis = buildAxisConfig('y', points.map((p) => p.y));
      const id = computeGraphId(`points:${points.map((p) => `${p.x},${p.y}`).join(';')}`);
      const graph: GraphSpec = {
        id,
        type: 'points',
        title: 'Plotted Coordinates',
        equations: [],
        xAxis,
        yAxis,
        gridScale: 24,
        series: [
          {
            id: 's-0',
            label: 'Points',
            kind: 'points',
            color: SERIES_COLORS[0]!,
            points,
          },
        ],
        tablePoints: points,
      };
      return {
        status: 'solved',
        graph,
        explanation: buildPointsExplanation('points', points),
      };
    }
  }

  // 3. Equations (single or multiple)
  const hasEquation = EQUATION_LIKE_PATTERN.test(normalized);
  if (!hasEquation) {
    if (explicitlyAsksGraph) {
      return {
        status: 'clarify',
        message:
          'Please share the equation(s), coordinate points, or table of values you would like me to plot (for example: "Plot y = 2x + 1", "Graph y = x²", or "Plot points (1, 2), (3, 4)").',
      };
    }
    return { status: 'none' };
  }

  // Only auto-plot non-explicit equation prompts if they involve both x and y (or y = ...).
  // Plain solving prompts like "Solve 2x + 5 = 11" must NOT trigger a graph.
  if (!explicitlyAsksGraph) {
    const looksLikeSolveSingleVar =
      /^\s*solve\b/i.test(normalized) || !/\by\b/i.test(normalized);
    if (looksLikeSolveSingleVar) {
      return { status: 'none' };
    }
  }

  const candidates = splitEquationCandidates(trimmed);
  const parsedEquations: ParsedEquation[] = [];
  for (const candidate of candidates) {
    const parsed = parseEquation(candidate);
    if (parsed) {
      parsedEquations.push(parsed);
    }
  }

  if (parsedEquations.length === 0) {
    if (explicitlyAsksGraph) {
      return {
        status: 'clarify',
        message:
          'I could not parse that equation clearly enough to plot it accurately. Please write it in a form like `y = 2x + 1`, `2x + y = 6`, or `y = x²`.',
      };
    }
    return { status: 'none' };
  }

  // Determine any intersection points between pairs of linear equations
  const intersections = computeLinearIntersections(parsedEquations);

  // Determine combined axis bounds from sample points + intersection points
  const sampleXs: number[] = intersections.map((p) => p.x);
  const sampleYs: number[] = intersections.map((p) => p.y);
  for (const eq of parsedEquations) {
    if (eq.kind === 'linear') {
      if (Math.abs(eq.b) > 1e-9) {
        const m = -eq.a / eq.b;
        const k = eq.c / eq.b;
        for (const xv of [-3, -2, -1, 0, 1, 2, 3]) {
          sampleXs.push(xv);
          sampleYs.push(roundClean(m * xv + k));
        }
      } else {
        const xv = roundClean(eq.c / eq.a);
        sampleXs.push(xv - 2, xv, xv + 2);
        sampleYs.push(-3, 0, 3);
      }
    } else {
      const vx = -eq.b / (2 * eq.a);
      for (let i = -3; i <= 3; i++) {
        const xv = Math.round(vx) + i;
        sampleXs.push(xv);
        sampleYs.push(roundClean(eq.a * xv * xv + eq.b * xv + eq.c));
      }
    }
  }

  if (sampleXs.some((n) => !Number.isFinite(n)) || sampleYs.some((n) => !Number.isFinite(n))) {
    return {
      status: 'clarify',
      message: 'Calculated coordinates contain invalid values. Please double-check the equation.',
    };
  }

  const xAxis = buildAxisConfig('x', sampleXs, -5, 5);
  const yAxis = buildAxisConfig('y', sampleYs, -5, 5);

  const series: GraphSeries[] = [];
  const allSamplePoints: GraphPoint[][] = [];
  parsedEquations.forEach((eq, idx) => {
    const color = SERIES_COLORS[idx % SERIES_COLORS.length]!;
    const built = evaluateEquationSeries(eq, idx, color, xAxis.min, xAxis.max, yAxis.min, yAxis.max);
    series.push(built.series);
    allSamplePoints.push(built.samplePoints);
  });

  const graphType: GraphType =
    parsedEquations.length > 1
      ? 'multi_equation'
      : parsedEquations[0]!.kind === 'quadratic'
        ? 'quadratic'
        : 'linear';

  const equationLabels = parsedEquations.map((e) => e.display);
  const id = computeGraphId(`${graphType}:${equationLabels.join('|')}`);

  const graph: GraphSpec = {
    id,
    type: graphType,
    title:
      equationLabels.length === 1
        ? `Graph of ${equationLabels[0]}`
        : `Graph of ${equationLabels.join(' & ')}`,
    equations: equationLabels,
    xAxis,
    yAxis,
    gridScale: 24,
    series,
    tablePoints: parsedEquations.length === 1 ? allSamplePoints[0] : undefined,
    ...(intersections.length > 0 ? { intersections } : {}),
  };

  return {
    status: 'solved',
    graph,
    explanation: buildEquationExplanation(parsedEquations, allSamplePoints, intersections),
  };
}
