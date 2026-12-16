'use client';

import {
  FILL_COLOR_SWATCHES,
  STROKE_COLOR_SWATCHES,
  THICKNESS_PRESETS,
} from '@/constants/whiteboard';
import { TrashIcon } from '@/components/whiteboard/WhiteboardIcons';
import type { ToolStyleSettings } from '@/types/whiteboard';

interface SelectionStyleBarProps {
  visible: boolean;
  styleSettings: ToolStyleSettings;
  onChangeStyle: (next: Partial<ToolStyleSettings>) => void;
  onDeleteSelected: () => void;
}

export function SelectionStyleBar({
  visible,
  styleSettings,
  onChangeStyle,
  onDeleteSelected,
}: SelectionStyleBarProps) {
  if (!visible) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Selected object styling"
      className="absolute top-3 left-1/2 z-20 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-wrap items-center gap-2 rounded-2xl border border-slate-200/90 bg-white/95 px-3 py-1.5 text-xs shadow-lg backdrop-blur-md"
    >
      {/* Stroke Swatches */}
      <div className="flex items-center gap-1" title="Stroke color">
        <span className="mr-0.5 text-[11px] font-medium text-slate-500">
          Stroke
        </span>
        {STROKE_COLOR_SWATCHES.slice(0, 5).map((swatch) => (
          <button
            key={swatch.value}
            type="button"
            aria-label={`Selected stroke ${swatch.label}`}
            onClick={() => onChangeStyle({ strokeColor: swatch.value })}
            className={`h-4 w-4 rounded-full border transition ${
              styleSettings.strokeColor.toLowerCase() ===
              swatch.value.toLowerCase()
                ? 'scale-110 border-slate-900 ring-1 ring-indigo-300'
                : 'border-slate-300 hover:scale-105'
            }`}
            style={{ backgroundColor: swatch.value }}
          />
        ))}
      </div>

      <span className="h-4 w-px bg-slate-200" aria-hidden="true" />

      {/* Fill Swatches */}
      <div className="flex items-center gap-1" title="Fill color">
        <span className="mr-0.5 text-[11px] font-medium text-slate-500">
          Fill
        </span>
        {FILL_COLOR_SWATCHES.slice(0, 5).map((swatch) => {
          const isTransparent = swatch.value === 'transparent';
          return (
            <button
              key={swatch.value}
              type="button"
              aria-label={`Selected fill ${swatch.label}`}
              onClick={() => onChangeStyle({ fillColor: swatch.value })}
              className={`relative h-4 w-4 overflow-hidden rounded-full border transition ${
                styleSettings.fillColor.toLowerCase() ===
                swatch.value.toLowerCase()
                  ? 'scale-110 border-slate-900 ring-1 ring-indigo-300'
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
                  className="absolute inset-0 block rotate-45 border-t border-rose-500"
                  style={{ top: '50%' }}
                />
              )}
            </button>
          );
        })}
      </div>

      <span className="h-4 w-px bg-slate-200" aria-hidden="true" />

      {/* Thickness Presets */}
      <div className="flex items-center gap-1">
        {THICKNESS_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => onChangeStyle({ strokeWidth: preset })}
            className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium tabular-nums transition ${
              styleSettings.strokeWidth === preset
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {preset}px
          </button>
        ))}
      </div>

      <span className="h-4 w-px bg-slate-200" aria-hidden="true" />

      <button
        type="button"
        onClick={onDeleteSelected}
        title="Delete selected object (Delete)"
        aria-label="Delete selected object"
        className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-slate-500 transition hover:bg-rose-50 hover:text-rose-600"
      >
        <TrashIcon className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
