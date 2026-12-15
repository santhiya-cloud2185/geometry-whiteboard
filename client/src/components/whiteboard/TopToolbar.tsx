'use client';

import { BackendStatus } from '@/components/BackendStatus';
import {
  AcademyLogoIcon,
  DownloadIcon,
  FullscreenEnterIcon,
  FullscreenExitIcon,
  RedoIcon,
  SlidersIcon,
  UndoIcon,
} from '@/components/whiteboard/WhiteboardIcons';
import type { WhiteboardHistoryState } from '@/types/whiteboard';

interface TopToolbarProps {
  historyState: WhiteboardHistoryState;
  isFullscreen: boolean;
  isStylePanelOpen: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onExport: () => void;
  onToggleFullscreen: () => void;
  onToggleStylePanel: () => void;
}

export function TopToolbar({
  historyState,
  isFullscreen,
  isStylePanelOpen,
  onUndo,
  onRedo,
  onExport,
  onToggleFullscreen,
  onToggleStylePanel,
}: TopToolbarProps) {
  return (
    <header className="relative z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200/90 bg-white/95 px-3 backdrop-blur-md sm:px-4">
      {/* Left: Academy Identity & Application Title */}
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
          <AcademyLogoIcon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-sm font-semibold tracking-tight text-slate-900 sm:text-base">
              Geometry Whiteboard
            </h1>
            <span className="hidden rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-indigo-700 uppercase lg:inline-flex">
              Academy Studio
            </span>
          </div>
          <p className="hidden truncate text-[11px] text-slate-500 sm:block">
            Interactive classroom workspace for Euclidean &amp; coordinate geometry
          </p>
        </div>
      </div>

      {/* Right: History, Export, Style Panel Toggle, Fullscreen */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <div className="hidden xl:block">
          <BackendStatus />
        </div>

        <div
          className="flex items-center rounded-xl border border-slate-200 bg-slate-50/80 p-0.5"
          role="group"
          aria-label="History controls"
        >
          <button
            type="button"
            onClick={onUndo}
            disabled={!historyState.canUndo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 transition hover:bg-white hover:text-slate-900 hover:shadow-xs disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:shadow-none"
          >
            <UndoIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!historyState.canRedo}
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 transition hover:bg-white hover:text-slate-900 hover:shadow-xs disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:shadow-none"
          >
            <RedoIcon className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleStylePanel}
          aria-pressed={isStylePanelOpen}
          title="Toggle tool style settings"
          aria-label="Toggle tool style settings"
          className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition sm:px-3 ${
            isStylePanelOpen
              ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <SlidersIcon className="h-4 w-4" />
          <span className="hidden md:inline">Styles</span>
        </button>

        <button
          type="button"
          onClick={onExport}
          title="Download canvas as PNG"
          aria-label="Export whiteboard as PNG"
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 active:bg-indigo-800 sm:px-3.5"
        >
          <DownloadIcon className="h-4 w-4" />
          <span className="hidden sm:inline">Export</span>
        </button>

        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-pressed={isFullscreen}
          title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
        >
          {isFullscreen ? (
            <FullscreenExitIcon className="h-4 w-4" />
          ) : (
            <FullscreenEnterIcon className="h-4 w-4" />
          )}
        </button>
      </div>
    </header>
  );
}
