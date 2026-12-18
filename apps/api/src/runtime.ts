import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { createDb } from './db/client';
import { defaultClock, type Deps } from './deps';
import type { Config } from './env';
import { createYouTubeClient } from './youtube/client';

/** Lambda とローカルの Node サーバーで使う本物の Deps */
export function createRuntimeDeps(config: Config): Deps {
  const getApiKey = async () => {
    if (config.youtubeApiKey) return config.youtubeApiKey;
    if (!config.youtubeApiKeyParam) throw new Error('YouTube の API キーの設定がありません');
    const res = await new SSMClient({}).send(
      new GetParameterCommand({ Name: config.youtubeApiKeyParam, WithDecryption: true }),
    );
    const value = res.Parameter?.Value;
    if (!value) throw new Error(`${config.youtubeApiKeyParam} が空です`);
    return value;
  };
  return {
    db: createDb(config.tableName, config.dynamodbEndpoint),
    youtube: createYouTubeClient(getApiKey),
    ...defaultClock,
  };
}
