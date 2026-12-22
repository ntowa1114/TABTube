'use client';

import { AudioLines, Mic, MicOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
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
 * ツールタブのチューナー（05 §2-10）。半音ごとの音名と、そこからのずれを出す。
 * 弦の並びは、動画の楽器がベースならベース、それ以外はギター。切り替えもできる。
 */
export function Tuner({
  instrument: initial,
  active,
}: {
  instrument: TunerInstrument;
  /** プレイヤーを離れたら止める */
  active: boolean;
}) {
  const { status, frequency, start, stop } = useTuner();
  const [instrument, setInstrument] = useState<TunerInstrument>(initial);
  const listening = status === 'listening' || status === 'starting';

  useEffect(() => {
    if (!active) stop();
  }, [active, stop]);

  const begin = () => {
    // 動画の音を拾わないように止めてから測る
    player.pause();
    void start();
  };

  const note = frequency === null ? null : noteOf(frequency);
  const string = note ? stringOf(note, instrument) : null;
  const inTune = note !== null && Math.abs(note.cents) <= IN_TUNE_CENTS;

  return (
    <section aria-labelledby="tool-tuner" className="flex flex-col gap-3 p-4">
      <div>
        <h2 id="tool-tuner" className="flex items-center gap-2 text-body font-bold">
          <AudioLines size={16} aria-hidden />
          {t.tunerTitle}
        </h2>
        <p className="mt-1 text-meta text-muted">{t.tunerBody}</p>
      </div>

      <div role="group" aria-label={t.tunerInstrument} className="flex gap-2">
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

      {listening ? (
        <div className="flex flex-col gap-3 rounded-card border border-border p-3">
          <div className="flex items-baseline justify-center gap-1" aria-hidden>
            <span
              className={cx(
                'text-[2.5rem] leading-none font-bold tabular-nums',
                note ? (inTune ? 'text-success' : 'text-fg') : 'text-muted',
              )}
            >
              {note?.name ?? '—'}
            </span>
            {note && <span className="text-body text-muted">{note.octave}</span>}
          </div>
          <Meter cents={note?.cents ?? null} inTune={inTune} />
          <p
            className={cx(
              'text-center text-meta',
              inTune ? 'font-bold text-success' : 'text-muted',
            )}
          >
            <span>
              {status === 'starting'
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
      ) : null}

      <ol
        aria-label={t.tunerStrings(instrument === 'guitar' ? t.tunerGuitar : t.tunerBass)}
        className="flex gap-1"
      >
        {STRINGS[instrument].map((midi, index) => (
          <li
            key={midi}
            className={cx(
              'flex h-8 flex-1 items-center justify-center rounded-control border text-meta tabular-nums',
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

      {listening ? (
        <Button variant="secondary" size="sm" icon={MicOff} onClick={stop} className="self-start">
          {t.tunerStop}
        </Button>
      ) : (
        <Button variant="secondary" size="sm" icon={Mic} onClick={begin} className="self-start">
          {t.tunerStart}
        </Button>
      )}
      {status === 'denied' && <p className="text-meta text-danger">{t.tunerDenied}</p>}
      {status === 'unsupported' && <p className="text-meta text-danger">{t.tunerUnsupported}</p>}
      {status === 'error' && <p className="text-meta text-danger">{t.tunerError}</p>}
    </section>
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
