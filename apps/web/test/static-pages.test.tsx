import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ErrorPage from '@/app/error';
import PrivacyPage from '@/app/privacy/page';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import TermsPage from '@/app/terms/page';

afterEach(() => vi.restoreAllMocks());

const hrefs = () => screen.getAllByRole('link').map((a) => a.getAttribute('href'));

it('robots.txt は、AIの収集ボットだけを断り、検索エンジンは通す', () => {
  const [ai, others] = robots().rules as { userAgent: string | string[]; disallow: string }[];
  expect(ai).toMatchObject({
    userAgent: expect.arrayContaining(['GPTBot', 'CCBot']),
    disallow: '/',
  });
  expect(others).toEqual({ userAgent: '*', disallow: '/api/' });
});

it('サイトマップは、本番のドメインの検索に出すページだけを載せる', () => {
  const urls = sitemap().map((entry) => entry.url);
  expect(urls).toContain('https://tab-tube.com/');
  expect(urls.filter((url) => /\/(me|playlist|auth|watch)\//.test(url))).toEqual([]);
  expect(robots().sitemap).toBe('https://tab-tube.com/sitemap.xml');
});

describe('規約とポリシー', () => {
  it.each([
    ['利用規約', TermsPage, 'https://www.youtube.com/t/terms'],
    ['プライバシーポリシー', PrivacyPage, 'https://policies.google.com/privacy'],
  ])('%s に、YouTube の規約が求めるリンクと連絡先がある', (_, Page, required) => {
    const { container } = render(<Page />);
    expect(hrefs()).toContain(required);
    expect(hrefs()).toContain('mailto:tato4dev+inquiry@gmail.com');
    expect(container.textContent).toContain('YouTube API Services');
    // 目次のリンク先がすべてある
    for (const href of hrefs().filter((h) => h?.startsWith('#'))) {
      expect(container.querySelector(href!)).not.toBeNull();
    }
  });
});

describe('エラーページ', () => {
  it('サーバーエラーは、やり直しとホームへ戻るを出す', () => {
    render(<ErrorPage error={new Error('x')} reset={() => {}} />);
    expect(screen.getByRole('heading').textContent).toContain('問題が発生しました');
    expect(screen.getByRole('link', { name: 'ホームへ戻る' })).toBeTruthy();
  });

  it('オフラインなら、通信環境の確認を案内する', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    render(<ErrorPage error={new Error('x')} reset={() => {}} />);
    expect(screen.getByRole('heading').textContent).toContain('接続できませんでした');
  });
});
