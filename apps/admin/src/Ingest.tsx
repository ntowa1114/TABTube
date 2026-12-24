import { INSTRUMENTS, type Instrument } from '@tabtube/shared';
import { useState } from 'react';
import {
  useAddChannel,
  useChannels,
  useDeleteReview,
  usePatchChannel,
  useReview,
  type Channel,
  type ReviewVideo,
} from './api';
import { Button, ErrorText, Field, inputClass, ListState, rowClass, Thumb } from './ui';
import { INSTRUMENT_LABELS } from './VideoActions';

const ORDERS = {
  'song-artist': '曲名 / アーティスト（曲名 - アーティスト）',
  'artist-song': 'アーティスト / 曲名（アーティスト - 曲名）',
} as const;
type SlashOrder = keyof typeof ORDERS;

const REASONS: Record<ReviewVideo['reason'], string> = {
  parse_failed: 'タイトルから曲名とアーティストを読み取れない',
  no_instrument: 'タイトルに楽器がない',
  short: 'ショート（60秒以下か #shorts）',
  conflict: 'アーティスト名が他と重複',
};

const when = new Intl.DateTimeFormat('ja-JP', {
  month: 'long',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** チャンネルの一覧と、自動では登録しなかった動画 */
export function Ingest() {
  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <h2 className="text-section font-bold">チャンネル</h2>
        <p className="text-body text-muted">
          毎日6:00に新しい動画を読み、チャンネルが続かないように順番に登録します。足したチャンネルは、次の取り込みで昔の動画から読みます。
        </p>
        <AddChannel />
        <Channels />
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-section font-bold">要確認</h2>
        <p className="text-body text-muted">
          自動では登録しなかった動画です。登録するときは、Web の「URLから登録」を使ってください。
        </p>
        <Review />
      </section>
    </div>
  );
}

function InstrumentChecks({
  value,
  onChange,
}: {
  value: Instrument[];
  onChange: (next: Instrument[]) => void;
}) {
  return (
    <fieldset className="flex flex-wrap items-center gap-3 text-body">
      <legend className="mb-1 font-bold">タイトルに楽器がないときの楽器</legend>
      {INSTRUMENTS.map((i) => (
        <label key={i} className="inline-flex min-h-9 items-center gap-1.5">
          <input
            type="checkbox"
            checked={value.includes(i)}
            onChange={(e) =>
              onChange(INSTRUMENTS.filter((x) => (x === i ? e.target.checked : value.includes(x))))
            }
          />
          {INSTRUMENT_LABELS[i]}
        </label>
      ))}
    </fieldset>
  );
}

function OrderSelect({
  value,
  onChange,
}: {
  value: SlashOrder;
  onChange: (v: SlashOrder) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-body">
      <span className="font-bold">「A / B」「A - B」の順番</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as SlashOrder)}
        className={`${inputClass} max-w-[360px]`}
      >
        {Object.entries(ORDERS).map(([v, label]) => (
          <option key={v} value={v}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}

function AddChannel() {
  const add = useAddChannel();
  const [channel, setChannel] = useState('');
  const [slashOrder, setSlashOrder] = useState<SlashOrder>('song-artist');
  const [defaultInstruments, setInstruments] = useState<Instrument[]>([]);
  const [tabOnly, setTabOnly] = useState(true);
  return (
    <form
      className="flex flex-col gap-3 rounded-control border border-border p-4"
      onSubmit={(e) => {
        e.preventDefault();
        add.mutate(
          { channel, slashOrder, defaultInstruments, tabOnly },
          { onSuccess: () => setChannel('') },
        );
      }}
    >
      <Field
        label="チャンネル（@ハンドル、URL、チャンネルID）"
        value={channel}
        onChange={(e) => setChannel(e.target.value)}
        placeholder="@example"
      />
      <OrderSelect value={slashOrder} onChange={setSlashOrder} />
      <InstrumentChecks value={defaultInstruments} onChange={setInstruments} />
      <label className="inline-flex min-h-9 items-center gap-2 text-body">
        <input type="checkbox" checked={tabOnly} onChange={(e) => setTabOnly(e.target.checked)} />
        タイトルに【TAB】などがある動画だけ
      </label>
      <ErrorText error={add.error} />
      <div>
        <Button type="submit" variant="primary" disabled={add.isPending || !channel.trim()}>
          チャンネルを足す
        </Button>
      </div>
    </form>
  );
}

function Channels() {
  const channels = useChannels();
  return (
    <>
      <ListState
        query={channels}
        empty={channels.data?.length === 0 && 'チャンネルはまだありません'}
      />
      <ul>
        {channels.data?.map((c) => (
          <ChannelRow key={c.channelId} channel={c} />
        ))}
      </ul>
    </>
  );
}

function ChannelRow({ channel }: { channel: Channel }) {
  const patch = usePatchChannel();
  const set = (json: Parameters<typeof patch.mutate>[0]) => patch.mutate(json);
  const { channelId } = channel;
  return (
    <li className={rowClass}>
      <div className="flex min-w-0 flex-1 basis-60 flex-col gap-2 text-body">
        <p className="text-item font-bold wrap-anywhere">
          <a
            href={`https://www.youtube.com/channel/${channelId}`}
            target="_blank"
            rel="noreferrer"
            className="hover:underline"
          >
            {channel.title}
          </a>
          {!channel.enabled && <span className="ml-2 text-meta text-muted">停止中</span>}
        </p>
        <p className="text-meta text-muted">
          登録待ち {channel.queued}本 ／{' '}
          {channel.backfilled ? '昔の動画は読み終えた' : '次の取り込みで昔の動画から読む'}
          {channel.lastCheckedAt &&
            ` ／ 最後に読んだ日時：${when.format(new Date(channel.lastCheckedAt))}`}
        </p>
        <OrderSelect
          value={channel.slashOrder}
          onChange={(slashOrder) => set({ channelId, slashOrder })}
        />
        <InstrumentChecks
          value={channel.defaultInstruments}
          onChange={(defaultInstruments) => set({ channelId, defaultInstruments })}
        />
        <label className="inline-flex min-h-9 items-center gap-2">
          <input
            type="checkbox"
            checked={channel.tabOnly}
            onChange={(e) => set({ channelId, tabOnly: e.target.checked })}
          />
          タイトルに【TAB】などがある動画だけ
        </label>
        <ErrorText error={patch.error} />
      </div>
      <Button
        disabled={patch.isPending}
        onClick={() => set({ channelId, enabled: !channel.enabled })}
      >
        {channel.enabled ? '止める' : '再開する'}
      </Button>
    </li>
  );
}

function Review() {
  const review = useReview();
  const remove = useDeleteReview();
  return (
    <>
      <ListState query={review} empty={review.data?.length === 0 && '要確認の動画はありません'} />
      <ErrorText error={remove.error} />
      <ul>
        {review.data?.map((r) => (
          <li key={r.youtubeId} className={rowClass}>
            <Thumb youtubeId={r.youtubeId} />
            <div className="min-w-0 flex-1 basis-60 text-body">
              <p className="text-item font-bold wrap-anywhere">
                <a
                  href={`https://www.youtube.com/watch?v=${r.youtubeId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:underline"
                >
                  {r.ytTitle}
                </a>
              </p>
              <p className="text-meta text-muted">
                {r.channelTitle} ／ {REASONS[r.reason]} ／ {when.format(new Date(r.createdAt))}
              </p>
            </div>
            <Button disabled={remove.isPending} onClick={() => remove.mutate(r.youtubeId)}>
              確認済みにする
            </Button>
          </li>
        ))}
      </ul>
    </>
  );
}
