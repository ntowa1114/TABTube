// CloudFront 用の WAF（Web ACL）を作る・直す・消すカスタムリソース（#56）。
// CloudFront 用の Web ACL は us-east-1 に置く決まりだが、このアカウントは東京以外で CloudFormation を
// 使えないので、東京のスタックから WAF の API を直接呼ぶ。AWS SDK は Lambda の実行環境に入っているものを使う。
import {
  CreateWebACLCommand,
  DeleteWebACLCommand,
  GetWebACLCommand,
  ListWebACLsCommand,
  UpdateWebACLCommand,
  WAFV2Client,
} from '@aws-sdk/client-wafv2';

const waf = new WAFV2Client({ region: 'us-east-1' });
const SCOPE = 'CLOUDFRONT';

/** SDK はバイト列で受け取るので、文字列の SearchString を変換する */
function toBytes(value) {
  if (Array.isArray(value)) return value.map(toBytes);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, v]) => [
      key,
      key === 'SearchString' && typeof v === 'string' ? new TextEncoder().encode(v) : toBytes(v),
    ]),
  );
}

/** CloudFormation は数値も文字列にして渡すので、設定は JSON の文字列で受け取る */
function parse(properties) {
  const { name, description, rules: json } = JSON.parse(properties.Config);
  const rules = toBytes(json);
  return {
    Name: name,
    Scope: SCOPE,
    Description: description,
    DefaultAction: { Allow: {} },
    Rules: rules,
    VisibilityConfig: {
      SampledRequestsEnabled: true,
      CloudWatchMetricsEnabled: true,
      MetricName: name,
    },
  };
}

async function find(name) {
  let NextMarker;
  do {
    const page = await waf.send(new ListWebACLsCommand({ Scope: SCOPE, NextMarker, Limit: 100 }));
    const hit = page.WebACLs?.find((acl) => acl.Name === name);
    if (hit) return hit;
    NextMarker = page.NextMarker;
  } while (NextMarker);
  return undefined;
}

async function update(acl, id) {
  const current = await waf.send(new GetWebACLCommand({ Name: acl.Name, Scope: SCOPE, Id: id }));
  await waf.send(new UpdateWebACLCommand({ ...acl, Id: id, LockToken: current.LockToken }));
  return current.WebACL.ARN;
}

async function create(acl) {
  try {
    const { Summary } = await waf.send(new CreateWebACLCommand(acl));
    return { id: Summary.Id, arn: Summary.ARN };
  } catch (e) {
    // 作ったあとの応答が失敗して、やり直しになったとき
    if (e.name !== 'WAFDuplicateItemException') throw e;
    const existing = await find(acl.Name);
    return { id: existing.Id, arn: await update(acl, existing.Id) };
  }
}

export async function handler(event) {
  const acl = parse(event.ResourceProperties);
  // 物理 ID は「名前|ID」。名前が変わったら作り直し（古いものは CloudFormation が消す）
  const [oldName, oldId] = (event.PhysicalResourceId ?? '').split('|');

  if (event.RequestType === 'Delete') {
    if (!oldId) return { PhysicalResourceId: event.PhysicalResourceId };
    try {
      const current = await waf.send(
        new GetWebACLCommand({ Name: oldName, Scope: SCOPE, Id: oldId }),
      );
      await waf.send(
        new DeleteWebACLCommand({
          Name: oldName,
          Scope: SCOPE,
          Id: oldId,
          LockToken: current.LockToken,
        }),
      );
    } catch (e) {
      if (e.name !== 'WAFNonexistentItemException') throw e;
    }
    return { PhysicalResourceId: event.PhysicalResourceId };
  }

  if (event.RequestType === 'Update' && oldName === acl.Name && oldId) {
    const arn = await update(acl, oldId);
    return { PhysicalResourceId: event.PhysicalResourceId, Data: { Arn: arn } };
  }

  const { id, arn } = await create(acl);
  return { PhysicalResourceId: `${acl.Name}|${id}`, Data: { Arn: arn } };
}
