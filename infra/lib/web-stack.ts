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
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as route53Targets from 'aws-cdk-lib/aws-route53-targets';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import type { Construct } from 'constructs';
import type { Stage } from './config';
import { CloudFrontWebAcl } from './web-acl';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export interface WebStackProps extends StackProps {
  stage: Stage;
  httpApi: apigw.IHttpApi;
  catalogBucket: s3.IBucket;
  /** マネージドログインのドメイン（CSP の connect-src に入れる） */
  authDomain: string;
  /**
   * 独自ドメイン（#52）。Route 53 で買うと自動で作られるホストゾーンを使う。
   * www は付けず、www.{name} は {name} へ転送する
   */
  domain?: { name: string; hostedZoneId: string };
  /** 検索エンジンに載せるか。載せるのは独自ドメインだけで、CloudFront の URL は載せない */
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
 * アクセス解析（Cloudflare Web Analytics）は本番だけなので、そのときだけ許可する。
 */
export function buildCsp(authDomain: string, region: string, analytics = false): string {
  const beacon = analytics ? ' https://static.cloudflareinsights.com/beacon.min.js' : '';
  const report = analytics ? ' https://cloudflareinsights.com/cdn-cgi/rum' : '';
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' https://www.youtube.com https://s.ytimg.com${beacon}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https://i.ytimg.com https://*.googleusercontent.com",
    "font-src 'self'",
    `connect-src 'self' https://${authDomain} https://cognito-idp.${region}.amazonaws.com${report}`,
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
  var host = request.headers.host ? request.headers.host.value : '';
  // www.{ドメイン} は、www なしへ転送する
  if (host.indexOf('www.') === 0) {
    var query = [];
    for (var key in request.querystring) {
      var q = request.querystring[key];
      var values = q.multiValue ? q.multiValue : [q];
      for (var i = 0; i < values.length; i++) query.push(key + '=' + values[i].value);
    }
    var location = 'https://' + host.slice(4) + request.uri + (query.length ? '?' + query.join('&') : '');
    return { statusCode: 301, statusDescription: 'Moved Permanently', headers: { location: { value: location } } };
  }
  var uri = request.uri;
  if (uri.endsWith('/')) {
    request.uri = uri + 'index.html';
  } else if (!uri.split('/').pop().includes('.')) {
    request.uri = uri + '/index.html';
  }
  return request;
}`),
    });

    // CloudFront の定額プラン（無料・Pro）は、自分で作るヘッダーやキャッシュの設定を使えない（#56）。
    // HSTS などは AWS の用意したヘッダー設定で付け（エラーの応答にも付く）、CSP と noindex は関数で足す。
    // 関数はオリジンが 400 以上を返したときは動かないので、404 ページなどには CSP が付かない
    const headers = cloudfront.ResponseHeadersPolicy.SECURITY_HEADERS;
    const extraHeaders: Record<string, string> = {
      'content-security-policy': buildCsp(props.authDomain, this.region, isProd),
    };
    const searchHost = props.searchable ? (props.domain?.name ?? '') : '';
    const addHeaders = new cloudfront.Function(this, 'HeadersFunction', {
      functionName: `tabtube-${props.stage}-headers`,
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(`
var HEADERS = ${JSON.stringify(extraHeaders)};
var SEARCH_HOST = ${JSON.stringify(searchHost)};
function handler(event) {
  var headers = event.response.headers;
  for (var name in HEADERS) headers[name] = { value: HEADERS[name] };
  // 検索結果に出すのは独自ドメインだけ
  var host = event.request.headers.host ? event.request.headers.host.value : '';
  if (!SEARCH_HOST || host !== SEARCH_HOST) headers['x-robots-tag'] = { value: 'noindex' };
  return event.response;
}`),
    });
    const responseFunction = {
      function: addHeaders,
      eventType: cloudfront.FunctionEventType.VIEWER_RESPONSE,
    };

    // オブジェクトの Cache-Control（アップロード時に必ず付ける）に従う。AWS の用意した設定を使う
    const staticCache = cloudfront.CachePolicy.CACHING_OPTIMIZED;

    const siteOrigin = origins.S3BucketOrigin.withOriginAccessControl(siteBucket);
    const apiOrigin = new origins.HttpOrigin(
      Fn.select(2, Fn.split('/', props.httpApi.apiEndpoint)),
      { protocolPolicy: cloudfront.OriginProtocolPolicy.HTTPS_ONLY },
    );

    // 独自ドメイン（#52）。CloudFront の証明書は us-east-1 に置く決まりだが、このアカウントは
    // 東京以外で CloudFormation を使えないので、東京から ACM の API を呼ぶ仕組みで作る
    const { domain } = props;
    const zone =
      domain &&
      route53.HostedZone.fromHostedZoneAttributes(this, 'Zone', {
        hostedZoneId: domain.hostedZoneId,
        zoneName: domain.name,
      });
    const domainNames = domain ? [domain.name, `www.${domain.name}`] : undefined;
    const certificate =
      domain && zone
        ? new acm.DnsValidatedCertificate(this, 'Certificate', {
            domainName: domain.name,
            subjectAlternativeNames: [`www.${domain.name}`],
            hostedZone: zone,
            region: 'us-east-1',
            cleanupRoute53Records: true,
          })
        : undefined;

    // 定額プランは WAF が必須。IP ごとの回数制限を付ける（#56）
    const webAcl = new CloudFrontWebAcl(this, 'WebAcl', { stage: props.stage });

    this.distribution = new cloudfront.Distribution(this, 'Distribution', {
      comment: `tabtube-${props.stage}`,
      webAclId: webAcl.arn,
      domainNames,
      certificate,
      defaultRootObject: 'index.html',
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      // 定額プランに登録すると全世界のエッジ（All）になる。料金は変わらないので合わせる（#56）
      priceClass: cloudfront.PriceClass.PRICE_CLASS_ALL,
      defaultBehavior: {
        origin: siteOrigin,
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: staticCache,
        responseHeadersPolicy: headers,
        compress: true,
        functionAssociations: [
          { function: rewrite, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST },
          responseFunction,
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
          functionAssociations: [responseFunction],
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
          functionAssociations: [responseFunction],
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

    // ドメインと www を CloudFront に向ける（IPv4 と IPv6）
    if (zone && domainNames) {
      const target = route53.RecordTarget.fromAlias(
        new route53Targets.CloudFrontTarget(this.distribution),
      );
      domainNames.forEach((recordName, i) => {
        new route53.ARecord(this, `AliasA${i}`, { zone, recordName, target });
        new route53.AaaaRecord(this, `AliasAaaa${i}`, { zone, recordName, target });
      });
      new CfnOutput(this, 'SiteUrl', { value: `https://${domainNames[0]}` });
    }

    new CfnOutput(this, 'WebUrl', {
      value: `https://${this.distribution.distributionDomainName}`,
    });
    new CfnOutput(this, 'SiteBucketName', { value: siteBucket.bucketName });
    new CfnOutput(this, 'DistributionId', { value: this.distribution.distributionId });
  }
}
