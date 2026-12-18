import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { copy } from '@/lib/copy';

interface SectionHeaderProps {
  title: string;
  more?: { href: string; label?: string };
  /** 右側にリンク以外（並び順など）を置くとき */
  children?: ReactNode;
}

export function SectionHeader({ title, more, children }: SectionHeaderProps) {
  return (
    <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h2 className="text-section font-bold">{title}</h2>
      {more && (
        <Link
          href={more.href}
          aria-label={`${title}：${more.label ?? copy.more}`}
          className="inline-flex shrink-0 items-center gap-1 py-1 text-meta font-bold text-accent hover:underline pointer-coarse:py-3"
        >
          {more.label ?? copy.more}
          <ArrowRight size={14} aria-hidden />
        </Link>
      )}
      {children}
    </div>
  );
}
