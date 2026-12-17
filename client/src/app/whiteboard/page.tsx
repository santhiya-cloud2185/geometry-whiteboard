'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { WhiteboardWorkspace } from '@/components/whiteboard/WhiteboardWorkspace';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export default function WhiteboardPage() {
  const router = useRouter();
  const [status, setStatus] = useState<'checking' | 'authenticated'>('checking');

  useEffect(() => {
    let active = true;

    fetch(`${API_BASE_URL}/auth/me`, {
      credentials: 'include',
    })
      .then((res) => {
        if (!active) return;
        if (res.ok) {
          setStatus('authenticated');
        } else {
          router.replace('/');
        }
      })
      .catch(() => {
        if (active) {
          router.replace('/');
        }
      });

    return () => {
      active = false;
    };
  }, [router]);

  if (status === 'checking') {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading workspace...
      </div>
    );
  }

  return <WhiteboardWorkspace />;
}
