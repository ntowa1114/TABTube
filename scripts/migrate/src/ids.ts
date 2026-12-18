import { createHash } from 'node:crypto';

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/**
 * 決まった入力から決まった ULID を作る（何度実行しても同じアーティストIDになるように）。
 * 先頭10文字は時刻（そのアーティストの最初の動画の登録日時）、残り16文字は seed のハッシュ
 */
export function deterministicUlid(seed: string, timeMs: number): string {
  let time = '';
  let t = Math.max(0, Math.floor(timeMs));
  for (let i = 0; i < 10; i++) {
    time = CROCKFORD[t % 32] + time;
    t = Math.floor(t / 32);
  }
  const hash = createHash('sha256').update(seed).digest();
  let rand = '';
  for (let i = 0; i < 16; i++) rand += CROCKFORD[hash[i]! % 32];
  return time + rand;
}
