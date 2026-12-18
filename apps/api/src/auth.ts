import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda';
import { CognitoJwtVerifier } from 'aws-jwt-verify';
import { createMiddleware } from 'hono/factory';
import type { Deps } from './deps';
import type { Config } from './env';
import { HttpError } from './errors';

export interface AuthUser {
  /** Cognito の sub。キーには必ずこれを使い、リクエストの値は信じない */
  sub: string;
  /** Cognito のユーザー名（Google_xxx）。アカウント削除に使う */
  username?: string;
  groups: string[];
  isAdmin: boolean;
}

export interface AppEnv {
  Bindings: { event?: APIGatewayProxyEventV2WithJWTAuthorizer };
  Variables: { config: Config; deps: Deps; user: AuthUser | null };
}

type Claims = Record<string, unknown>;

function toUser(claims: Claims): AuthUser | null {
  const sub = claims.sub;
  if (typeof sub !== 'string' || sub === '') return null;
  const raw = claims['cognito:groups'];
  // API Gateway は配列のクレームを "[admin other]" という文字列で渡す
  const groups = Array.isArray(raw)
    ? raw.map(String)
    : typeof raw === 'string'
      ? raw
          .replace(/^\[|\]$/g, '')
          .split(/[\s,]+/)
          .filter(Boolean)
      : [];
  const username = typeof claims.username === 'string' ? claims.username : undefined;
  return { sub, username, groups, isAdmin: groups.includes('admin') };
}

let verifier: ReturnType<typeof CognitoJwtVerifier.create> | undefined;
function getVerifier(config: Config) {
  verifier ??= CognitoJwtVerifier.create({
    userPoolId: config.userPoolId,
    clientId: config.userPoolClientId,
    tokenUse: 'access',
  });
  return verifier;
}

/**
 * ログイン中の利用者を c.var.user に入れる（未ログインなら null）。
 * - Lambda では API Gateway の JWT オーソライザーが検証したクレームを使う
 * - オーソライザーが付かないルート（認証が任意のもの）とローカルでは、Authorization ヘッダーを自分で検証する
 */
export const identify = createMiddleware<AppEnv>(async (c, next) => {
  const claims = c.env?.event?.requestContext?.authorizer?.jwt?.claims;
  if (claims) {
    c.set('user', toUser(claims));
    return next();
  }

  const header = c.req.header('authorization');
  const token = header?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) {
    c.set('user', null);
    return next();
  }
  try {
    const payload = await getVerifier(c.var.config).verify(token);
    c.set('user', toUser(payload as Claims));
  } catch {
    throw new HttpError(
      'unauthorized',
      'ログインの有効期限が切れました。もう一度ログインしてください',
    );
  }
  return next();
});

/** ログイン必須のルートに付ける */
export const requireUser = createMiddleware<AppEnv>(async (c, next) => {
  if (!c.var.user) throw new HttpError('unauthorized', 'ログインが必要です');
  return next();
});

/** テスト用：キャッシュした検証器を捨てる */
export function resetVerifierForTest() {
  verifier = undefined;
}

/** 管理者専用のルートに付ける。管理者以外には存在を明かさない（404） */
export const requireAdmin = createMiddleware<AppEnv>(async (c, next) => {
  if (!c.var.user?.isAdmin) throw new HttpError('not_found', 'ページが見つかりません');
  return next();
});
