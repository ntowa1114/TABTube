# 01 基盤：デザイントークン・文字・動き

コンセプトは「**静かな練習台**」。曲を探すときは一覧性、弾くときは時刻と操作を優先する。
ニュートラルな面を1pxの線で区切り、主要操作は緑、リンクと選択は青。楽器は淡い色とラベルで区別する。影は浮く部品（モーダル・ポップオーバー・トースト・スマホのプレイヤーで固定した操作ボタン）だけに使う。

## 1. トークン（そのまま `app/globals.css` に置く）

テーマは `<html data-theme="light|dark">` で切り替える。属性がないとき（「端末に合わせる」）は `prefers-color-scheme` に従う。

```css
@import "tailwindcss";

/* dark: バリアントを data-theme / 端末設定の両方に対応させる */
@custom-variant dark (&:where([data-theme="dark"], [data-theme="dark"] *));

/* ---- ライト（初期値） ---- */
:root {
  --tt-bg: #FFFFFF;            /* 背景・カード */
  --tt-surface: #F6F8FA;       /* ヘッダー・選択面・補助面 */
  --tt-border: #D1D9E0;        /* 区切り線・入力枠 */
  --tt-fg: #1F2328;            /* 本文 */
  --tt-muted: #59636E;         /* 補助情報・線画アイコン */
  --tt-accent: #0969DA;        /* リンク・フォーカス・選択の枠 */
  --tt-accent-subtle: #EAF3FF; /* 選択・ループ範囲の面 */
  --tt-action: #1C8138;        /* 主要操作（白文字） */
  --tt-action-hover: #197632;
  --tt-on-action: #FFFFFF;
  --tt-tab-line: #FD8C73;      /* タブ選択の下線 */
  --tt-danger: #B4232A;        /* 削除・失敗 */
  --tt-success: #1C8138;       /* 成功のアイコン（ダークは #3FB950） */
  --tt-video-bg: #212327;      /* 動画エリアの読み込み前の背景 */

  --tt-guitar-bg: #EAF3FF;  --tt-guitar-fg: #0756AA;
  --tt-bass-bg:   #F3EEFF;  --tt-bass-fg:   #6941A5;
  --tt-drums-bg:  #FFF1DE;  --tt-drums-fg:  #873D0C;
  --tt-keys-bg:   #DCF8ED;  --tt-keys-fg:   #00634E;
  --tt-other-bg:  #F6F8FA;  --tt-other-fg:  #59636E;

  --tt-section-1: #B45309; --tt-section-2: #8250DF; --tt-section-3: #0F766E; /* 保存した区間の色分け */
  --tt-section-4: #BF3989; --tt-section-5: #4D7C0F;

  --tt-shadow-overlay: 0 8px 24px rgba(31, 35, 40, 0.14);
  color-scheme: light;
}

/* ---- ダーク ---- */
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { /* 端末に合わせる */
    --tt-bg: #0D1117; --tt-surface: #161B22; --tt-border: #3D444D;
    --tt-fg: #F0F6FC; --tt-muted: #A3AEBC;
    --tt-accent: #58A6FF; --tt-accent-subtle: #182D46;
    --tt-action: #1C8138; --tt-action-hover: #238A40; --tt-on-action: #FFFFFF;
    --tt-tab-line: #FD8C73; --tt-danger: #FF9B98; --tt-video-bg: #010409;
    --tt-guitar-bg: #182D46; --tt-guitar-fg: #8CC4FF;
    --tt-bass-bg: #2A2140;   --tt-bass-fg: #D8B9FF;
    --tt-drums-bg: #382413;  --tt-drums-fg: #FFC494;
    --tt-keys-bg: #18352D;   --tt-keys-fg: #8CE1C6;
    --tt-other-bg: #161B22;  --tt-other-fg: #A3AEBC;
    --tt-section-1: #F0A35E; --tt-section-2: #BE9BFF; --tt-section-3: #4FD1C5;
    --tt-section-4: #F58AC6; --tt-section-5: #A8D65C;
    --tt-shadow-overlay: 0 8px 24px rgba(1, 4, 9, 0.6);
    color-scheme: dark;
  }
}
[data-theme="dark"] {
  --tt-bg: #0D1117; --tt-surface: #161B22; --tt-border: #3D444D;
  --tt-fg: #F0F6FC; --tt-muted: #A3AEBC;
  --tt-accent: #58A6FF; --tt-accent-subtle: #182D46;
  --tt-action: #1C8138; --tt-action-hover: #238A40; --tt-on-action: #FFFFFF;
  --tt-tab-line: #FD8C73; --tt-danger: #FF9B98; --tt-video-bg: #010409;
  --tt-guitar-bg: #182D46; --tt-guitar-fg: #8CC4FF;
  --tt-bass-bg: #2A2140;   --tt-bass-fg: #D8B9FF;
  --tt-drums-bg: #382413;  --tt-drums-fg: #FFC494;
  --tt-keys-bg: #18352D;   --tt-keys-fg: #8CE1C6;
  --tt-other-bg: #161B22;  --tt-other-fg: #A3AEBC;
  --tt-section-1: #F0A35E; --tt-section-2: #BE9BFF; --tt-section-3: #4FD1C5;
  --tt-section-4: #F58AC6; --tt-section-5: #A8D65C;
  --tt-shadow-overlay: 0 8px 24px rgba(1, 4, 9, 0.6);
  color-scheme: dark;
}

/* ---- Tailwind のユーティリティ名に対応づける ---- */
@theme inline {
  --color-bg: var(--tt-bg);
  --color-surface: var(--tt-surface);
  --color-border: var(--tt-border);
  --color-fg: var(--tt-fg);
  --color-muted: var(--tt-muted);
  --color-accent: var(--tt-accent);
  --color-accent-subtle: var(--tt-accent-subtle);
  --color-action: var(--tt-action);
  --color-action-hover: var(--tt-action-hover);
  --color-on-action: var(--tt-on-action);
  --color-tab-line: var(--tt-tab-line);
  --color-danger: var(--tt-danger);
  --color-video-bg: var(--tt-video-bg);
  --color-guitar-bg: var(--tt-guitar-bg); --color-guitar-fg: var(--tt-guitar-fg);
  --color-bass-bg: var(--tt-bass-bg);     --color-bass-fg: var(--tt-bass-fg);
  --color-drums-bg: var(--tt-drums-bg);   --color-drums-fg: var(--tt-drums-fg);
  --color-keys-bg: var(--tt-keys-bg);     --color-keys-fg: var(--tt-keys-fg);
  --color-other-bg: var(--tt-other-bg);   --color-other-fg: var(--tt-other-fg);
  --shadow-overlay: var(--tt-shadow-overlay);
}

@theme {
  --font-sans: "Noto Sans JP", system-ui, -apple-system, "Hiragino Sans", sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;

  /* 文字サイズ（行送りは本文1.5） */
  --text-meta: 12px;   --text-meta--line-height: 1.5;
  --text-body: 14px;   --text-body--line-height: 1.5;
  --text-item: 16px;   --text-item--line-height: 1.45;   /* カードの曲名・項目名 */
  --text-section: 18px; --text-section--line-height: 1.4; /* 「新着」などの節見出し */
  --text-title: 24px;  --text-title--line-height: 1.35;  /* 画面見出し・プレイヤーの曲名 */
  --text-time: 26px;   --text-time--line-height: 1.2;    /* 時刻（パネル内） */
  --text-time-lg: 32px; --text-time-lg--line-height: 1.1; /* プレイヤーの操作パネルの現在時刻 */
  --text-hero: 48px;   --text-hero--line-height: 1.3;    /* トップのキャッチコピー（スマホ32px） */

  /* 余白は 4px 単位（Tailwind の spacing 既定 0.25rem=4px をそのまま使う） */

  --radius-control: 6px;  /* ボタン・入力・カード */
  --radius-pill: 999px;   /* フィルターのチップ・バッジ・トグル */

  --ease-standard: cubic-bezier(.2, .8, .2, 1);
  --breakpoint-lg: 64rem; /* 1024px。px で書くと、rem の sm・md より前に並んで負ける */
}

html { font-family: var(--font-sans); background: var(--color-bg); color: var(--color-fg); }
.tabular { font-variant-numeric: tabular-nums; } /* 時刻は必ず桁をそろえる */
```

> 実装メモ：実装（`apps/web/app/globals.css`）では、`<head>` のスクリプト（`lib/theme-script.ts`）が描画の前に `data-theme` を必ず付けるので、`@media (prefers-color-scheme: dark)` のブロックは置かず、ダークの値を1か所にまとめている。「端末に合わせる」もこのスクリプトが判定し、端末側の切り替えには `lib/theme.ts` が追従する。

## 2. 使い方のルール

| 用途 | 使うトークン |
| --- | --- |
| ページ背景・カード | `bg-bg`。カードは `border border-border rounded-control` |
| ヘッダー・補助面・押せる面のホバー | `bg-surface` |
| 本文 / 補助テキスト | `text-fg` / `text-muted` |
| リンク・アーティスト名 | `text-accent`（ホバーで下線） |
| 主要ボタン（画面に1つまで） | `bg-action text-on-action hover:bg-action-hover` |
| 2番手のボタン | `bg-bg border border-border text-fg hover:bg-surface` |
| 危険な操作 | `text-danger`、確定ボタンは `bg-danger text-on-action`（ダークは文字を `text-bg`） |
| フォーカス | `outline-2 outline-offset-2 outline-accent`（全操作要素に `focus-visible` で） |
| 浮く部品 | `shadow-overlay` |

### 選択中の表示（楽器バッジと見分けるためのルール）

ギターのバッジ（`guitar-bg`）と選択中の面（`accent-subtle`）は同じ青系なので、**選択中は必ず面＋枠線＋チェックで示す**。

| 状態 | 見た目 |
| --- | --- |
| 選択中（フィルターのチップ、セグメント、選択行） | `bg-accent-subtle` ＋ `ring-2 ring-accent`（内側） ＋ 左に `Check` アイコン14px ＋ `font-semibold text-fg` |
| 未選択 | `bg-bg border border-border text-muted` |
| 楽器バッジ | 枠線なし、塗りのみ（`bg-guitar-bg text-guitar-fg` など）。チェックは付けない |

## 3. 楽器

| 値（API） | 表示名 | 色トークン | アイコン（Lucide） |
| --- | --- | --- | --- |
| `guitar` | ギター | guitar | `Guitar` |
| `bass` | ベース | bass | `Guitar`（ラベルで区別） |
| `drums` | ドラム | drums | `Drum` |
| `keyboard` | キーボード | keys | `Piano` |
| `other` | その他 | other | `Music` |

並び順は常に ギター → ベース → ドラム → キーボード → その他。フィルターは「すべて／ギター／ベース／その他の楽器」の4つで、「その他の楽器」はドラム・キーボード・その他をまとめたもの（開くと3つから選べる）。

## 4. 寸法

| 項目 | 値 |
| --- | --- |
| タップ対象 | PCのコントロール 32px、タッチ環境 44px 以上、プレイヤーの主要操作 48px 以上（PCの操作パネルは44px） |
| ヘッダーの高さ | PC 60px（プレイヤーは48px）、スマホ 56px |
| サイドバーの幅 | 240px |
| 下部タブバーの高さ | 56px ＋ `env(safe-area-inset-bottom)` |
| メインの左右余白 | PC 32px、スマホ 16px |
| 節と節の間 | 24px（見出しと中身の間は 16px） |
| カード内の余白 | 12〜16px |
| コンテンツの最大幅 | 1040px（サイドバーを除く） |

## 5. 動き

| 対象 | 長さ | 動き |
| --- | --- | --- |
| タブ切り替え | 240ms | タブの並び順に合わせて左右に24pxスライド＋フェード。View Transition API |
| PCのナビゲーション（プレイヤー時） | 150ms | 左から滑り出し、同じ速さで引っ込む。左端16pxに80msとどまると表示、離れたらすぐ閉じ始める（[02](02-app-shell.md)） |
| スマホのナビゲーション（プレイヤー時） | 240ms | 下から。つまみタップ or 上スワイプで表示、無操作3秒で隠れる |
| モーダル・シート | 200ms | PCは8px上昇＋フェード、スマホは下端から |
| ポップオーバー（A点調整など） | 150ms | 4px上昇＋フェード |
| 一覧 → プレイヤー | 280ms | サムネイルが動画エリアに広がる（`view-transition-name` を共有） |
| 動きを減らす | 0ms | `prefers-reduced-motion` または設定「常に減らす」で即時切り替え |

イージングはすべて `--ease-standard`。

## 6. アクセシビリティ

- コントラストは WCAG 2.2 AA（本文4.5:1、大きい文字3:1）。上の値はライト・ダークとも満たす前提で選んでいる
- 状態を色だけで示さない（選択＝チェック、ループ中＝「オン」の文字、お気に入り＝塗りつぶしのハート）
- アイコンだけのボタンには `aria-label` を付ける。ショートカットがあるものはツールチップに「再生（Space）」のようにキーを書く
- すべての操作をキーボードで行える
