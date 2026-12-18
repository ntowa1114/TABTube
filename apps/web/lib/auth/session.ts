import { Amplify } from 'aws-amplify';
import { fetchAuthSession, signInWithRedirect, signOut } from 'aws-amplify/auth';
// コールバックのページを直接開いたときに、code をトークンに交換する処理を有効にする
import 'aws-amplify/auth/enable-oauth-listener';
import { authConfig, CALLBACK_PATH } from '../config';

export interface AuthUser {
  sub: string;
  name: string;
  picture?: string;
  /** 表示の出し分けだけに使う。権限の確認は必ず API 側で行う */
  isAdmin: boolean;
}

let configured = false;

/** ブラウザで1回だけ呼ぶ。コールバックのページなら、ここでログインの仕上げが始まる */
export function configureAuth(): boolean {
  if (!authConfig) return false;
  if (configured) return true;
  configured = true;
  const { origin } = window.location;
  Amplify.configure({
    Auth: {
      Cognito: {
        userPoolId: authConfig.userPoolId,
        userPoolClientId: authConfig.userPoolClientId,
        loginWith: {
          oauth: {
            domain: authConfig.authDomain,
            scopes: ['openid', 'email', 'profile'],
            redirectSignIn: [`${origin}${CALLBACK_PATH}`],
            redirectSignOut: [`${origin}/`],
            responseType: 'code',
          },
        },
      },
    },
  });
  return true;
}

/** ログイン中の利用者。名前とアイコンは IDトークンから読む（90 の A-04） */
export async function loadUser(): Promise<AuthUser | null> {
  if (!configureAuth()) return null;
  const { tokens } = await fetchAuthSession();
  const id = tokens?.idToken?.payload;
  const access = tokens?.accessToken.payload;
  if (!id || !access || typeof access.sub !== 'string') return null;
  const groups = access['cognito:groups'];
  return {
    sub: access.sub,
    name: typeof id.name === 'string' ? id.name : '',
    picture: typeof id.picture === 'string' ? id.picture : undefined,
    isAdmin: Array.isArray(groups) && groups.includes('admin'),
  };
}

export async function getAccessToken(forceRefresh = false): Promise<string | null> {
  if (!configureAuth()) return null;
  const { tokens } = await fetchAuthSession({ forceRefresh });
  return tokens?.accessToken.toString() ?? null;
}

export async function startGoogleSignIn(): Promise<void> {
  if (!configureAuth()) throw new Error('ログインの設定がありません');
  try {
    await signInWithRedirect({ provider: 'Google' });
  } catch (err) {
    // 端末にトークンが残っていても、API が受け付けないことがある（取り消しなど）。そのときはやり直す
    if (!(err instanceof Error) || err.name !== 'UserAlreadyAuthenticatedException') throw err;
    await signInWithRedirect({ provider: 'Google', options: { prompt: 'SELECT_ACCOUNT' } });
  }
}

/** Cognito のログアウトを通ってトップに戻る（ページ全体が読み込み直される） */
export async function startSignOut(): Promise<void> {
  if (configureAuth()) await signOut();
}
