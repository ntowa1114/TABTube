'use client';

import { Check } from 'lucide-react';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import { selectableClass } from './selectable';

const inputClass =
  'w-full rounded-control border border-border bg-bg px-3 text-item placeholder:text-muted focus:border-accent focus:inset-ring focus:inset-ring-accent focus:outline-none aria-invalid:border-danger lg:text-body';

interface FieldProps {
  label: string;
  required?: boolean;
  /** 動画のタイトルなどから自動で入れた値 */
  auto?: boolean;
  error?: string;
  hint?: ReactNode;
}

function Field({
  id,
  label,
  required,
  auto,
  error,
  hint,
  children,
}: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-body font-bold">
          {label}
          {required && <span aria-hidden> *</span>}
        </label>
        {auto && (
          <span className="rounded-pill bg-accent-subtle px-2 text-meta text-accent">
            {copy.form.auto}
          </span>
        )}
      </div>
      {children}
      {(error || hint) && (
        <div className="flex justify-between gap-3 text-meta">
          <p id={`${id}-error`} role={error ? 'alert' : undefined} className="text-danger">
            {error}
          </p>
          {hint && <div className="shrink-0 text-muted">{hint}</div>}
        </div>
      )}
    </div>
  );
}

type TextFieldProps = FieldProps & Omit<ComponentProps<'input'>, 'id' | 'required'>;

// iOS は 16px 未満の入力欄で画面を拡大するので、スマホの文字は 16px にしている
export function TextField({
  label,
  required,
  auto,
  error,
  hint,
  className,
  ...rest
}: TextFieldProps) {
  const id = useId();
  return (
    <Field id={id} {...{ label, required, auto, error, hint }}>
      <input
        {...rest}
        id={id}
        aria-required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={cx(inputClass, 'h-11 lg:h-10', className)}
      />
    </Field>
  );
}

type TextAreaProps = Omit<FieldProps, 'hint'> &
  Omit<ComponentProps<'textarea'>, 'id' | 'required' | 'value'> & {
    value: string;
    maxLength: number;
  };

/** 右下に「0 / 200」を出す複数行の入力欄 */
export function TextArea({ label, required, auto, error, className, ...rest }: TextAreaProps) {
  const id = useId();
  return (
    <Field
      id={id}
      {...{ label, required, auto, error }}
      hint={`${rest.value.length} / ${rest.maxLength}`}
    >
      <textarea
        rows={3}
        {...rest}
        id={id}
        aria-required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={cx(inputClass, 'resize-y py-2', className)}
      />
    </Field>
  );
}

interface ChoiceRowProps extends Omit<ComponentProps<'input'>, 'type' | 'children'> {
  type: 'checkbox' | 'radio';
  label: ReactNode;
  description?: ReactNode;
}

/** 行全体を押せるチェックボックス・ラジオ。選択中は行に選択ルールを当てる */
export function ChoiceRow({ type, label, description, className, ...rest }: ChoiceRowProps) {
  return (
    <label
      className={selectableClass(
        rest.checked === true,
        cx(
          // relative がないと、隠した input の位置がずれ、押したときにダイアログごと動く
          'relative flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-3 py-2 text-body has-disabled:cursor-not-allowed has-disabled:opacity-50',
          'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent',
          className,
        ),
      )}
    >
      <input {...rest} type={type} className="peer sr-only" />
      <span
        aria-hidden
        className={cx(
          'inline-flex size-4.5 shrink-0 items-center justify-center border',
          type === 'radio' ? 'rounded-pill' : 'rounded-[4px]',
          rest.checked ? 'border-accent bg-accent text-bg' : 'border-muted bg-bg',
        )}
      >
        {rest.checked && <Check size={12} strokeWidth={3} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-fg">{label}</span>
        {description && (
          <span className="block text-meta font-normal text-muted">{description}</span>
        )}
      </span>
    </label>
  );
}

interface ChoiceChipsProps<T extends string> {
  legend: string;
  /** 見出しを画面に出さず、読み上げだけにする */
  hideLegend?: boolean;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** 幅いっぱいに等分する（セグメント） */
  segmented?: boolean;
}

/** 横に並べて1つを選ぶ。設定の選択肢と、2〜3等分のセグメントに使う */
export function ChoiceChips<T extends string>({
  legend,
  hideLegend,
  options,
  value,
  onChange,
  segmented,
}: ChoiceChipsProps<T>) {
  const name = useId();
  return (
    <fieldset>
      <legend className={hideLegend ? 'sr-only' : 'mb-2 text-body font-bold'}>{legend}</legend>
      <div className={cx('flex gap-2', !segmented && 'flex-wrap')}>
        {options.map((option) => (
          <label
            key={option.value}
            className={selectableClass(
              option.value === value,
              cx(
                'relative inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-control px-4 text-body pointer-coarse:h-11',
                'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent',
                segmented && 'flex-1',
              ),
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.value === value && <Check size={14} aria-hidden />}
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
