'use client';

import {
  INSTRUMENTS,
  isInstrument,
  isYoutubeId,
  type Instrument,
  type VideoSummary,
} from '@tabtube/shared';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { useAuth, usePendingAction, useRequireAuth } from '@/components/auth/AuthProvider';
import { DocumentTitle } from '@/components/DocumentTitle';
import { LoadError } from '@/components/LoadError';
import { LegalLinks } from '@/components/shell/LegalLinks';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { ApiRequestError } from '@/lib/api/errors';
import { copy } from '@/lib/copy';
import { watchHref } from '@/lib/links';
import { player, usePlayer } from '@/lib/player/controller';
import type { VideoCardActions } from '@/components/VideoCard';
import type { Point } from '@/lib/player/ab-loop';
import { autoplaySetting, isMostlyVisible } from '@/lib/player/autoplay';
import { draftOf } from '@/lib/player/draft';
import { matchShortcut, type ShortcutAction } from '@/lib/player/shortcuts';
import { playerUi, usePlayerUi, type PlayerTarget } from '@/lib/player/ui';
import { useRecordHistory } from '@/lib/player/use-record-history';
import { useLibrary } from '@/lib/use-library';
import { useLoops } from '@/lib/use-me';
import { replaceQuery } from '@/lib/use-url';
import { useVideoActions } from '@/lib/use-video-actions';
import { useVideoDetail } from '@/lib/use-video-data';
import { openVideoDialog } from '@/lib/video-dialog';
import { InfoCard } from './InfoCard';
import { NothingOpen } from './NothingOpen';
import { PracticePanel } from './PracticePanel';
import { SectionsPanel } from './SectionsPanel';
import { SetlistCard, useSetlist } from './Setlist';
import { ShortcutsDialog } from './ShortcutsDialog';
import { PanelTabs, type PanelTab } from './PanelTabs';
import { TempoRampDock } from './TempoRampDock';
import { ToolsPanel } from './ToolsPanel';
import { VideoArea } from './VideoArea';
import { useStepRate } from './use-step-rate';

function parseTarget(params: URLSearchParams): PlayerTarget | null {
  const youtubeId = params.get('v');
  if (!isYoutubeId(youtubeId ?? '')) return null;
  const instrument = params.get('i');
  const start = Number(params.get('t'));
  return {
    youtubeId: youtubeId!,
    instrument: isInstrument(instrument) ? instrument : null,
    playlistId: params.get('list'),
    start: Number.isFinite(start) && start > 0 ? start : 0,
  };
}

/** S-04 プレイヤー。URL が開く動画を決め、隠れている間は最後の動画を持ち続ける */
export function PlayerScreen({ active }: { active: boolean }) {
  const params = useSearchParams();
  const fromUrl = useMemo(
    () => (active ? parseTarget(new URLSearchParams(params)) : null),
    [active, params],
  );
  const kept = usePlayerUi((s) => s.target);
  const help = usePlayerUi((s) => s.help);
  const target = active ? fromUrl : kept;

  useEffect(() => {
    if (active) playerUi.set({ target: fromUrl, practicing: null });
  }, [active, fromUrl]);

  const id = target?.youtubeId;
  useEffect(() => {
    if (active) window.scrollTo(0, 0);
  }, [active, id]);

  return (
    <>
      {target ? <Practice active={active} target={target} /> : <NothingOpen />}
      {active && help && <ShortcutsDialog onClose={() => playerUi.set({ help: false })} />}
    </>
  );
}

/** ライブラリにまだ載っていない動画（登録した直後など）は、ログイン中なら API の情報で開く */
function useVideo(youtubeId: string) {
  const { status, user } = useAuth();
  const library = useLibrary();
  const found = library.data?.videoById.get(youtubeId);
  const detail = useVideoDetail(youtubeId, library.isSuccess && status === 'signedIn');
  const { data } = detail;
  const single = useMemo<VideoSummary | undefined>(
    () =>
      data && data.status !== 'hidden'
        ? { ...data, favoriteCount: 0, durationSec: data.durationSec ?? undefined }
        : undefined,
    [data],
  );
  const missing =
    library.isSuccess &&
    !found &&
    (status === 'guest' ||
      data?.status === 'hidden' ||
      (detail.error instanceof ApiRequestError && detail.error.code === 'not_found'));
  const error = !library.data ? library.error : found ? null : detail.error;
  const video = found ?? single;
  const canEdit = !!user?.isAdmin || data?.isMine === true;
  const canAdd = status === 'guest' || data !== undefined;
  const manage: 'edit' | 'instruments' | null = canEdit
    ? 'edit'
    : canAdd && video && video.instruments.length < INSTRUMENTS.length
      ? 'instruments'
      : null;
  return {
    video,
    missing,
    manage,
    error: missing ? null : error,
    retry: () => void (library.data ? detail.refetch() : library.refetch()),
  };
}

const card = 'border-border bg-bg lg:rounded-control lg:border';

function Practice({ active, target }: { active: boolean; target: PlayerTarget }) {
  const { youtubeId, playlistId } = target;
  const { video, missing, manage, error, retry } = useVideo(youtubeId);
  const { favoriteIds, actions } = useVideoActions();
  const { status } = useAuth();
  const requireAuth = useRequireAuth();
  const stepRate = useStepRate();
  const toast = useToast();
  const loops = useLoops(youtubeId);
  const setlist = useSetlist(playlistId, target);
  const blocked = usePlayerUi((s) => s.keysBlocked);
  const unavailable = usePlayer((s) => s.status === 'unavailable');
  const [focusDraft, setFocusDraft] = useState(false);
  const [tab, setTab] = useState<PanelTab>('sections');
  /** 下書きは区間のタブにあるので、そちらを開いてから移る */
  const focusDraftCard = () => {
    setTab('sections');
    setFocusDraft(true);
  };
  const a = usePlayer((s) => s.a);
  const b = usePlayer((s) => s.b);
  const loopId = usePlayer((s) => s.loopId);
  const draft = draftOf({ a, b, loopId }, loops.data);
  const instrument: Instrument | null =
    target.instrument && (!video || video.instruments.includes(target.instrument))
      ? target.instrument
      : (video?.instruments[0] ?? null);

  useEffect(() => {
    if (video && !missing) {
      player.open(youtubeId, { start: target.start, duration: video.durationSec });
    }
  }, [youtubeId, video, missing, target.start]);
  useEffect(() => {
    if (missing) player.close();
  }, [missing]);
  useEffect(() => () => player.close(), []);
  useRecordHistory(video ? youtubeId : null, video ? instrument : null);

  useEffect(() => {
    player.setActive(active);
    if (!active) playerUi.set({ nav: false, keysBlocked: false, help: false });
    return () => player.setActive(false);
  }, [active]);

  // 別のタブへ移っている間の、練習中バーの中身
  useEffect(() => {
    if (active || !video || !instrument) return;
    playerUi.set({
      practicing: {
        youtubeId,
        songTitle: video.songTitle,
        artistName: video.artist.name,
        instrument,
        href: watchHref(youtubeId, instrument, playlistId ?? undefined),
      },
    });
  }, [active, video, instrument, youtubeId, playlistId]);

  /** 下書きの名前の欄へ移る。未ログインなら先にログインをお願いする */
  const saveDraft = () => {
    if (!draft || draft.kind === 'half') return;
    const { a, b } = draft;
    if (requireAuth({ type: 'saveLoop', youtubeId, a, b })) focusDraftCard();
    else player.pause(); // ログインのお願いは動画に重なるので、止めてから見せる
  };
  usePendingAction('saveLoop', ({ youtubeId: saved, a, b }) => {
    if (saved !== youtubeId) return;
    player.restoreLoop(youtubeId, a, b);
    focusDraftCard();
  });
  const onDraftFocused = useCallback(() => setFocusDraft(false), []);

  const setPoint = (point: Point) => {
    if (!player.markPoint(point, player.now())) {
      toast({ message: copy.player.order, tone: 'error' });
    }
  };
  const pauseForLogin = () => {
    if (status === 'guest') player.pause();
  };
  const infoActions: VideoCardActions = {
    onToggleFavorite: (v) => {
      pauseForLogin();
      actions.onToggleFavorite(v);
    },
    onAddToPlaylist: (v, i) => {
      pauseForLogin();
      actions.onAddToPlaylist(v, i);
    },
    onReport: (v) => {
      pauseForLogin();
      actions.onReport(v);
    },
  };

  const moveSong = (direction: -1 | 1) => {
    const next = setlist.neighbor(direction);
    if (next) setlist.open(next);
  };

  const videoRef = useRef<HTMLDivElement>(null);
  const onEnded = useEffectEvent(() => {
    const next = setlist.neighbor(1);
    if (!playlistId || !next || setlist.index < 0 || autoplaySetting.get() === 'off') return;
    if (!active || !isMostlyVisible(videoRef.current)) return;
    player.playNext(next.youtubeId);
    setlist.open(next);
  });
  useEffect(() => {
    player.onEnded = () => onEnded();
    return () => {
      player.onEnded = null;
    };
  }, []);

  const run = (action: ShortcutAction) => {
    switch (action.type) {
      case 'toggle':
        return player.toggle();
      case 'seekBy':
        return player.seekBy(action.sec);
      case 'restart':
        return player.restart();
      case 'setPoint':
        return setPoint(action.point);
      case 'toggleLoop':
        return player.toggleLoop();
      case 'clearLoop':
        return player.clearLoop();
      case 'stepRate':
        return stepRate(action.direction);
      case 'resetRate':
        return player.setRate(1);
      case 'saveLoop':
        return saveDraft();
      case 'loadLoop': {
        const loop = loops.data?.[action.index];
        return loop && player.loadLoop(loop);
      }
      case 'moveSong':
        return moveSong(action.direction);
      case 'favorite':
        return video && infoActions.onToggleFavorite(video);
      case 'nav':
        return playerUi.set({ nav: !playerUi.get().nav });
      case 'help':
        player.pause();
        return playerUi.set({ help: true });
    }
  };
  useKeyboard(active, run);

  if (missing) {
    return (
      <div className="p-4 lg:p-5">
        <EmptyState
          title={copy.player.notFoundTitle}
          action={
            <ButtonLink href="/search/" variant="primary">
              {copy.library.findSongs}
            </ButtonLink>
          }
        />
      </div>
    );
  }
  if (error && !video) {
    return (
      <div className="p-4 lg:p-5">
        <LoadError error={error} onRetry={retry} />
      </div>
    );
  }

  return (
    <div
      // 動画を操作したあと、パネルを押したらキー操作を戻す
      onPointerDown={() => {
        if (document.activeElement instanceof HTMLIFrameElement) document.activeElement.blur();
      }}
      // PC の左の余白（64px。狭い画面では52px）には、細いメニュー（PlayerNav）を出す
      className="flex min-h-[calc(100dvh-3rem)] flex-col bg-surface pb-8 phone-landscape:grid phone-landscape:grid-cols-[55%_minmax(0,1fr)] phone-landscape:content-start lg:grid lg:grid-cols-[minmax(0,1fr)_clamp(340px,33vw,474px)] lg:content-start lg:gap-3 lg:pt-3 lg:pr-5 lg:pb-5 lg:pl-16 lg:max-[1100px]:pr-3 lg:max-[1100px]:pl-13"
    >
      {active && video && <DocumentTitle name={video.songTitle} />}
      <InfoCard
        className="order-4 lg:order-none lg:col-span-2"
        video={video}
        instrument={instrument}
        isFavorite={favoriteIds.has(youtubeId)}
        actions={infoActions}
        onInstrument={(i) => replaceQuery({ i })}
        manage={manage}
        onManage={(type) => {
          pauseForLogin();
          if (type === 'instruments' && !requireAuth({ type: 'addInstruments', youtubeId })) return;
          openVideoDialog({ type, youtubeId });
        }}
      />

      {/* スマホでは contents にして、再生と速度のボタンを動画と一緒に上へ固定する */}
      <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-3">
        <div
          ref={videoRef}
          className="sticky top-0 z-10 order-1 bg-video-bg phone-landscape:row-[1/span_5] phone-landscape:self-start lg:static lg:order-none lg:bg-transparent"
        >
          <VideoArea
            youtubeId={youtubeId}
            onReport={() => {
              if (requireAuth({ type: 'report', youtubeId }))
                openVideoDialog({ type: 'report', youtubeId });
            }}
          />
        </div>
        <PracticePanel
          loops={loops.data ?? []}
          onSetPoint={setPoint}
          onSaveDraft={draft && draft.kind !== 'half' ? saveDraft : undefined}
        />
      </div>

      {/* 高さは左の列に合わせ、区間が多いときは中だけをスクロールさせる */}
      <div className="order-5 phone-landscape:col-start-2 lg:relative lg:order-none">
        <div className="flex flex-col lg:absolute lg:inset-0 lg:gap-3">
          <div className={`${card} flex flex-col border-b lg:min-h-0 lg:flex-1 lg:overflow-hidden`}>
            {blocked && (
              <div
                role="status"
                className="hidden border-b border-border bg-accent-subtle px-4 py-2 text-meta lg:block"
              >
                <p className="font-bold">{copy.player.keysBlocked}</p>
                <p>{copy.player.keysBlockedHint}</p>
              </div>
            )}
            <PanelTabs tab={tab} onChange={setTab} />
            <div
              id="panel-body"
              role="tabpanel"
              aria-labelledby={`panel-tab-${tab}`}
              className="flex flex-col lg:min-h-0 lg:flex-1"
            >
              {tab === 'sections' ? (
                <>
                  <SectionsPanel
                    key={youtubeId}
                    youtubeId={youtubeId}
                    loops={loops}
                    disabled={unavailable}
                    draft={draft}
                    focusDraft={focusDraft}
                    onDraftFocused={onDraftFocused}
                    onLoginToSave={saveDraft}
                  />
                  <TempoRampDock loops={loops.data ?? []} disabled={unavailable} />
                </>
              ) : (
                <ToolsPanel
                  disabled={unavailable}
                  instrument={instrument === 'bass' ? 'bass' : 'guitar'}
                  active={active}
                />
              )}
            </div>
          </div>
          {playlistId && <SetlistCard className={`${card} border-b`} setlist={setlist} />}
          <LegalLinks className="flex-wrap gap-x-4 px-4 py-3 lg:px-0 lg:py-0" />
        </div>
      </div>
    </div>
  );
}

const TYPING = 'input:not([type="radio"],[type="checkbox"]), textarea, select, [contenteditable]';
const MOVING = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']);

/** プレイヤーの画面だけで効くショートカット。iframe を操作している間は効かないので、それも知らせる */
function useKeyboard(active: boolean, run: (action: ShortcutAction) => void) {
  const onAction = useEffectEvent(run);
  useEffect(() => {
    if (!active) return;
    // Tab で移動して選んだボタンは、Space で押せるようにする。マウスで押したあとの Space は再生に使う
    let byKeyboard = false;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Tab') byKeyboard = true;
      if (e.defaultPrevented || document.querySelector('dialog[open]')) return;
      const el = e.target instanceof Element ? e.target : null;
      if (el?.closest(TYPING) || el?.closest('[role="menu"]')) return;
      if (MOVING.has(e.code) && el?.closest('[role="slider"]')) return;
      if (e.code === 'Space' && byKeyboard && el?.closest('button, a')) return;
      const action = matchShortcut(e);
      if (!action) return;
      e.preventDefault();
      onAction(action);
    };
    // Firefox は keyup でボタンが押される
    const onKeyUp = (e: KeyboardEvent) => {
      const el = e.target instanceof Element ? e.target : null;
      if (e.code === 'Space' && !byKeyboard && el?.closest('button')) e.preventDefault();
    };
    const onPointerDown = () => {
      byKeyboard = false;
    };
    const check = () =>
      playerUi.set({ keysBlocked: document.activeElement instanceof HTMLIFrameElement });
    // blur の時点では、まだ activeElement が変わっていない
    const onBlur = () => window.setTimeout(check, 0);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', check);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', check);
    };
  }, [active]);
}
