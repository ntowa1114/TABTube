/** 編集距離。max を超えたら max + 1 を返す（打ち切り） */
export function boundedLevenshtein(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]!;
    prev[0] = i;
    let rowMin = prev[0];
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j]!;
      prev[j] = Math.min(prev[j]! + 1, prev[j - 1]! + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
      rowMin = Math.min(rowMin, prev[j]!);
    }
    if (rowMin > max) return max + 1;
  }
  return prev[b.length]!;
}

/**
 * 似ている名前の組（正規化後の編集距離が2以下）。
 * 短い名前は少し違うだけで別人のことが多いので、距離は「短い方の長さの4分の1」までに抑える（3文字以下は候補にしない、4〜7文字は1まで）
 */
export function similarPairs(norms: string[]): { a: string; b: string; distance: number }[] {
  const pairs: { a: string; b: string; distance: number }[] = [];
  const sorted = [...new Set(norms)].sort();
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      const a = sorted[i]!;
      const b = sorted[j]!;
      const limit = Math.min(2, Math.floor(Math.min(a.length, b.length) / 4));
      if (limit === 0) continue;
      const d = boundedLevenshtein(a, b, limit);
      if (d <= limit) pairs.push({ a, b, distance: d });
    }
  }
  return pairs;
}
