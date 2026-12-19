import { Amplify } from 'aws-amplify';
import { fetchAuthSession } from 'aws-amplify/auth';

/** Web と同じドメイン・同じクライアントなので、Web でのログインをそのまま使う */
const userPoolId = import.meta.env.NEXT_PUBLIC_USER_POOL_ID as string | undefined;
const userPoolClientId = import.meta.env.NEXT_PUBLIC_USER_POOL_CLIENT_ID as string | undefined;
if (userPoolId && userPoolClientId) {
  Amplify.configure({ Auth: { Cognito: { userPoolId, userPoolClientId } } });
}

export async function getToken(forceRefresh = false): Promise<string | null> {
  const { tokens } = await fetchAuthSession({ forceRefresh });
  return tokens?.accessToken.toString() ?? null;
}

/** 表示の出し分けだけに使う。権限は必ず API 側で確かめる */
export async function isAdmin(): Promise<boolean> {
  try {
    const { tokens } = await fetchAuthSession();
    const groups = tokens?.accessToken.payload['cognito:groups'];
    return Array.isArray(groups) && groups.includes('admin');
  } catch {
    return false;
  }
}
