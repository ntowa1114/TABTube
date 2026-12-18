'use client';

import { LogOut } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { Button } from '@/components/ui/Button';
import { ChoiceChips } from '@/components/ui/Form';
import { copy } from '@/lib/copy';
import { useStoredValue, type StoredValue } from '@/lib/stored-value';
import { MOTIONS, motionSetting, THEMES, themeSetting } from '@/lib/theme';

interface ChoiceProps<T extends string> {
  legend: string;
  options: readonly T[];
  labels: Record<T, string>;
  store: StoredValue<T>;
}

function Choice<T extends string>({ legend, options, labels, store }: ChoiceProps<T>) {
  return (
    <ChoiceChips
      legend={legend}
      options={options.map((value) => ({ value, label: labels[value] }))}
      value={useStoredValue(store)}
      onChange={store.set}
    />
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
        legend={copy.settings.theme}
        options={THEMES}
        labels={copy.settings.themes}
        store={themeSetting}
      />
      <Choice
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
