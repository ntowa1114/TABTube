'use client';

import { formatTime } from '@tabtube/shared';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { Button, buttonClass } from '@/components/ui/Button';
import { InlineError } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { copy } from '@/lib/copy';
import { player } from '@/lib/player/controller';
import { same, type Draft } from '@/lib/player/draft';
import type { Loop, useLoopMutations } from '@/lib/use-loop-mutations';
import { useIsDesktop } from '@/lib/use-url';

const t = copy.player;
const inputClass =
  'w-full rounded-control border border-border bg-bg px-3 text-item placeholder:text-muted focus:border-accent focus:inset-ring focus:inset-ring-accent focus:outline-none lg:text-body';

interface DraftCardProps {
  draft: Draft<Loop>;
  /** 名前が空のときに付く番号 */
  nextNumber: number;
  mutations: ReturnType<typeof useLoopMutations>;
  /** 保存の操作へフォーカスを移してほしいとき（S キー、ログインから戻ったとき） */
  focusRequested: boolean;
  onFocused: () => void;
  onLogin: () => void;
}

/** まだ保存していない区間。「保存した区間」のすぐ上に、点線の枠で出す */
export function DraftCard(props: DraftCardProps) {
  const { draft, nextNumber, mutations, focusRequested, onFocused, onLogin } = props;
  const { status } = useAuth();
  const toast = useToast();
  const desktop = useIsDesktop();
  const ref = useRef<HTMLElement>(null);
  const [name, setName] = useState('');
  const [memo, setMemo] = useState<string | null>(null);
  const { create, update } = mutations;

  useEffect(() => {
    if (!focusRequested || draft.kind === 'half') return;
    const card = ref.current;
    card?.querySelector<HTMLElement>('input, button')?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: desktop ? 'nearest' : 'start' });
    onFocused();
  }, [focusRequested, draft.kind, desktop, onFocused]);

  if (draft.kind === 'half') {
    return (
      <section className={boxClass} aria-label={t.draft}>
        <p className="text-body">
          <span className="font-bold">{t.draft}</span>
          <span className="ml-2 text-muted">{t.setNext[draft.next]}</span>
        </p>
      </section>
    );
  }

  const { a, b } = draft;
  const range = (
    <span className="tabular ml-auto shrink-0 text-[13px] font-bold">
      {formatTime(a)}〜{formatTime(b)}
    </span>
  );

  if (draft.kind === 'changed') {
    const { loop } = draft;
    return (
      <section ref={ref} className={boxClass} aria-label={t.draft}>
        <p className="flex items-center gap-3 text-body">
          <span className="truncate font-bold">{t.changed(loop.name || t.sections)}</span>
          {range}
        </p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button
            variant="primary"
            className="px-2!"
            onClick={() => {
              update.mutate({ loopId: loop.loopId, patch: { startSec: a, endSec: b } });
              toast({ message: copy.toast.saved });
            }}
          >
            {t.overwriteShort}
          </Button>
          <Button variant="secondary" className="px-2!" onClick={() => player.setLoopId(null)}>
            {t.saveAsNew}
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section ref={ref} className={boxClass} aria-label={t.draft}>
      <p className="flex items-center gap-3 text-body">
        <span className="font-bold">{t.draft}</span>
        {range}
      </p>
      {status === 'signedIn' ? (
        <form
          className="mt-2 flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (create.isPending) return;
            create.mutate(
              { name: name.trim(), memo: (memo ?? '').trim(), startSec: a, endSec: b },
              {
                onSuccess: (loop) => {
                  // 保存を待つ間に次の区間を決め始めていたら、そちらを残す
                  const now = player.store.get();
                  if (now.a !== null && now.b !== null && same(now.a, a) && same(now.b, b)) {
                    player.setLoopId(loop.loopId);
                  }
                  toast({ message: copy.toast.saved });
                },
              },
            );
          }}
        >
          <div className="flex gap-2">
            <input
              aria-label={t.name}
              autoComplete="off"
              maxLength={30}
              placeholder={t.sectionName(nextNumber)}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={`${inputClass} h-10 min-w-0 flex-1 pointer-coarse:h-11`}
            />
            <Button type="submit" variant="primary" loading={create.isPending}>
              {t.save}
            </Button>
          </div>
          {memo === null ? (
            <button
              type="button"
              onClick={() => setMemo('')}
              className={buttonClass('ghost', 'sm', 'h-6 self-start px-0! text-meta')}
            >
              {t.addMemo}
            </button>
          ) : (
            <textarea
              autoFocus
              aria-label={t.memo}
              placeholder={t.memo}
              rows={2}
              maxLength={200}
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              className={`${inputClass} py-2`}
            />
          )}
          {create.error && (
            <InlineError
              message={'code' in create.error ? create.error.message : copy.errors.saveFailed}
            />
          )}
        </form>
      ) : (
        <Button
          variant="primary"
          className="mt-2 w-full"
          disabled={status === 'loading'}
          onClick={onLogin}
        >
          {t.loginToSave}
        </Button>
      )}
    </section>
  );
}

// スマホでは動画と操作ボタンが上に固定されているので、その下に見えるようにする
const boxClass =
  'tall:scroll-mt-[calc(100vw*9/16+196px)] mx-3 mt-3 shrink-0 rounded-control border border-dashed border-accent bg-accent-subtle/50 p-3';
