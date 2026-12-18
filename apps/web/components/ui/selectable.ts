import { cx } from '@/lib/cx';

/** 選択中の表示（01 §2）：面＋2px の枠。左の Check アイコンは使う側で付ける */
export function selectableClass(selected: boolean, className?: string): string {
  return cx(
    selected
      ? 'bg-accent-subtle font-semibold text-fg inset-ring-2 inset-ring-accent'
      : 'bg-bg text-muted inset-ring inset-ring-border hover:bg-surface',
    className,
  );
}
