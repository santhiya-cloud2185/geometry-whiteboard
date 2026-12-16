'use client';

import { BACKGROUND_OPTIONS } from '@/constants/whiteboard';
import {
  CheckIcon,
  CloseIcon,
} from '@/components/whiteboard/WhiteboardIcons';
import type { CanvasBackgroundType } from '@/types/whiteboard';

interface CanvasSettingsPopoverProps {
  isOpen: boolean;
  background: CanvasBackgroundType;
  onSelectBackground: (background: CanvasBackgroundType) => void;
  onClose: () => void;
}

function BackgroundPreviewSwatch({
  type,
}: {
  type: CanvasBackgroundType;
}) {
  const bgClass =
    type === 'plain'
      ? 'bg-white'
      : type === 'dotted'
        ? 'canvas-bg-dotted'
        : 'canvas-bg-graph';

  return (
    <div
      className={`h-11 w-14 shrink-0 rounded-lg border border-slate-200 ${bgClass}`}
      aria-hidden="true"
    />
  );
}

export function CanvasSettingsPopover({
  isOpen,
  background,
  onSelectBackground,
  onClose,
}: CanvasSettingsPopoverProps) {
  if (!isOpen) {
    return null;
  }

  return (
    <section
      aria-label="Canvas settings"
      className="absolute bottom-3 left-3 z-30 w-[calc(100%-1.5rem)] max-w-76 rounded-2xl border border-slate-200/90 bg-white/95 p-4 shadow-xl shadow-slate-900/10 backdrop-blur-md sm:bottom-4 sm:left-4 sm:w-76"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
        <div>
          <p className="text-[11px] font-semibold tracking-wider text-indigo-600 uppercase">
            Canvas Settings
          </p>
          <h2 className="text-sm font-semibold text-slate-900">
            Background Surface
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close canvas settings"
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 space-y-2" role="radiogroup" aria-label="Canvas background">
        {BACKGROUND_OPTIONS.map((option) => {
          const isSelected = background === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onSelectBackground(option.id)}
              className={`flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition ${
                isSelected
                  ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-200'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
              }`}
            >
              <BackgroundPreviewSwatch type={option.id} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold text-slate-900">
                    {option.label}
                  </span>
                  {isSelected && (
                    <CheckIcon className="h-4 w-4 shrink-0 text-indigo-600" />
                  )}
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                  {option.description}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
