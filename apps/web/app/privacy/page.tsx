import type { Metadata } from 'next';
import { Contact, Ext, Int, LegalPage, type LegalSection } from '@/components/LegalPage';
import { copy } from '@/lib/copy';

export const metadata: Metadata = { title: copy.titles.privacy };

const GOOGLE_PRIVACY = 'https://policies.google.com/privacy';

const sections: LegalSection[] = [
  {
    id: 'youtube',
    title: 'YouTube API Servicesの利用',
    body: (
      <>
        <p>
          TABTubeは動画の検索・情報の取得・再生にYouTube API
          Servicesを利用しています。YouTubeでの情報の扱いについては
          <Ext href={GOOGLE_PRIVACY}>Googleプライバシーポリシー</Ext>をご覧ください。
        </p>
        <p>
          TABTubeがあなたのYouTubeアカウントの情報（登録チャンネルや視聴履歴など）を読み取ることはありません。
        </p>
      </>
    ),
  },
  {
    id: 'collect',
    title: '集める情報',
    body: (
      <>
        <p>ログインしたときはGoogleから次の情報を受け取って保存します。</p>
        <ul>
          <li>メールアドレス・名前・プロフィール画像のURL・アカウントを見分けるための番号</li>
        </ul>
        <p>ログインして使うと、次の情報を保存します。</p>
        <ul>
          <li>お気に入り、プレイリスト、保存した区間とメモ</li>
          <li>表示と再生の設定（テーマ、速度の選択肢など）</li>
          <li>再生履歴（最新50件の動画、日時、再生位置）</li>
          <li>登録した動画の情報とそれを登録したアカウント</li>
          <li>通報の理由と補足</li>
          <li>1日に使ったYouTube検索の回数（数日以内に消えます）</li>
        </ul>
        <p>ログインしていなくても次の情報を扱います。</p>
        <ul>
          <li>
            通信に必要な情報（IPアドレス、ブラウザの種類など）。配信や不正アクセスの防止のために処理します。
          </li>
          <li>サーバーの動作記録（エラーの内容など）。1か月で消えます。</li>
          <li>
            アクセス解析の情報（見たページ・参照元のページ・ブラウザの種類・表示の速さなど）。検索語は含みません。
          </li>
        </ul>
        <p>YouTube検索の検索語と結果は、誰が検索したかと結びつけずに保存して数日以内に消します。</p>
      </>
    ),
  },
  {
    id: 'use',
    title: '使いみち',
    body: (
      <ul>
        <li>ログイン、保存した内容の表示、別の端末での続きからの練習</li>
        <li>お気に入りの数による人気の動画の並べ替え</li>
        <li>通報や問い合わせへの対応、不正な利用の防止、不具合の調査</li>
        <li>どのページがどれくらい見られているかの把握と、サービスの改善</li>
      </ul>
    ),
  },
  {
    id: 'browser',
    title: 'ブラウザに保存する情報',
    body: (
      <>
        <p>次の情報をお使いのブラウザの中（ローカルストレージなど）に保存します。</p>
        <ul>
          <li>ログインの状態</li>
          <li>テーマなどの表示の設定、最近の検索、動画ごとの区間・速度</li>
          <li>ログインしていないときの再生履歴（ログインするとアカウントに移します）</li>
          <li>入力途中の内容</li>
        </ul>
        <p>ブラウザの設定でサイトのデータを消すと、これらも消えます。</p>
        <p>
          ログインの画面と、YouTubeの埋め込みプレイヤーは、Cookieなどを使うことがあります。TABTubeのアクセス解析はCookieを使いません。広告のための仕組みはTABTubeでは使っていません。YouTubeの動画にはYouTubeが広告を出すことがあります。
        </p>
      </>
    ),
  },
  {
    id: 'share',
    title: '他の人や会社に渡る情報',
    body: (
      <>
        <p>集めた情報を売ることはありません。情報が渡るのは次の場合だけです。</p>
        <ul>
          <li>
            Google（YouTube）：動画やサムネイルを表示・再生すると、IPアドレスや再生の状況などがYouTubeに送られます。YouTube検索では検索語を送りますが、誰が検索したかは送りません。ログインにもGoogleを使います。
          </li>
          <li>
            Amazon Web
            Services：データの保存と配信に使っています。データは日本（東京）に保存し、配信では海外の設備を通ることがあります。
          </li>
          <li>
            Cloudflare：アクセス解析（Cloudflare Web
            Analytics）に使っています。ページを開くと、IPアドレスと上に書いたアクセス解析の情報が送られます。表示の速さを測るため、ページで一番大きい画像のURLも送られることがあります。
          </li>
          <li>
            共有リンクを開いた人：プレイリストの名前と曲が見えます。作成者の名前やメールアドレスは見えません。
          </li>
          <li>
            すべての利用者：登録した動画の曲名・アーティスト名・楽器が見えます。登録した人は見えません。
          </li>
          <li>法令に基づいて求められた場合</li>
        </ul>
      </>
    ),
  },
  {
    id: 'delete',
    title: '情報の確認と削除',
    body: (
      <>
        <p>
          <Int href="/me/settings/">マイページの設定</Int>
          からアカウントを削除すると、アカウントの情報・お気に入り・プレイリスト・区間・再生履歴をすぐに消します。障害に備えた控えからは35日以内に消えます。
        </p>
        <ul>
          <li>登録した動画は残りますが、登録したアカウントの情報は消します。</li>
          <li>
            通報の内容は対応のために残ります。消したいときはアカウントを削除する前に連絡してください。
          </li>
        </ul>
        <p>
          保存している情報の確認・訂正・削除は下の連絡先でも受け付けます。削除の依頼にはご本人と確認できてから7日以内に対応します。
        </p>
        <p>
          TABTubeの情報を消しても、YouTubeやGoogleに保存されている情報には影響しません。Googleアカウントとの連携は
          <Ext href="https://myaccount.google.com/connections">Googleアカウントの設定</Ext>
          から解除できます。
        </p>
      </>
    ),
  },
  {
    id: 'microphone',
    title: 'マイク',
    body: (
      <>
        <p>
          プレイヤーのチューナーを使うときだけ、ブラウザの許可を得てマイクを使います。音はお使いの端末の中で音の高さを測るためだけに使います。録音や保存はせず、TABTubeのサーバーを含む外部へ送ることもありません。
        </p>
        <p>チューナーを閉じるかプレイヤーを離れると、マイクの使用もやめます。</p>
      </>
    ),
  },
  {
    id: 'security',
    title: '情報の守り方',
    body: (
      <p>
        通信と保存するデータを暗号化し、データを扱える人を運営者だけに限っています。パスワードはGoogleが管理し、TABTubeは受け取りません。
      </p>
    ),
  },
  {
    id: 'changes',
    title: 'ポリシーの変更',
    body: (
      <p>
        集める情報や使いみちを大きく変えるときは事前にTABTube上でお知らせし、必要な場合は改めて同意をいただきます。
      </p>
    ),
  },
  { id: 'contact', title: '連絡先', body: <Contact /> },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      title={copy.titles.privacy}
      updated="2026年12月25日"
      intro={<p>TABTubeがどんな情報を集め、何に使い、どうすれば消せるかを説明します。</p>}
      sections={sections}
    />
  );
}
