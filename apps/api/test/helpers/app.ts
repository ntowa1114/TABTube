import { createApp } from '../../src/app';
import type { Db } from '../../src/db/client';
import type { Deps } from '../../src/deps';
import type { YouTubeClient, YouTubeVideo } from '../../src/youtube/client';

export const config = {
  stage: 'test',
  tableName: 'unused',
  userPoolId: 'ap-northeast-1_TEST',
  userPoolClientId: 'testclient',
};

/** videos.list の代わり。登録した動画だけを返す（削除・非公開の動画は返さない、を再現） */
export class FakeYouTube implements YouTubeClient {
  readonly videos = new Map<string, YouTubeVideo>();
  calls = 0;

  add(id: string, overrides: Partial<YouTubeVideo> = {}) {
    this.videos.set(id, {
      id,
      title: `【TAB譜】曲${id} / アーティスト${id}【ギター】`,
      channelTitle: 'チャンネル',
      durationSec: 240,
      embeddable: true,
      privacyStatus: 'public',
      liveBroadcastContent: 'none',
      ...overrides,
    });
    return id;
  }

  async getVideos(ids: string[]) {
    this.calls++;
    return new Map(ids.flatMap((id) => (this.videos.has(id) ? [[id, this.videos.get(id)!]] : [])));
  }
}

let idCounter = 0;
/** 26文字の ULID 形式の ID を順番に作る */
export function testId(): string {
  idCounter++;
  return `01TEST${String(idCounter).padStart(20, '0')}`;
}

/** 11文字の YouTube の動画ID を作る */
export function videoId(n: number): string {
  return `vid${String(n).padStart(8, '0')}`;
}

export function createTestApp(db: Db | null) {
  const youtube = new FakeYouTube();
  let clock = Date.parse('2026-12-18T00:00:00Z');
  const deps: Deps = {
    db: db ?? { doc: undefined as never, table: 'unused' },
    youtube,
    now: () => new Date((clock += 1000)),
    newId: testId,
  };
  const app = createApp(config, deps);

  /** API Gateway の JWT オーソライザーを通ったことにしてリクエストする */
  function as(sub: string | null, opts: { admin?: boolean } = {}) {
    const env = sub
      ? {
          event: {
            requestContext: {
              authorizer: {
                jwt: {
                  claims: { sub, ...(opts.admin ? { 'cognito:groups': '[admin]' } : {}) },
                  scopes: [],
                },
              },
            },
          },
        }
      : {};
    const request = (method: string, path: string, json?: unknown) =>
      app.request(
        `/api/v1${path}`,
        {
          method,
          headers: json === undefined ? {} : { 'content-type': 'application/json' },
          body: json === undefined ? undefined : JSON.stringify(json),
        },
        env as never,
      );
    return {
      get: (path: string) => request('GET', path),
      post: (path: string, json?: unknown) => request('POST', path, json ?? {}),
      put: (path: string, json?: unknown) => request('PUT', path, json ?? {}),
      patch: (path: string, json?: unknown) => request('PATCH', path, json ?? {}),
      delete: (path: string) => request('DELETE', path),
    };
  }

  return { app, deps, youtube, as };
}
