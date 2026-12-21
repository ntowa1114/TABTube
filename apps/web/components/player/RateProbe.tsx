'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { player } from '@/lib/player/controller';

/** 一時的な確認用（#67）。dev で ?ratecheck=1 を付けたときだけ出す。確認が済んだら消す */
const ENABLED = process.env.NEXT_PUBLIC_STAGE === 'dev';
const RATES = [0.8, 0.85, 0.9, 0.95, 1, 1.05, 1.1];

interface Row {
  asked: number;
  reported: number;
  measured: number | null;
}

export function RateProbe() {
  const shown = useSearchParams().has('ratecheck') && ENABLED;
  const [rows, setRows] = useState<Row[]>([]);
  const [available, setAvailable] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  if (!shown) return null;

  const run = async (rate: number) => {
    setBusy(true);
    const result = await player.probeRate(rate);
    setBusy(false);
    if (!result) return;
    setAvailable(result.available);
    setRows((prev) => [...prev, { asked: rate, ...result }]);
  };

  return (
    <section className="rounded-control border border-dashed border-accent p-3 text-meta">
      <p className="font-bold">速度の確認（devだけ・一時的）</p>
      <p className="text-muted">
        ループをオフにして再生してから押してください。押すたびに約4秒かかります。
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {RATES.map((rate) => (
          <button
            key={rate}
            type="button"
            disabled={busy}
            onClick={() => void run(rate)}
            className="h-8 rounded-control border border-border px-3 hover:bg-surface disabled:opacity-50"
          >
            {rate}×
          </button>
        ))}
      </div>
      <p className="mt-2">YouTubeが選べる速度：{available.join(', ') || '（まだ）'}</p>
      <table className="tabular mt-2">
        <thead>
          <tr>
            <th className="pr-4 text-left">渡した値</th>
            <th className="pr-4 text-left">YouTubeの答え</th>
            <th className="text-left">実測</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              <td className="pr-4">{row.asked}</td>
              <td className="pr-4">{row.reported}</td>
              <td>{row.measured === null ? '止まっていた' : row.measured.toFixed(3)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
