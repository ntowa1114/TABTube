'use client';

import { RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import { player } from '@/lib/player/controller';
import {
  IN_TUNE_CENTS,
  nameOf,
  noteOf,
  stringOf,
  STRINGS,
  type TunerInstrument,
} from '@/lib/tuner/pitch';
import { useTuner } from '@/lib/tuner/use-tuner';

const t = copy.player;

/**
 * チューナーの窓（05 §2-10）。開いたらすぐマイクの許可を求め、許可されたら測り始める。
 * 窓は動画に重なるので、開くときに一時停止する（05 §5）。閉じたらマイクを手放す。
 */
export function TunerDialog({
  instrument: initial,
  onClose,
}: {
  /** 弦の並びの初期値。動画の楽器がベースならベース */
  instrument: TunerInstrument;
  onClose: () => void;
}) {
  const { status, frequency, start } = useTuner();
  const [instrument, setInstrument] = useState<TunerInstrument>(initial);

  const begin = () => {
    // 動画の音を拾わないように止めてから測る
    player.pause();
    void start();
  };
  useEffect(begin, [start]);

  const note = frequency === null ? null : noteOf(frequency);
  const string = note ? stringOf(note, instrument) : null;
  const inTune = note !== null && Math.abs(note.cents) <= IN_TUNE_CENTS;
  const failed = status === 'denied' || status === 'unsupported' || status === 'error';

  return (
    <Dialog
      title={t.tunerTitle}
      width="sm"
      onClose={onClose}
      footer={
        <>
          {(status === 'denied' || status === 'error') && (
            <Button variant="secondary" icon={RotateCcw} onClick={begin}>
              {t.tunerRetry}
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            {t.tunerEnd}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div role="group" aria-label={t.tunerInstrument} className="flex justify-center gap-2">
          {(['guitar', 'bass'] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={instrument === value}
              onClick={() => setInstrument(value)}
              className={cx(
                'h-8 rounded-pill border px-3 text-meta pointer-coarse:h-11',
                instrument === value
                  ? 'border-fg bg-surface font-bold text-fg'
                  : 'border-border text-muted hover:bg-surface',
              )}
            >
              {value === 'guitar' ? t.tunerGuitar : t.tunerBass}
            </button>
          ))}
        </div>

        {failed ? (
          <p className="py-6 text-center text-body text-danger">
            {status === 'denied'
              ? t.tunerDenied
              : status === 'unsupported'
                ? t.tunerUnsupported
                : t.tunerError}
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex items-baseline justify-center gap-1" aria-hidden>
              <span
                className={cx(
                  'text-[3.5rem] leading-none font-bold tabular-nums',
                  note ? (inTune ? 'text-success' : 'text-fg') : 'text-muted',
                )}
              >
                {note?.name ?? '—'}
              </span>
              {note && <span className="text-item text-muted">{note.octave}</span>}
            </div>
            <Meter cents={note?.cents ?? null} inTune={inTune} />
            <p
              className={cx(
                'text-center text-meta',
                inTune ? 'font-bold text-success' : 'text-muted',
              )}
            >
              <span>
                {status !== 'listening'
                  ? t.tunerStarting
                  : !note
                    ? t.tunerListening
                    : inTune
                      ? t.tunerInTune
                      : note.cents > 0
                        ? t.tunerSharp(note.cents)
                        : t.tunerFlat(-note.cents)}
              </span>
              {note && frequency && (
                <span className="ml-2 tabular-nums">{t.tunerHz(frequency.toFixed(1))}</span>
              )}
            </p>
            {/* 読み上げは、音名とずれが変わったときだけ */}
            <p role="status" className="sr-only">
              {note &&
                [`${note.name}${note.octave}`, inTune && t.tunerInTune].filter(Boolean).join('、')}
            </p>
          </div>
        )}

        <ol
          aria-label={t.tunerStrings(instrument === 'guitar' ? t.tunerGuitar : t.tunerBass)}
          className="flex gap-1"
        >
          {STRINGS[instrument].map((midi, index) => (
            <li
              key={midi}
              className={cx(
                'flex h-9 flex-1 items-center justify-center rounded-control border text-meta tabular-nums',
                string === index
                  ? inTune
                    ? 'border-success font-bold text-success'
                    : 'border-fg font-bold text-fg'
                  : 'border-border text-muted',
              )}
            >
              {nameOf(midi)}
            </li>
          ))}
        </ol>
        <p className="text-center text-meta text-muted">{t.tunerPrivacy}</p>
      </div>
    </Dialog>
  );
}

/** -50〜+50セントの目盛り。真ん中が合っている位置 */
function Meter({ cents, inTune }: { cents: number | null; inTune: boolean }) {
  return (
    <div aria-hidden className="relative h-6">
      <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-pill bg-surface" />
      {[-25, 25].map((tick) => (
        <div
          key={tick}
          className="absolute top-1/2 h-2 w-px -translate-y-1/2 bg-border"
          style={{ left: `${50 + tick}%` }}
        />
      ))}
      <div className="absolute top-0 left-1/2 h-6 w-0.5 -translate-x-1/2 bg-muted" />
      {cents !== null && (
        <div
          className={cx(
            'absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-pill transition-[left] duration-100',
            inTune ? 'bg-success' : 'bg-accent',
          )}
          style={{ left: `${50 + cents}%` }}
        />
      )}
    </div>
  );
}
