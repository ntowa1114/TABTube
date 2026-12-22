# ロゴとアイコン

画面で使う画像は、ここにまとめる。Web も管理画面も、ここの画像を読む。

| ファイル | 使う場所 | 作り方 |
| --- | --- | --- |
| `icon.svg` | ファビコン（Web・管理画面） | 手で置く |
| `logo-light.png` | ヘッダーのロゴ（ライトテーマ） | `original/logo-light.png` から書き出す |
| `logo-dark.png` | ヘッダーのロゴ（ダークテーマ） | `original/logo-dark.png` から書き出す |
| `apple-icon.png` | ホーム画面に追加したときのアイコン | `icon.svg` から書き出す |
| `original/` | 書き出す前の元画像（配信しない） | 手で置く |

## 差し替えるとき

1. 元画像を `original/` に同じ名前で置く（背景は、ライト用が白、ダーク用が `#161a22` 前後の単色）。ファビコンは `icon.svg` を置き換える
2. `pnpm --filter @tabtube/web brand` を実行する。背景を透明にし、余白を切って、画面用の大きさに縮める
3. `pnpm --filter @tabtube/web dev` で、ライトとダークの両方を確かめる

## 画像を足すとき

画面で使う画像は `assets/` の下に置き、`import logo from '@/assets/…'` で読む。書き出し時にファイル名へハッシュが付くので、差し替えても古い画像が残らない。
