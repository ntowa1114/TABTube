import type { VideoSummary } from '@tabtube/shared';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InstrumentFilter } from '@/components/InstrumentFilter';
import { VideoCard } from '@/components/VideoCard';
import { Dialog } from '@/components/ui/Dialog';
import { placePopover } from '@/components/ui/Popover';
import { SearchInput } from '@/components/ui/SearchInput';
import { ToastProvider, useToast } from '@/components/ui/Toast';
import { matchesInstrument, type InstrumentFilterValue } from '@/lib/instruments';

afterEach(() => vi.useRealTimers());
// Popover は hidden 扱いになる環境があるので、見えているかどうかは問わない
const hidden = { hidden: true };

describe('SearchInput', () => {
  function Harness({ onChange, onSubmit }: Record<'onChange' | 'onSubmit', (v: string) => void>) {
    const [value, setValue] = useState('');
    return (
      <SearchInput
        value={value}
        onChange={(v) => {
          setValue(v);
          onChange(v);
        }}
        onSubmit={onSubmit}
      />
    );
  }

  it('変換中は検索せず、確定したら1回だけ知らせる', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} onSubmit={vi.fn()} />);
    const input = screen.getByRole<HTMLInputElement>('searchbox');
    fireEvent.compositionStart(input);
    fireEvent.input(input, { target: { value: 'わに' }, isComposing: true });
    expect(onChange).not.toHaveBeenCalled();
    expect(input.value).toBe('わに');
    fireEvent.compositionEnd(input);
    expect(onChange).toHaveBeenCalledExactlyOnceWith('わに');
  });

  it('Enter で送り、×で消してフォーカスを残す', async () => {
    const onChange = vi.fn();
    const onSubmit = vi.fn();
    render(<Harness onChange={onChange} onSubmit={onSubmit} />);
    const input = screen.getByRole('searchbox');
    expect(screen.queryByRole('button', { name: '入力を消す' })).toBeNull();
    await userEvent.type(input, ' SHANK {Enter}');
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('SHANK');
    await userEvent.click(screen.getByRole('button', { name: '入力を消す' }));
    expect(onChange).toHaveBeenLastCalledWith('');
    expect(document.activeElement).toBe(input);
  });
});

describe('InstrumentFilter', () => {
  function Harness() {
    const [value, setValue] = useState<InstrumentFilterValue>('all');
    return <InstrumentFilter value={value} onChange={setValue} />;
  }
  const checked = () => screen.getByRole('radio', { checked: true }).textContent;

  it('矢印キーで選び、「その他の楽器」はメニューから選ぶ', async () => {
    render(<Harness />);
    screen.getByRole('radio', { name: 'すべて' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(checked()).toBe('ギター');
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    expect(checked()).toBe('ベース'); // 移動しただけでは選ばない
    await userEvent.keyboard('{Enter}');
    expect(screen.getAllByRole('menuitemradio', hidden)).toHaveLength(4);
    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(checked()).toBe('ドラム');
    expect(screen.queryByRole('menu', hidden)).toBeNull();
  });

  it('絞り込みの条件', () => {
    expect(matchesInstrument('all', ['guitar'])).toBe(true);
    expect(matchesInstrument('others', ['guitar', 'drums'])).toBe(true);
    expect(matchesInstrument('others', ['guitar', 'bass'])).toBe(false);
    expect(matchesInstrument('bass', ['guitar'])).toBe(false);
  });
});

describe('VideoCard', () => {
  const video: VideoSummary = {
    youtubeId: 'dQw4w9WgXcQ',
    songTitle: 'ともに',
    artist: { id: '01ARZ3NDEKTSV4RRFFQ69G5FAV', name: 'WANIMA' },
    instruments: ['guitar', 'bass'],
    favoriteCount: 0,
    durationSec: 298,
    status: 'active',
    createdAt: '2026-12-01T00:00:00Z',
  };
  const actions = { onToggleFavorite: vi.fn(), onAddToPlaylist: vi.fn(), onReport: vi.fn() };
  const href = (name: string) => screen.getByRole('link', { name }).getAttribute('href');

  it('絞り込み中の楽器で開き、なければ先頭の楽器で開く', () => {
    const { rerender } = render(
      <VideoCard
        video={video}
        layout="grid"
        preferredInstrument="bass"
        isFavorite={false}
        actions={actions}
      />,
    );
    expect(href('ともに')).toContain('v=dQw4w9WgXcQ&i=bass');
    expect(href('ギター')).toContain('i=guitar');
    expect(href('WANIMA')).toContain(`id=${video.artist.id}`);
    expect(screen.getByText('4:58')).toBeTruthy();
    expect(screen.queryByText('0')).toBeNull(); // 0件のときは数字を出さない
    rerender(
      <VideoCard
        video={video}
        layout="list"
        preferredInstrument="drums"
        isFavorite
        actions={actions}
      />,
    );
    expect(href('ともに')).toContain('i=guitar');
    expect(screen.getByText('お気に入りに追加済み')).toBeTruthy();
  });

  it('メニューとプレイリストのボタン', async () => {
    render(
      <VideoCard
        video={video}
        layout="list"
        preferredInstrument="bass"
        isFavorite={false}
        actions={actions}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'プレイリストに追加' }));
    expect(actions.onAddToPlaylist).toHaveBeenCalledWith(video, 'bass');
    const more = screen.getByRole('button', { name: 'ともにのメニュー' });
    await userEvent.click(more);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menu', hidden)).toBeNull();
    expect(document.activeElement).toBe(more);
    await userEvent.click(more);
    await userEvent.click(screen.getByRole('menuitem', { name: '通報する', ...hidden }));
    expect(actions.onReport).toHaveBeenCalledWith(video);
    expect(screen.queryByRole('menu', hidden)).toBeNull();
  });
});

describe('Popover', () => {
  const size = { width: 100, height: 50 };
  const viewport = { width: 400, height: 300 };

  it('はみ出すときは反対側に出し、左右は画面に収める', () => {
    const at = (left: number, top: number, side: 'top' | 'bottom') =>
      placePopover({ left, top, width: 20, height: 20 }, size, viewport, side, 'center', 4);
    expect(at(200, 200, 'top')).toEqual({ left: 160, top: 146, side: 'top' });
    expect(at(200, 20, 'top')).toEqual({ left: 160, top: 44, side: 'bottom' });
    expect(at(200, 270, 'bottom')).toEqual({ left: 160, top: 216, side: 'top' });
    expect(at(0, 100, 'bottom').left).toBe(8);
    expect(at(390, 100, 'bottom').left).toBe(292);
  });

  it('モーダルの中のメニューを Esc で閉じても、モーダルは閉じない', async () => {
    const onClose = vi.fn();
    render(
      <Dialog title="テスト" onClose={onClose}>
        <InstrumentFilter value="others" onChange={vi.fn()} />
      </Dialog>,
    );
    await userEvent.click(screen.getByRole('radio', { name: 'その他の楽器' }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menu', hidden)).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('Toast', () => {
  function Buttons({ onUndo }: { onUndo: () => void }) {
    const toast = useToast();
    return (
      <>
        <button onClick={() => toast({ message: '保存しました' })}>保存</button>
        <button onClick={() => toast({ message: '削除しました', tone: 'removed', onUndo })}>
          削除
        </button>
      </>
    );
  }

  it('ふつうは3秒、「元に戻す」があれば5秒で消える', () => {
    vi.useFakeTimers();
    const onUndo = vi.fn();
    render(
      <ToastProvider>
        <Buttons onUndo={onUndo} />
      </ToastProvider>,
    );
    const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
    fireEvent.click(screen.getByText('保存'));
    wait(2900);
    expect(screen.queryByText('保存しました')).toBeTruthy();
    wait(200);
    expect(screen.queryByText('保存しました')).toBeNull();

    fireEvent.click(screen.getByText('削除'));
    wait(4900);
    fireEvent.click(screen.getByText('元に戻す'));
    expect(onUndo).toHaveBeenCalledOnce();
    expect(screen.queryByText('削除しました')).toBeNull();
  });
});
