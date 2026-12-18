export interface Config {
  stage: string;
  tableName: string;
  userPoolId: string;
  userPoolClientId: string;
  /** SSM のパラメータ名（Lambda）。ローカルでは YOUTUBE_API_KEY を直接使える */
  youtubeApiKeyParam?: string;
  youtubeApiKey?: string;
  /** 通報を知らせる SNS トピック。なければログに出すだけ */
  alertTopicArn?: string;
  /** DynamoDB Local などに向けるとき */
  dynamodbEndpoint?: string;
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
    youtubeApiKeyParam: env.YOUTUBE_API_KEY_PARAM || undefined,
    youtubeApiKey: env.YOUTUBE_API_KEY || undefined,
    alertTopicArn: env.ALERT_TOPIC_ARN || undefined,
    dynamodbEndpoint: env.DYNAMODB_ENDPOINT || undefined,
  };
}
