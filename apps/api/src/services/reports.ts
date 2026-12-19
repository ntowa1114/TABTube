import {
  GetCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { REPORT_REASONS, type ReportReason } from '@tabtube/shared';
import type { AuthUser } from '../auth';
import { failedConditionIndexes, isConditionalCheckFailed } from '../db/errors';
import { keys } from '../db/keys';
import { queryAll } from '../db/query';
import type { Deps } from '../deps';
import { HttpError } from '../errors';
import { getArtistItem, getVideoItem } from './library';

export const REASON_LABELS: Record<ReportReason, string> = {
  unavailable: '動画が見られない',
  wrong_info: '曲名・アーティストが違う',
  wrong_instrument: '楽器が違う',
  inappropriate: '不適切な内容',
  other: 'その他',
};

/**
 * 理由ごとの件数は、まとめの項目の `r_{理由}` に持つ。
 * （11-backend-spec の `reasons{}` は、DynamoDB では「なければ空の map を作って +1」を1回の更新でできないため、平らにした。
 *   API では reasons{} の形で返す）
 */
const reasonAttr = (r: ReportReason) => `r_${r}` as const;

interface SummaryItem {
  PK: string;
  SK: 'SUMMARY';
  youtubeId: string;
  count: number;
  firstAt: string;
  lastAt: string;
  state: 'open' | 'closed';
  closedAt?: string;
  [key: `r_${string}`]: number | undefined;
}

interface ReportItem {
  SK: string;
  reason: ReportReason;
  note?: string;
  createdAt: string;
}

function reasonsOf(s: SummaryItem): Partial<Record<ReportReason, number>> {
  const result: Partial<Record<ReportReason, number>> = {};
  for (const r of REPORT_REASONS) {
    const n = s[reasonAttr(r)];
    if (n) result[r] = n;
  }
  return result;
}

/** この人がこの動画を通報済みか */
export async function hasReported(deps: Deps, user: AuthUser, youtubeId: string) {
  const res = await deps.db.doc.send(
    new GetCommand({ TableName: deps.db.table, Key: keys.report(youtubeId, user.sub) }),
  );
  return res.Item !== undefined;
}

/** 通報（1人1動画1回）。閉じた通報に新しい通報が来たら、また未処理に戻す */
export async function createReport(
  deps: Deps,
  user: AuthUser,
  youtubeId: string,
  input: { reason: ReportReason; note?: string },
) {
  const now = deps.now().toISOString();
  const table = deps.db.table;
  try {
    await deps.db.doc.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            ConditionCheck: {
              TableName: table,
              Key: keys.video(youtubeId),
              ConditionExpression: 'attribute_exists(PK)',
            },
          },
          {
            Put: {
              TableName: table,
              Item: {
                ...keys.report(youtubeId, user.sub),
                reason: input.reason,
                note: input.note || undefined,
                createdAt: now,
              },
              ConditionExpression: 'attribute_not_exists(PK)',
            },
          },
          {
            Update: {
              TableName: table,
              Key: keys.reportSummary(youtubeId),
              UpdateExpression:
                'SET youtubeId = :id, firstAt = if_not_exists(firstAt, :now), lastAt = :now, #state = :open, GSI1PK = :gsi, GSI1SK = :now ADD #count :one, #reason :one REMOVE closedAt',
              ExpressionAttributeNames: {
                '#state': 'state',
                '#count': 'count',
                '#reason': reasonAttr(input.reason),
              },
              ExpressionAttributeValues: {
                ':id': youtubeId,
                ':now': now,
                ':open': 'open',
                ':gsi': keys.openReportsGsi,
                ':one': 1,
              },
            },
          },
        ],
      }),
    );
  } catch (err) {
    const failed = failedConditionIndexes(err);
    if (failed?.includes(0)) throw new HttpError('not_found', '動画が見つかりません');
    if (failed?.includes(1)) throw new HttpError('conflict', 'この動画はすでに通報しています');
    throw err;
  }

  // 通知に失敗しても通報は受け付ける
  try {
    const video = await getVideoItem(deps, youtubeId);
    const artist = video ? await getArtistItem(deps, video.artistId) : undefined;
    await deps.notifier.notify(
      `[TABTube] 通報: ${video?.songTitle ?? youtubeId}`,
      [
        `動画: ${video?.songTitle ?? '(不明)'} / ${artist?.name ?? '(不明)'}`,
        `https://www.youtube.com/watch?v=${youtubeId}`,
        `理由: ${REASON_LABELS[input.reason]}`,
        input.note ? `メモ: ${input.note}` : null,
        '',
        '管理画面の「通報」から確認してください。',
      ]
        .filter((l) => l !== null)
        .join('\n'),
    );
  } catch (err) {
    console.error(JSON.stringify({ msg: 'notify failed', error: String(err) }));
  }
}

/** 未処理の通報（新しい順）。動画の情報と、1件ずつの理由・メモを付ける */
export async function listOpenReports(deps: Deps) {
  const summaries: SummaryItem[] = [];
  let startKey: Record<string, unknown> | undefined;
  do {
    const res = await deps.db.doc.send(
      new QueryCommand({
        TableName: deps.db.table,
        IndexName: 'GSI1',
        KeyConditionExpression: 'GSI1PK = :pk',
        ExpressionAttributeValues: { ':pk': keys.openReportsGsi },
        ScanIndexForward: false,
        ExclusiveStartKey: startKey,
      }),
    );
    summaries.push(...((res.Items ?? []) as SummaryItem[]));
    startKey = res.LastEvaluatedKey;
  } while (startKey);

  return Promise.all(
    summaries.map(async (s) => {
      const [video, reports] = await Promise.all([
        getVideoItem(deps, s.youtubeId),
        queryAll<ReportItem>(deps.db, `REPORT#${s.youtubeId}`, 'BY#'),
      ]);
      const artist = video ? await getArtistItem(deps, video.artistId) : undefined;
      return {
        youtubeId: s.youtubeId,
        count: s.count,
        reasons: reasonsOf(s),
        firstAt: s.firstAt,
        lastAt: s.lastAt,
        video: video
          ? {
              songTitle: video.songTitle,
              artist: { id: video.artistId, name: artist?.name ?? '' },
              instruments: video.instruments,
              status: video.status,
            }
          : null,
        // 通報した人は出さない（理由とメモだけ）
        reports: reports
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map((r) => ({ reason: r.reason, note: r.note ?? '', createdAt: r.createdAt })),
      };
    }),
  );
}

/** 問題なしとして閉じる（未処理の一覧から外す） */
export async function closeReport(deps: Deps, youtubeId: string) {
  try {
    await deps.db.doc.send(
      new UpdateCommand({
        TableName: deps.db.table,
        Key: keys.reportSummary(youtubeId),
        UpdateExpression: 'SET #state = :closed, closedAt = :now REMOVE GSI1PK, GSI1SK',
        ConditionExpression: 'attribute_exists(PK)',
        ExpressionAttributeNames: { '#state': 'state' },
        ExpressionAttributeValues: { ':closed': 'closed', ':now': deps.now().toISOString() },
      }),
    );
  } catch (err) {
    if (isConditionalCheckFailed(err)) throw new HttpError('not_found', '通報が見つかりません');
    throw err;
  }
}
