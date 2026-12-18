import { House, LogIn, Search, SquarePlay, User, type LucideIcon } from 'lucide-react';
import { copy } from './copy';

export type TabId = 'home' | 'search' | 'player' | 'me';

export interface Tab {
  id: TabId;
  href: string;
  label: string;
  icon: LucideIcon;
  /** 未ログインのときの表示 */
  guest?: { label: string; icon: LucideIcon };
}

export const TABS: readonly Tab[] = [
  { id: 'home', href: '/home/', label: copy.nav.home, icon: House },
  { id: 'search', href: '/search/', label: copy.nav.search, icon: Search },
  { id: 'player', href: '/watch/', label: copy.nav.player, icon: SquarePlay },
  {
    id: 'me',
    href: '/me/',
    label: copy.nav.me,
    icon: User,
    guest: { label: copy.nav.login, icon: LogIn },
  },
];

interface Route {
  title: string;
  tab?: TabId;
}

const ROUTES: Record<string, Route> = {
  '/home': { title: copy.nav.home, tab: 'home' },
  '/search': { title: copy.nav.search, tab: 'search' },
  '/artist': { title: copy.titles.artist, tab: 'search' },
  '/watch': { title: copy.nav.player, tab: 'player' },
  '/me': { title: copy.nav.me, tab: 'me' },
  '/me/settings': { title: copy.titles.settings, tab: 'me' },
  '/playlist': { title: copy.titles.playlist, tab: 'me' },
  '/terms': { title: copy.titles.terms },
  '/privacy': { title: copy.titles.privacy },
};

/** 末尾のスラッシュの有無をそろえる（/home/ → /home） */
export function normalizePath(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
}

export function routeOf(pathname: string): Route | undefined {
  return ROUTES[normalizePath(pathname)];
}
