/**
 * 秒を「1:23.4」「12:03.0」「1:02:03.4」の形にする。
 * 小数第1位は四捨五入ではなく切り捨て。負の値と NaN は 0 とみなす。
 */
export function formatTime(sec: number, withTenths = true): string {
  const safe = Number.isFinite(sec) && sec > 0 ? sec : 0;
  // 2.3 * 10 = 22.999… のような誤差で 1 つ下に落ちないよう、わずかに足してから切り捨てる
  const tenthsTotal = Math.floor(safe * 10 + 1e-6);
  const totalSec = Math.floor(tenthsTotal / 10);
  const tenths = tenthsTotal % 10;
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const ss = String(s).padStart(2, '0');
  const base = h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
  return withTenths ? `${base}.${tenths}` : base;
}

/**
 * 「1:12.0」「1:12」「72」「72.5」「1:02:03.4」を秒に変換する。全角数字も受け付ける。
 * コロン区切りの分・秒が 60 以上など、不正な入力は null。
 */
export function parseTime(input: string): number | null {
  const text = input.normalize('NFKC').trim();
  if (text === '') return null;
  const parts = text.split(':');
  if (parts.length > 3) return null;

  const last = parts[parts.length - 1]!;
  if (!/^\d+(\.\d+)?$/.test(last)) return null;
  const head = parts.slice(0, -1);
  if (!head.every((p) => /^\d+$/.test(p))) return null;

  const seconds = Number(last);
  if (head.length >= 1 && seconds >= 60) return null;
  let total = seconds;
  if (head.length === 1) {
    total += Number(head[0]) * 60;
  } else if (head.length === 2) {
    const minutes = Number(head[1]);
    if (minutes >= 60) return null;
    total += Number(head[0]) * 3600 + minutes * 60;
  }
  return Math.round(total * 1000) / 1000;
}
