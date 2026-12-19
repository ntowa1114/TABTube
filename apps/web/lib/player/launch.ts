/** 押したカードのサムネイルの位置。プレイヤーが開いたとき、そこから広げる */
let launch: { youtubeId: string; rect: DOMRect; at: number } | null = null;

export function rememberLaunch(youtubeId: string, thumbnail: Element | null): void {
  launch = thumbnail
    ? { youtubeId, rect: thumbnail.getBoundingClientRect(), at: Date.now() }
    : null;
}

export function takeLaunch(youtubeId: string): DOMRect | null {
  const found = launch;
  launch = null;
  return found && found.youtubeId === youtubeId && Date.now() - found.at < 3000 ? found.rect : null;
}

export const prefersReducedMotion = () =>
  document.documentElement.dataset.motion === 'reduce' ||
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
