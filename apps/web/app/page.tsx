import Link from 'next/link';

// P2-4 の動作確認用。新しい画面は P5 で作る
export default function Page() {
  return (
    <main>
      <h1>Hello TABTube</h1>
      <p>
        <Link href="/home/">ホーム</Link>
      </p>
    </main>
  );
}
