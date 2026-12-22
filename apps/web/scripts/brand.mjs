// ロゴとアイコンの元画像（assets/brand/original）から、画面で使う画像を書き出す。
// 使い方：pnpm --filter @tabtube/web brand
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const dir = fileURLToPath(new URL('../assets/brand/', import.meta.url));

/** ロゴの高さ（px）。画面では 28px で出すので、高精細の画面でもにじまないように大きめにする */
const LOGO_HEIGHT = 96;

/**
 * 元画像の背景色を透明にして、余白を切り、縮める。
 * 縁の中間色は背景との差に応じて半透明にし、背景の色を引き離す（暗いテーマで縁が浮かないように）。
 */
async function logo(name, background) {
  const { data, info } = await sharp(`${dir}original/${name}`)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const distance = Math.hypot(
      data[i] - background[0],
      data[i + 1] - background[1],
      data[i + 2] - background[2],
    );
    const alpha = Math.min(1, Math.max(0, (distance - 12) / 90));
    if (alpha === 0) {
      data[i + 3] = 0;
      continue;
    }
    for (let c = 0; c < 3; c++) {
      data[i + c] = Math.round(
        Math.min(255, Math.max(0, (data[i + c] - (1 - alpha) * background[c]) / alpha)),
      );
    }
    data[i + 3] = Math.round(alpha * 255);
  }
  const keyed = await sharp(data, { raw: info }).png().toBuffer();
  const trimmed = await sharp(keyed).trim({ threshold: 1 }).toBuffer();
  const out = `${dir}${name}`;
  await sharp(trimmed).resize({ height: LOGO_HEIGHT }).png({ compressionLevel: 9 }).toFile(out);
  const { width, height } = await sharp(out).metadata();
  console.log(`${name}: ${width}x${height}`);
}

await logo('logo-light.png', [255, 255, 255]);
await logo('logo-dark.png', [22, 26, 34]);

// ホーム画面用のアイコン（iOS は透明を黒で埋めるので、白地に余白を取って置く）
const mark = await sharp(`${dir}icon.svg`).resize(150, 150).png().toBuffer();
await sharp({ create: { width: 180, height: 180, channels: 4, background: '#ffffff' } })
  .composite([{ input: mark, top: 15, left: 15 }])
  .png()
  .toFile(`${dir}apple-icon.png`);
console.log('apple-icon.png: 180x180');
