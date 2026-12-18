'use client';

import { Hub } from 'aws-amplify/utils';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { onUnauthorized } from '@/lib/api/client';
import {
  rememberLogin,
  takePendingAction,
  type PendingAction,
  type PendingActionType,
} from '@/lib/auth/pending-action';
import { loadUser, startGoogleSignIn, startSignOut, type AuthUser } from '@/lib/auth/session';
import { LoginDialog, ReloginDialog } from './LoginDialogs';

type AuthState =
  | { status: 'loading'; user: null }
  | { status: 'guest'; user: null }
  | { status: 'signedIn'; user: AuthUser };

type AuthContextValue = AuthState & {
  /** Google のログインへ進む。戻り先を省くと今の画面に戻る */
  signIn(options?: { returnTo?: string; action?: PendingAction }): Promise<void>;
  signOut(): Promise<void>;
  /** M-10 を開く */
  askLogin(action: PendingAction): void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const currentUrl = () => window.location.pathname + window.location.search + window.location.hash;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading', user: null });
  const [asked, setAsked] = useState<PendingAction | null>(null);
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const user = await loadUser();
        if (!active) return;
        setState(user ? { status: 'signedIn', user } : { status: 'guest', user: null });
        if (user) setExpired(false);
      } catch {
        // オフラインなどで確かめられないとき。ログイン中だったなら、そのままにする
        if (active) setState((s) => (s.status === 'loading' ? { status: 'guest', user: null } : s));
      }
    };
    void load();
    const off = Hub.listen('auth', ({ payload }) => {
      if (payload.event === 'signedIn') void load();
    });
    window.addEventListener('online', load);
    return () => {
      active = false;
      off();
      window.removeEventListener('online', load);
    };
  }, []);

  // 使っている途中で期限が切れたときだけ M-08 を出す。未ログインの 401 では出さない
  const handleUnauthorized = useEffectEvent(() => {
    if (state.status === 'signedIn') setExpired(true);
  });
  useEffect(() => onUnauthorized(() => handleUnauthorized()), []);

  const signIn = useCallback<AuthContextValue['signIn']>(async ({ returnTo, action } = {}) => {
    rememberLogin(returnTo ?? currentUrl(), action);
    await startGoogleSignIn();
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ ...state, signIn, signOut: startSignOut, askLogin: setAsked }),
    [state, signIn],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      {expired && <ReloginDialog onLogin={() => signIn()} />}
      {asked && state.status === 'guest' && (
        <LoginDialog
          action={asked}
          onLogin={() => signIn({ action: asked })}
          onClose={() => setAsked(null)}
        />
      )}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth は AuthProvider の中で使います');
  return value;
}

/**
 * ログインが必要な操作の入口。
 *   if (!requireAuth({ type: 'toggleFavorite', youtubeId })) return;
 * 未ログインなら M-10 を開いて false を返す。戻ってきたときの続きは usePendingAction で受け取る。
 */
export function useRequireAuth(): (action: PendingAction) => boolean {
  const { status, askLogin } = useAuth();
  return useCallback(
    (action) => {
      if (status === 'signedIn') return true;
      askLogin(action);
      return false;
    },
    [status, askLogin],
  );
}

/** ログインから戻ったとき、ログイン前に押した操作を1回だけ実行する */
export function usePendingAction<T extends PendingActionType>(
  type: T,
  run: (action: Extract<PendingAction, { type: T }>) => void,
): void {
  const { status } = useAuth();
  const onAction = useEffectEvent(run);
  useEffect(() => {
    if (status !== 'signedIn') return;
    const action = takePendingAction(type);
    if (action) onAction(action);
  }, [status, type]);
}
