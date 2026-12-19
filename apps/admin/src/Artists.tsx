import { normalize } from '@tabtube/shared';
import { useState } from 'react';
import { useArtists, useMergeArtists, usePatchArtist, type Artist } from './api';
import { ArtistField, Button, Dialog, Field, inputClass, ListState, rowClass } from './ui';
import { findArtist } from './VideoActions';

export function Artists() {
  const artists = useArtists();
  const [text, setText] = useState('');
  const [noKana, setNoKana] = useState(false);
  const [editing, setEditing] = useState<Artist | null>(null);
  const [merging, setMerging] = useState(false);
  const q = normalize(text);
  const all = artists.data ?? [];
  const shown = all.filter(
    (a) =>
      (!noKana || !a.kana) &&
      [a.name, a.kana, ...a.aliases].some((name) => normalize(name).includes(q)),
  );
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          aria-label="アーティストを検索"
          placeholder="名前・読み・別名"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className={`${inputClass} max-w-[360px]`}
        />
        <label className="inline-flex min-h-9 items-center gap-2 text-body">
          <input type="checkbox" checked={noKana} onChange={(e) => setNoKana(e.target.checked)} />
          読みがないものだけ
        </label>
        {artists.data && (
          <p role="status" className="text-meta text-muted">
            {shown.length}組
          </p>
        )}
        <div className="ml-auto">
          <Button disabled={all.length < 2} onClick={() => setMerging(true)}>
            統合する
          </Button>
        </div>
      </div>
      <ListState
        query={artists}
        empty={artists.data !== undefined && shown.length === 0 && '一致するアーティストはいません'}
      />
      <ul>
        {shown.map((artist) => (
          <li key={artist.id} className={rowClass}>
            <div className="min-w-0 flex-1">
              <p className="text-item font-bold wrap-anywhere">
                {artist.name}
                {artist.kana && (
                  <span className="ml-2 text-meta font-normal text-muted">{artist.kana}</span>
                )}
              </p>
              <p className="text-meta text-muted wrap-anywhere">
                {artist.videoCount}件の登録動画
                {artist.aliases.length > 0 && ` · 別名：${artist.aliases.join('、')}`}
              </p>
            </div>
            <Button aria-label={`${artist.name}を編集`} onClick={() => setEditing(artist)}>
              編集
            </Button>
          </li>
        ))}
      </ul>
      {editing && <EditArtist artist={editing} onClose={() => setEditing(null)} />}
      {merging && <MergeArtists artists={all} onClose={() => setMerging(false)} />}
    </>
  );
}

function EditArtist({ artist, onClose }: { artist: Artist; onClose: () => void }) {
  const patch = usePatchArtist();
  const [name, setName] = useState(artist.name);
  const [kana, setKana] = useState(artist.kana);
  const [aliases, setAliases] = useState(artist.aliases.join('、'));
  return (
    <Dialog
      title="アーティストの編集"
      submit="保存"
      busy={patch.isPending}
      disabled={!name.trim()}
      error={patch.error}
      onClose={onClose}
      onSubmit={() =>
        patch.mutate(
          {
            artistId: artist.id,
            name: name.trim(),
            kana: kana.trim(),
            aliases: aliases
              .split(/[、,]/)
              .map((a) => a.trim())
              .filter(Boolean),
          },
          { onSuccess: onClose },
        )
      }
    >
      <Field label="名前" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
      <Field
        label="読み"
        autoFocus
        maxLength={100}
        placeholder="例：わにま"
        value={kana}
        onChange={(e) => setKana(e.target.value)}
      />
      <Field
        label="別名"
        placeholder="複数あるときは「、」で区切る（10個まで）"
        value={aliases}
        onChange={(e) => setAliases(e.target.value)}
      />
    </Dialog>
  );
}

function MergeArtists({ artists, onClose }: { artists: Artist[]; onClose: () => void }) {
  const merge = useMergeArtists();
  const [fromName, setFrom] = useState('');
  const [intoName, setInto] = useState('');
  const from = fromName.trim() ? findArtist(artists, fromName) : undefined;
  const into = intoName.trim() ? findArtist(artists, intoName) : undefined;
  const ready = from && into && from.id !== into.id;
  return (
    <Dialog
      title="アーティストを統合"
      submit="統合する"
      danger
      busy={merge.isPending}
      disabled={!ready}
      error={merge.error}
      onClose={onClose}
      onSubmit={() =>
        ready && merge.mutate({ fromId: from.id, intoId: into.id }, { onSuccess: onClose })
      }
    >
      <ArtistField
        label="なくすほう"
        artists={artists}
        value={fromName}
        onChange={(e) => setFrom(e.target.value)}
      />
      <ArtistField
        label="残すほう"
        artists={artists}
        value={intoName}
        onChange={(e) => setInto(e.target.value)}
      />
      <p className="text-body">
        {ready
          ? `「${from.name}」の動画${from.videoCount}件を「${into.name}」に移し、「${from.name}」は別名として残します。元に戻せません。`
          : from && from === into
            ? '別のアーティストを選んでください。'
            : '候補から2組を選んでください。'}
      </p>
    </Dialog>
  );
}
