import { CfnOutput, Stack, type StackProps } from 'aws-cdk-lib';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as subscriptions from 'aws-cdk-lib/aws-sns-subscriptions';
import type { Construct } from 'constructs';
import { resourceName, type Stage } from './config';

export interface OpsStackProps extends StackProps {
  stage: Stage;
  alertEmail?: string;
}

/**
 * ステージごとの通知の土台。CloudWatch アラーム（Lambda のエラー、API の 5xx）と通報の通知は
 * P2-3 以降でこのトピックに向ける。
 */
export class OpsStack extends Stack {
  readonly alertTopic: sns.Topic;

  constructor(scope: Construct, id: string, props: OpsStackProps) {
    super(scope, id, props);

    this.alertTopic = new sns.Topic(this, 'AlertTopic', {
      topicName: resourceName(props.stage, 'alerts'),
      displayName: `TABTube ${props.stage}`,
      enforceSSL: true,
    });
    if (props.alertEmail) {
      this.alertTopic.addSubscription(new subscriptions.EmailSubscription(props.alertEmail));
    }

    new CfnOutput(this, 'AlertTopicArn', { value: this.alertTopic.topicArn });
  }
}
