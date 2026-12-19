import { GripVertical } from 'lucide-react';
import type { GripProps } from '@/lib/use-sortable';
import { copy } from '@/lib/copy';

/** 並べ替えのつまみ（useSortable と組で使う） */
export function Grip({ name, ...handlers }: GripProps & { name: string }) {
  return (
    <button
      type="button"
      aria-label={copy.sortRow(name)}
      title={copy.sortHint}
      className="flex h-11 w-9 shrink-0 cursor-grab touch-none items-center justify-center text-muted active:cursor-grabbing pointer-coarse:w-11"
      {...handlers}
    >
      <GripVertical size={16} aria-hidden />
    </button>
  );
}
