import type React from 'react';

export interface Point2D {
  x: number;
  y: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function normalizeAngleDeg(deg: number): number {
  const mod = deg % 360;
  return mod < 0 ? mod + 360 : mod;
}

export function cmToPx(cm: number, pxPerCm: number): number {
  return Math.round(cm * pxPerCm);
}

export function pxToCm(px: number, pxPerCm: number): number {
  return px / pxPerCm;
}

export function formatMeasurement(value: number, maxDecimals = 2): string {
  return value.toFixed(maxDecimals).replace(/\.?0+$/, '');
}

export function parseBoundedNumber(
  raw: string,
  min: number,
  max: number
): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return null;
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return null;
  }
  return parsed;
}

export function projectPointOntoSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): Point2D {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return { x: x1, y: y1 };
  }
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  return {
    x: x1 + t * dx,
    y: y1 + t * dy,
  };
}

export function getCanvasLocalPoint(
  container: HTMLElement,
  clientX: number,
  clientY: number
): Point2D {
  const rect = container.getBoundingClientRect();
  return {
    x: clientX - rect.left,
    y: clientY - rect.top,
  };
}

export function startPointerDrag(
  downEvent: React.PointerEvent<Element>,
  handlers: {
    onMove: (moveEvent: PointerEvent) => void;
    onEnd?: (endEvent: PointerEvent) => void;
  }
): void {
  downEvent.stopPropagation();
  if (downEvent.button !== 0 && downEvent.pointerType === 'mouse') {
    return;
  }

  const pointerId = downEvent.pointerId;
  const target = downEvent.currentTarget;
  if ('setPointerCapture' in target) {
    try {
      target.setPointerCapture(pointerId);
    } catch {
      // Ignore pointer capture errors on synthetic events.
    }
  }

  const handleMove = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) {
      return;
    }
    event.preventDefault();
    handlers.onMove(event);
  };

  const cleanup = () => {
    window.removeEventListener('pointermove', handleMove);
    window.removeEventListener('pointerup', handleUp);
    window.removeEventListener('pointercancel', handleUp);
  };

  const handleUp = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) {
      return;
    }
    cleanup();
    handlers.onEnd?.(event);
  };

  window.addEventListener('pointermove', handleMove);
  window.addEventListener('pointerup', handleUp);
  window.addEventListener('pointercancel', handleUp);
}
