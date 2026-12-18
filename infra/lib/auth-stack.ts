import {
  CfnOutput,
  Duration,
  RemovalPolicy,
  SecretValue,
  Stack,
  type StackProps,
} from 'aws-cdk-lib';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import type { Construct } from 'constructs';
import type { Stage } from './config';

export interface AuthStackProps extends StackProps {
  stage: Stage;
  /** ログイン後に戻る URL（末尾スラッシュあり。Next.js の trailingSlash: true） */
  callbackUrls: string[];
  logoutUrls: string[];
}

/**
 * 11-backend-spec.md §6。Cognito（Essentials）＋ Google ログイン＋マネージドログイン。
 * Google のクライアントID・シークレットは SSM の /tabtube/{stage}/google-client-id・-secret から読む。
 */
export class AuthStack extends Stack {
  readonly userPool: cognito.UserPool;
  readonly client: cognito.UserPoolClient;
  readonly domain: cognito.UserPoolDomain;

  constructor(scope: Construct, id: string, props: AuthStackProps) {
    super(scope, id, props);
    const isProd = props.stage === 'prod';

    this.userPool = new cognito.UserPool(this, 'UserPool', {
      userPoolName: `tabtube-${props.stage}`,
      featurePlan: cognito.FeaturePlan.ESSENTIALS,
      // Google ログインだけ。メールとパスワードでの登録はさせない
      selfSignUpEnabled: false,
      signInAliases: { email: true },
      standardAttributes: {
        email: { required: false, mutable: true },
        fullname: { required: false, mutable: true },
        profilePicture: { required: false, mutable: true },
      },
      accountRecovery: cognito.AccountRecovery.NONE,
      deletionProtection: isProd,
      removalPolicy: isProd ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    const param = (name: string) =>
      ssm.StringParameter.valueForStringParameter(this, `/tabtube/${props.stage}/${name}`);

    const google = new cognito.UserPoolIdentityProviderGoogle(this, 'Google', {
      userPool: this.userPool,
      clientId: param('google-client-id'),
      // SSM の String 型（CloudFormation の動的参照で解決され、テンプレートには値が入らない）
      clientSecretValue: SecretValue.unsafePlainText(param('google-client-secret')),
      scopes: ['openid', 'email', 'profile'],
      attributeMapping: {
        email: cognito.ProviderAttribute.GOOGLE_EMAIL,
        emailVerified: cognito.ProviderAttribute.GOOGLE_EMAIL_VERIFIED,
        fullname: cognito.ProviderAttribute.GOOGLE_NAME,
        profilePicture: cognito.ProviderAttribute.GOOGLE_PICTURE,
      },
    });

    this.client = this.userPool.addClient('WebClient', {
      userPoolClientName: `tabtube-${props.stage}-web`,
      generateSecret: false,
      authFlows: {},
      supportedIdentityProviders: [cognito.UserPoolClientIdentityProvider.GOOGLE],
      oAuth: {
        flows: { authorizationCodeGrant: true },
        scopes: [cognito.OAuthScope.OPENID, cognito.OAuthScope.EMAIL, cognito.OAuthScope.PROFILE],
        callbackUrls: props.callbackUrls,
        logoutUrls: props.logoutUrls,
      },
      accessTokenValidity: Duration.hours(1),
      idTokenValidity: Duration.hours(1),
      refreshTokenValidity: Duration.days(30),
      enableTokenRevocation: true,
      preventUserExistenceErrors: true,
    });
    this.client.node.addDependency(google);

    this.domain = this.userPool.addDomain('Domain', {
      cognitoDomain: { domainPrefix: `tabtube-${props.stage}` },
      managedLoginVersion: cognito.ManagedLoginVersion.NEWER_MANAGED_LOGIN,
    });

    // マネージドログインの見た目（ロゴ・色は後で設定する。まずは Cognito の既定）
    new cognito.CfnManagedLoginBranding(this, 'Branding', {
      userPoolId: this.userPool.userPoolId,
      clientId: this.client.userPoolClientId,
      useCognitoProvidedValues: true,
    });

    new cognito.CfnUserPoolGroup(this, 'AdminGroup', {
      userPoolId: this.userPool.userPoolId,
      groupName: 'admin',
      description: 'TABTube administrators',
    });

    new CfnOutput(this, 'UserPoolId', { value: this.userPool.userPoolId });
    new CfnOutput(this, 'UserPoolClientId', { value: this.client.userPoolClientId });
    new CfnOutput(this, 'AuthDomain', {
      value: `${this.domain.domainName}.auth.${this.region}.amazoncognito.com`,
    });
  }
}
