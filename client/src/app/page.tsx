'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AuthPage } from '@/components/auth/AuthPage';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export default function HomePage() {
  const router = useRouter();
  const [status, setStatus] = useState<'checking' | 'unauthenticated'>('checking');

  useEffect(() => {
    let active = true;

    fetch(`${API_BASE_URL}/auth/me`, {
      credentials: 'include',
    })
      .then((res) => {
        if (!active) return;
        if (res.ok) {
          router.replace('/whiteboard');
        } else {
          setStatus('unauthenticated');
        }
      })
      .catch(() => {
        if (active) {
          setStatus('unauthenticated');
        }
      });

    return () => {
      active = false;
    };
  }, [router]);

  if (status === 'checking') {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 text-sm text-slate-500">
        Checking session...
      </div>
    );
  }

  return <AuthPage onAuthenticated={() => router.replace('/whiteboard')} />;
}
