'use client';

import { useEffect } from 'react';

interface NewWhiteboardDialogProps {
  open: boolean;
  isSaving?: boolean;
  onSave: () => void;
  onDontSave: () => void;
  onCancel: () => void;
}

export function NewWhiteboardDialog({
  open,
  isSaving = false,
  onSave,
  onDontSave,
  onCancel,
}: NewWhiteboardDialogProps) {
  useEffect(() => {
    if (!open) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSaving) {
        event.preventDefault();
        event.stopPropagation();
        onCancel();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSaving, open, onCancel]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[2px]"
      onClick={() => {
        if (!isSaving) {
          onCancel();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-whiteboard-title"
        aria-describedby="new-whiteboard-description"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl shadow-slate-900/20"
      >
        <h2
          id="new-whiteboard-title"
          className="text-base font-semibold text-slate-900"
        >
          New Whiteboard
        </h2>
        <p
          id="new-whiteboard-description"
          className="mt-1.5 text-xs leading-relaxed text-slate-600"
        >
          Do you want to save this work before starting a new whiteboard?
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={isSaving}
            onClick={onCancel}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={onDontSave}
            className="rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-medium text-rose-600 transition hover:bg-rose-50 disabled:opacity-60"
          >
            Don&apos;t Save
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={onSave}
            className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 active:bg-indigo-800 disabled:opacity-60"
          >
            {isSaving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}
