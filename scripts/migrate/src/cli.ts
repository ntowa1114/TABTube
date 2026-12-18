import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { createApiKeyLoader } from '@tabtube/api/src/runtime';
import { createYouTubeClient } from '@tabtube/api/src/youtube/client';
import { parseCsv, toCsv } from './csv';
import type { NameFix } from './fixes';
import { fetchYouTubeInfo, type YouTubeInfo } from './enrich';
import { artistItem, artistNameItems, videoItem } from './items';
import { readNeonVideos } from './source';
import {
  mergeDecisionKey,
  transform,
  type MergeCandidate,
  type NameFixRow,
  type SwapCandidate,
} from './transform';
import { createWriter, existingKey } from './write';

const HELP = `使い方:
  pnpm --filter @tabtube/migrate migrate --dry-run
  pnpm --filter @tabtube/migrate migrate --apply --stage dev

  --dry-run          Neon と YouTube を読み、out/ に JSON と CSV を出すだけ（書き込まない）
  --apply            DynamoDB（tabtube-{stage}）に書き込む。直前の --dry-run の結果（out/）を使う
  --stage dev|prod   書き込み先
  --wcu <n>          1秒あたりの書き込み数の上限（既定 5＝テーブルの書き込み容量）
  --endpoint <url>   DynamoDB Local などに書くとき

環境変数:
  NEON_DATABASE_URL  Neon の接続文字列（scripts/migrate/.env）
  YOUTUBE_API_KEY    なければ SSM の /tabtube/dev/youtube-api-key を読む（AWS_PROFILE=tabtube）`;

const OUT = path.resolve(import.meta.dirname, '../out');
const MERGE_CSV = path.join(OUT, 'artist-merge-candidates.csv');
const NAME_FIX_CSV = path.join(OUT, 'artist-name-fixes.csv');
const SWAP_CSV = path.join(OUT, 'swap-candidates.csv');

const isYes = (value: string) =>
  ['yes', 'y', '1', 'まとめる', '入れ替える', '○'].includes(value.trim().toLowerCase());

async function readCsvFile(file: string) {
  const text = await readFile(file, 'utf8').catch(() => null);
  return text ? parseCsv(text) : [];
}

async function readNameFixes(): Promise<Map<string, NameFix>> {
  const map = new Map<string, NameFix>();
  for (const row of await readCsvFile(NAME_FIX_CSV)) {
    const fixed = (row.fixedName ?? '').trim();
    // 空なら案のとおり（引き継がない）
    if (!row.original || !fixed) continue;
    // 元の名前のままにしたらパートも動かさない
    map.set(row.original, {
      name: fixed,
      part: fixed === row.original.trim() ? null : (row.part ?? '').trim() || null,
    });
  }
  return map;
}

async function readSwapDecisions(): Promise<Map<string, boolean>> {
  const map = new Map<string, boolean>();
  for (const row of await readCsvFile(SWAP_CSV)) {
    if (row.youtubeId && row.swap?.trim()) map.set(row.youtubeId, isYes(row.swap));
  }
  return map;
}

async function readDecisions(): Promise<Map<string, boolean>> {
  const decisions = new Map<string, boolean>();
  const text = await readFile(MERGE_CSV, 'utf8').catch(() => null);
  if (!text) return decisions;
  for (const row of parseCsv(text)) {
    const value = (row.merge ?? '').trim().toLowerCase();
    if (!row.aNorm || !row.bNorm || !value) continue;
    decisions.set(
      mergeDecisionKey(row.aNorm, row.bNorm),
      ['yes', 'y', '1', 'まとめる', '○'].includes(value),
    );
  }
  return decisions;
}

async function dryRun() {
  const url = process.env.NEON_DATABASE_URL;
  if (!url) throw new Error('NEON_DATABASE_URL がありません（scripts/migrate/.env）');
  const decisions = await readDecisions();
  console.log(`まとめるかどうかの判断：${decisions.size}件を引き継ぎます`);

  const nameFixes = await readNameFixes();
  const swapDecisions = await readSwapDecisions();
  console.log(
    `名前の直し：${nameFixes.size}件、入れ替えの判断：${swapDecisions.size}件を引き継ぎます`,
  );

  const rows = await readNeonVideos(url);
  console.log(`Neon から ${rows.length} 行を読みました`);

  const youtube = createYouTubeClient(
    createApiKeyLoader({
      youtubeApiKey: process.env.YOUTUBE_API_KEY,
      youtubeApiKeyParam: '/tabtube/dev/youtube-api-key',
    }),
  );
  const ids = [...new Set(rows.map((r) => r.youtube_id))];
  const info = await fetchYouTubeInfo(youtube, ids, (done) =>
    process.stdout.write(`\rYouTube: ${done}/${ids.length}`),
  );
  process.stdout.write('\n');

  const result = transform(rows, {
    mergeDecisions: decisions,
    nameFixes,
    swapDecisions,
    ytTitles: new Map([...info].map(([id, v]) => [id, v.ytTitle])),
    ytChannels: new Map([...info].map(([id, v]) => [id, v.ytChannel])),
  });
  const fetchedAt = new Date().toISOString();

  const unavailable = result.videos
    .map((v) => {
      const yt = info.get(v.youtubeId);
      return { ...v, reason: yt ? yt.unavailable : 'not_found' };
    })
    .filter((v) => v.reason !== null);
  const artistName = new Map(result.artists.map((a) => [a.artistId, a.name]));

  await mkdir(OUT, { recursive: true });
  await writeFile(
    path.join(OUT, 'migration.json'),
    JSON.stringify(
      {
        fetchedAt,
        stats: result.stats,
        videos: result.videos,
        artists: result.artists,
        youtube: Object.fromEntries(info),
      },
      null,
      1,
    ),
  );
  // 既存の判断は残したまま、候補を書き直す（判断の列は merge）
  await writeFile(
    MERGE_CSV,
    toCsv<MergeCandidate>(
      result.mergeCandidates.sort(
        (a, b) => a.distance - b.distance || a.aNorm.localeCompare(b.aNorm),
      ),
      ['aName', 'aVideos', 'bName', 'bVideos', 'distance', 'merge', 'aNorm', 'bNorm'],
    ),
  );
  await writeFile(
    NAME_FIX_CSV,
    toCsv<NameFixRow>(result.nameFixes, [
      'original',
      'videos',
      'suggestedName',
      'part',
      'fixedName',
    ]),
  );
  await writeFile(
    SWAP_CSV,
    toCsv<SwapCandidate>(result.swapCandidates, [
      'youtubeId',
      'songTitle',
      'artistName',
      'basis',
      'suggested',
      'swap',
      'ytTitle',
      'songAsArtistVideos',
      'artistVideos',
    ]),
  );
  await writeFile(
    path.join(OUT, 'title-conflicts.csv'),
    toCsv(result.titleConflicts, [
      'youtubeId',
      'chosenTitle',
      'chosenArtist',
      'otherTitles',
      'otherArtists',
    ]),
  );
  await writeFile(
    path.join(OUT, 'other-instruments.csv'),
    toCsv(result.otherInstruments, ['youtubeId', 'title', 'instrument']),
  );
  await writeFile(
    path.join(OUT, 'unavailable.csv'),
    toCsv(
      unavailable.map((v) => ({
        ...v,
        artist: artistName.get(v.artistId) ?? '',
        url: `https://www.youtube.com/watch?v=${v.youtubeId}`,
      })),
      ['youtubeId', 'songTitle', 'artist', 'reason', 'url'],
    ),
  );
  await writeFile(
    path.join(OUT, 'artists.csv'),
    toCsv(
      result.artists.map((a) => ({ ...a, aliases: a.aliases.join(' | ') })),
      ['name', 'aliases', 'videoCount', 'artistId'],
    ),
  );

  const undecided = result.mergeCandidates.filter((c) => c.merge === '').length;
  // 7. 件数
  console.table({
    元の行数: rows.length,
    まとめた後の動画数: result.stats.videos,
    アーティスト数: result.stats.artists,
    直したアーティスト名: result.stats.namesFixed,
    曲名とアーティストを入れ替えた動画: result.stats.swapped,
    入れ替えの候補: result.swapCandidates.length,
    'unavailable の数': unavailable.length,
    曲名が食い違う動画: result.titleConflicts.length,
    'other になった楽器': result.otherInstruments.length,
    似ている名前の候補: result.mergeCandidates.length,
    うち未判断: undecided,
    判断でまとめた数: result.stats.mergedByDecision,
    'YouTube のユニット': Math.ceil(result.videos.length / 50),
  });
  console.log(`結果を ${path.relative(process.cwd(), OUT)}/ に出しました`);
}

async function apply(stage: string, wcu: number, endpoint?: string) {
  if (stage !== 'dev' && stage !== 'prod') throw new Error('--stage は dev か prod');
  const data = JSON.parse(await readFile(path.join(OUT, 'migration.json'), 'utf8')) as {
    fetchedAt: string;
    videos: Parameters<typeof videoItem>[0][];
    artists: Parameters<typeof artistItem>[0][];
    youtube: Record<string, YouTubeInfo>;
  };
  const writer = createWriter(`tabtube-${stage}`, { endpoint, writesPerSecond: wcu });
  console.log(`書き込み先：${writer.table}`);

  // 登録者がいる動画（新アプリで登録されたもの）は上書きしない
  const existingVideos = await writer.getExisting(
    data.videos.map((v) => ({ PK: `VIDEO#${v.youtubeId}`, SK: 'META' })),
    'PK, SK, createdBy',
  );
  const skipped = new Set(
    [...existingVideos.values()].filter((v) => v.createdBy !== 'migration').map((v) => v.PK),
  );
  // お気に入り数はすでにあれば残す
  const existingStats = await writer.getExisting(
    data.videos.map((v) => ({ PK: `VIDEO#${v.youtubeId}`, SK: 'STATS' })),
    'PK, SK',
  );
  // 名前の索引が他のアーティストを指していたら止める
  const nameItems = data.artists.flatMap(artistNameItems);
  const existingNames = await writer.getExisting(nameItems, 'PK, SK, artistId');
  const nameConflicts = nameItems.filter((n) => {
    const cur = existingNames.get(existingKey(n));
    return cur && cur.artistId !== n.artistId;
  });
  if (nameConflicts.length) {
    console.error('名前の索引が、移行しないアーティストを指しています：');
    for (const n of nameConflicts.slice(0, 20)) console.error(`  ${n.PK}`);
    throw new Error(
      `${nameConflicts.length} 件の名前が重なっています。管理画面でまとめてから再実行してください`,
    );
  }

  const videos = data.videos
    .filter((v) => !skipped.has(`VIDEO#${v.youtubeId}`))
    .map((v) => videoItem(v, data.youtube[v.youtubeId], data.fetchedAt));
  const stats = data.videos
    .filter((v) => !existingStats.has(existingKey({ PK: `VIDEO#${v.youtubeId}`, SK: 'STATS' })))
    .map((v) => ({ PK: `VIDEO#${v.youtubeId}`, SK: 'STATS', favoriteCount: 0 }));
  // アーティスト → 索引 → 動画の順（動画が先に見えても、アーティストがいないことはない）
  const items = [...data.artists.map(artistItem), ...nameItems, ...stats, ...videos];
  console.log(
    `アーティスト ${data.artists.length}、名前の索引 ${nameItems.length}、STATS ${stats.length}、動画 ${videos.length}（登録者がいるので飛ばした動画 ${skipped.size}）`,
  );
  console.log(`およそ ${Math.ceil(items.length / wcu / 60)} 分かかります`);
  const started = Date.now();
  await writer.putAll(items, (done) =>
    process.stdout.write(
      `\r${done}/${items.length}（${Math.round((Date.now() - started) / 1000)}秒）`,
    ),
  );
  process.stdout.write('\n完了しました。カタログは数分以内に作り直されます\n');
}

const { values } = parseArgs({
  options: {
    'dry-run': { type: 'boolean' },
    apply: { type: 'boolean' },
    stage: { type: 'string' },
    wcu: { type: 'string', default: '5' },
    endpoint: { type: 'string' },
    help: { type: 'boolean' },
  },
});
if (values.help || (!values['dry-run'] && !values.apply)) {
  console.log(HELP);
} else if (values['dry-run']) {
  await dryRun();
} else {
  await apply(values.stage ?? '', Number(values.wcu), values.endpoint);
}
