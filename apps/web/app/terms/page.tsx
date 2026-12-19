import type { Metadata } from 'next';
import { Contact, Ext, Int, LegalPage, type LegalSection } from '@/components/LegalPage';
import { copy } from '@/lib/copy';

export const metadata: Metadata = { title: copy.titles.terms };

const sections: LegalSection[] = [
  {
    id: 'service',
    title: 'TABTubeについて',
    body: (
      <>
        <p>
          TABTubeは、YouTubeで公開されているギター・ベースなどのTAB譜動画を探し、区間の繰り返しや速度の変更を使って練習するためのサービスです。個人が無料で運営しています。
        </p>
        <p>
          動画はYouTubeの埋め込みプレイヤーで再生します。TABTubeが動画を保存したり、配信したりすることはありません。
        </p>
      </>
    ),
  },
  {
    id: 'youtube',
    title: 'YouTubeの利用規約',
    body: (
      <p>
        TABTubeはYouTube API Servicesを利用しています。TABTubeを利用することで、
        <Ext href="https://www.youtube.com/t/terms">YouTube利用規約</Ext>
        に拘束されることにも同意したものとみなします。
      </p>
    ),
  },
  {
    id: 'account',
    title: 'アカウント',
    body: (
      <ul>
        <li>検索と練習は、ログインしなくても使えます。保存や動画の登録にはログインが必要です。</li>
        <li>ログインにはGoogleアカウントを使います。アカウントはご自身で管理してください。</li>
        <li>未成年の方は、保護者の同意を得て利用してください。</li>
        <li>アカウントは、マイページの設定からいつでも削除できます。</li>
      </ul>
    ),
  },
  {
    id: 'posts',
    title: '登録・入力した内容',
    body: (
      <ul>
        <li>登録した動画の曲名・アーティスト名・楽器は、すべての利用者に公開されます。</li>
        <li>
          プレイリストは、共有リンクをオンにすると、リンクを知っている人なら誰でも見られます。
        </li>
        <li>
          運営者は、登録・入力された内容を、TABTubeの提供と改善に必要な範囲で無償で利用できます。
        </li>
        <li>
          運営者は、誤りの修正や規約違反への対応のため、登録された動画の情報を変更・非表示・削除することがあります。
        </li>
        <li>アカウントを削除しても、登録した動画は登録者の情報を消したうえで残ります。</li>
      </ul>
    ),
  },
  {
    id: 'prohibited',
    title: '禁止すること',
    body: (
      <ul>
        <li>法令、この規約、YouTube利用規約に違反すること</li>
        <li>他の人の著作権・プライバシーなどの権利を侵害すること</li>
        <li>権利を侵害していると知りながら、その動画を登録すること</li>
        <li>わざと誤った情報を登録することや、うその通報をすること</li>
        <li>
          大量のアクセスや自動化された手段でサービスに負担をかけること、不正アクセスを試みること
        </li>
        <li>動画や広告の表示を妨げること、動画をダウンロードすること</li>
      </ul>
    ),
  },
  {
    id: 'rights',
    title: '動画の権利と、削除の依頼',
    body: (
      <>
        <p>動画の権利は、それぞれの投稿者や権利者にあります。</p>
        <p>
          ご自身の動画をTABTubeに載せたくない場合は、動画のURLを添えて下の連絡先までお知らせください。確認のうえ、掲載をやめます。動画そのものの削除は、YouTubeに依頼してください。
        </p>
      </>
    ),
  },
  {
    id: 'suspension',
    title: '利用の制限、サービスの変更と終了',
    body: (
      <>
        <p>
          運営者は、この規約に違反した利用者の利用を制限し、またはアカウントを削除することがあります。
        </p>
        <p>
          サービスの内容は変わることがあり、保守や障害で止まることもあります。サービスを終了するときは、できるだけ事前にお知らせします。
        </p>
      </>
    ),
  },
  {
    id: 'disclaimer',
    title: '免責',
    body: (
      <>
        <p>
          運営者は、動画やTAB譜の正確さ、サービスが途切れないこと、保存したデータが失われないことを保証しません。動画は、投稿者やYouTubeの都合で見られなくなることがあります。
        </p>
        <p>
          TABTubeの利用で生じた損害について、運営者は責任を負いません。ただし、運営者の故意または重大な過失による場合と、法令で責任を免れることができない場合を除きます。
        </p>
      </>
    ),
  },
  {
    id: 'changes',
    title: '規約の変更と、準拠する法律',
    body: (
      <>
        <p>
          この規約は、必要に応じて変更することがあります。大切な変更をするときは、適用を始める日と内容を、事前にTABTube上でお知らせします。
        </p>
        <p>この規約には日本法を適用します。</p>
      </>
    ),
  },
  { id: 'contact', title: '連絡先', body: <Contact /> },
];

export default function TermsPage() {
  return (
    <LegalPage
      title={copy.titles.terms}
      updated="2026年12月19日"
      intro={
        <p>
          この規約は、TABTubeを利用するときの決まりです。TABTubeを利用した時点で、この規約と
          <Int href="/privacy/">プライバシーポリシー</Int>に同意したものとみなします。
        </p>
      }
      sections={sections}
    />
  );
}
