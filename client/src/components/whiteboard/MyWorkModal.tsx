'use client';

import { useEffect, useState } from 'react';
import {
  deleteSavedWhiteboard,
  listSavedWhiteboards,
  updateSavedWhiteboard,
  type SavedWhiteboardSummary,
} from '@/lib/whiteboard/whiteboardApi';

interface MyWorkModalProps {
  isOpen: boolean;
  activeWhiteboardId: string | null;
  onClose: () => void;
  onOpenWhiteboard: (id: string) => void;
}

export function MyWorkModal({
  isOpen,
  activeWhiteboardId,
  onClose,
  onOpenWhiteboard,
}: MyWorkModalProps) {
  const [items, setItems] = useState<SavedWhiteboardSummary[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  const loadItems = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const list = await listSavedWhiteboards();
      setItems(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load saved whiteboards.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      void loadItems();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleRename = async (id: string) => {
    const trimmed = editingTitle.trim();
    if (!trimmed) {
      setEditingId(null);
      return;
    }
    try {
      const updated = await updateSavedWhiteboard(id, { title: trimmed });
      setItems((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, title: updated.title, updatedAt: updated.updatedAt } : item
        )
      );
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rename whiteboard.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteSavedWhiteboard(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete whiteboard.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="My Work"
    >
      <div className="flex max-h-[80vh] w-full max-w-lg flex-col rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">My Work</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-sm text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            Close
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {isLoading && (
            <p className="py-8 text-center text-sm text-slate-500">Loading saved whiteboards...</p>
          )}

          {error && (
            <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          {!isLoading && !error && items.length === 0 && (
            <p className="py-8 text-center text-sm text-slate-500">
              No saved whiteboards yet. Click Save in the toolbar to save your work.
            </p>
          )}

          {!isLoading && items.length > 0 && (
            <ul className="space-y-2.5">
              {items.map((item) => (
                <li
                  key={item.id}
                  className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${
                    item.id === activeWhiteboardId
                      ? 'border-indigo-300 bg-indigo-50/50'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    {editingId === item.id ? (
                      <input
                        type="text"
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleRename(item.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        onBlur={() => void handleRename(item.id)}
                        autoFocus
                        className="w-full rounded-lg border border-indigo-300 px-2 py-1 text-sm text-slate-900 outline-none"
                      />
                    ) : (
                      <p className="truncate text-sm font-medium text-slate-900">{item.title}</p>
                    )}
                    <p className="text-xs text-slate-500">
                      Updated {new Date(item.updatedAt).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onOpenWhiteboard(item.id);
                        onClose();
                      }}
                      className="rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(item.id);
                        setEditingTitle(item.title);
                      }}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Rename
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(item.id)}
                      className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
