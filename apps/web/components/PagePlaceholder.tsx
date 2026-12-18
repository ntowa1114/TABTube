import { copy } from '@/lib/copy';

/** P5 の途中の仮の中身。各画面の PR で置き換える */
export function PagePlaceholder({ title }: { title: string }) {
  return (
    <>
      <h1 className="text-title font-bold">{title}</h1>
      <p className="mt-4 text-body text-muted">{copy.comingSoon}</p>
    </>
  );
}
