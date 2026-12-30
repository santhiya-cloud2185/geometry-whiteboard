'use client';

import { BackendStatus } from '@/components/BackendStatus';
import {
  AcademyLogoIcon,
  DownloadIcon,
  FullscreenEnterIcon,
  FullscreenExitIcon,
  RedoIcon,
  UndoIcon,
} from '@/components/whiteboard/WhiteboardIcons';
import type { WhiteboardHistoryState } from '@/types/whiteboard';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

interface TopToolbarProps {
  historyState: WhiteboardHistoryState;
  isFullscreen: boolean;
  whiteboardTitle: string;
  saveStatus: SaveStatus;
  onTitleChange: (title: string) => void;
  onNewWhiteboard: () => void;
  onSave: () => void;
  onOpenMyWork: () => void;
  onOpenSettings: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onExport: () => void;
  onToggleFullscreen: () => void;
}

export function TopToolbar({
  historyState,
  isFullscreen,
  whiteboardTitle,
  saveStatus,
  onTitleChange,
  onNewWhiteboard,
  onSave,
  onOpenMyWork,
  onOpenSettings,
  onUndo,
  onRedo,
  onExport,
  onToggleFullscreen,
}: TopToolbarProps) {
  return (
    <header className="relative z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200/90 bg-white/95 px-3 backdrop-blur-md sm:px-4">
      {/* Left: Simplified Header Title + New Whiteboard Button */}
      <div className="flex min-w-0 items-center gap-2">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
          <AcademyLogoIcon className="h-5 w-5" />
        </div>
        <div className="inline-grid min-w-0 max-w-36 items-center sm:max-w-52">
          <span
            aria-hidden="true"
            className="invisible col-start-1 row-start-1 overflow-hidden whitespace-pre border border-transparent px-1.5 py-1 text-base font-semibold tracking-tight"
          >
            {whiteboardTitle || ' '}
          </span>
          <input
            type="text"
            value={whiteboardTitle}
            onChange={(e) => onTitleChange(e.target.value)}
            aria-label="Whiteboard title"
            className="col-start-1 row-start-1 w-full min-w-0 truncate rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-base font-semibold tracking-tight text-slate-900 transition hover:border-slate-200 focus:border-indigo-300 focus:bg-white focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={onNewWhiteboard}
          title="New whiteboard"
          aria-label="Create new whiteboard"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-xs transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 active:scale-[0.97]"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-3.5 w-3.5"
            aria-hidden="true"
          >
            <path d="M12 5v14" />
            <path d="M5 12h14" />
          </svg>
        </button>
      </div>

      {/* Right: Backend Status, History, Save, My Work, Export, Fullscreen */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <div className="hidden xl:block">
          <BackendStatus />
        </div>

        <button
          type="button"
          onClick={onOpenMyWork}
          className="inline-flex h-9 items-center rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 sm:px-3"
        >
          My Work
        </button>

        <button
          type="button"
          onClick={onSave}
          disabled={saveStatus === 'saving'}
          className={`inline-flex h-9 items-center rounded-xl px-2.5 text-xs font-semibold shadow-xs transition sm:px-3 ${
            saveStatus === 'error'
              ? 'border border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
              : saveStatus === 'saved'
                ? 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          } disabled:opacity-60`}
        >
          {saveStatus === 'saving'
            ? 'Saving...'
            : saveStatus === 'saved'
              ? 'Saved'
              : saveStatus === 'error'
                ? 'Save Error'
                : 'Save'}
        </button>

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
          onClick={onExport}
          title="Export whiteboard as PNG"
          aria-label="Export whiteboard as PNG"
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 active:bg-indigo-800 sm:px-3.5"
        >
          <DownloadIcon className="h-4 w-4" />
          <span className="hidden sm:inline">Export</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          title="AI Provider Settings"
          aria-label="AI Provider Settings"
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 sm:px-3"
        >
          <span>Settings</span>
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
