'use client';

import { useEffect, useRef, useState } from 'react';
import { ensurePngExtension } from '@/lib/whiteboard/exportPng';

interface ExportPngDialogProps {
  isOpen: boolean;
  defaultFilename: string;
  previewDataUrl: string | null;
  onCancel: () => void;
  onConfirm: (filename: string) => void;
}

export function ExportPngDialog({
  isOpen,
  defaultFilename,
  previewDataUrl,
  onCancel,
  onConfirm,
}: ExportPngDialogProps) {
  const [filename, setFilename] = useState(defaultFilename);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setFilename(defaultFilename);
    const frame = window.requestAnimationFrame(() => {
      const input = inputRef.current;
      if (!input) {
        return;
      }
      input.focus();
      const dotIndex = defaultFilename.toLowerCase().lastIndexOf('.png');
      input.setSelectionRange(0, dotIndex > 0 ? dotIndex : defaultFilename.length);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [defaultFilename, isOpen]);

  if (!isOpen) {
    return null;
  }

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    onConfirm(ensurePngExtension(filename));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[2px]"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-png-title"
        aria-describedby="export-png-description"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl shadow-slate-900/20"
      >
        <h2
          id="export-png-title"
          className="text-base font-semibold text-slate-900"
        >
          Save Whiteboard Image
        </h2>
        <p
          id="export-png-description"
          className="mt-1 text-xs leading-relaxed text-slate-600"
        >
          Choose a filename for your exported PNG image. Your current canvas
          background, drawings, and geometry objects will be preserved.
        </p>

        {previewDataUrl && (
          <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewDataUrl}
              alt="Whiteboard export preview"
              className="max-h-36 w-full rounded-lg border border-slate-200/70 bg-white object-contain"
            />
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-3.5">
          <label
            htmlFor="export-filename-input"
            className="block text-xs font-semibold text-slate-700"
          >
            File name
          </label>
          <input
            ref={inputRef}
            id="export-filename-input"
            type="text"
            value={filename}
            onChange={(e) => setFilename(e.target.value)}
            placeholder="geometry-whiteboard.png"
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
          />

          <div className="mt-4 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700"
            >
              Save PNG
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
