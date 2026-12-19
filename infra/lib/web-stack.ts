import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  Annotations,
  CfnOutput,
  Duration,
  Fn,
  RemovalPolicy,
  Stack,
  type StackProps,
} from 'aws-cdk-lib';
import type * as apigw from 'aws-cdk-lib/aws-apigatewayv2';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import type { Construct } from 'constructs';
import type { Stage } from './config';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export interface WebStackProps extends StackProps {
  stage: Stage;
  httpApi: apigw.IHttpApi;
  catalogBucket: s3.IBucket;
  /** マネージドログインのドメイン（CSP の connect-src に入れる） */
  authDomain: string;
  /** 検索エンジンに載せるか。リリースするまでは載せない */
  searchable?: boolean;
  /** apps/web の書き出し先。存在しなければ Web のファイルは配置しない（synth のテスト用） */
  webOutDir?: string;
  /** 管理画面を置くパス（前後の / なし）。公開リポジトリには書かない。なければ配置しない */
  adminPath?: string;
  adminOutDir?: string;
}

/**
 * Content-Security-Policy。
 * Next.js の静的書き出しはインラインスクリプト（RSC のデータ）を埋め込むので、script-src に
 * 'unsafe-inline' が必要（ページごとのハッシュはヘッダーの長さの上限を超える。90 の A-10）。
 */
export function buildCsp(authDomain: string, region: string): string {
  return [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://www.youtube.com https://s.ytimg.com",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https://i.ytimg.com https://*.googleusercontent.com",
    "font-src 'self'",
    `connect-src 'self' https://${authDomain} https://cognito-idp.${region}.amazonaws.com`,
    'frame-src https://www.youtube.com https://www.youtube-nocookie.com',
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ');
}

/** 11-backend-spec.md §2（WebStack）と CloudFront の節 */
export class WebStack extends Stack {
  readonly distribution: cloudfront.Distribution;

  constructor(scope: Construct, id: string, props: WebStackProps) {
    super(scope, id, props);
    const isProd = props.stage === 'prod';

    const siteBucket = new s3.Bucket(this, 'SiteBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: isProd ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      autoDeleteObjects: !isProd,
    });

    // /home → /home/index.html（Next.js の trailingSlash: true の書き出しに合わせる）
    const rewrite = new cloudfront.Function(this, 'RewriteFunction', {
      functionName: `tabtube-${props.stage}-rewrite`,
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(`
function handler(event) {
  var request = event.request;
  var uri = request.uri;
  if (uri.endsWith('/')) {
    request.uri = uri + 'index.html';
  } else if (!uri.split('/').pop().includes('.')) {
    request.uri = uri + '/index.html';
  }
  return request;
}`),
    });

    const headers = new cloudfront.ResponseHeadersPolicy(this, 'SecurityHeaders', {
      responseHeadersPolicyName: `tabtube-${props.stage}-security`,
      securityHeadersBehavior: {
        contentSecurityPolicy: {
          contentSecurityPolicy: buildCsp(props.authDomain, this.region),
          override: true,
        },
        strictTransportSecurity: {
          accessControlMaxAge: Duration.days(365),
          includeSubdomains: true,
          override: true,
        },
        contentTypeOptions: { override: true },
        frameOptions: { frameOption: cloudfront.HeadersFrameOption.DENY, override: true },
        referrerPolicy: {
          referrerPolicy: cloudfront.HeadersReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN,
          override: true,
        },
      },
      customHeadersBehavior: props.searchable
        ? undefined
        : { customHeaders: [{ header: 'X-Robots-Tag', value: 'noindex', override: true }] },
    });

    // オブジェクトの Cache-Control（アップロード時に設定）に従う。なければ60秒
    const staticCache = new cloudfront.CachePolicy(this, 'StaticCache', {
      cachePolicyName: `tabtube-${props.stage}-static`,
      defaultTtl: Duration.seconds(60),
      minTtl: Duration.seconds(0),
      maxTtl: Duration.days(365),
      enableAcceptEncodingGzip: true,
      enableAcceptEncodingBrotli: true,
    });

    const siteOrigin = origins.S3BucketOrigin.withOriginAccessControl(siteBucket);
    const apiOrigin = new origins.HttpOrigin(
      Fn.select(2, Fn.split('/', props.httpApi.apiEndpoint)),
      { protocolPolicy: cloudfront.OriginProtocolPolicy.HTTPS_ONLY },
    );

    this.distribution = new cloudfront.Distribution(this, 'Distribution', {
      comment: `tabtube-${props.stage}`,
      defaultRootObject: 'index.html',
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      priceClass: cloudfront.PriceClass.PRICE_CLASS_200,
      defaultBehavior: {
        origin: siteOrigin,
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: staticCache,
        responseHeadersPolicy: headers,
        compress: true,
        functionAssociations: [
          { function: rewrite, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST },
        ],
      },
      additionalBehaviors: {
        '/api/*': {
          origin: apiOrigin,
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
          cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
          originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
          responseHeadersPolicy: headers,
        },
        '/catalog/*': {
          // 読み取りの許可は DataStack 側で付けている（循環参照を避けるため名前で取り込む）
          origin: origins.S3BucketOrigin.withOriginAccessControl(
            s3.Bucket.fromBucketName(this, 'CatalogBucketRef', props.catalogBucket.bucketName),
          ),
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          cachePolicy: staticCache,
          responseHeadersPolicy: headers,
          compress: true,
        },
      },
      // S3 に無いパスは 404 ページを 404 で返す。ディストリビューション全体に効くので、API の 404 も
      // 本文が HTML に置き換わる。フロントは 404 を本文に関係なく not_found として扱う
      errorResponses: [
        {
          httpStatus: 404,
          responseHttpStatus: 404,
          responsePagePath: '/404.html',
          ttl: Duration.seconds(60),
        },
      ],
    });

    // カタログのバケットの許可は DataStack 側で付けているので、取り込んだバケットの警告は不要
    Annotations.of(this).acknowledgeWarning(
      '@aws-cdk/aws-cloudfront-origins:updateImportedBucketPolicyOac',
      'DataStack がこのアカウントの CloudFront に読み取りを許可している',
    );

    // OAC だけだと存在しないキーは 403 になるので、一覧の権限を与えて 404 にする
    siteBucket.addToResourcePolicy(
      new iam.PolicyStatement({
        actions: ['s3:ListBucket'],
        resources: [siteBucket.bucketArn],
        principals: [new iam.ServicePrincipal('cloudfront.amazonaws.com')],
        conditions: {
          StringEquals: {
            'AWS:SourceArn': `arn:${this.partition}:cloudfront::${this.account}:distribution/${this.distribution.distributionId}`,
          },
        },
      }),
    );

    // Web のファイル：_next/static は1年（ファイル名にハッシュ入り）、それ以外は60秒
    const { adminPath } = props;
    if (adminPath !== undefined && !/^[a-z0-9][a-z0-9-]{15,63}$/.test(adminPath)) {
      throw new Error('管理画面のパスは、英小文字・数字・ハイフンの16〜64文字にしてください');
    }
    const outDir = props.webOutDir ?? path.join(repoRoot, 'apps/web/out');
    if (fs.existsSync(outDir)) {
      // 1. 全ファイルを60秒で置く（古いファイルは消す）→ 2. _next/static だけ1年で上書きする
      const pages = new s3deploy.BucketDeployment(this, 'DeployPages', {
        sources: [s3deploy.Source.asset(outDir)],
        destinationBucket: siteBucket,
        cacheControl: [s3deploy.CacheControl.fromString('public, max-age=60')],
        // 古いファイルを消すときに、管理画面を巻き込まない
        exclude: adminPath ? [`${adminPath}/*`] : undefined,
        memoryLimit: 512,
      });
      const adminDir = props.adminOutDir ?? path.join(repoRoot, 'apps/admin/dist');
      if (adminPath && fs.existsSync(adminDir)) {
        new s3deploy.BucketDeployment(this, 'DeployAdmin', {
          sources: [s3deploy.Source.asset(adminDir)],
          destinationBucket: siteBucket,
          destinationKeyPrefix: `${adminPath}/`,
          cacheControl: [s3deploy.CacheControl.fromString('public, max-age=60')],
          memoryLimit: 512,
        }).node.addDependency(pages);
      } else {
        Annotations.of(this).addWarning(
          '管理画面を配置しません（TABTUBE_ADMIN_PATH か apps/admin/dist がありません）',
        );
      }
      const staticDir = path.join(outDir, '_next/static');
      if (fs.existsSync(staticDir)) {
        new s3deploy.BucketDeployment(this, 'DeployStaticAssets', {
          sources: [s3deploy.Source.asset(staticDir)],
          destinationBucket: siteBucket,
          destinationKeyPrefix: '_next/static/',
          cacheControl: [s3deploy.CacheControl.fromString('public, max-age=31536000, immutable')],
          prune: false,
          distribution: this.distribution,
          distributionPaths: ['/*'],
          memoryLimit: 512,
        }).node.addDependency(pages);
      }
    } else {
      Annotations.of(this).addWarning(
        `${outDir} がないので Web のファイルを配置しません（pnpm --filter @tabtube/web build を先に実行）`,
      );
    }

    new CfnOutput(this, 'WebUrl', {
      value: `https://${this.distribution.distributionDomainName}`,
    });
    new CfnOutput(this, 'SiteBucketName', { value: siteBucket.bucketName });
    new CfnOutput(this, 'DistributionId', { value: this.distribution.distributionId });
  }
}
