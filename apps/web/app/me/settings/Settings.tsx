'use client';

import { Check, LogOut } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { Button } from '@/components/ui/Button';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import { useStoredValue, type StoredValue } from '@/lib/stored-value';
import { MOTIONS, motionSetting, THEMES, themeSetting } from '@/lib/theme';

interface ChoiceProps<T extends string> {
  name: string;
  legend: string;
  options: readonly T[];
  labels: Record<T, string>;
  store: StoredValue<T>;
}

function Choice<T extends string>({ name, legend, options, labels, store }: ChoiceProps<T>) {
  const value = useStoredValue(store);
  return (
    <fieldset>
      <legend className="mb-2 text-body font-bold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option}
            className={cx(
              'inline-flex h-10 cursor-pointer items-center gap-2 rounded-control px-4 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent pointer-coarse:h-11',
              option === value
                ? 'bg-accent-subtle font-semibold text-fg inset-ring-2 inset-ring-accent'
                : 'border border-border bg-bg text-muted hover:bg-surface',
            )}
          >
            <input
              type="radio"
              name={name}
              value={option}
              checked={option === value}
              onChange={() => store.set(option)}
              className="sr-only"
            />
            {option === value && <Check size={14} aria-hidden />}
            {labels[option]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** S-07 のうち、テーマ・動き・ログアウト。残りは P5-6 で足す */
export function Settings() {
  const { signOut } = useAuth();
  const [leaving, setLeaving] = useState(false);
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-title font-bold">{copy.titles.settings}</h1>
      <Choice
        name="theme"
        legend={copy.settings.theme}
        options={THEMES}
        labels={copy.settings.themes}
        store={themeSetting}
      />
      <Choice
        name="motion"
        legend={copy.settings.motion}
        options={MOTIONS}
        labels={copy.settings.motions}
        store={motionSetting}
      />
      <Button
        variant="secondary"
        icon={LogOut}
        loading={leaving}
        className="self-start"
        onClick={() => {
          setLeaving(true);
          signOut().catch(() => setLeaving(false));
        }}
      >
        {copy.settings.logout}
      </Button>
    </div>
  );
}
