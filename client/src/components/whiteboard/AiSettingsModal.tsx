'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  getAiProviderSettings,
  removeAiProviderSettings,
  saveAiProviderSettings,
  type AiProviderSettingsStatus,
  type AiSettingsProviderId,
} from '@/lib/whiteboard/whiteboardApi';

interface AiSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AiSettingsModal({ isOpen, onClose }: AiSettingsModalProps) {
  const [providers, setProviders] = useState<AiProviderSettingsStatus[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [busyProvider, setBusyProvider] = useState<AiSettingsProviderId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const list = await getAiProviderSettings();
      setProviders(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load AI settings.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setNotice(null);
    setDrafts({});
    void loadSettings();
  }, [isOpen, loadSettings]);

  if (!isOpen) return null;

  const handleFieldChange = (providerId: string, key: string, value: string) => {
    setDrafts((prev) => ({
      ...prev,
      [providerId]: {
        ...(prev[providerId] ?? {}),
        [key]: value,
      },
    }));
  };

  const handleSave = async (provider: AiProviderSettingsStatus) => {
    const providerDraft = drafts[provider.id] ?? {};
    const valuesToSave: Record<string, string> = {};
    for (const field of provider.fields) {
      const val = providerDraft[field.key]?.trim();
      if (val) {
        valuesToSave[field.key] = val;
      }
    }

    if (Object.keys(valuesToSave).length === 0) {
      setError(`Please enter a value for ${provider.name} before saving.`);
      return;
    }

    setBusyProvider(provider.id);
    setError(null);
    setNotice(null);
    try {
      const updated = await saveAiProviderSettings(provider.id, valuesToSave);
      setProviders((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setDrafts((prev) => ({ ...prev, [provider.id]: {} }));
      setNotice(`${provider.name} credentials saved securely on the server.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to save ${provider.name} settings.`);
    } finally {
      setBusyProvider(null);
    }
  };

  const handleRemove = async (provider: AiProviderSettingsStatus) => {
    setBusyProvider(provider.id);
    setError(null);
    setNotice(null);
    try {
      const updated = await removeAiProviderSettings(provider.id);
      setProviders((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setDrafts((prev) => ({ ...prev, [provider.id]: {} }));
      setNotice(
        updated.configured
          ? `Removed saved ${provider.name} credentials. Server environment configuration is still active.`
          : `Removed ${provider.name} credentials.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to remove ${provider.name} settings.`);
    } finally {
      setBusyProvider(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-settings-title"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="ai-settings-title" className="text-base font-semibold text-slate-900">
              AI Provider Settings
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Connect your AI services to enable explanations, geometry help, and realistic drawings.
              Keys are stored securely on the server and are never shown again after saving.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            Close
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {error}
            </div>
          ) : null}

          {notice ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700">
              {notice}
            </div>
          ) : null}

          {isLoading ? (
            <p className="py-8 text-center text-sm text-slate-500">Loading AI provider settings...</p>
          ) : (
            providers.map((provider) => {
              const isBusy = busyProvider === provider.id;
              const providerDraft = drafts[provider.id] ?? {};
              const hasDraftInput = provider.fields.some(
                (f) => Boolean(providerDraft[f.key]?.trim())
              );

              return (
                <section
                  key={provider.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-900">{provider.name}</h3>
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            provider.configured
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {provider.configured ? 'Connected' : 'Not Connected'}
                        </span>
                        {provider.source === 'env' ? (
                          <span className="text-[11px] text-slate-500">
                            (Configured on server)
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-slate-600">{provider.description}</p>
                    </div>
                  </div>

                  <div className="mt-3 space-y-2.5">
                    {provider.fields.map((field) => (
                      <div key={field.key}>
                        <label
                          htmlFor={`ai-setting-${provider.id}-${field.key}`}
                          className="mb-1 flex items-center justify-between text-xs font-medium text-slate-700"
                        >
                          <span>{field.label}</span>
                          {field.configured ? (
                            <span className="text-[11px] font-normal text-emerald-700">
                              Saved
                            </span>
                          ) : null}
                        </label>
                        <input
                          id={`ai-setting-${provider.id}-${field.key}`}
                          type={field.isSecret ? 'password' : 'text'}
                          autoComplete="off"
                          spellCheck={false}
                          value={providerDraft[field.key] ?? ''}
                          onChange={(e) =>
                            handleFieldChange(provider.id, field.key, e.target.value)
                          }
                          placeholder={
                            field.configured
                              ? 'Already configured — enter a new value to update'
                              : field.placeholder
                          }
                          disabled={isBusy}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-60"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 flex items-center justify-end gap-2">
                    {provider.source === 'settings' ? (
                      <button
                        type="button"
                        onClick={() => void handleRemove(provider)}
                        disabled={isBusy}
                        className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
                      >
                        Remove
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => void handleSave(provider)}
                      disabled={isBusy || !hasDraftInput}
                      className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isBusy
                        ? 'Saving...'
                        : provider.configured
                          ? 'Update'
                          : 'Save'}
                    </button>
                  </div>
                </section>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
