export interface Config {
  stage: string;
  tableName: string;
  userPoolId: string;
  userPoolClientId: string;
}

/** Lambda の環境変数（ApiStack が設定する）またはローカルの .env から読む */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const get = (name: string) => {
    const value = env[name];
    if (!value) throw new Error(`環境変数 ${name} がありません`);
    return value;
  };
  return {
    stage: get('STAGE'),
    tableName: get('TABLE_NAME'),
    userPoolId: get('USER_POOL_ID'),
    userPoolClientId: get('USER_POOL_CLIENT_ID'),
  };
}
