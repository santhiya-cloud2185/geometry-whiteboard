'use client';

import { useState } from 'react';
import { PX_PER_CM } from '@/constants/whiteboard';
import { CloseIcon } from '@/components/whiteboard/WhiteboardIcons';
import {
  clamp,
  cmToPx,
  formatMeasurement,
  getCanvasLocalPoint,
  parseBoundedNumber,
  pxToCm,
  startPointerDrag,
} from '@/components/whiteboard/instruments/instrumentMath';
import type { ToolStyleSettings, WhiteboardEngineAdapter } from '@/types/whiteboard';

interface CompassInstrumentProps {
  engine: WhiteboardEngineAdapter;
  containerRef: React.RefObject<HTMLDivElement | null>;
  canvasWidth: number;
  canvasHeight: number;
  styleSettings: ToolStyleSettings;
  onExit: () => void;
}

const MIN_RADIUS_PX = 28;
const MAX_RADIUS_PX = 340;
const MIN_RADIUS_CM = pxToCm(MIN_RADIUS_PX, PX_PER_CM);
const MAX_RADIUS_CM = pxToCm(MAX_RADIUS_PX, PX_PER_CM);
const INITIAL_RADIUS_PX = 120;
const OVERLAY_ID = 'compass-live-arc';

export function CompassInstrument({
  engine,
  containerRef,
  canvasWidth,
  canvasHeight,
  styleSettings,
  onExit,
}: CompassInstrumentProps) {
  const [center, setCenter] = useState(() => ({
    x: Math.max(180, Math.round((canvasWidth || 800) * 0.44)),
    y: Math.max(160, Math.round((canvasHeight || 600) * 0.5)),
  }));
  const [radius, setRadius] = useState(INITIAL_RADIUS_PX);
  const [radiusInput, setRadiusInput] = useState(() =>
    formatMeasurement(pxToCm(INITIAL_RADIUS_PX, PX_PER_CM))
  );
  const [radiusError, setRadiusError] = useState<string | null>(null);
  const [angleRad, setAngleRad] = useState(-0.35);
  const [isSweeping, setIsSweeping] = useState(false);

  const syncRadius = (nextRadiusPx: number) => {
    const clampedPx = Math.round(clamp(nextRadiusPx, MIN_RADIUS_PX, MAX_RADIUS_PX));
    setRadius(clampedPx);
    setRadiusInput(formatMeasurement(pxToCm(clampedPx, PX_PER_CM)));
    setRadiusError(null);
  };

  const handleRadiusInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setRadiusInput(raw);
    const parsedCm = parseBoundedNumber(raw, MIN_RADIUS_CM, MAX_RADIUS_CM);
    if (parsedCm === null) {
      setRadiusError(`Enter ${MIN_RADIUS_CM}–${MAX_RADIUS_CM} cm`);
      return;
    }
    setRadiusError(null);
    setRadius(clamp(cmToPx(parsedCm, PX_PER_CM), MIN_RADIUS_PX, MAX_RADIUS_PX));
  };

  const handleRadiusInputBlur = () => {
    const parsedCm = parseBoundedNumber(radiusInput, MIN_RADIUS_CM, MAX_RADIUS_CM);
    if (parsedCm === null) {
      setRadiusInput(formatMeasurement(pxToCm(radius, PX_PER_CM)));
      setRadiusError(null);
      return;
    }
    syncRadius(cmToPx(parsedCm, PX_PER_CM));
  };

  const tipX = center.x + radius * Math.cos(angleRad);
  const tipY = center.y + radius * Math.sin(angleRad);
  const midX = (center.x + tipX) / 2;
  const midY = (center.y + tipY) / 2;
  const legLength = Math.max(130, radius * 0.95);
  const halfBase = radius / 2;
  const hingeOffset = Math.sqrt(Math.max(40 * 40, legLength * legLength - halfBase * halfBase));
  // Perpendicular vector pointing "up" from center->tip baseline
  const dx = tipX - center.x;
  const dy = tipY - center.y;
  const dist = Math.max(Math.hypot(dx, dy), 1);
  const nx = dy / dist;
  const ny = -dx / dist;
  const hingeX = midX + nx * hingeOffset;
  const hingeY = midY + ny * hingeOffset;

  const radiusHandleX = center.x + radius * 0.62 * Math.cos(angleRad);
  const radiusHandleY = center.y + radius * 0.62 * Math.sin(angleRad);
  const radiusCm = formatMeasurement(pxToCm(radius, PX_PER_CM));

  const handleMoveCompass = (e: React.PointerEvent<Element>) => {
    const container = containerRef.current;
    if (!container) {
      return;
    }
    const startPointer = getCanvasLocalPoint(container, e.clientX, e.clientY);
    const startCenter = { ...center };

    startPointerDrag(e, {
      onMove: (moveEvt) => {
        const pt = getCanvasLocalPoint(
          container,
          moveEvt.clientX,
          moveEvt.clientY
        );
        setCenter({
          x: clamp(startCenter.x + (pt.x - startPointer.x), 24, Math.max(200, canvasWidth - 24)),
          y: clamp(startCenter.y + (pt.y - startPointer.y), 24, Math.max(200, canvasHeight - 24)),
        });
      },
    });
  };

  const handleAdjustRadius = (e: React.PointerEvent<Element>) => {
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
        const nextR = Math.round(
          clamp(Math.hypot(pt.x - center.x, pt.y - center.y), MIN_RADIUS_PX, MAX_RADIUS_PX)
        );
        syncRadius(nextR);
        setAngleRad(Math.atan2(pt.y - center.y, pt.x - center.x));
      },
    });
  };

  const handleSweepArc = (e: React.PointerEvent<Element>) => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const startAngle = angleRad;
    let prevAngle = startAngle;
    let accumulatedSweep = 0;
    let hasDragged = false;
    setIsSweeping(true);

    startPointerDrag(e, {
      onMove: (moveEvt) => {
        const pt = getCanvasLocalPoint(
          container,
          moveEvt.clientX,
          moveEvt.clientY
        );
        const currentAngle = Math.atan2(pt.y - center.y, pt.x - center.x);
        let delta = currentAngle - prevAngle;
        if (delta > Math.PI) {
          delta -= Math.PI * 2;
        } else if (delta < -Math.PI) {
          delta += Math.PI * 2;
        }
        accumulatedSweep = clamp(
          accumulatedSweep + delta,
          -Math.PI * 2,
          Math.PI * 2
        );
        prevAngle = currentAngle;
        setAngleRad(currentAngle);

        if (Math.abs(accumulatedSweep) >= 0.02) {
          hasDragged = true;
          engine.upsertOverlayDrawing(OVERLAY_ID, {
            kind: 'arc',
            cx: center.x,
            cy: center.y,
            radius,
            startAngleRad: startAngle,
            sweepAngleRad: accumulatedSweep,
          });
        }
      },
      onEnd: () => {
        setIsSweeping(false);
        if (hasDragged && Math.abs(accumulatedSweep) >= 0.03) {
          engine.commitOverlayDrawing(OVERLAY_ID);
        } else {
          engine.cancelOverlayDrawing(OVERLAY_ID);
        }
      },
    });
  };

  const handleDrawFullCircle = () => {
    engine.addInstrumentAnnotations([
      {
        kind: 'circle',
        cx: center.x,
        cy: center.y,
        radius,
      },
    ]);
  };

  return (
    <div
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
      aria-label="Compass geometry instrument"
    >
      {/* Interactive SVG Compass */}
      <svg className="h-full w-full overflow-visible">
        {/* Subtle dashed preview ring */}
        <circle
          cx={center.x}
          cy={center.y}
          r={radius}
          fill="none"
          stroke={isSweeping ? styleSettings.strokeColor : '#6366f1'}
          strokeWidth={1.2}
          strokeDasharray="5 5"
          opacity={0.45}
        />

        {/* Radius spoke */}
        <line
          x1={center.x}
          y1={center.y}
          x2={tipX}
          y2={tipY}
          stroke="#64748b"
          strokeWidth={1.25}
          strokeDasharray="3 3"
          opacity={0.7}
        />

        {/* Needle Leg */}
        <line
          x1={hingeX}
          y1={hingeY}
          x2={center.x}
          y2={center.y}
          stroke="#334155"
          strokeWidth={7}
          strokeLinecap="round"
        />
        <line
          x1={hingeX}
          y1={hingeY}
          x2={center.x}
          y2={center.y}
          stroke="#cbd5e1"
          strokeWidth={3}
          strokeLinecap="round"
        />

        {/* Pencil Leg */}
        <line
          x1={hingeX}
          y1={hingeY}
          x2={tipX}
          y2={tipY}
          stroke="#334155"
          strokeWidth={7}
          strokeLinecap="round"
        />
        <line
          x1={hingeX}
          y1={hingeY}
          x2={tipX}
          y2={tipY}
          stroke="#94a3b8"
          strokeWidth={3}
          strokeLinecap="round"
        />

        {/* Top Hinge Grip (Move Compass) */}
        <g
          className="pointer-events-auto cursor-grab active:cursor-grabbing"
          onPointerDown={handleMoveCompass}
        >
          <line
            x1={hingeX}
            y1={hingeY}
            x2={hingeX + nx * 18}
            y2={hingeY + ny * 18}
            stroke="#1e293b"
            strokeWidth={6}
            strokeLinecap="round"
          />
          <circle
            cx={hingeX}
            cy={hingeY}
            r={12}
            fill="#4f46e5"
            stroke="#ffffff"
            strokeWidth={2.5}
          />
        </g>

        {/* Center Pivot Point (Move Compass) */}
        <g
          data-testid="compass-pivot"
          className="pointer-events-auto cursor-grab active:cursor-grabbing"
          onPointerDown={handleMoveCompass}
        >
          <circle
            cx={center.x}
            cy={center.y}
            r={14}
            fill="rgba(79, 70, 229, 0.12)"
            stroke="#4f46e5"
            strokeWidth={1.5}
          />
          <circle cx={center.x} cy={center.y} r={4} fill="#0f172a" />
        </g>

        {/* Radius Adjustment Handle */}
        <g
          data-testid="compass-radius-handle"
          className="pointer-events-auto cursor-ew-resize"
          onPointerDown={handleAdjustRadius}
        >
          <circle
            cx={radiusHandleX}
            cy={radiusHandleY}
            r={9}
            fill="#ffffff"
            stroke="#0f172a"
            strokeWidth={2}
          />
          <circle cx={radiusHandleX} cy={radiusHandleY} r={3} fill="#4f46e5" />
        </g>

        {/* Pencil Tip Sweep Handle (Draws Arc / Circle) */}
        <g
          data-testid="compass-draw-handle"
          className="pointer-events-auto cursor-crosshair"
          onPointerDown={handleSweepArc}
        >
          <circle
            cx={tipX}
            cy={tipY}
            r={14}
            fill="rgba(255, 255, 255, 0.9)"
            stroke={styleSettings.strokeColor}
            strokeWidth={2.5}
          />
          <circle
            cx={tipX}
            cy={tipY}
            r={5}
            fill={styleSettings.strokeColor}
          />
        </g>
      </svg>

      {/* Compact Instrument Control Bar */}
      <div className="pointer-events-auto absolute top-3 left-1/2 flex max-w-[calc(100%-1rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-2xl border border-slate-200/90 bg-white/95 px-3 py-1.5 text-xs shadow-lg backdrop-blur-md">
        <span className="font-semibold text-slate-900">Compass</span>
        <span className="text-slate-300" aria-hidden="true">|</span>
        <label className="flex items-center gap-1.5 text-slate-600">
          <span className="font-medium">r =</span>
          <input
            type="number"
            inputMode="decimal"
            min={MIN_RADIUS_CM}
            max={MAX_RADIUS_CM}
            step="0.1"
            value={radiusInput}
            aria-label="Compass radius in centimeters"
            aria-invalid={radiusError !== null}
            title={`Radius between ${MIN_RADIUS_CM} and ${MAX_RADIUS_CM} cm (1 cm = ${PX_PER_CM} px)`}
            onChange={handleRadiusInputChange}
            onBlur={handleRadiusInputBlur}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              } else if (e.key === 'Escape') {
                setRadiusInput(formatMeasurement(pxToCm(radius, PX_PER_CM)));
                setRadiusError(null);
                e.currentTarget.blur();
              }
            }}
            className={`w-16 rounded-md border bg-white px-1.5 py-0.5 text-right font-medium tabular-nums text-slate-900 outline-none focus:ring-2 ${
              radiusError
                ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
                : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-200'
            }`}
          />
          <span className="font-medium text-slate-600">cm</span>
          <span className="hidden font-medium tabular-nums text-slate-400 sm:inline">
            ({radiusCm} cm · {radius} px)
          </span>
        </label>
        {radiusError && (
          <span role="alert" className="text-[11px] font-medium text-rose-600">
            {radiusError}
          </span>
        )}
        <input
          type="range"
          min={MIN_RADIUS_PX}
          max={MAX_RADIUS_PX}
          value={radius}
          aria-label="Compass radius slider"
          onChange={(e) => syncRadius(Number(e.target.value))}
          className="h-1.5 w-20 cursor-pointer accent-indigo-600 sm:w-24"
        />
        <button
          type="button"
          onClick={handleDrawFullCircle}
          className="rounded-lg bg-indigo-600 px-2.5 py-1 font-medium text-white transition hover:bg-indigo-700"
        >
          Draw Circle
        </button>
        <button
          type="button"
          onClick={onExit}
          aria-label="Close compass instrument"
          title="Exit compass"
          className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
          <CloseIcon className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
