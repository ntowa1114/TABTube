import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';

export type PanelTab = 'sections' | 'tools';

const TABS: readonly { value: PanelTab; label: string }[] = [
  { value: 'sections', label: copy.player.sections },
  { value: 'tools', label: copy.player.tools },
];

/** 右の列の「区間」と「ツール」の切り替え */
export function PanelTabs({ tab, onChange }: { tab: PanelTab; onChange: (tab: PanelTab) => void }) {
  return (
    <div role="tablist" aria-label={copy.player.tabs} className="grid grid-cols-2 gap-2 p-3 pb-0">
      {TABS.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          role="tab"
          id={`panel-tab-${value}`}
          aria-selected={tab === value}
          aria-controls="panel-body"
          onClick={() => onChange(value)}
          className={cx(
            'flex h-10 items-center justify-center rounded-control border text-body font-bold',
            tab === value
              ? 'border-accent/30 bg-accent-subtle text-accent'
              : 'border-border text-muted hover:bg-surface hover:text-fg',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
