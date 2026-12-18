/** ビルド時に埋め込まれる公開値（.env.development / deploy.yml） */
const userPoolId = process.env.NEXT_PUBLIC_USER_POOL_ID ?? '';
const userPoolClientId = process.env.NEXT_PUBLIC_USER_POOL_CLIENT_ID ?? '';
const authDomain = process.env.NEXT_PUBLIC_AUTH_DOMAIN ?? '';

/** 値がそろっていなければ null。そのときはログインなしで使える機能だけが動く */
export const authConfig =
  userPoolId && userPoolClientId && authDomain
    ? { userPoolId, userPoolClientId, authDomain }
    : null;

export const CALLBACK_PATH = '/auth/callback/';
