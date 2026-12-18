'use client';

import { Search, X } from 'lucide-react';
import { useRef, useState, type Ref } from 'react';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';

interface SearchInputProps {
  value: string;
  /** 日本語の変換中は呼ばない。確定したときに呼ぶ */
  onChange: (value: string) => void;
  onSubmit?: (value: string) => void;
  placeholder?: string;
  size?: 'md' | 'lg';
  autoFocus?: boolean;
  inputRef?: Ref<HTMLInputElement>;
  className?: string;
}

export function SearchInput({
  value,
  onChange,
  onSubmit,
  placeholder = copy.search.placeholder,
  size = 'md',
  autoFocus,
  inputRef,
  className,
}: SearchInputProps) {
  const formRef = useRef<HTMLFormElement>(null);
  // 変換中の文字。確定するまで、親の値とは別に持つ
  const [composing, setComposing] = useState<string | null>(null);
  const shown = composing ?? value;

  return (
    <form
      ref={formRef}
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit?.(shown.trim());
      }}
      className={cx('relative', className)}
    >
      <Search
        size={18}
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
      />
      <input
        ref={inputRef}
        type="search"
        enterKeyHint="search"
        aria-label={copy.search.label}
        placeholder={placeholder}
        autoFocus={autoFocus}
        autoComplete="off"
        maxLength={200}
        value={shown}
        onChange={(e) => {
          if ((e.nativeEvent as InputEvent).isComposing) setComposing(e.target.value);
          else {
            setComposing(null);
            onChange(e.target.value);
          }
        }}
        onCompositionEnd={(e) => {
          setComposing(null);
          onChange(e.currentTarget.value);
        }}
        className={cx(
          'w-full rounded-control border border-border bg-bg pr-11 pl-10 text-item placeholder:text-muted focus:border-accent focus:inset-ring focus:inset-ring-accent focus:outline-none lg:text-body [&::-webkit-search-cancel-button]:hidden',
          size === 'lg' ? 'h-11' : 'h-10 pointer-coarse:h-11',
        )}
      />
      {shown !== '' && (
        <button
          type="button"
          aria-label={copy.search.clear}
          onClick={() => {
            setComposing(null);
            onChange('');
            formRef.current?.querySelector('input')?.focus();
          }}
          className="absolute inset-y-0 right-0 inline-flex w-10 items-center justify-center rounded-control text-muted hover:text-fg"
        >
          <X size={16} aria-hidden />
        </button>
      )}
    </form>
  );
}
