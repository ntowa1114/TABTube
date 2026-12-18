# 03 共通部品

置き場所の目安：`apps/web/components/ui/`（汎用部品）と `apps/web/components/`（TABTube固有の部品）。
すべての部品で、状態は「通常・ホバー・フォーカス・無効・選択中（あるもの）・処理中（あるもの）」を用意する。フォーカスは `focus-visible:outline-2 outline-offset-2 outline-accent`。

## 型（共通）

```ts
// packages/shared に置く
export type Instrument = 'guitar' | 'bass' | 'drums' | 'keyboard' | 'other';

export interface VideoSummary {
  youtubeId: string;
  songTitle: string;          // 最大100文字
  artist: { id: string; name: string };
  instruments: Instrument[];  // 1〜5個、並び順は 01-foundations の楽器順
  favoriteCount: number;
  durationSec?: number;       // サムネイル右下の長さ表示。※データモデルに未定義。下の注記を参照
  status: 'active' | 'unavailable' | 'hidden';
  createdAt: string;          // ISO
}
```

> **注記（データモデルへの追加）**：Figmaのカードはサムネイル右下に動画の長さ（`4:58`）を出している。設計書のデータモデルには長さがないので、`videos.list` の `contentDetails.duration` から `ytDurationSec` を取得し、YouTube由来データとして `ytFetchedAt` と一緒に30日以内に再取得する。取れない間は長さ表示を省く。

## 1. ボタン `Button`

```ts
interface ButtonProps {
  variant: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';      // 32 / 40 / 48px（タッチ環境では sm も44px以上にする）
  icon?: LucideIcon;               // 左に16px
  loading?: boolean;               // 押した直後〜完了まで。スピナー＋無効化、幅は変えない
  disabled?: boolean;
}
```

| variant | 見た目 |
| --- | --- |
| primary | `bg-action text-on-action`、太字。1画面に原則1つ（「練習を続ける」「再生」「登録する」など） |
| secondary | `bg-bg border border-border`、太字。ホバーで `bg-surface` |
| ghost | 枠なし、`text-accent`（「もっと見る →」など） |
| danger | `text-danger` の secondary。確定ダイアログの最終ボタンのみ塗り |

角丸 `rounded-control`、左右の余白 12〜16px。無効は `opacity-50 cursor-not-allowed`。

## 2. アイコンボタン `IconButton`

正方形（32/40/44/48px）、secondary と同じ枠。`aria-label` 必須。カード内の「プレイリストに追加（`ListPlus`）」「…（`MoreHorizontal`）」は枠なしの32pxで、アイコン16px `text-muted`。

## 3. 検索入力 `SearchInput`

- 高さ 44px（検索画面）／40px（その他）。左に `Search` 18px、右に入力があるときだけ `X`（クリア）
- フォーカス時は枠を2px `accent`
- プレースホルダ：「曲名・アーティスト名・YouTubeのURL」（トップは「曲名・アーティスト名で探す」）
- IME変換中（`compositionstart`〜`end`）は検索しない。確定ごとに即時フィルタ（デバウンス不要。ライブラリ検索は端末内）

## 4. フィルターのチップ `FilterChip` / `InstrumentFilter`

```ts
interface InstrumentFilterProps {
  value: 'all' | 'guitar' | 'bass' | 'others' | Exclude<Instrument, 'guitar' | 'bass'>;
  onChange(v: InstrumentFilterProps['value']): void;
}
```

- 高さ32px、`rounded-pill`、文字13〜14px、左右12px
- 並び：すべて／ギター／ベース／その他の楽器（▼）。「その他の楽器」を押すと、ドラム・キーボード・その他を選ぶメニューを出す。選んだらチップの文字をその楽器名にする
- 選択中は [01-foundations.md の選択ルール](01-foundations.md#選択中の表示楽器バッジと見分けるためのルール)（面＋2pxの枠＋チェック）
- `role="radiogroup"`、矢印キーで移動

## 5. 楽器バッジ `InstrumentBadge`

```ts
interface InstrumentBadgeProps { instrument: Instrument; asLink?: { href: string } }
```

- 高さ22px、`rounded-pill`、左右10px、文字12px太字。塗りは楽器の `*-bg`、文字は `*-fg`。枠線なし
- カード内ではリンクにでき、押すとその楽器でプレイヤーを開く（`/watch?v=…&i=bass`）

## 6. 動画カード `VideoCard`

```ts
interface VideoCardProps {
  video: VideoSummary;
  layout: 'grid' | 'list';
  preferredInstrument?: Instrument; // 絞り込み中の楽器。なければ instruments[0] で開く
  isFavorite: boolean;
}
```

**grid**（PCの新着など。3列、間隔12px）

```
┌─────────────────────────┐
│ サムネイル（object-cover）    │  高さはカード幅×0.43（Figma：316×136）
│                    [3:44] │  右下に長さ（黒60%の角丸、白12px）
├─────────────────────────┤
│ 曲名（16px太字・1行）  [≡+][…]│
│ アーティスト（12px muted・リンク）│
│ [ギター][ベース] ♡ 34        │
└─────────────────────────┘
```

**list**（スマホの一覧、PCの人気・検索結果）：左にサムネイル（PC 112×63／スマホ 88×50）、右に曲名・アーティスト・バッジとお気に入り数、右端に `≡+` と `…`。行の高さ約72〜90px、内側12px。

共通の動作：

- カード全体がプレイヤーへのリンク。アーティスト名・楽器バッジ・ボタン類は独立して押せる（イベントの伝播を止める）
- お気に入り数：`Heart` 13px＋数字。0のときは「0」ではなくハートだけを出す。自分のお気に入りなら塗りつぶし
- `…` メニュー：お気に入りに追加／外す、通報する（未ログインなら M-10）
- `≡+`：プレイリストに追加（M-04。未ログインなら M-10）
- `status: 'unavailable'` は全体を `opacity-50` にし、サムネイル上に「再生できません」
- 曲名・アーティストは1行で省略（`truncate`）、`title` 属性に全文
- サムネイル：`https://i.ytimg.com/vi/{id}/hqdefault.jpg`（`mqdefault.jpg` でも可）、`loading="lazy"`。失敗したら `bg-surface` に `Music` アイコン
- 一覧からプレイヤーへの遷移用に、サムネイルに `view-transition-name: thumb-{youtubeId}` を付ける

## 7. 節の見出し `SectionHeader`

左に見出し（18px太字）、右に ghost ボタン「もっと見る →」（`ArrowRight` 14px、`text-accent` 12px太字）。

## 8. 続きから練習カード `ContinueCard`（ホーム）

- PC：`bg-surface border rounded-control`、内側12px。左にサムネイル 246×138、中央に「最後に練習した動画」（12px accent 太字）、曲名（24px太字）、アーティスト、楽器バッジ＋`Bookmark`「保存した区間 3件」、「前回 1:23 / 4:58」。右端に primary 「▷ 練習を続ける」（44px）
- スマホ：サムネイル 104×58、右に曲名・アーティスト・バッジ・「区間 3件」、その下に primary 「▷ 続きから」
- 未ログイン時は区間数を出さない（「前回 1:23 / 4:58」だけ）

## 9. 練習中バー `PracticingBar`

[02-app-shell.md](02-app-shell.md#3-練習中バー) を参照。PCは幅207px・高さ78px、`bg-surface border rounded-control`。

## 10. ナビゲーション `Sidebar` / `TabBar` / `AppHeader`

[02-app-shell.md](02-app-shell.md#2-画面の骨組み) を参照。タブの定義は1か所にまとめる：

```ts
const TABS = [
  { id: 'home',   href: '/home',   label: 'ホーム',     icon: Home },
  { id: 'search', href: '/search', label: '検索',       icon: Search },
  { id: 'player', href: '/watch',  label: 'プレイヤー', icon: SquarePlay },
  { id: 'me',     href: '/me',     label: 'マイページ', icon: User, guest: { label: 'ログイン', icon: LogIn } },
] as const;
```

## 11. モーダル・シート `Dialog`

- 1つの部品で、PCは中央のモーダル、スマホは下からのシートに切り替える
- PCは幅536px（狭いものは420px）、`rounded-control shadow-overlay`、背景に `bg-black/40`
- 構成：タイトル行（高さ76px、タイトル20px太字＋右上に `X`）／区切り線／本文（スクロール可）／区切り線／操作行（右寄せ。キャンセル＝secondary、確定＝primary）
- スマホのシートは上に「つまみ」（40×4px）、最大高さ90vh、下端は safe-area を考慮
- Esc とキャンセルで閉じ、開く前の要素にフォーカスを戻す。開いている間はフォーカスを閉じ込める
- **プレイヤーの上には開かない**：スマホのプレイヤーで開くシートは動画の下端より下から出す（動画を覆わない高さに制限する）

## 12. ポップオーバー `Popover`

A点・B点の調整などで使う小さな浮き部品。`bg-bg border rounded-control shadow-overlay`、内側16px。押した要素の上に出し、下向きの矢印を付ける。外側クリックと Esc で閉じる。**動画エリアに重なる位置には出さない**（重なる場合は下や横に回す）。

## 13. トースト `Toast`

- 画面下中央（スマホはタブバーの上）、幅最大360px、`bg-bg border rounded-control shadow-overlay`
- 左にアイコン（成功は `CircleCheck` 緑、取り消し系は `CircleMinus` 赤）、文言14px太字
- 削除系は右に「元に戻す」（ghost）を5秒間。それ以外は3秒で消える
- `role="status"`

## 14. スケルトン `Skeleton`

中身と同じ形の灰色ブロック（`bg-surface`、角丸同じ）。点滅は1.5秒周期のゆっくりしたもの。動きを減らす設定では点滅しない。

## 15. 空の状態 `EmptyState`

`bg-surface border rounded-control`、内側20px。見出し（16px太字）＋説明（14px muted）＋次の行動のボタン（任意）。文言は [07](07-states-and-copy.md)。

## 16. その場のエラー `InlineError`

失敗した場所のすぐ下に `text-danger` で理由＋「もう一度試す」。入力内容は消さない。

## 17. 案内バー `NoticeBar`

上部に置く細いバー（高さ40px、`bg-surface border-b`）。用途：オフライン（「オフラインです」）、未ログインの案内（「ログインすると…［ログイン］×」）。

## 18. フォーム部品

- 入力欄：高さ40px（スマホ44px）、`border rounded-control`、フォーカスで2px accent。ラベルは上に14px太字、必須は「*」
- 「自動入力」ラベル：入力欄の右上に、`bg-accent-subtle text-accent` の小さなピル（12px）
- チェックボックス・ラジオ：選択行全体を押せるようにし、選択中は行に選択ルール（面＋枠）を当てる
- セグメント（「練習／区間」などのタブ）：高さ40px、2〜3等分、選択中は選択ルール
