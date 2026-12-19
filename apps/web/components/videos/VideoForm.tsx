'use client';

import { INSTRUMENTS, normalize, type CreateVideoInput, type Instrument } from '@tabtube/shared';
import { useEffect, useRef, useState } from 'react';
import { ChoiceRow, TextField } from '@/components/ui/Form';
import { copy } from '@/lib/copy';
import { INSTRUMENT_VIEW } from '@/lib/instruments';
import { exactArtist } from '@/lib/library';
import { useLibrary } from '@/lib/use-library';
import {
  clearFormDraft,
  readFormDraft,
  writeFormDraft,
  type VideoDialog,
  type VideoFormValues,
} from '@/lib/video-dialog';
import { ArtistField } from './ArtistField';

export type VideoFormInput = Omit<CreateVideoInput, 'youtubeId'>;

interface VideoFormProps {
  /** 操作行のボタンから送信するための id */
  id: string;
  dialog: VideoDialog;
  initial: VideoFormValues;
  /** 初期値が動画のタイトルから入れたもの */
  auto?: boolean;
  disabled?: boolean;
  onSubmit: (input: VideoFormInput) => void;
}

const t = copy.register;

/** 曲名・アーティスト・楽器（M-01・M-02 共通） */
export function VideoForm({ id, dialog, initial, auto, disabled, onSubmit }: VideoFormProps) {
  const { data: library } = useLibrary();
  const formRef = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState<VideoFormValues>(() => {
    const draft = readFormDraft();
    const same = draft?.dialog.type === dialog.type && draft.dialog.youtubeId === dialog.youtubeId;
    return same ? draft.values : initial;
  });
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    writeFormDraft(dialog, values);
    return clearFormDraft;
  }, [dialog, values]);

  const set = (patch: Partial<VideoFormValues>) => setValues({ ...values, ...patch });
  const { songTitle, artist, instruments } = values;
  // 候補から選ばなくても、名前・読み・別名が同じなら既存のアーティストにする
  const known = library ? exactArtist(library, artist.name) : null;
  const resolved = artist.id !== null ? { id: artist.id, name: artist.name } : known;
  const isNew = library !== undefined && !resolved && artist.name.trim() !== '';
  const errors = {
    songTitle: songTitle.trim() === '' ? t.needSong : undefined,
    artist: !resolved && normalize(artist.name) === '' ? t.needArtist : undefined,
    instruments: instruments.length === 0 ? t.needInstrument : undefined,
  };

  const submit = () => {
    setSubmitted(true);
    if (errors.songTitle || errors.artist || errors.instruments) {
      // エラーの表示が付いてから、最初の欄へ移る
      requestAnimationFrame(() =>
        formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }
    const aliases = [
      ...new Set(
        values.aliases
          .split(/[、,，]/)
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    ].slice(0, 10);
    onSubmit({
      songTitle: songTitle.trim(),
      artist: resolved
        ? { id: resolved.id }
        : {
            name: artist.name.trim(),
            ...(values.kana.trim() && { kana: values.kana.trim() }),
            ...(aliases.length > 0 && { aliases }),
          },
      instruments,
    });
  };

  return (
    <form
      ref={formRef}
      id={id}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <fieldset disabled={disabled} className="flex flex-col gap-4">
        <TextField
          label={t.song}
          required
          auto={auto && songTitle !== '' && songTitle === initial.songTitle}
          autoComplete="off"
          maxLength={100}
          value={songTitle}
          error={submitted ? errors.songTitle : undefined}
          onChange={(e) => set({ songTitle: e.target.value })}
        />
        <ArtistField
          library={library}
          value={artist}
          resolved={resolved}
          auto={!!auto && artist.name !== '' && artist.name === initial.artist.name}
          error={submitted ? errors.artist : undefined}
          onChange={(next) => set({ artist: next })}
        />
        {isNew && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              label={t.kana}
              autoComplete="off"
              maxLength={100}
              placeholder={t.kanaExample}
              value={values.kana}
              onChange={(e) => set({ kana: e.target.value })}
            />
            <TextField
              label={t.aliases}
              autoComplete="off"
              maxLength={300}
              placeholder={t.aliasesExample}
              value={values.aliases}
              onChange={(e) => set({ aliases: e.target.value })}
            />
          </div>
        )}
        <InstrumentChoices
          options={INSTRUMENTS}
          value={instruments}
          error={submitted ? errors.instruments : undefined}
          onChange={(next) => set({ instruments: next })}
        />
      </fieldset>
    </form>
  );
}

interface InstrumentChoicesProps {
  options: readonly Instrument[];
  value: Instrument[];
  error?: string;
  onChange: (value: Instrument[]) => void;
}

export function InstrumentChoices({ options, value, error, onChange }: InstrumentChoicesProps) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-body font-bold">
        {t.instruments}
        <span aria-hidden> *</span>
      </legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {options.map((i) => (
          <ChoiceRow
            key={i}
            type="checkbox"
            label={INSTRUMENT_VIEW[i].label}
            aria-invalid={error ? true : undefined}
            checked={value.includes(i)}
            onChange={(e) =>
              onChange(e.target.checked ? [...value, i] : value.filter((v) => v !== i))
            }
          />
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-meta text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}
