'use client';

import { useEffect, useState } from 'react';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? '/api/v1';

/** 同じドメインの /api/v1/health を呼べるかの確認（P2-4） */
export function ApiHealth() {
  const [status, setStatus] = useState('確認中…');

  useEffect(() => {
    fetch(`${API_BASE}/health`)
      .then((res) => res.json() as Promise<{ ok: boolean; stage: string }>)
      .then((body) => setStatus(body.ok ? `API: OK（${body.stage}）` : 'API: NG'))
      .catch(() => setStatus('API: つながりません'));
  }, []);

  return <p>{status}</p>;
}
