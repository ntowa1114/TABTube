// layout.tsx（サーバー側）からも読むので、React のフックを使うファイルとは分ける
export const THEME_KEY = 'tabtube.theme.v1';
export const MOTION_KEY = 'tabtube.motion.v1';

/**
 * 最初の描画の前に <html> へ属性を付けるスクリプト（<head> に埋め込む）。
 * 固定の文字列だけで、利用者の入力は入らない。
 */
export const THEME_SCRIPT = `(function(){var d=document.documentElement,t,m;try{t=localStorage.getItem("${THEME_KEY}");m=localStorage.getItem("${MOTION_KEY}")}catch(e){}if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";d.dataset.theme=t;if(m==="reduce")d.dataset.motion="reduce"})()`;
