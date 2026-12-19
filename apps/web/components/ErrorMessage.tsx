import type { ReactNode } from 'react';

/** S-11 ページ全体のエラー。画面の中央に出す */
export function ErrorMessage({
  mark,
  title,
  description,
  children,
}: {
  mark: ReactNode;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center px-4 text-center">
      <div aria-hidden className="text-hero font-bold text-muted">
        {mark}
      </div>
      <h1 className="mt-3 text-section font-bold">{title}</h1>
      {description && <p className="mt-2 text-body text-muted">{description}</p>}
      <div className="mt-6 flex flex-wrap justify-center gap-2">{children}</div>
    </div>
  );
}
