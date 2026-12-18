export const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function isYoutubeId(value: string): boolean {
  return YOUTUBE_ID_RE.test(value);
}

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

/**
 * YouTube の URL または動画ID（11文字）から動画IDを取り出す。取り出せなければ null。
 * 対応：watch?v=、youtu.be/、/embed/、/shorts/、/live/、/v/
 */
export function extractYoutubeId(input: string): string | null {
  const text = input.trim();
  if (isYoutubeId(text)) return text;

  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  let id: string | null | undefined = null;

  if (host === 'youtu.be') {
    id = url.pathname.split('/')[1];
  } else if (YOUTUBE_HOSTS.has(host)) {
    if (url.pathname === '/watch') {
      id = url.searchParams.get('v');
    } else {
      const m = url.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/?#]+)/);
      id = m?.[1];
    }
  }
  return id && isYoutubeId(id) ? id : null;
}

/** サムネイルの URL（保存せず、毎回この URL を直接表示する） */
export function thumbnailUrl(youtubeId: string, size: 'mq' | 'hq' = 'hq'): string {
  return `https://i.ytimg.com/vi/${youtubeId}/${size}default.jpg`;
}
