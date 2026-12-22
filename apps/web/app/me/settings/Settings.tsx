'use client';

import { Keyboard, LogOut, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { PageHeading } from '@/components/PageHeading';
import { ShortcutsDialog } from '@/components/player/ShortcutsDialog';
import { Button } from '@/components/ui/Button';
import { ChoiceChips } from '@/components/ui/Form';
import { copy } from '@/lib/copy';
import { useStoredValue, type StoredValue } from '@/lib/stored-value';
import { MOTIONS, motionSetting, THEMES, themeSetting } from '@/lib/theme';
import { DeleteAccountDialog } from './DeleteAccountDialog';
import { SpeedListEditor } from './SpeedListEditor';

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

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-5 rounded-control border border-border p-4 lg:p-5">
      <h2 className="text-section font-bold">{title}</h2>
      {children}
    </section>
  );
}

const t = copy.settings;

/** S-07 設定 */
export function Settings() {
  const { status, signIn, signOut } = useAuth();
  const [leaving, setLeaving] = useState(false);
  const [open, setOpen] = useState<'shortcuts' | 'delete' | null>(null);
  const close = () => setOpen(null);
  return (
    <div className="flex flex-col gap-5">
      <PageHeading
        title={copy.titles.settings}
        description={status === 'signedIn' ? t.descriptionSynced : t.descriptionLocal}
      />
      <Card title={t.display}>
        <Choice legend={t.theme} options={THEMES} labels={t.themes} store={themeSetting} />
        <Choice legend={t.motion} options={MOTIONS} labels={t.motions} store={motionSetting} />
      </Card>
      <Card title={t.playback}>
        <SpeedListEditor />
      </Card>
      {status === 'guest' && (
        <Card title={t.account}>
          <p className="text-body text-muted">{t.loginToSync}</p>
          <div className="flex flex-col items-start gap-3">
            <Button variant="secondary" icon={Keyboard} onClick={() => setOpen('shortcuts')}>
              {copy.shortcuts.title}
            </Button>
            <Button variant="primary" onClick={() => void signIn().catch(() => undefined)}>
              {copy.nav.login}
            </Button>
          </div>
        </Card>
      )}
      {status === 'signedIn' && (
        <Card title={t.account}>
          <div className="flex flex-col items-start gap-3">
            <Button variant="secondary" icon={Keyboard} onClick={() => setOpen('shortcuts')}>
              {copy.shortcuts.title}
            </Button>
            <Button
              variant="secondary"
              icon={LogOut}
              loading={leaving}
              onClick={() => {
                setLeaving(true);
                signOut().catch(() => setLeaving(false));
              }}
            >
              {t.logout}
            </Button>
            <Button variant="danger" icon={Trash2} onClick={() => setOpen('delete')}>
              {t.deleteAccount}
            </Button>
          </div>
        </Card>
      )}
      {open === 'shortcuts' && <ShortcutsDialog onClose={close} />}
      {open === 'delete' && <DeleteAccountDialog onClose={close} />}
    </div>
  );
}
