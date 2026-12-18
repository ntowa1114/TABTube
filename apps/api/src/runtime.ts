import {
  AdminDeleteUserCommand,
  CognitoIdentityProviderClient,
  ListUsersCommand,
  UserNotFoundException,
} from '@aws-sdk/client-cognito-identity-provider';
import { PublishCommand, SNSClient } from '@aws-sdk/client-sns';
import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { createDb } from './db/client';
import { defaultClock, type Deps, type Notifier, type UserDirectory } from './deps';
import type { Config } from './env';
import { createYouTubeClient } from './youtube/client';

/** YouTube の API キー：ローカルでは YOUTUBE_API_KEY、Lambda では SSM から読む */
export function createApiKeyLoader(config: Pick<Config, 'youtubeApiKey' | 'youtubeApiKeyParam'>) {
  return async () => {
    if (config.youtubeApiKey) return config.youtubeApiKey;
    if (!config.youtubeApiKeyParam) throw new Error('YouTube の API キーの設定がありません');
    const res = await new SSMClient({}).send(
      new GetParameterCommand({ Name: config.youtubeApiKeyParam, WithDecryption: true }),
    );
    const value = res.Parameter?.Value;
    if (!value) throw new Error(`${config.youtubeApiKeyParam} が空です`);
    return value;
  };
}

/** Lambda とローカルの Node サーバーで使う本物の Deps */
export function createRuntimeDeps(config: Config): Deps {
  const getApiKey = createApiKeyLoader(config);
  return {
    db: createDb(config.tableName, config.dynamodbEndpoint),
    youtube: createYouTubeClient(getApiKey),
    notifier: createNotifier(config),
    users: createUserDirectory(config),
    ...defaultClock,
  };
}

function createNotifier(config: Config): Notifier {
  const sns = new SNSClient({});
  return {
    async notify(subject, message) {
      if (!config.alertTopicArn) {
        console.log(JSON.stringify({ msg: 'notify', subject, message }));
        return;
      }
      // 件名は100文字まで
      await sns.send(
        new PublishCommand({
          TopicArn: config.alertTopicArn,
          Subject: subject.slice(0, 100),
          Message: message,
        }),
      );
    },
  };
}

function createUserDirectory(config: Config): UserDirectory {
  const cognito = new CognitoIdentityProviderClient({});
  return {
    async deleteUser({ sub, username }) {
      let name = username;
      if (!name) {
        const res = await cognito.send(
          new ListUsersCommand({
            UserPoolId: config.userPoolId,
            Filter: `sub = "${sub.replace(/"/g, '')}"`,
            Limit: 1,
          }),
        );
        name = res.Users?.[0]?.Username;
        if (!name) return;
      }
      try {
        await cognito.send(
          new AdminDeleteUserCommand({ UserPoolId: config.userPoolId, Username: name }),
        );
      } catch (err) {
        if (!(err instanceof UserNotFoundException)) throw err;
      }
    },
  };
}
