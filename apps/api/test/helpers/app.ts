import { createApp } from '../../src/app';
import type { Db } from '../../src/db/client';
import type { Deps } from '../../src/deps';
import type { YouTubeClient, YouTubeSearchItem, YouTubeVideo } from '../../src/youtube/client';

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
  /** search に渡された検索語（呼ばれた回数の確認用） */
  readonly searches: string[] = [];
  /** 次の search で投げるエラー */
  failNextSearch: Error | null = null;

  async search(query: string): Promise<YouTubeSearchItem[]> {
    this.searches.push(query);
    if (this.failNextSearch) {
      const err = this.failNextSearch;
      this.failNextSearch = null;
      throw err;
    }
    return [...this.videos.values()].slice(0, 20).map((v) => ({
      youtubeId: v.id,
      title: v.title,
      channelTitle: v.channelTitle,
      thumbnailUrl: `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`,
      publishedAt: '2026-01-01T00:00:00Z',
    }));
  }

  add(id: string, overrides: Partial<YouTubeVideo> = {}) {
    this.videos.set(id, {
      id,
      title: `【TAB譜】曲${id} / アーティスト${id}【ギター】`,
      channelTitle: 'チャンネル',
      durationSec: 240,
      embeddable: true,
      madeForKids: false,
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
  const notifications: { subject: string; message: string }[] = [];
  const deletedUsers: { sub: string; username?: string }[] = [];
  const deps: Deps = {
    db: db ?? { doc: undefined as never, table: 'unused' },
    youtube,
    notifier: {
      notify: async (subject, message) => {
        notifications.push({ subject, message });
      },
    },
    users: {
      deleteUser: async (user) => {
        deletedUsers.push({ sub: user.sub, username: user.username });
      },
    },
    now: () => new Date((clock += 1000)),
    newId: testId,
  };
  const app = createApp(config, deps);

  /** API Gateway の JWT オーソライザーを通ったことにしてリクエストする */
  function as(sub: string | null, opts: { admin?: boolean; username?: string } = {}) {
    const env = sub
      ? {
          event: {
            requestContext: {
              authorizer: {
                jwt: {
                  claims: {
                    sub,
                    ...(opts.admin ? { 'cognito:groups': '[admin]' } : {}),
                    ...(opts.username ? { username: opts.username } : {}),
                  },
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

  /** 時計を進める（キャッシュの期限や日付の切り替わりの確認用） */
  const advance = (ms: number) => {
    clock += ms;
  };

  return { app, deps, youtube, as, advance, notifications, deletedUsers };
}
