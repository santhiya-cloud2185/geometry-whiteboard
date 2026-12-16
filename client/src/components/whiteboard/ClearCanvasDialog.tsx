'use client';

interface ClearCanvasDialogProps {
  isOpen: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ClearCanvasDialog({
  isOpen,
  onCancel,
  onConfirm,
}: ClearCanvasDialogProps) {
  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[2px]"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="clear-canvas-title"
        aria-describedby="clear-canvas-description"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl shadow-slate-900/20"
      >
        <h2
          id="clear-canvas-title"
          className="text-base font-semibold text-slate-900"
        >
          Clear Whiteboard?
        </h2>
        <p
          id="clear-canvas-description"
          className="mt-1.5 text-xs leading-relaxed text-slate-600"
        >
          This will remove all drawings, shapes, and text from the canvas. Your
          background grid will stay intact, and you can use Undo to restore.
        </p>
        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-rose-700"
          >
            Clear
          </button>
        </div>
      </div>
    </div>
  );
}
