'use client';

import { useState } from 'react';
import { PX_PER_CM } from '@/constants/whiteboard';
import { CloseIcon } from '@/components/whiteboard/WhiteboardIcons';
import {
  clamp,
  degToRad,
  getCanvasLocalPoint,
  normalizeAngleDeg,
  projectPointOntoSegment,
  radToDeg,
  startPointerDrag,
  type Point2D,
} from '@/components/whiteboard/instruments/instrumentMath';
import type {
  SetSquareVariant,
  ToolStyleSettings,
  WhiteboardEngineAdapter,
} from '@/types/whiteboard';

interface SetSquareInstrumentProps {
  engine: WhiteboardEngineAdapter;
  containerRef: React.RefObject<HTMLDivElement | null>;
  canvasWidth: number;
  canvasHeight: number;
  styleSettings: ToolStyleSettings;
  onExit: () => void;
}

const OVERLAY_ID = 'set-square-live-line';

export function SetSquareInstrument({
  engine,
  containerRef,
  canvasWidth,
  canvasHeight,
  styleSettings,
  onExit,
}: SetSquareInstrumentProps) {
  const [variant, setVariant] = useState<SetSquareVariant>('45');
  // Position represents the 90-degree corner (bottom-left of unrotated triangle)
  const [corner, setCorner] = useState(() => ({
    x: Math.max(120, Math.round((canvasWidth || 800) * 0.34)),
    y: Math.max(280, Math.round((canvasHeight || 600) * 0.68)),
  }));
  const [angleDeg, setAngleDeg] = useState(0);
  const [measuredCm, setMeasuredCm] = useState<string | null>(null);

  // Dimensions: 45-45-90 is 240x240 (6cm x 6cm); 30-60-90 is 280x162 (7cm x ~4.04cm)
  const widthPx = variant === '45' ? 240 : 280;
  const heightPx = variant === '45' ? 240 : Math.round(280 / Math.sqrt(3));

  const toWorldPoint = (localX: number, localYFromCorner: number): Point2D => {
    const rad = degToRad(angleDeg);
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return {
      x: corner.x + localX * cos - localYFromCorner * sin,
      y: corner.y + localX * sin + localYFromCorner * cos,
    };
  };

  // Three vertices in world coordinates:
  // A = 90° corner (0, 0), B = right vertex (widthPx, 0), C = top vertex (0, -heightPx)
  const vertexA = toWorldPoint(0, 0);
  const vertexB = toWorldPoint(widthPx, 0);
  const vertexC = toWorldPoint(0, -heightPx);

  const handleMove = (e: React.PointerEvent<Element>) => {
    const container = containerRef.current;
    if (!container) {
      return;
    }
    const startPt = getCanvasLocalPoint(container, e.clientX, e.clientY);
    const startCorner = { ...corner };

    startPointerDrag(e, {
      onMove: (moveEvt) => {
        const pt = getCanvasLocalPoint(
          container,
          moveEvt.clientX,
          moveEvt.clientY
        );
        setCorner({
          x: clamp(startCorner.x + (pt.x - startPt.x), 40, Math.max(200, canvasWidth - 40)),
          y: clamp(startCorner.y + (pt.y - startPt.y), 80, Math.max(200, canvasHeight - 40)),
        });
      },
    });
  };

  const handleRotate = (e: React.PointerEvent<Element>) => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    startPointerDrag(e, {
      onMove: (moveEvt) => {
        const pt = getCanvasLocalPoint(
          container,
          moveEvt.clientX,
          moveEvt.clientY
        );
        let nextDeg = radToDeg(
          Math.atan2(pt.y - corner.y, pt.x - corner.x)
        );
        if (moveEvt.shiftKey) {
          nextDeg = Math.round(nextDeg / 15) * 15;
        }
        setAngleDeg(Math.round(nextDeg * 10) / 10);
      },
    });
  };

  const startEdgeDrawing = (
    e: React.PointerEvent<Element>,
    segStart: Point2D,
    segEnd: Point2D
  ) => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const rawStart = getCanvasLocalPoint(container, e.clientX, e.clientY);
    const snappedStart = projectPointOntoSegment(
      rawStart.x,
      rawStart.y,
      segStart.x,
      segStart.y,
      segEnd.x,
      segEnd.y
    );
    let lastEnd = snappedStart;

    startPointerDrag(e, {
      onMove: (moveEvt) => {
        const rawCur = getCanvasLocalPoint(
          container,
          moveEvt.clientX,
          moveEvt.clientY
        );
        lastEnd = projectPointOntoSegment(
          rawCur.x,
          rawCur.y,
          segStart.x,
          segStart.y,
          segEnd.x,
          segEnd.y
        );
        const lenPx = Math.hypot(
          lastEnd.x - snappedStart.x,
          lastEnd.y - snappedStart.y
        );
        setMeasuredCm((lenPx / PX_PER_CM).toFixed(1));

        if (lenPx >= 3) {
          engine.upsertOverlayDrawing(OVERLAY_ID, {
            kind: 'line',
            x1: snappedStart.x,
            y1: snappedStart.y,
            x2: lastEnd.x,
            y2: lastEnd.y,
          });
        }
      },
      onEnd: () => {
        const lenPx = Math.hypot(
          lastEnd.x - snappedStart.x,
          lastEnd.y - snappedStart.y
        );
        if (lenPx >= 4) {
          engine.commitOverlayDrawing(OVERLAY_ID);
        } else {
          engine.cancelOverlayDrawing(OVERLAY_ID);
        }
      },
    });
  };

  const margin = 36;
  const svgW = widthPx + margin * 2;
  const svgH = heightPx + margin * 2;
  // Local SVG coordinates where 90-deg corner is (margin, margin + heightPx)
  const ax = margin;
  const ay = margin + heightPx;
  const bx = margin + widthPx;
  const by = margin + heightPx;
  const cx = margin;
  const cy = margin;

  const horizontalCm = Math.floor(widthPx / PX_PER_CM);
  const verticalCm = Math.floor(heightPx / PX_PER_CM);
  const displayAngle = normalizeAngleDeg(angleDeg).toFixed(1);

  return (
    <div
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
      aria-label="Set Square geometry instrument"
    >
      <div
        className="pointer-events-none absolute"
        style={{
          left: corner.x - ax,
          top: corner.y - ay,
          width: svgW,
          height: svgH,
          transform: `rotate(${angleDeg}deg)`,
          transformOrigin: `${ax}px ${ay}px`,
        }}
      >
        <svg
          width={svgW}
          height={svgH}
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="overflow-visible select-none"
        >
          {/* Main Translucent Set Square Body with Inner Triangular Cutout */}
          <g
            data-testid="set-square-body"
            className="pointer-events-auto cursor-grab active:cursor-grabbing"
            onPointerDown={handleMove}
          >
            <path
              d={`M ${cx} ${cy} L ${bx} ${by} L ${ax} ${ay} Z M ${ax + 34} ${ay - 34} L ${ax + 34} ${cy + 74} L ${bx - 74} ${ay - 34} Z`}
              fillRule="evenodd"
              fill="rgba(209, 250, 229, 0.58)"
              stroke="#059669"
              strokeWidth={1.6}
              strokeLinejoin="round"
            />
            {/* Right-angle corner marker */}
            <polyline
              points={`${ax},${ay - 16} ${ax + 16},${ay - 16} ${ax + 16},${ay}`}
              fill="none"
              stroke="#047857"
              strokeWidth={1.25}
            />
            {/* Angle labels */}
            <text
              x={ax + 20}
              y={ay - 19}
              fontSize="9.5"
              fontWeight="700"
              fill="#065f46"
            >
              90°
            </text>
            <text
              x={bx - 36}
              y={ay - 8}
              fontSize="9.5"
              fontWeight="700"
              fill="#065f46"
            >
              {variant === '45' ? '45°' : '30°'}
            </text>
            <text
              x={cx + 8}
              y={cy + 38}
              fontSize="9.5"
              fontWeight="700"
              fill="#065f46"
            >
              {variant === '45' ? '45°' : '60°'}
            </text>
          </g>

          {/* Horizontal Leg cm Markings */}
          {Array.from({ length: horizontalCm * 5 + 1 }, (_, step) => {
            const x = ax + (step * PX_PER_CM) / 5;
            const isCm = step % 5 === 0;
            const len = isCm ? 12 : 6;
            const cmVal = step / 5;
            return (
              <g key={`h-${step}`} className="pointer-events-none">
                <line
                  x1={x}
                  y1={ay}
                  x2={x}
                  y2={ay - len}
                  stroke="#0f172a"
                  strokeWidth={isCm ? 1.25 : 0.8}
                />
                {isCm && cmVal > 0 && cmVal < horizontalCm && (
                  <text
                    x={x}
                    y={ay - 15}
                    textAnchor="middle"
                    fontSize="9"
                    fontWeight="600"
                    fill="#0f172a"
                  >
                    {cmVal}
                  </text>
                )}
              </g>
            );
          })}

          {/* Vertical Leg cm Markings */}
          {Array.from({ length: verticalCm * 5 + 1 }, (_, step) => {
            const y = ay - (step * PX_PER_CM) / 5;
            const isCm = step % 5 === 0;
            const len = isCm ? 12 : 6;
            const cmVal = step / 5;
            return (
              <g key={`v-${step}`} className="pointer-events-none">
                <line
                  x1={ax}
                  y1={y}
                  x2={ax + len}
                  y2={y}
                  stroke="#0f172a"
                  strokeWidth={isCm ? 1.25 : 0.8}
                />
                {isCm && cmVal > 0 && (
                  <text
                    x={ax + 15}
                    y={y + 3}
                    fontSize="9"
                    fontWeight="600"
                    fill="#0f172a"
                  >
                    {cmVal}
                  </text>
                )}
              </g>
            );
          })}

          {/* Interactive Ruling Edge 1: Bottom Horizontal Leg */}
          <line
            data-testid="set-square-edge-horizontal"
            x1={ax}
            y1={ay}
            x2={bx}
            y2={by}
            stroke={styleSettings.strokeColor}
            strokeWidth={14}
            strokeLinecap="round"
            opacity={0.12}
            className="pointer-events-auto cursor-crosshair"
            onPointerDown={(e) => startEdgeDrawing(e, vertexA, vertexB)}
          />

          {/* Interactive Ruling Edge 2: Vertical Perpendicular Leg */}
          <line
            data-testid="set-square-edge-vertical"
            x1={ax}
            y1={ay}
            x2={cx}
            y2={cy}
            stroke={styleSettings.strokeColor}
            strokeWidth={14}
            strokeLinecap="round"
            opacity={0.12}
            className="pointer-events-auto cursor-crosshair"
            onPointerDown={(e) => startEdgeDrawing(e, vertexA, vertexC)}
          />

          {/* Interactive Ruling Edge 3: Angled Hypotenuse */}
          <line
            data-testid="set-square-edge-hypotenuse"
            x1={cx}
            y1={cy}
            x2={bx}
            y2={by}
            stroke={styleSettings.strokeColor}
            strokeWidth={14}
            strokeLinecap="round"
            opacity={0.12}
            className="pointer-events-auto cursor-crosshair"
            onPointerDown={(e) => startEdgeDrawing(e, vertexC, vertexB)}
          />

          {/* Rotate Handle */}
          <g
            data-testid="set-square-rotate-handle"
            className="pointer-events-auto cursor-grab active:cursor-grabbing"
            onPointerDown={handleRotate}
          >
            <circle
              cx={bx + 12}
              cy={by}
              r={11}
              fill="#ffffff"
              stroke="#059669"
              strokeWidth={2}
            />
            <text
              x={bx + 12}
              y={by + 3.5}
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fill="#059669"
            >
              ↻
            </text>
          </g>
        </svg>
      </div>

      {/* Compact Instrument Control Bar */}
      <div className="pointer-events-auto absolute top-3 left-1/2 flex -translate-x-1/2 flex-wrap items-center gap-2 rounded-2xl border border-slate-200/90 bg-white/95 px-3 py-1.5 text-xs shadow-lg backdrop-blur-md">
        <span className="font-semibold text-slate-900">Set Square</span>
        <span className="text-slate-300" aria-hidden="true">|</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setVariant('45')}
            className={`rounded-md px-2 py-0.5 font-medium transition ${
              variant === '45'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            45°–45°–90°
          </button>
          <button
            type="button"
            onClick={() => setVariant('30-60')}
            className={`rounded-md px-2 py-0.5 font-medium transition ${
              variant === '30-60'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            30°–60°–90°
          </button>
        </div>
        <span className="font-medium tabular-nums text-slate-600">
          {displayAngle}°
          {measuredCm !== null ? ` · ${measuredCm} cm` : ''}
        </span>
        <button
          type="button"
          onClick={() => setAngleDeg((prev) => (prev + 45) % 360)}
          className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-200"
        >
          +45°
        </button>
        <button
          type="button"
          onClick={() => setAngleDeg(0)}
          className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-200"
        >
          0°
        </button>
        <button
          type="button"
          onClick={onExit}
          aria-label="Close set square instrument"
          title="Exit set square"
          className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
          <CloseIcon className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
