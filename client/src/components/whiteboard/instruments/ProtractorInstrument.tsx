'use client';

import { useState } from 'react';
import { CloseIcon } from '@/components/whiteboard/WhiteboardIcons';
import {
  clamp,
  degToRad,
  formatMeasurement,
  getCanvasLocalPoint,
  normalizeAngleDeg,
  parseBoundedNumber,
  radToDeg,
  startPointerDrag,
} from '@/components/whiteboard/instruments/instrumentMath';
import type { ToolStyleSettings, WhiteboardEngineAdapter } from '@/types/whiteboard';

interface ProtractorInstrumentProps {
  engine: WhiteboardEngineAdapter;
  containerRef: React.RefObject<HTMLDivElement | null>;
  canvasWidth: number;
  canvasHeight: number;
  styleSettings: ToolStyleSettings;
  onExit: () => void;
}

const RADIUS_PX = 175;
const MIN_ROTATION_DEG = 0;
const MAX_ROTATION_DEG = 360;
const OVERLAY_ID = 'protractor-live-ray';

export function ProtractorInstrument({
  engine,
  containerRef,
  canvasWidth,
  canvasHeight,
  styleSettings,
  onExit,
}: ProtractorInstrumentProps) {
  const [center, setCenter] = useState(() => ({
    x: Math.max(220, Math.round((canvasWidth || 800) * 0.45)),
    y: Math.max(220, Math.round((canvasHeight || 600) * 0.58)),
  }));
  const [baseAngleDeg, setBaseAngleDeg] = useState(0);
  const [rotationInput, setRotationInput] = useState('0');
  const [rotationError, setRotationError] = useState<string | null>(null);
  const [measuredDeg, setMeasuredDeg] = useState(45);

  const syncBaseAngleDeg = (nextDeg: number) => {
    const normalized = Math.round(normalizeAngleDeg(nextDeg) * 10) / 10;
    const displayDeg = normalized === 360 ? 0 : normalized;
    setBaseAngleDeg(displayDeg);
    setRotationInput(formatMeasurement(displayDeg, 1));
    setRotationError(null);
  };

  const handleRotationInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setRotationInput(raw);
    const parsedDeg = parseBoundedNumber(raw, MIN_ROTATION_DEG, MAX_ROTATION_DEG);
    if (parsedDeg === null) {
      setRotationError(`Enter ${MIN_ROTATION_DEG}°–${MAX_ROTATION_DEG}°`);
      return;
    }
    setRotationError(null);
    setBaseAngleDeg(parsedDeg);
  };

  const handleRotationInputBlur = () => {
    const parsedDeg = parseBoundedNumber(
      rotationInput,
      MIN_ROTATION_DEG,
      MAX_ROTATION_DEG
    );
    if (parsedDeg === null) {
      setRotationInput(formatMeasurement(baseAngleDeg, 1));
      setRotationError(null);
      return;
    }
    const clampedDeg = Math.round(clamp(parsedDeg, MIN_ROTATION_DEG, MAX_ROTATION_DEG) * 10) / 10;
    setBaseAngleDeg(clampedDeg);
    setRotationInput(formatMeasurement(clampedDeg, 1));
    setRotationError(null);
  };

  const svgSize = RADIUS_PX * 2 + 44;
  const cxLocal = svgSize / 2;
  const cyLocal = RADIUS_PX + 22;

  const baseRad = degToRad(baseAngleDeg);
  const armWorldRad = degToRad(baseAngleDeg - measuredDeg);

  const handleMoveProtractor = (e: React.PointerEvent<Element>) => {
    const container = containerRef.current;
    if (!container) {
      return;
    }
    const startPt = getCanvasLocalPoint(container, e.clientX, e.clientY);
    const startCenter = { ...center };

    startPointerDrag(e, {
      onMove: (moveEvt) => {
        const pt = getCanvasLocalPoint(
          container,
          moveEvt.clientX,
          moveEvt.clientY
        );
        setCenter({
          x: clamp(startCenter.x + (pt.x - startPt.x), 80, Math.max(200, canvasWidth - 80)),
          y: clamp(startCenter.y + (pt.y - startPt.y), 120, Math.max(200, canvasHeight - 40)),
        });
      },
    });
  };

  const handleRotateProtractor = (e: React.PointerEvent<Element>) => {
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
          Math.atan2(pt.y - center.y, pt.x - center.x)
        );
        if (moveEvt.shiftKey) {
          nextDeg = Math.round(nextDeg / 15) * 15;
        }
        syncBaseAngleDeg(nextDeg);
      },
    });
  };

  const computeMeasuredDegreeFromPoint = (
    px: number,
    py: number,
    snapFive: boolean
  ): number => {
    const pointerWorldDeg = radToDeg(Math.atan2(py - center.y, px - center.x));
    const relative = normalizeAngleDeg(baseAngleDeg - pointerWorldDeg);
    const clamped =
      relative > 180 ? (relative > 270 ? 0 : 180) : relative;
    return snapFive ? Math.round(clamped / 5) * 5 : Math.round(clamped * 2) / 2;
  };

  const handleMeasureAngle = (e: React.PointerEvent<Element>) => {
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
        setMeasuredDeg(
          computeMeasuredDegreeFromPoint(pt.x, pt.y, moveEvt.shiftKey)
        );
      },
    });
  };

  const handleDrawRayDrag = (e: React.PointerEvent<Element>) => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    let rayEnd = {
      x: center.x + RADIUS_PX * Math.cos(armWorldRad),
      y: center.y + RADIUS_PX * Math.sin(armWorldRad),
    };
    let dragged = false;

    startPointerDrag(e, {
      onMove: (moveEvt) => {
        const pt = getCanvasLocalPoint(
          container,
          moveEvt.clientX,
          moveEvt.clientY
        );
        const nextDeg = computeMeasuredDegreeFromPoint(
          pt.x,
          pt.y,
          moveEvt.shiftKey
        );
        setMeasuredDeg(nextDeg);
        const nextWorldRad = degToRad(baseAngleDeg - nextDeg);
        const dist = clamp(
          Math.hypot(pt.x - center.x, pt.y - center.y),
          40,
          RADIUS_PX + 120
        );
        rayEnd = {
          x: center.x + dist * Math.cos(nextWorldRad),
          y: center.y + dist * Math.sin(nextWorldRad),
        };
        dragged = true;
        engine.upsertOverlayDrawing(OVERLAY_ID, {
          kind: 'line',
          x1: center.x,
          y1: center.y,
          x2: rayEnd.x,
          y2: rayEnd.y,
        });
      },
      onEnd: () => {
        if (dragged) {
          engine.commitOverlayDrawing(OVERLAY_ID);
        } else {
          engine.cancelOverlayDrawing(OVERLAY_ID);
        }
      },
    });
  };

  const handleStampRay = () => {
    const rayLen = RADIUS_PX + 20;
    engine.addInstrumentAnnotations([
      {
        kind: 'line',
        x1: center.x,
        y1: center.y,
        x2: center.x + rayLen * Math.cos(armWorldRad),
        y2: center.y + rayLen * Math.sin(armWorldRad),
      },
    ]);
  };

  const handleStampFullAngle = () => {
    const rayLen = RADIUS_PX + 15;
    const arcRadius = 46;
    const midAngle = baseRad - degToRad(measuredDeg / 2);

    engine.addInstrumentAnnotations([
      {
        kind: 'line',
        x1: center.x,
        y1: center.y,
        x2: center.x + rayLen * Math.cos(baseRad),
        y2: center.y + rayLen * Math.sin(baseRad),
      },
      {
        kind: 'line',
        x1: center.x,
        y1: center.y,
        x2: center.x + rayLen * Math.cos(armWorldRad),
        y2: center.y + rayLen * Math.sin(armWorldRad),
      },
      {
        kind: 'arc',
        cx: center.x,
        cy: center.y,
        radius: arcRadius,
        startAngleRad: armWorldRad,
        sweepAngleRad: degToRad(measuredDeg),
      },
      {
        kind: 'label',
        x: center.x + (arcRadius + 22) * Math.cos(midAngle),
        y: center.y + (arcRadius + 22) * Math.sin(midAngle),
        text: `${measuredDeg}°`,
      },
    ]);
  };

  const armLocalRad = degToRad(-measuredDeg);
  const armTipX = cxLocal + (RADIUS_PX - 12) * Math.cos(armLocalRad);
  const armTipY = cyLocal + (RADIUS_PX - 12) * Math.sin(armLocalRad);
  const drawKnobX = cxLocal + (RADIUS_PX + 10) * Math.cos(armLocalRad);
  const drawKnobY = cyLocal + (RADIUS_PX + 10) * Math.sin(armLocalRad);

  return (
    <div
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
      aria-label="Protractor geometry instrument"
    >
      {/* Rotatable Protractor */}
      <div
        className="pointer-events-none absolute"
        style={{
          left: center.x - cxLocal,
          top: center.y - cyLocal,
          width: svgSize,
          height: cyLocal + 24,
          transform: `rotate(${baseAngleDeg}deg)`,
          transformOrigin: `${cxLocal}px ${cyLocal}px`,
        }}
      >
        <svg
          width={svgSize}
          height={cyLocal + 24}
          viewBox={`0 0 ${svgSize} ${cyLocal + 24}`}
          className="overflow-visible select-none"
        >
          {/* Semicircular Body (Move Protractor) */}
          <g
            data-testid="protractor-body"
            className="pointer-events-auto cursor-grab active:cursor-grabbing"
            onPointerDown={handleMoveProtractor}
          >
            <path
              d={`M ${cxLocal - RADIUS_PX} ${cyLocal} A ${RADIUS_PX} ${RADIUS_PX} 0 0 1 ${cxLocal + RADIUS_PX} ${cyLocal} L ${cxLocal + RADIUS_PX} ${cyLocal + 10} L ${cxLocal - RADIUS_PX} ${cyLocal + 10} Z`}
              fill="rgba(224, 231, 255, 0.55)"
              stroke="#4f46e5"
              strokeWidth={1.6}
            />
            <path
              d={`M ${cxLocal - 86} ${cyLocal} A 86 86 0 0 1 ${cxLocal + 86} ${cyLocal}`}
              fill="none"
              stroke="rgba(79, 70, 229, 0.25)"
              strokeWidth={1}
            />
            {/* Baseline & center crosshair */}
            <line
              x1={cxLocal - RADIUS_PX}
              y1={cyLocal}
              x2={cxLocal + RADIUS_PX}
              y2={cyLocal}
              stroke="#312e81"
              strokeWidth={1.25}
            />
            <line
              x1={cxLocal}
              y1={cyLocal - 12}
              x2={cxLocal}
              y2={cyLocal + 8}
              stroke="#312e81"
              strokeWidth={1.25}
            />
            <circle cx={cxLocal} cy={cyLocal} r={3.5} fill="#4f46e5" />
          </g>

          {/* 0° to 180° Degree Markings */}
          {Array.from({ length: 181 }, (_, deg) => {
            const rad = degToRad(-deg);
            const isMajor = deg % 10 === 0;
            const isMedium = deg % 5 === 0 && !isMajor;
            const innerR = isMajor
              ? RADIUS_PX - 16
              : isMedium
                ? RADIUS_PX - 10
                : RADIUS_PX - 6;

            const x1 = cxLocal + RADIUS_PX * Math.cos(rad);
            const y1 = cyLocal + RADIUS_PX * Math.sin(rad);
            const x2 = cxLocal + innerR * Math.cos(rad);
            const y2 = cyLocal + innerR * Math.sin(rad);

            const labelR = RADIUS_PX - 26;
            const lx = cxLocal + labelR * Math.cos(rad);
            const ly = cyLocal + labelR * Math.sin(rad);

            return (
              <g key={deg} className="pointer-events-none">
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="#0f172a"
                  strokeWidth={isMajor ? 1.4 : 0.8}
                  opacity={isMajor ? 0.9 : 0.6}
                />
                {isMajor && deg % 10 === 0 && (
                  <text
                    x={lx}
                    y={ly + 3}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="600"
                    fill="#1e293b"
                  >
                    {deg}
                  </text>
                )}
              </g>
            );
          })}

          {/* Interactive Angle Indicator Ray */}
          <line
            x1={cxLocal}
            y1={cyLocal}
            x2={drawKnobX}
            y2={drawKnobY}
            stroke={styleSettings.strokeColor}
            strokeWidth={2}
            strokeDasharray="4 3"
          />

          {/* Angle Measure Handle */}
          <g
            data-testid="protractor-angle-handle"
            className="pointer-events-auto cursor-pointer"
            onPointerDown={handleMeasureAngle}
          >
            <circle
              cx={armTipX}
              cy={armTipY}
              r={9}
              fill="#ffffff"
              stroke="#4f46e5"
              strokeWidth={2}
            />
            <circle cx={armTipX} cy={armTipY} r={3} fill="#4f46e5" />
          </g>

          {/* Outer Pencil Ray Draw Handle */}
          <g
            data-testid="protractor-draw-handle"
            className="pointer-events-auto cursor-crosshair"
            onPointerDown={handleDrawRayDrag}
          >
            <circle
              cx={drawKnobX}
              cy={drawKnobY}
              r={10}
              fill="rgba(255,255,255,0.95)"
              stroke={styleSettings.strokeColor}
              strokeWidth={2.2}
            />
            <circle
              cx={drawKnobX}
              cy={drawKnobY}
              r={4}
              fill={styleSettings.strokeColor}
            />
          </g>

          {/* Baseline Rotate Handle */}
          <g
            data-testid="protractor-rotate-handle"
            className="pointer-events-auto cursor-grab active:cursor-grabbing"
            onPointerDown={handleRotateProtractor}
          >
            <circle
              cx={cxLocal + RADIUS_PX + 12}
              cy={cyLocal}
              r={11}
              fill="#ffffff"
              stroke="#4f46e5"
              strokeWidth={2}
            />
            <text
              x={cxLocal + RADIUS_PX + 12}
              y={cyLocal + 3.5}
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fill="#4f46e5"
            >
              ↻
            </text>
          </g>
        </svg>
      </div>

      {/* Compact Instrument Control Bar */}
      <div className="pointer-events-auto absolute top-3 left-1/2 flex max-w-[calc(100%-1rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-2xl border border-slate-200/90 bg-white/95 px-3 py-1.5 text-xs shadow-lg backdrop-blur-md">
        <span className="font-semibold text-slate-900">Protractor</span>
        <span className="text-slate-300" aria-hidden="true">|</span>
        <label className="flex items-center gap-1 text-slate-600" title="Rotate protractor baseline (0°–360°)">
          <span className="font-medium">Rotate</span>
          <input
            type="number"
            inputMode="decimal"
            min={MIN_ROTATION_DEG}
            max={MAX_ROTATION_DEG}
            step="1"
            value={rotationInput}
            aria-label="Protractor rotation angle in degrees (0 to 360)"
            aria-invalid={rotationError !== null}
            onChange={handleRotationInputChange}
            onBlur={handleRotationInputBlur}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              } else if (e.key === 'Escape') {
                setRotationInput(formatMeasurement(baseAngleDeg, 1));
                setRotationError(null);
                e.currentTarget.blur();
              }
            }}
            className={`w-16 rounded-md border bg-white px-1.5 py-0.5 text-right font-semibold tabular-nums text-indigo-700 outline-none focus:ring-2 ${
              rotationError
                ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
                : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-200'
            }`}
          />
          <span className="font-semibold text-indigo-700">°</span>
        </label>
        {rotationError && (
          <span role="alert" className="text-[11px] font-medium text-rose-600">
            {rotationError}
          </span>
        )}
        <span className="text-slate-300" aria-hidden="true">|</span>
        <span
          className="font-semibold tabular-nums text-slate-700"
          title="Measured angle relative to baseline"
        >
          ∠ {formatMeasurement(measuredDeg, 1)}°
        </span>
        <button
          type="button"
          onClick={handleStampRay}
          className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700 transition hover:bg-slate-200"
        >
          Draw Ray
        </button>
        <button
          type="button"
          onClick={handleStampFullAngle}
          className="rounded-lg bg-indigo-600 px-2.5 py-1 font-medium text-white transition hover:bg-indigo-700"
        >
          Draw Angle
        </button>
        <button
          type="button"
          onClick={() => syncBaseAngleDeg(0)}
          className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-200"
        >
          0°
        </button>
        <button
          type="button"
          onClick={onExit}
          aria-label="Close protractor instrument"
          title="Exit protractor"
          className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
          <CloseIcon className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
