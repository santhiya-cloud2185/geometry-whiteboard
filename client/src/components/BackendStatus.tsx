'use client';

import { useEffect, useState } from 'react';
import type { HealthCheckResponse } from '@geometry-whiteboard/shared';

type ConnectionState = 'checking' | 'connected' | 'offline';

export function BackendStatus() {
  const [state, setState] = useState<ConnectionState>('checking');
  const [health, setHealth] = useState<HealthCheckResponse | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

    fetch(`${apiUrl}/api/health`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`Health check returned ${response.status}`);
        }
        const data = (await response.json()) as HealthCheckResponse;
        setHealth(data);
        setState('connected');
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }
        setState('offline');
      });

    return () => controller.abort();
  }, []);

  if (state === 'checking') {
    return (
      <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-600 shadow-xs">
        <span className="h-2 w-2 rounded-full bg-amber-400" />
        Checking API health...
      </span>
    );
  }

  if (state === 'offline') {
    return (
      <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-600 shadow-xs">
        <span className="h-2 w-2 rounded-full bg-slate-400" />
        Backend API offline
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-medium text-emerald-800 shadow-xs">
      <span className="h-2 w-2 rounded-full bg-emerald-500" />
      API {health?.status ?? 'ok'} ({health?.service})
    </span>
  );
}
