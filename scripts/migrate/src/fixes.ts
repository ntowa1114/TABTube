/** 旧データのアーティスト名に付いた余計な文字を取る（取り込み時のタイトル解析の崩れ） */
const SUFFIX_RULES: RegExp[] = [
  /\s*(ベース|ギター)\s*(で)?弾いてみた.*$/,
  /\s*[(（]\s*(guitar|bass|ギター|ベース)(?![a-z])[^)）]*([)）].*)?$/i,
  /\s*(フル|ソロ)?ギター(カバー|アレンジ).*$/,
  /\s*弾いてみた.*$/,
  /\s+(ギター|ベース)$/,
  /\s*[(（]?\s*cover\s*[)）]?$/i,
];
/** パートの区別（Gt1・Gt2 など）は曲名の後ろに移す */
const PART_RULE = /\s*((?:Gt|Ba)\.?\s*\d)$/i;

export interface NameFix {
  name: string;
  /** 曲名の後ろに付ける（例 "Gt1"） */
  part: string | null;
}

export function suggestArtistFix(original: string): NameFix {
  let name = original.trim();
  let part: string | null = null;
  const m = name.match(PART_RULE);
  if (m) {
    part = m[1]!.replace(/\s+/g, '');
    name = name.slice(0, m.index).trim();
  }
  for (const rule of SUFFIX_RULES) name = name.replace(rule, '').trim();
  // 全部消えてしまうなら直さない
  return name ? { name, part } : { name: original.trim(), part: null };
}
