'use client';

import { formatTime } from '@tabtube/shared';
import type { UseQueryResult } from '@tanstack/react-query';
import { generateKeyBetween } from 'fractional-indexing';
import { Bookmark, Ellipsis, GripVertical, Pencil, Replace, Trash2 } from 'lucide-react';
import { useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { Button } from '@/components/ui/Button';
import { TextArea, TextField } from '@/components/ui/Form';
import { IconButton } from '@/components/ui/IconButton';
import { Menu } from '@/components/ui/Menu';
import { Popover } from '@/components/ui/Popover';
import { InlineError, Skeleton } from '@/components/ui/States';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import { player, usePlayer } from '@/lib/player/controller';
import { useIsDesktop } from '@/lib/use-url';
import { useLoopMutations, type Loop } from '@/lib/use-loop-mutations';

interface SectionsPanelProps {
  youtubeId: string;
  loops: UseQueryResult<Loop[]>;
  disabled: boolean;
  saving: boolean;
  onSave: () => void;
  onSaved: () => void;
}

const t = copy.player;

/** 右の列の「保存した区間」 */
export function SectionsPanel(props: SectionsPanelProps) {
  const { youtubeId, loops, disabled, saving, onSave, onSaved } = props;
  const { status, signIn } = useAuth();
  const { create, update, remove } = useLoopMutations(youtubeId);
  const saveRef = useRef<HTMLButtonElement>(null);
  const complete = usePlayer((s) => s.a !== null && s.b !== null);
  const items = loops.data ?? [];

  return (
    <>
      <div className="grid grid-cols-2 gap-2 p-3 pb-0">
        <p className="flex h-10 items-center justify-center rounded-control border border-accent/30 bg-accent-subtle text-body font-bold text-accent">
          {t.sections}
        </p>
        <p
          aria-disabled="true"
          className="flex h-10 items-center justify-center rounded-control border border-border text-body font-bold text-muted"
        >
          {t.tools}
          <span className="text-meta font-normal">{t.soon}</span>
        </p>
      </div>
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-4 text-body">
        <Bookmark size={16} aria-hidden />
        <h2 className="font-bold">{t.savedSections}</h2>
        {loops.data && (
          <span className="ml-auto text-muted">{copy.library.count(items.length)}</span>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {status === 'guest' ? (
          <div className="p-4 text-body text-muted">
            <p>{t.loginSections}</p>
            <Button
              variant="ghost"
              className="-ml-4"
              onClick={() => void signIn().catch(() => undefined)}
            >
              {copy.nav.login}
            </Button>
          </div>
        ) : loops.isError && !loops.data ? (
          <div className="p-4">
            <InlineError message={copy.errors.server} onRetry={() => void loops.refetch()} />
          </div>
        ) : !loops.data ? (
          <div className="flex flex-col gap-2 p-4">
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
        ) : items.length === 0 ? (
          <div className="p-4 text-body">
            <p className="font-bold">{t.noSections}</p>
            <p className="mt-1 text-muted">{t.noSectionsHint}</p>
          </div>
        ) : (
          <SectionList
            loops={items}
            disabled={disabled}
            onMove={(loopId, pos) => update.mutate({ loopId, patch: { pos } })}
            onEdit={(loopId, patch) => update.mutate({ loopId, patch })}
            onDelete={(loop) => remove.mutate(loop)}
          />
        )}
      </div>

      <div className="p-4">
        <Button
          ref={saveRef}
          variant="secondary"
          icon={Bookmark}
          className="h-11 w-full"
          title={`${t.saveSection}（S）`}
          disabled={!complete || disabled || status === 'loading'}
          onClick={() => (saving ? onSaved() : onSave())}
        >
          {t.saveSection}
        </Button>
      </div>
      {saving && (
        <SectionForm
          title={t.saveSection}
          anchorRef={saveRef}
          placeholder={t.sectionName(items.length + 1)}
          pending={create.isPending}
          error={create.error}
          onClose={() => {
            create.reset();
            onSaved();
          }}
          onSubmit={({ name, memo }) => {
            const { a, b } = player.store.get();
            if (a === null || b === null) return;
            create.mutate(
              { name, memo, startSec: a, endSec: b },
              {
                onSuccess: (loop) => {
                  player.setLoopId(loop.loopId);
                  onSaved();
                },
              },
            );
          }}
        />
      )}
    </>
  );
}

interface SectionListProps {
  loops: Loop[];
  disabled: boolean;
  onMove: (loopId: string, pos: string) => void;
  onEdit: (loopId: string, patch: Partial<Loop>) => void;
  onDelete: (loop: Loop) => void;
}

/** from 番目を to 番目へ動かしたときの並び順の値。前後の間に入る文字列を作る */
export function movedPos(loops: readonly { pos: string }[], from: number, to: number): string {
  const rest = loops.filter((_, i) => i !== from);
  return generateKeyBetween(rest[to - 1]?.pos ?? null, rest[to]?.pos ?? null);
}

function SectionList({ loops, disabled, onMove, onEdit, onDelete }: SectionListProps) {
  const listRef = useRef<HTMLOListElement>(null);
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);

  const order = loops.map((loop, i) => ({ loop, i }));
  if (drag) order.splice(drag.to, 0, ...order.splice(drag.from, 1));

  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= loops.length) return;
    onMove(loops[from]!.loopId, movedPos(loops, from, to));
  };
  const indexAt = (clientY: number) => {
    const rows = Array.from(listRef.current?.children ?? []);
    const found = rows.findIndex((row) => clientY < row.getBoundingClientRect().bottom);
    return found === -1 ? rows.length - 1 : found;
  };

  return (
    <ol ref={listRef}>
      {order.map(({ loop, i }, shown) => (
        <SectionRow
          key={loop.loopId}
          loop={loop}
          number={shown + 1}
          disabled={disabled}
          dragging={drag?.from === i}
          onEdit={(patch) => onEdit(loop.loopId, patch)}
          onDelete={() => onDelete(loop)}
          grip={{
            onPointerDown: (e) => {
              if (e.button !== 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              setDrag({ from: i, to: i });
            },
            onPointerMove: (e) => {
              if (drag) setDrag({ ...drag, to: indexAt(e.clientY) });
            },
            onPointerUp: () => {
              if (drag) move(drag.from, drag.to);
              setDrag(null);
            },
            onPointerCancel: () => setDrag(null),
            onKeyDown: (e) => {
              if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
              e.preventDefault();
              move(i, i + (e.key === 'ArrowUp' ? -1 : 1));
            },
          }}
        />
      ))}
    </ol>
  );
}

interface SectionRowProps {
  loop: Loop;
  number: number;
  disabled: boolean;
  dragging: boolean;
  onEdit: (patch: Partial<Loop>) => void;
  onDelete: () => void;
  grip: {
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => void;
    onPointerMove: (e: PointerEvent) => void;
    onPointerUp: () => void;
    onPointerCancel: () => void;
    onKeyDown: (e: KeyboardEvent) => void;
  };
}

function SectionRow({ loop, number, disabled, dragging, onEdit, onDelete, grip }: SectionRowProps) {
  const menuRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<'menu' | 'edit' | null>(null);
  const current = usePlayer((s) => s.loopId === loop.loopId);
  const complete = usePlayer((s) => s.a !== null && s.b !== null);
  const name = loop.name || t.sectionName(number);
  return (
    <li
      className={cx(
        'relative flex min-h-[55px] items-center border-b border-border pr-2 hover:bg-surface',
        (current || dragging) && 'bg-accent-subtle hover:bg-accent-subtle',
      )}
    >
      <button
        type="button"
        aria-label={t.sort(name)}
        title={t.sortHint}
        className="flex h-11 w-9 shrink-0 cursor-grab touch-none items-center justify-center text-muted active:cursor-grabbing pointer-coarse:w-11"
        {...grip}
      >
        <GripVertical size={16} aria-hidden />
      </button>
      <button
        type="button"
        disabled={disabled}
        aria-current={current || undefined}
        title={number <= 9 ? `${name}（${number}）` : name}
        onClick={() => player.loadLoop(loop)}
        className="flex min-w-0 flex-1 items-center gap-3 self-stretch py-1.5 text-left -outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span className="tabular inline-flex size-6 shrink-0 items-center justify-center rounded-[4px] border border-border bg-bg text-meta">
          {number}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body leading-5 font-bold">{name}</span>
          {loop.memo && (
            <span className="block truncate text-meta leading-4 text-muted">{loop.memo}</span>
          )}
        </span>
        <span className="tabular shrink-0 text-[13px]">
          {formatTime(loop.startSec)}〜{formatTime(loop.endSec)}
        </span>
      </button>
      <IconButton
        ref={menuRef}
        plain
        size={32}
        icon={Ellipsis}
        label={t.sectionMenu(name)}
        aria-haspopup="menu"
        aria-expanded={open === 'menu'}
        onClick={() => setOpen(open === 'menu' ? null : 'menu')}
      />
      {open === 'menu' && (
        <Menu
          label={t.sectionMenu(name)}
          anchorRef={menuRef}
          onClose={() => setOpen(null)}
          items={[
            { id: 'edit', label: t.editSection, icon: Pencil, onSelect: () => setOpen('edit') },
            ...(complete
              ? [
                  {
                    id: 'overwrite',
                    label: t.overwrite,
                    icon: Replace,
                    onSelect: () => {
                      const { a, b } = player.store.get();
                      if (a === null || b === null) return;
                      onEdit({ startSec: a, endSec: b });
                      player.setLoopId(loop.loopId);
                    },
                  },
                ]
              : []),
            { id: 'delete', label: t.delete, icon: Trash2, danger: true, onSelect: onDelete },
          ]}
        />
      )}
      {open === 'edit' && (
        <SectionForm
          title={t.editSection}
          anchorRef={menuRef}
          initial={loop}
          placeholder={t.sectionName(number)}
          onClose={() => setOpen(null)}
          onSubmit={(patch) => {
            onEdit(patch);
            setOpen(null);
          }}
        />
      )}
    </li>
  );
}

interface SectionFormProps {
  title: string;
  anchorRef: RefObject<HTMLElement | null>;
  initial?: { name: string; memo: string };
  placeholder: string;
  pending?: boolean;
  error?: Error | null;
  onClose: () => void;
  onSubmit: (value: { name: string; memo: string }) => void;
}

/** 名前とメモの小さなフォーム。動画に重ならないよう、PC は右の列の中、スマホは下からのシートにする */
function SectionForm(props: SectionFormProps) {
  const { title, anchorRef, initial, placeholder, pending, error, onClose, onSubmit } = props;
  const desktop = useIsDesktop();
  const [name, setName] = useState(initial?.name ?? '');
  const [memo, setMemo] = useState(initial?.memo ?? '');
  return (
    <Popover
      anchorRef={anchorRef}
      onClose={onClose}
      side="top"
      align="end"
      role="dialog"
      aria-label={title}
      sheet={!desktop}
      className={
        desktop
          ? 'w-80 p-4'
          : 'rounded-b-none p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] phone-landscape:left-[55%]'
      }
    >
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!pending) onSubmit({ name: name.trim(), memo: memo.trim() });
        }}
      >
        <TextField
          autoFocus
          label={t.name}
          maxLength={30}
          placeholder={placeholder}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <TextArea
          label={t.memo}
          rows={2}
          maxLength={200}
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
        />
        {error && (
          <InlineError message={'code' in error ? error.message : copy.errors.saveFailed} />
        )}
        <Button type="submit" variant="primary" loading={pending}>
          {t.save}
        </Button>
      </form>
    </Popover>
  );
}
