/**
 * 検索用の正規化。検索語とデータの両方に同じ処理をかけてから比較する。
 * NFKC（全角・半角の統一）→ 小文字化 → カタカナをひらがなへ → 空白・記号の削除
 */
export function normalize(text: string): string {
  return katakanaToHiragana(text.normalize('NFKC').toLowerCase()).replace(/[^\p{L}\p{N}]/gu, '');
}

/** 検索語を単語に分け、それぞれを正規化する（空の単語は捨てる） */
export function tokenize(query: string): string[] {
  return query
    .normalize('NFKC')
    .split(/\s+/u)
    .map(normalize)
    .filter((t) => t !== '');
}

/** ァ〜ヶ（U+30A1〜U+30F6）をひらがなに変換する。長音「ー」はそのまま */
export function katakanaToHiragana(text: string): string {
  return text.replace(/[\u30a1-\u30f6]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
}
