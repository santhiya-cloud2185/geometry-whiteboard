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
} from '@/components/whiteboard/instruments/instrumentMath';
import type { ToolStyleSettings, WhiteboardEngineAdapter } from '@/types/whiteboard';

interface RulerInstrumentProps {
  engine: WhiteboardEngineAdapter;
  containerRef: React.RefObject<HTMLDivElement | null>;
  canvasWidth: number;
  canvasHeight: number;
  styleSettings: ToolStyleSettings;
  onExit: () => void;
}

const RULER_HEIGHT_PX = 64;
const LENGTH_PRESETS_CM = [10, 15, 20] as const;
const OVERLAY_ID = 'ruler-live-line';

export function RulerInstrument({
  engine,
  containerRef,
  canvasWidth,
  canvasHeight,
  styleSettings,
  onExit,
}: RulerInstrumentProps) {
  const [lengthCm, setLengthCm] = useState<number>(15);
  const [position, setPosition] = useState(() => ({
    x: Math.max(90, Math.round(((canvasWidth || 800) - 600) / 2)),
    y: Math.max(120, Math.round((canvasHeight || 600) * 0.48)),
  }));
  const [angleDeg, setAngleDeg] = useState(0);
  const [measuredCm, setMeasuredCm] = useState<string | null>(null);

  const lengthPx = lengthCm * PX_PER_CM;
  const angleRad = degToRad(angleDeg);
  const edgeEndX = position.x + lengthPx * Math.cos(angleRad);
  const edgeEndY = position.y + lengthPx * Math.sin(angleRad);

  const handleMoveRuler = (e: React.PointerEvent<Element>) => {
    const container = containerRef.current;
    if (!container) {
      return;
    }
    const startPt = getCanvasLocalPoint(container, e.clientX, e.clientY);
    const startPos = { ...position };

    startPointerDrag(e, {
      onMove: (moveEvt) => {
        const pt = getCanvasLocalPoint(
          container,
          moveEvt.clientX,
          moveEvt.clientY
        );
        setPosition({
          x: clamp(startPos.x + (pt.x - startPt.x), -lengthPx * 0.6, Math.max(200, canvasWidth - 40)),
          y: clamp(startPos.y + (pt.y - startPt.y), 40, Math.max(200, canvasHeight - 40)),
        });
      },
    });
  };

  const handleRotateRuler = (e: React.PointerEvent<Element>) => {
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
          Math.atan2(pt.y - position.y, pt.x - position.x)
        );
        if (moveEvt.shiftKey) {
          nextDeg = Math.round(nextDeg / 15) * 15;
        }
        setAngleDeg(Math.round(nextDeg * 10) / 10);
      },
    });
  };

  const handleDrawAlongEdge = (e: React.PointerEvent<Element>) => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const rawStart = getCanvasLocalPoint(container, e.clientX, e.clientY);
    const snappedStart = projectPointOntoSegment(
      rawStart.x,
      rawStart.y,
      position.x,
      position.y,
      edgeEndX,
      edgeEndY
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
          position.x,
          position.y,
          edgeEndX,
          edgeEndY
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

  const totalMm = lengthCm * 10;
  const displayAngle = normalizeAngleDeg(angleDeg).toFixed(1);

  return (
    <div
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
      aria-label="Ruler geometry instrument"
    >
      {/* Rotatable Ruler positioned by top-left 0cm corner */}
      <div
        className="pointer-events-none absolute"
        style={{
          left: position.x,
          top: position.y,
          width: lengthPx,
          height: RULER_HEIGHT_PX,
          transform: `rotate(${angleDeg}deg)`,
          transformOrigin: '0 0',
        }}
      >
        {/* Translucent Acrylic Ruler Body (Move Handle) */}
        <div
          data-testid="ruler-body"
          onPointerDown={handleMoveRuler}
          className="pointer-events-auto relative h-full w-full cursor-grab rounded-b-lg border border-sky-400/80 bg-sky-100/75 shadow-lg backdrop-blur-[2px] active:cursor-grabbing"
        >
          {/* SVG cm & mm scale markings */}
          <svg
            width={lengthPx}
            height={RULER_HEIGHT_PX}
            viewBox={`0 0 ${lengthPx} ${RULER_HEIGHT_PX}`}
            className="block select-none"
            aria-hidden="true"
          >
            {Array.from({ length: totalMm + 1 }, (_, mm) => {
              const x = (mm * PX_PER_CM) / 10;
              const isCm = mm % 10 === 0;
              const isHalfCm = mm % 5 === 0 && !isCm;
              const tickHeight = isCm ? 18 : isHalfCm ? 12 : 7;
              const cmLabel = mm / 10;

              return (
                <g key={mm}>
                  <line
                    x1={x}
                    y1={0}
                    x2={x}
                    y2={tickHeight}
                    stroke="#0f172a"
                    strokeWidth={isCm ? 1.5 : 1}
                    opacity={isCm ? 0.9 : 0.65}
                  />
                  {isCm && cmLabel < lengthCm && (
                    <text
                      x={x + (cmLabel === 0 ? 4 : 0)}
                      y={31}
                      textAnchor={cmLabel === 0 ? 'start' : 'middle'}
                      fontSize="11"
                      fontWeight="600"
                      fill="#0f172a"
                    >
                      {cmLabel}
                    </text>
                  )}
                </g>
              );
            })}
            <text
              x={lengthPx - 10}
              y={31}
              textAnchor="end"
              fontSize="10"
              fontWeight="600"
              fill="#334155"
            >
              cm
            </text>
          </svg>

          {/* Top Ruling Edge Hit Strip (Draw straight line along edge) */}
          <div
            data-testid="ruler-draw-edge"
            onPointerDown={handleDrawAlongEdge}
            title="Drag along ruler edge to draw a straight line"
            className="pointer-events-auto absolute -top-3 right-0 left-0 h-6 cursor-crosshair"
            style={{
              borderBottom: `2px solid ${styleSettings.strokeColor}`,
              opacity: 0.45,
            }}
          />

          {/* Right-End Rotation Handle */}
          <button
            type="button"
            data-testid="ruler-rotate-handle"
            onPointerDown={handleRotateRuler}
            title="Drag to rotate ruler (hold Shift to snap 15°)"
            aria-label="Rotate ruler"
            className="pointer-events-auto absolute right-2 bottom-2 flex h-6 w-6 cursor-grab items-center justify-center rounded-full border border-indigo-600 bg-white text-[11px] font-bold text-indigo-600 shadow-xs hover:bg-indigo-50 active:cursor-grabbing"
          >
            ↻
          </button>
        </div>
      </div>

      {/* Compact Instrument Control Bar */}
      <div className="pointer-events-auto absolute top-3 left-1/2 flex -translate-x-1/2 flex-wrap items-center gap-2 rounded-2xl border border-slate-200/90 bg-white/95 px-3 py-1.5 text-xs shadow-lg backdrop-blur-md">
        <span className="font-semibold text-slate-900">Ruler</span>
        <span className="text-slate-300" aria-hidden="true">|</span>
        <div className="flex items-center gap-1">
          {LENGTH_PRESETS_CM.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setLengthCm(preset)}
              className={`rounded-md px-2 py-0.5 font-medium transition ${
                lengthCm === preset
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {preset} cm
            </button>
          ))}
        </div>
        <span className="font-medium tabular-nums text-slate-600">
          {displayAngle}°
          {measuredCm !== null ? ` · ${measuredCm} cm` : ''}
        </span>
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
          aria-label="Close ruler instrument"
          title="Exit ruler"
          className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
          <CloseIcon className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
