import Link from 'next/link';
import type { ReactNode } from 'react';
import { copy } from '@/lib/copy';

export interface LegalSection {
  id: string;
  title: string;
  body: ReactNode;
}

/** S-09・S-10。目次つきの長文ページ */
export function LegalPage({
  title,
  updated,
  intro,
  sections,
}: {
  title: string;
  updated: string;
  intro: ReactNode;
  sections: readonly LegalSection[];
}) {
  return (
    <article className="mx-auto max-w-[720px] text-item leading-[1.8] wrap-anywhere [&_li]:mt-1 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-6">
      <h1 className="text-title font-bold">{title}</h1>
      <p className="text-body text-muted">{copy.legal.updated(updated)}</p>
      {intro}
      <nav
        aria-label={copy.legal.contents}
        className="mt-6 rounded-control border border-border bg-surface p-5"
      >
        <h2 className="text-body font-bold">{copy.legal.contents}</h2>
        <ol className="mt-2 text-body">
          {sections.map(({ id, title: heading }, i) => (
            <li key={id}>
              <a
                href={`#${id}`}
                className="inline-block py-1 text-accent hover:underline pointer-coarse:py-2"
              >
                {i + 1}. {heading}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      {sections.map(({ id, title: heading, body }, i) => (
        <section key={id} id={id} className="mt-10 scroll-mt-20">
          <h2 className="text-section font-bold">
            {i + 1}. {heading}
          </h2>
          {body}
        </section>
      ))}
      <p className="mt-10! border-t border-border pt-4 text-meta text-muted">
        {copy.legal.youtubeApi}
      </p>
    </article>
  );
}

const linkClass = 'text-accent underline';

export const Ext = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer" className={linkClass}>
    {children}
  </a>
);

export const Int = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} className={linkClass}>
    {children}
  </Link>
);

/** 運営者の連絡先。規約とポリシーの両方に載せる */
export function Contact() {
  return (
    <ul>
      <li>運営者：tato</li>
      <li>
        メール：<Ext href="mailto:tato4dev+inquiry@gmail.com">tato4dev+inquiry@gmail.com</Ext>
      </li>
      <li>
        X：<Ext href="https://x.com/tato4_14">@tato4_14</Ext>
      </li>
    </ul>
  );
}
