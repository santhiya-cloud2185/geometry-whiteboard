import type {
  DrawCircleAction,
  DrawRectangleAction,
  DrawTriangleAction,
  WhiteboardAction,
} from '@geometry-whiteboard/shared';

/**
 * Canonical canvas measurement scale matching client/src/constants/whiteboard.ts.
 * 1 cm = 40 px.
 */
export const PX_PER_CM = 40;

export type LengthUnit = 'cm' | 'mm' | 'm' | 'in' | 'inch' | 'inches' | 'px';
export type GeometryShapeType =
  | 'circle'
  | 'square'
  | 'rectangle'
  | 'triangle'
  | 'line'
  | 'polygon';

const UNIT_TO_PX: Record<LengthUnit, number> = {
  cm: PX_PER_CM,
  mm: PX_PER_CM / 10,
  m: PX_PER_CM * 100,
  in: PX_PER_CM * 2.54,
  inch: PX_PER_CM * 2.54,
  inches: PX_PER_CM * 2.54,
  px: 1,
};

export function convertToPixels(value: number, unit: LengthUnit): number {
  return Math.round(value * UNIT_TO_PX[unit] * 100) / 100;
}

const COLOR_MAP: Record<string, string> = {
  red: '#dc2626',
  blue: '#2563eb',
  green: '#16a34a',
  orange: '#ea580c',
  yellow: '#eab308',
  purple: '#9333ea',
  pink: '#ec4899',
  brown: '#92400e',
  black: '#1e293b',
  gray: '#64748b',
  grey: '#64748b',
  teal: '#0d9488',
};

export function extractColor(text: string): string | undefined {
  const lower = text.toLowerCase();
  for (const [name, hex] of Object.entries(COLOR_MAP)) {
    if (new RegExp(`\\b${name}\\b`, 'i').test(lower)) {
      return hex;
    }
  }
  return undefined;
}

export function extractFillRequest(text: string): {
  fillRequested: boolean;
  fillColor?: string;
} {
  const fillRequested = /\b(fill|filled)\b/i.test(text);
  return {
    fillRequested,
    fillColor: extractColor(text),
  };
}

export function identifyRequestedShape(text: string): GeometryShapeType | null {
  if (/\bsquare\b/i.test(text)) return 'square';
  if (/\brectangle\b/i.test(text)) return 'rectangle';
  if (/\btriangle\b/i.test(text)) return 'triangle';
  if (/\bcircle\b/i.test(text)) return 'circle';
  if (/\bline\b/i.test(text)) return 'line';
  if (/\bpolygon\b/i.test(text)) return 'polygon';
  return null;
}

export interface ParsedCircleMeasurement {
  radiusPx: number;
  radiusCm: number;
  originalValue: number;
  unit: LengthUnit;
  isDiameter: boolean;
  label: string;
}

const CIRCLE_MEASUREMENT_REGEX =
  /\b(radius|rad|r|diameter|dia|d)\s*(?:of|=|:)?\s*(-?\d+(?:\.\d+)?)\s*(cm|mm|m|inches|inch|in)\b/i;

const GENERIC_UNIT_REGEX = /\b(-?\d+(?:\.\d+)?)\s*(cm|mm|m|inches|inch|in)\b/i;

export function parseCircleMeasurement(
  text: string
): { measurement?: ParsedCircleMeasurement; error?: string } | null {
  const shape = identifyRequestedShape(text);
  if (shape && shape !== 'circle') {
    return null;
  }

  const match = CIRCLE_MEASUREMENT_REGEX.exec(text);
  let rawKind = 'radius';
  let rawNum: number;
  let rawUnit: string | undefined;

  if (match) {
    rawKind = match[1]!.toLowerCase();
    rawNum = Number(match[2]);
    rawUnit = match[3]?.toLowerCase();
  } else {
    const generic = GENERIC_UNIT_REGEX.exec(text);
    if (!generic) return null;
    rawNum = Number(generic[1]);
    rawUnit = generic[2]?.toLowerCase();
  }

  if (!Number.isFinite(rawNum) || rawNum <= 0) {
    return { error: 'Circle radius/diameter must be a positive number.' };
  }

  const unit: LengthUnit =
    rawUnit && rawUnit in UNIT_TO_PX ? (rawUnit as LengthUnit) : 'px';
  const isDiameter = rawKind === 'diameter' || rawKind === 'dia' || rawKind === 'd';
  const radiusValue = isDiameter ? rawNum / 2 : rawNum;
  const radiusPx = convertToPixels(radiusValue, unit);
  const radiusCm = Math.round((radiusPx / PX_PER_CM) * 100) / 100;

  return {
    measurement: {
      radiusPx,
      radiusCm,
      originalValue: rawNum,
      unit,
      isDiameter,
      label: isDiameter ? `d = ${rawNum} ${unit} (r = ${radiusCm} cm)` : `r = ${rawNum} ${unit}`,
    },
  };
}

export function buildDeterministicCircleAction(
  measurement: ParsedCircleMeasurement,
  color = '#2563eb',
  center: { x: number; y: number } = { x: 350, y: 280 }
): DrawCircleAction {
  return {
    type: 'draw_circle',
    params: {
      x: center.x,
      y: center.y,
      radius: measurement.radiusPx,
      label: measurement.label,
      color,
    },
  };
}

export interface ParsedSquareMeasurement {
  sidePx: number;
  sideCm: number;
  originalValue: number;
  unit: LengthUnit;
  label: string;
}

const SQUARE_SIDE_REGEX =
  /\b(?:side|length|width|of)?\s*(-?\d+(?:\.\d+)?)\s*(cm|mm|m|inches|inch|in)\b/i;

export function parseSquareMeasurement(
  text: string
): { measurement?: ParsedSquareMeasurement; error?: string } | null {
  const match = SQUARE_SIDE_REGEX.exec(text);
  if (!match) return null;

  const rawNum = Number(match[1]);
  const rawUnit = match[2]?.toLowerCase();
  if (!Number.isFinite(rawNum) || rawNum <= 0) {
    return { error: 'Square side length must be a positive number.' };
  }

  const unit: LengthUnit =
    rawUnit && rawUnit in UNIT_TO_PX ? (rawUnit as LengthUnit) : 'cm';
  const sidePx = convertToPixels(rawNum, unit);
  const sideCm = Math.round((sidePx / PX_PER_CM) * 100) / 100;

  return {
    measurement: {
      sidePx,
      sideCm,
      originalValue: rawNum,
      unit,
      label: `side = ${rawNum} ${unit}`,
    },
  };
}

export function buildDeterministicSquareAction(
  measurement: ParsedSquareMeasurement,
  color = '#2563eb',
  origin: { x: number; y: number } = { x: 260, y: 180 }
): DrawRectangleAction {
  return {
    type: 'draw_rectangle',
    params: {
      x: origin.x,
      y: origin.y,
      width: measurement.sidePx,
      height: measurement.sidePx,
      label: measurement.label,
      color,
    },
  };
}

export interface ParsedRectangleMeasurement {
  widthPx: number;
  heightPx: number;
  widthCm: number;
  heightCm: number;
  label: string;
}

const WIDTH_REGEX = /\bwidth\s*(?:of|=|:)?\s*(-?\d+(?:\.\d+)?)\s*(cm|mm|m|inches|inch|in)\b/i;
const HEIGHT_REGEX =
  /\b(?:height|length)\s*(?:of|=|:)?\s*(-?\d+(?:\.\d+)?)\s*(cm|mm|m|inches|inch|in)\b/i;

export function parseRectangleMeasurement(
  text: string
): { measurement?: ParsedRectangleMeasurement; error?: string } | null {
  const wMatch = WIDTH_REGEX.exec(text);
  const hMatch = HEIGHT_REGEX.exec(text);
  if (!wMatch || !hMatch) return null;

  const wVal = Number(wMatch[1]);
  const wUnit = wMatch[2]!.toLowerCase() as LengthUnit;
  const hVal = Number(hMatch[1]);
  const hUnit = hMatch[2]!.toLowerCase() as LengthUnit;

  if (!Number.isFinite(wVal) || wVal <= 0 || !Number.isFinite(hVal) || hVal <= 0) {
    return { error: 'Rectangle width and height must be positive numbers.' };
  }

  const widthPx = convertToPixels(wVal, wUnit);
  const heightPx = convertToPixels(hVal, hUnit);

  return {
    measurement: {
      widthPx,
      heightPx,
      widthCm: Math.round((widthPx / PX_PER_CM) * 100) / 100,
      heightCm: Math.round((heightPx / PX_PER_CM) * 100) / 100,
      label: `${wVal} ${wUnit} × ${hVal} ${hUnit}`,
    },
  };
}

export function buildDeterministicRectangleAction(
  measurement: ParsedRectangleMeasurement,
  color = '#2563eb',
  origin: { x: number; y: number } = { x: 240, y: 190 }
): DrawRectangleAction {
  return {
    type: 'draw_rectangle',
    params: {
      x: origin.x,
      y: origin.y,
      width: measurement.widthPx,
      height: measurement.heightPx,
      label: measurement.label,
      color,
    },
  };
}

export function buildDeterministicTriangleAction(color = '#2563eb'): DrawTriangleAction {
  return {
    type: 'draw_triangle',
    params: {
      points: [
        { x: 350, y: 160 },
        { x: 250, y: 340 },
        { x: 450, y: 340 },
      ],
      color,
    },
  };
}

export function validateShapeMatchesAction(
  requestedShape: GeometryShapeType,
  action: WhiteboardAction
): { valid: boolean; error?: string } {
  switch (requestedShape) {
    case 'circle':
      return action.type === 'draw_circle'
        ? { valid: true }
        : { valid: false, error: `Requested circle, but got ${action.type}.` };
    case 'square':
      if (action.type !== 'draw_rectangle') {
        return { valid: false, error: `Requested square, but got ${action.type}.` };
      }
      if (action.params.width !== action.params.height) {
        return { valid: false, error: 'Square must have equal width and height.' };
      }
      return { valid: true };
    case 'rectangle':
      return action.type === 'draw_rectangle'
        ? { valid: true }
        : { valid: false, error: `Requested rectangle, but got ${action.type}.` };
    case 'triangle':
      return action.type === 'draw_triangle'
        ? { valid: true }
        : { valid: false, error: `Requested triangle, but got ${action.type}.` };
    case 'line':
      return action.type === 'draw_line'
        ? { valid: true }
        : { valid: false, error: `Requested line, but got ${action.type}.` };
    case 'polygon':
      return action.type === 'draw_polygon'
        ? { valid: true }
        : { valid: false, error: `Requested polygon, but got ${action.type}.` };
  }
}
