import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Duration, RemovalPolicy } from 'aws-cdk-lib';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as nodejs from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import type { Construct } from 'constructs';

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export interface TabTubeFunctionProps {
  /** 関数名（tabtube-{stage}-xxx） */
  functionName: string;
  /** リポジトリ直下からのパス（apps/api/src/...） */
  entry: string;
  environment: Record<string, string>;
  memorySize?: number;
  timeout?: Duration;
  /** 既存のロググループの論理 ID を保つとき（変えると同名のロググループが衝突する） */
  logGroupId?: string;
}

/** apps/api のコードを ESM でまとめた Node 22・arm64 の Lambda。ログは1か月 */
export function createNodeFunction(scope: Construct, id: string, props: TabTubeFunctionProps) {
  const logGroup = new logs.LogGroup(scope, props.logGroupId ?? `${id}Logs`, {
    logGroupName: `/aws/lambda/${props.functionName}`,
    retention: logs.RetentionDays.ONE_MONTH,
    removalPolicy: RemovalPolicy.DESTROY,
  });
  return new nodejs.NodejsFunction(scope, id, {
    functionName: props.functionName,
    entry: path.join(repoRoot, props.entry),
    handler: 'handler',
    projectRoot: repoRoot,
    depsLockFilePath: path.join(repoRoot, 'pnpm-lock.yaml'),
    runtime: lambda.Runtime.NODEJS_22_X,
    architecture: lambda.Architecture.ARM_64,
    memorySize: props.memorySize ?? 512,
    timeout: props.timeout ?? Duration.seconds(10),
    logGroup,
    environment: { NODE_OPTIONS: '--enable-source-maps', ...props.environment },
    bundling: {
      format: nodejs.OutputFormat.ESM,
      target: 'node22',
      minify: true,
      sourceMap: true,
      // ESM で require を使う依存のため
      banner:
        "import { createRequire } from 'module';const require = createRequire(import.meta.url);",
    },
  });
}
