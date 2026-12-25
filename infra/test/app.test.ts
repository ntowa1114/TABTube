import { fileURLToPath } from 'node:url';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../lib/app';
import { buildCsp } from '../lib/web-stack';

const REPO = 'ntowa1114/TABTube';

function synth(context: Record<string, unknown> = {}, alertEmail?: string) {
  const app = buildApp({
    context: { githubRepo: REPO, ...context },
    alertEmail,
    webOutDir: '/nonexistent',
  });
  return app.synth();
}

const PUBLIC_ROUTES = ['GET /api/v1/health', 'GET /api/v1/playlists/{id}'];

function template(stackName: string, context?: Record<string, unknown>, alertEmail?: string) {
  const assembly = synth(context, alertEmail);
  return Template.fromJSON(assembly.getStackByName(stackName).template as object);
}

describe('AccountStack', () => {
  const t = template('tabtube-account', {}, 'alerts@example.com');

  it('GitHub の OIDC プロバイダー', () => {
    t.resourceCountIs('AWS::IAM::OIDCProvider', 1);
  });

  it('デプロイ用ロールは main と dev/prod の Environment だけが引き受けられる', () => {
    t.hasResourceProperties('AWS::IAM::Role', {
      RoleName: 'tabtube-github-deploy',
      AssumeRolePolicyDocument: {
        Statement: [
          Match.objectLike({
            Action: 'sts:AssumeRoleWithWebIdentity',
            Condition: {
              StringEquals: { 'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com' },
              StringLike: {
                'token.actions.githubusercontent.com:sub': [
                  `repo:${REPO}:ref:refs/heads/main`,
                  `repo:${REPO}:environment:dev`,
                  `repo:${REPO}:environment:prod`,
                ],
              },
            },
          }),
        ],
      },
    });
  });

  it('デプロイ用ロール自体は cdk のロールを引き受けるだけ', () => {
    const policies = t.findResources('AWS::IAM::Policy');
    const actions = Object.values(policies).flatMap((p) =>
      (
        p as { Properties: { PolicyDocument: { Statement: { Action: string | string[] }[] } } }
      ).Properties.PolicyDocument.Statement.flatMap((s) => s.Action),
    );
    expect(actions.sort()).toEqual(
      ['cloudformation:DescribeStacks', 'sts:AssumeRole', 'sts:TagSession'].sort(),
    );
  });

  it('予算は月 $10、$5・$10 の実績と $10 の予測で通知', () => {
    t.hasResourceProperties('AWS::Budgets::Budget', {
      Budget: { BudgetLimit: { Amount: 10, Unit: 'USD' }, TimeUnit: 'MONTHLY' },
      NotificationsWithSubscribers: [
        Match.objectLike({
          Notification: Match.objectLike({ NotificationType: 'ACTUAL', Threshold: 50 }),
        }),
        Match.objectLike({
          Notification: Match.objectLike({ NotificationType: 'ACTUAL', Threshold: 100 }),
        }),
        Match.objectLike({
          Notification: Match.objectLike({ NotificationType: 'FORECASTED', Threshold: 100 }),
        }),
      ],
    });
  });
});

describe('OpsStack', () => {
  it('dev の通知トピックとメールの購読', () => {
    const t = template('tabtube-dev-ops', {}, 'alerts@example.com');
    t.hasResourceProperties('AWS::SNS::Topic', { TopicName: 'tabtube-dev-alerts' });
    t.hasResourceProperties('AWS::SNS::Subscription', { Protocol: 'email' });
  });

  it('prod も作れる', () => {
    const t = template('tabtube-prod-ops', { stage: 'prod' });
    t.hasResourceProperties('AWS::SNS::Topic', { TopicName: 'tabtube-prod-alerts' });
    t.resourceCountIs('AWS::SNS::Subscription', 0);
  });

  it('不正な stage はエラー', () => {
    expect(() => synth({ stage: 'staging' })).toThrow(/dev か prod/);
  });
});

describe('DataStack', () => {
  const t = template('tabtube-dev-data');

  it('テーブルは PK/SK、GSI1、Streams、TTL、PITR、5/5', () => {
    t.hasResourceProperties('AWS::DynamoDB::Table', {
      TableName: 'tabtube-dev',
      KeySchema: [
        { AttributeName: 'PK', KeyType: 'HASH' },
        { AttributeName: 'SK', KeyType: 'RANGE' },
      ],
      ProvisionedThroughput: { ReadCapacityUnits: 5, WriteCapacityUnits: 5 },
      StreamSpecification: { StreamViewType: 'NEW_AND_OLD_IMAGES' },
      TimeToLiveSpecification: { AttributeName: 'ttl', Enabled: true },
      PointInTimeRecoverySpecification: { PointInTimeRecoveryEnabled: true },
      GlobalSecondaryIndexes: [Match.objectLike({ IndexName: 'GSI1' })],
    });
  });

  it('カタログのバケットは非公開', () => {
    t.hasResourceProperties('AWS::S3::Bucket', {
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
    });
  });

  it('prod はオンデマンドで、テーブルと GSI に毎秒の上限がある', () => {
    const limit = { MaxReadRequestUnits: 300, MaxWriteRequestUnits: 50 };
    template('tabtube-prod-data', { stage: 'prod' }).hasResourceProperties('AWS::DynamoDB::Table', {
      BillingMode: 'PAY_PER_REQUEST',
      ProvisionedThroughput: Match.absent(),
      OnDemandThroughput: limit,
      GlobalSecondaryIndexes: [
        Match.objectLike({ ProvisionedThroughput: Match.absent(), OnDemandThroughput: limit }),
      ],
    });
  });

  it('prod は削除保護', () => {
    const prod = template('tabtube-prod-data', { stage: 'prod' });
    prod.hasResourceProperties('AWS::DynamoDB::Table', { DeletionProtectionEnabled: true });
    prod.hasResource('AWS::DynamoDB::Table', { DeletionPolicy: 'Retain' });
  });
});

describe('AuthStack', () => {
  const t = template('tabtube-dev-auth', {
    'webOrigins:dev': ['https://d111111abcdef8.cloudfront.net'],
  });

  it('Essentials、自分での登録は無効', () => {
    t.hasResourceProperties('AWS::Cognito::UserPool', {
      UserPoolTier: 'ESSENTIALS',
      AdminCreateUserConfig: { AllowAdminCreateUserOnly: true },
    });
  });

  it('Google の値は SSM から読む（テンプレートに値を書かない）', () => {
    const params = Object.values(t.toJSON().Parameters ?? {}) as { Default?: string }[];
    expect(params.map((p) => p.Default)).toEqual(
      expect.arrayContaining([
        '/tabtube/dev/google-client-id',
        '/tabtube/dev/google-client-secret',
      ]),
    );
  });

  it('アプリクライアントは公開クライアント、認可コード、Google だけ', () => {
    t.hasResourceProperties('AWS::Cognito::UserPoolClient', {
      GenerateSecret: false,
      AllowedOAuthFlows: ['code'],
      SupportedIdentityProviders: ['Google'],
      CallbackURLs: [
        'http://localhost:3000/auth/callback/',
        'https://d111111abcdef8.cloudfront.net/auth/callback/',
      ],
    });
  });

  it('prod には、手元の Web からログインできない', () => {
    const prod = template('tabtube-prod-auth', {
      stage: 'prod',
      'webOrigins:prod': ['https://d222222abcdef8.cloudfront.net'],
    });
    prod.hasResourceProperties('AWS::Cognito::UserPoolClient', {
      CallbackURLs: ['https://d222222abcdef8.cloudfront.net/auth/callback/'],
      LogoutURLs: ['https://d222222abcdef8.cloudfront.net/'],
    });
  });

  it('マネージドログインのドメインと admin グループ', () => {
    t.hasResourceProperties('AWS::Cognito::UserPoolDomain', {
      Domain: 'tabtube-dev',
      ManagedLoginVersion: 2,
    });
    t.hasResourceProperties('AWS::Cognito::UserPoolGroup', { GroupName: 'admin' });
  });
});

describe('ApiStack', () => {
  const t = template('tabtube-dev-api');

  it('Lambda は Node 22、arm64、512MB', () => {
    t.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'tabtube-dev-api',
      Runtime: 'nodejs22.x',
      Architectures: ['arm64'],
      MemorySize: 512,
    });
  });

  it('JWT オーソライザーは Cognito のユーザープール', () => {
    t.hasResourceProperties('AWS::ApiGatewayV2::Authorizer', {
      AuthorizerType: 'JWT',
      JwtConfiguration: Match.objectLike({ Issuer: Match.anyValue() }),
    });
  });

  it('health と共有プレイリストの取得だけ認証なし、それ以外は JWT 必須', () => {
    const routes = Object.values(t.findResources('AWS::ApiGatewayV2::Route')).map(
      (r) => (r as { Properties: { RouteKey: string; AuthorizationType?: string } }).Properties,
    );
    for (const r of routes) {
      if (PUBLIC_ROUTES.includes(r.RouteKey)) expect(r.AuthorizationType ?? 'NONE').toBe('NONE');
      else expect(r.AuthorizationType).toBe('JWT');
    }
    for (const key of [...PUBLIC_ROUTES, 'GET /api/v1/{proxy+}']) {
      expect(routes.some((r) => r.RouteKey === key)).toBe(true);
    }
  });

  it('通報の通知とアカウント削除の権限がある', () => {
    t.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'tabtube-dev-api',
      Environment: { Variables: Match.objectLike({ ALERT_TOPIC_ARN: Match.anyValue() }) },
    });
    t.hasResourceProperties('AWS::IAM::Policy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({ Action: 'sns:Publish' }),
          Match.objectLike({ Action: ['cognito-idp:AdminDeleteUser', 'cognito-idp:ListUsers'] }),
        ]),
      },
    });
  });

  it('アラームは2つ（Lambda のエラー、5xx）', () => {
    t.resourceCountIs('AWS::CloudWatch::Alarm', 2);
  });
});

describe('WebStack', () => {
  const t = template('tabtube-dev-web');

  it('検索結果に出すのは本番の独自ドメインだけ、アクセス解析は本番だけ', () => {
    /** 応答時の関数を実際に動かして、付いたヘッダーを返す */
    const headers = (tpl: Template, host: string) => {
      const code = Object.values(tpl.findResources('AWS::CloudFront::Function'))
        .map((r) => (r as { Properties: { FunctionCode: unknown } }).Properties.FunctionCode)
        .find((c) => typeof c === 'string' && c.includes('content-security-policy')) as string;
      const handler = new Function(`${code}; return handler;`)() as (event: unknown) => {
        headers: Record<string, { value: string }>;
      };
      return handler({ request: { headers: { host: { value: host } } }, response: { headers: {} } })
        .headers;
    };
    const domain = { name: 'tab-tube.com', hostedZoneId: 'Z1' };
    const prod = (context = {}) =>
      template('tabtube-prod-web', { stage: 'prod', 'domain:prod': domain, ...context });
    const released = prod({ 'searchable:prod': true });
    expect(headers(released, 'tab-tube.com')).not.toHaveProperty('x-robots-tag');
    expect(headers(released, 'tab-tube.com')).toHaveProperty('content-security-policy');
    expect(headers(released, 'x.cloudfront.net')['x-robots-tag']?.value).toBe('noindex');
    expect(headers(prod(), 'tab-tube.com')['x-robots-tag']?.value).toBe('noindex');
    expect(headers(t, 'x.cloudfront.net')['x-robots-tag']?.value).toBe('noindex');
    const csp = (tpl: Template) => headers(tpl, 'tab-tube.com')['content-security-policy']?.value;
    expect(csp(released)).toContain('cloudflareinsights.com');
    expect(csp(t)).not.toContain('cloudflareinsights.com');
  });

  it('定額プランで使えない、自分で作るヘッダー・キャッシュの設定を使わない（#56）', () => {
    t.resourceCountIs('AWS::CloudFront::ResponseHeadersPolicy', 0);
    t.resourceCountIs('AWS::CloudFront::CachePolicy', 0);
    t.resourceCountIs('AWS::CloudFront::OriginRequestPolicy', 0);
    // CSP と noindex は、すべての振り分けで応答時の関数が付ける
    const response = Match.arrayWith([Match.objectLike({ EventType: 'viewer-response' })]);
    t.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        DefaultCacheBehavior: Match.objectLike({ FunctionAssociations: response }),
        CacheBehaviors: [
          Match.objectLike({ FunctionAssociations: response }),
          Match.objectLike({ FunctionAssociations: response }),
        ],
      }),
    });
  });

  it('/api/* と /catalog/* の振り分け、URL の書き換え', () => {
    t.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        DefaultRootObject: 'index.html',
        CacheBehaviors: Match.arrayWith([
          Match.objectLike({ PathPattern: '/api/*', AllowedMethods: Match.arrayWith(['POST']) }),
          Match.objectLike({ PathPattern: '/catalog/*' }),
        ]),
        DefaultCacheBehavior: Match.objectLike({
          ViewerProtocolPolicy: 'redirect-to-https',
          FunctionAssociations: Match.arrayWith([
            Match.objectLike({ EventType: 'viewer-request' }),
          ]),
        }),
        CustomErrorResponses: [
          {
            ErrorCode: 404,
            ResponseCode: 404,
            ResponsePagePath: '/404.html',
            ErrorCachingMinTTL: 60,
          },
        ],
      }),
    });
  });

  it('WAF：IP ごとの回数制限を付けた Web ACL を、ディストリビューションに付ける（#56）', () => {
    const [id, acl] = Object.entries(t.findResources('Custom::CloudFrontWebAcl'))[0]!;
    const config = JSON.parse((acl as { Properties: { Config: string } }).Properties.Config);
    expect(config.name).toBe('tabtube-dev');
    // 定額プランの無料で使える条件（IP ごとの回数制限）だけにする。バイトマッチは使えない
    expect(config.rules.map((r: { Name: string }) => r.Name)).toEqual(['rate-all']);
    expect(config.rules[0].Statement.RateBasedStatement.Limit).toBe(1000);
    expect(JSON.stringify(config.rules)).not.toContain('ByteMatchStatement');
    // 定額プランに登録すると All になるので、コードも合わせておく（ずれると次のデプロイで戻そうとする）
    t.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({ PriceClass: 'PriceClass_All' }),
    });
    t.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({ WebACLId: { 'Fn::GetAtt': [id, 'Arn'] } }),
    });
  });

  it('独自ドメイン：証明書（us-east-1）、別名、www と www なしの DNS（#52）', () => {
    const prod = template('tabtube-prod-web', {
      stage: 'prod',
      'domain:prod': { name: 'example.com', hostedZoneId: 'Z0000000000000' },
    });
    prod.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        Aliases: ['example.com', 'www.example.com'],
        ViewerCertificate: Match.objectLike({ SslSupportMethod: 'sni-only' }),
      }),
    });
    prod.hasResourceProperties('AWS::CloudFormation::CustomResource', {
      DomainName: 'example.com',
      SubjectAlternativeNames: ['www.example.com'],
      Region: 'us-east-1',
      HostedZoneId: 'Z0000000000000',
    });
    prod.resourceCountIs('AWS::Route53::RecordSet', 4);
    prod.hasResourceProperties('AWS::Route53::RecordSet', {
      Name: 'www.example.com.',
      Type: 'AAAA',
    });
    // ドメインがなければ、別名も DNS も作らない
    t.resourceCountIs('AWS::Route53::RecordSet', 0);
    const config = t.findResources('AWS::CloudFront::Distribution');
    expect(JSON.stringify(config)).not.toContain('Aliases');
  });

  it('www は www なしへ転送する', () => {
    const code = JSON.stringify(t.findResources('AWS::CloudFront::Function'));
    expect(code).toContain("host.indexOf('www.') === 0");
    expect(code).toContain('statusCode: 301');
  });

  it('CSP に YouTube の埋め込みと Cognito を許可', () => {
    const csp = buildCsp('tabtube-dev.auth.ap-northeast-1.amazoncognito.com', 'ap-northeast-1');
    expect(csp).toContain('frame-src https://www.youtube.com https://www.youtube-nocookie.com');
    expect(csp).toContain('https://tabtube-dev.auth.ap-northeast-1.amazoncognito.com');
    expect(csp).toContain("frame-ancestors 'none'");
  });
});

describe('JobsStack', () => {
  const t = template('tabtube-dev-jobs');

  it('カタログ生成は Streams（META の変更だけ、30秒まとめ）と毎時で起動', () => {
    t.hasResourceProperties('AWS::Lambda::EventSourceMapping', {
      MaximumBatchingWindowInSeconds: 30,
      FilterCriteria: {
        Filters: [
          { Pattern: Match.stringLikeRegexp('VIDEO#') },
          { Pattern: Match.stringLikeRegexp('ARTIST#') },
        ],
      },
    });
    t.hasResourceProperties('AWS::Events::Rule', { ScheduleExpression: 'rate(1 hour)' });
  });

  it('YouTube の再取得は毎日 4:00（日本時間）', () => {
    t.hasResourceProperties('AWS::Scheduler::Schedule', {
      ScheduleExpression: 'cron(0 4 * * ? *)',
      ScheduleExpressionTimezone: 'Asia/Tokyo',
    });
    t.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'tabtube-dev-refresh',
      Environment: {
        Variables: Match.objectLike({ YOUTUBE_API_KEY_PARAM: '/tabtube/dev/youtube-api-key' }),
      },
    });
  });

  it('チャンネルからの取り込みは毎日 6:00（日本時間）、dev は書き込みを 5 WCU に収める', () => {
    t.hasResourceProperties('AWS::Scheduler::Schedule', {
      Name: 'tabtube-dev-ingest-daily',
      ScheduleExpression: 'cron(0 6 * * ? *)',
      ScheduleExpressionTimezone: 'Asia/Tokyo',
    });
    t.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'tabtube-dev-ingest',
      Timeout: 900,
      Environment: {
        Variables: Match.objectLike({
          YOUTUBE_API_KEY_PARAM: '/tabtube/dev/youtube-api-key',
          INGEST_WRITE_UNITS: '4',
        }),
      },
    });
    t.hasResourceProperties('AWS::Lambda::EventInvokeConfig', { MaximumRetryAttempts: 0 });
  });
});

describe('ApiStack の認証が任意のルート', () => {
  const t = template('tabtube-dev-api');
  it.each(['GET /api/v1/health', 'GET /api/v1/playlists/{id}'])(
    '%s はオーソライザーなし',
    (key) => {
      t.hasResourceProperties('AWS::ApiGatewayV2::Route', {
        RouteKey: key,
        AuthorizationType: 'NONE',
      });
    },
  );
});

describe('管理画面の配置', () => {
  const build = (adminPath: string) => {
    const dir = fileURLToPath(new URL('.', import.meta.url));
    const app = buildApp({
      context: { githubRepo: REPO },
      alertEmail: undefined,
      webOutDir: dir,
      adminOutDir: dir,
      adminPath,
    });
    return Template.fromJSON(app.synth().getStackByName('tabtube-dev-web').template as object);
  };

  it('指定したパスに置き、Web の古いファイルの削除に巻き込まれない', () => {
    const t = build('test-path-0123456789');
    t.hasResourceProperties('Custom::CDKBucketDeployment', {
      DestinationBucketKeyPrefix: 'test-path-0123456789/',
    });
    t.hasResourceProperties('Custom::CDKBucketDeployment', {
      Exclude: ['test-path-0123456789/*'],
    });
  });

  it('短いパスや、ほかのパスとぶつかる書き方は受け付けない', () => {
    expect(() => build('admin')).toThrow('管理画面のパス');
    expect(() => build('api/aaaaaaaaaaaaaaaaaaaa')).toThrow('管理画面のパス');
  });
});
