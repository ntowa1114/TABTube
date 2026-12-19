'use client';

import { Check, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, type KeyboardEvent, type RefObject } from 'react';
import { cx } from '@/lib/cx';
import { Popover } from './Popover';

export interface MenuItem {
  id: string;
  label: string;
  icon?: LucideIcon;
  danger?: boolean;
  /** 選択式のメニュー（並び順など）で使う */
  checked?: boolean;
  onSelect: () => void;
}

interface MenuProps {
  label: string;
  items: MenuItem[];
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  align?: 'start' | 'end';
  /** 一覧の高さの上限（px）。下に収めて、上へ出さないようにする */
  maxHeight?: number;
}

/** 押した要素の下に出すメニュー。上下・Home・End で移動し、Enter で選ぶ */
export function Menu({ label, items, anchorRef, onClose, align = 'end', maxHeight }: MenuProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const buttons = () =>
    Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? []);

  useEffect(() => {
    const list = listRef.current;
    const checked = list?.querySelector<HTMLButtonElement>('[aria-checked="true"]');
    (checked ?? list?.querySelector('button'))?.focus();
  }, []);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Tab') {
      anchorRef.current?.focus();
      onClose();
      return;
    }
    const all = buttons();
    const now = all.indexOf(document.activeElement as HTMLButtonElement);
    const next = {
      ArrowDown: (now + 1) % all.length,
      ArrowUp: (now - 1 + all.length) % all.length,
      Home: 0,
      End: all.length - 1,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    all[next]?.focus();
  };

  return (
    <Popover anchorRef={anchorRef} onClose={onClose} side="bottom" align={align} className="p-1">
      <div
        ref={listRef}
        role="menu"
        aria-label={label}
        style={maxHeight === undefined ? undefined : { maxHeight }}
        onKeyDown={onKeyDown}
        className="flex max-h-[min(50dvh,360px)] max-w-[min(340px,calc(100vw-2rem))] min-w-45 flex-col overflow-y-auto"
      >
        {items.map(({ id, label: text, icon: Icon, danger, checked, onSelect }) => (
          <button
            key={id}
            type="button"
            role={checked === undefined ? 'menuitem' : 'menuitemradio'}
            aria-checked={checked}
            tabIndex={-1}
            onClick={() => {
              // 先にフォーカスを戻すと、選んだ結果で開くモーダルも正しい場所へ戻せる
              anchorRef.current?.focus();
              onClose();
              onSelect();
            }}
            className={cx(
              'flex h-9 shrink-0 items-center gap-2 rounded-control px-3 text-left text-body hover:bg-surface focus-visible:-outline-offset-2 pointer-coarse:h-11',
              danger && 'text-danger',
              checked && 'font-semibold',
            )}
          >
            {checked !== undefined && (
              <Check size={14} aria-hidden className={checked ? undefined : 'invisible'} />
            )}
            {Icon && <Icon size={16} aria-hidden className={danger ? undefined : 'text-muted'} />}
            <span className="truncate">{text}</span>
          </button>
        ))}
      </div>
    </Popover>
  );
}
