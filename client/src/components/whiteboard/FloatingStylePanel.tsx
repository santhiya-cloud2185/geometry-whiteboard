'use client';

import {
  FILL_COLOR_SWATCHES,
  LEFT_TOOLBAR_ITEMS,
  STROKE_COLOR_SWATCHES,
  THICKNESS_PRESETS,
} from '@/constants/whiteboard';
import { CloseIcon } from '@/components/whiteboard/WhiteboardIcons';
import type {
  ShapeVariant,
  ToolStyleSettings,
  WhiteboardTool,
} from '@/types/whiteboard';

interface FloatingStylePanelProps {
  isOpen: boolean;
  activeTool: WhiteboardTool;
  activeShape: ShapeVariant;
  styleSettings: ToolStyleSettings;
  onChangeStyle: (next: Partial<ToolStyleSettings>) => void;
  onClose: () => void;
}

export function FloatingStylePanel({
  isOpen,
  activeTool,
  activeShape,
  styleSettings,
  onChangeStyle,
  onClose,
}: FloatingStylePanelProps) {
  if (!isOpen) {
    return null;
  }

  const activeToolDef = LEFT_TOOLBAR_ITEMS.find(
    (item) => item.id === activeTool
  );
  const toolLabel =
    activeTool === 'shapes'
      ? `Shapes · ${activeShape.charAt(0).toUpperCase()}${activeShape.slice(1)}`
      : activeToolDef?.label ?? 'Tool';

  return (
    <section
      aria-label="Tool style settings"
      className="absolute top-3 right-3 z-20 w-[calc(100%-1.5rem)] max-w-68 rounded-2xl border border-slate-200/90 bg-white/95 p-4 shadow-xl shadow-slate-900/10 backdrop-blur-md sm:top-4 sm:right-4 sm:w-68"
    >
      {/* Panel Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <p className="text-[11px] font-semibold tracking-wider text-indigo-600 uppercase">
            Tool Settings
          </p>
          <h2 className="text-sm font-semibold text-slate-900">{toolLabel}</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close style panel"
          title="Hide style panel"
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
      </div>

      {/* Live Preview Strip */}
      <div className="mt-3 flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2.5">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white"
          >
            <span
              className="h-4 w-4 rounded-sm"
              style={{
                backgroundColor:
                  styleSettings.fillColor === 'transparent'
                    ? 'transparent'
                    : styleSettings.fillColor,
                border: `2px solid ${styleSettings.strokeColor}`,
              }}
            />
          </span>
          <div className="h-6 w-20 flex items-center">
            <div
              className="w-full rounded-full"
              style={{
                height: `${Math.min(Math.max(styleSettings.strokeWidth, 1), 16)}px`,
                backgroundColor: styleSettings.strokeColor,
              }}
            />
          </div>
        </div>
        <span className="text-xs font-medium tabular-nums text-slate-600">
          {styleSettings.strokeWidth}px
        </span>
      </div>

      {/* Stroke Color */}
      <div className="mt-4">
        <div className="flex items-center justify-between">
          <label
            htmlFor="stroke-color-picker"
            className="text-xs font-semibold text-slate-700"
          >
            Stroke Color
          </label>
          <span className="font-mono text-[11px] uppercase text-slate-400">
            {styleSettings.strokeColor}
          </span>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {STROKE_COLOR_SWATCHES.map((swatch) => {
            const isSelected =
              styleSettings.strokeColor.toLowerCase() ===
              swatch.value.toLowerCase();
            return (
              <button
                key={swatch.value}
                type="button"
                onClick={() => onChangeStyle({ strokeColor: swatch.value })}
                aria-label={`Stroke color ${swatch.label}`}
                title={swatch.label}
                className={`h-6 w-6 rounded-full border transition ${
                  isSelected
                    ? 'scale-110 border-slate-900 ring-2 ring-indigo-300'
                    : 'border-slate-300 hover:scale-105'
                }`}
                style={{ backgroundColor: swatch.value }}
              />
            );
          })}
          <label
            title="Custom stroke color"
            className="relative flex h-6 w-6 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed border-slate-300 bg-gradient-to-tr from-indigo-500 via-rose-500 to-amber-400 hover:scale-105"
          >
            <input
              id="stroke-color-picker"
              type="color"
              value={styleSettings.strokeColor}
              onChange={(e) => onChangeStyle({ strokeColor: e.target.value })}
              aria-label="Custom stroke color"
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </label>
        </div>
      </div>

      {/* Fill Color */}
      <div className="mt-4">
        <div className="flex items-center justify-between">
          <label
            htmlFor="fill-color-picker"
            className="text-xs font-semibold text-slate-700"
          >
            Fill Color
          </label>
          <span className="font-mono text-[11px] uppercase text-slate-400">
            {styleSettings.fillColor === 'transparent'
              ? 'None'
              : styleSettings.fillColor}
          </span>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {FILL_COLOR_SWATCHES.map((swatch) => {
            const isSelected =
              styleSettings.fillColor.toLowerCase() ===
              swatch.value.toLowerCase();
            const isTransparent = swatch.value === 'transparent';
            return (
              <button
                key={swatch.value}
                type="button"
                onClick={() => onChangeStyle({ fillColor: swatch.value })}
                aria-label={`Fill color ${swatch.label}`}
                title={swatch.label}
                className={`relative h-6 w-6 overflow-hidden rounded-full border transition ${
                  isSelected
                    ? 'scale-110 border-slate-900 ring-2 ring-indigo-300'
                    : 'border-slate-300 hover:scale-105'
                }`}
                style={
                  isTransparent
                    ? { backgroundColor: '#ffffff' }
                    : { backgroundColor: swatch.value }
                }
              >
                {isTransparent && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 block rotate-45 border-t-2 border-rose-500"
                    style={{ top: '50%' }}
                  />
                )}
              </button>
            );
          })}
          <label
            title="Custom fill color"
            className="relative flex h-6 w-6 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed border-slate-300 bg-gradient-to-tr from-sky-400 via-emerald-400 to-amber-300 hover:scale-105"
          >
            <input
              id="fill-color-picker"
              type="color"
              value={
                styleSettings.fillColor === 'transparent'
                  ? '#e0e7ff'
                  : styleSettings.fillColor
              }
              onChange={(e) => onChangeStyle({ fillColor: e.target.value })}
              aria-label="Custom fill color"
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </label>
        </div>
      </div>

      {/* Stroke Thickness */}
      <div className="mt-4">
        <div className="flex items-center justify-between">
          <label
            htmlFor="stroke-thickness-range"
            className="text-xs font-semibold text-slate-700"
          >
            Thickness
          </label>
          <span className="text-xs font-medium tabular-nums text-slate-500">
            {styleSettings.strokeWidth} px
          </span>
        </div>

        <div className="mt-2 grid grid-cols-4 gap-1.5">
          {THICKNESS_PRESETS.map((preset) => {
            const active = styleSettings.strokeWidth === preset;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => onChangeStyle({ strokeWidth: preset })}
                className={`rounded-lg border py-1 text-xs font-medium tabular-nums transition ${
                  active
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {preset}px
              </button>
            );
          })}
        </div>

        <input
          id="stroke-thickness-range"
          type="range"
          min={1}
          max={24}
          step={1}
          value={styleSettings.strokeWidth}
          onChange={(e) =>
            onChangeStyle({ strokeWidth: Number(e.target.value) })
          }
          className="mt-2.5 h-1.5 w-full cursor-pointer accent-indigo-600"
        />
      </div>
    </section>
  );
}
