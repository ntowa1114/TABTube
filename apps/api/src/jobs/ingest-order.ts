/** 取り込みの並べ方（DB を使わない部分。11-backend-spec §7） */

export interface Last {
  channelId: string | null;
  artistNorm: string | null;
}

/**
 * チャンネルを順番に回して1本ずつ取り出す。各チャンネルの中は渡された順（優先する順）。
 * 前回最後に登録したチャンネルの次から回し始める
 */
export function roundRobin<T>(
  queues: ReadonlyMap<string, readonly T[]>,
  lastChannelId: string | null,
  max: number,
): T[] {
  const ids = [...queues.keys()].sort();
  const after = lastChannelId === null ? -1 : ids.findIndex((id) => id > lastChannelId);
  const order = after <= 0 ? ids : [...ids.slice(after), ...ids.slice(0, after)];
  const out: T[] = [];
  for (let round = 0; out.length < max; round++) {
    let took = false;
    for (const id of order) {
      const item = queues.get(id)![round];
      if (item === undefined) continue;
      took = true;
      out.push(item);
      if (out.length >= max) break;
    }
    if (!took) break;
  }
  return out;
}

/**
 * 新着が1つのチャンネルで埋まらないように並べる。
 * - 直前と同じチャンネルは置かない（置けるものがなければ、残りは次回へ回す）
 * - 直前と同じアーティストも、ほかに置けるものがあれば避ける
 */
export function arrange<T extends { channelId: string; artistNorm: string }>(
  items: readonly T[],
  last: Last,
  limit: number,
): { picked: T[]; deferred: T[] } {
  const rest = [...items];
  const picked: T[] = [];
  let prev = last;
  while (picked.length < limit && rest.length > 0) {
    let i = rest.findIndex(
      (x) => x.channelId !== prev.channelId && x.artistNorm !== prev.artistNorm,
    );
    if (i < 0) i = rest.findIndex((x) => x.channelId !== prev.channelId);
    if (i < 0) break;
    const [item] = rest.splice(i, 1) as [T];
    picked.push(item);
    prev = { channelId: item.channelId, artistNorm: item.artistNorm };
  }
  return { picked, deferred: rest };
}
