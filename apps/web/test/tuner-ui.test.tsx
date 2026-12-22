import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToolsPanel } from '@/components/player/ToolsPanel';
import { TunerDialog } from '@/components/player/Tuner';

const RATE = 48000;

/** 偽のマイク。frequency の音（null なら無音）を流す */
function fakeMic(frequency: { current: number | null }) {
  const track = { stop: vi.fn() };
  const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [track] });
  const close = vi.fn().mockResolvedValue(undefined);
  class FakeAudioContext {
    sampleRate = RATE;
    close = close;
    createAnalyser() {
      return {
        fftSize: 2048,
        getFloatTimeDomainData(out: Float32Array) {
          const f = frequency.current;
          for (let i = 0; i < out.length; i++) {
            out[i] = f === null ? 0 : 0.3 * Math.sin((2 * Math.PI * f * i) / RATE);
          }
        },
      };
    }
    createMediaStreamSource() {
      return { connect: () => {} };
    }
  }
  vi.stubGlobal('AudioContext', FakeAudioContext);
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia },
  });
  return { track, getUserMedia, close };
}

afterEach(() => {
  vi.unstubAllGlobals();
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined });
});

describe('チューナー', () => {
  it('開くとすぐ測り、音名とずれを出す。閉じたらマイクを手放す', async () => {
    const tone = { current: 110 as number | null };
    const mic = fakeMic(tone);
    const { unmount } = render(<TunerDialog instrument="guitar" onClose={() => {}} />);

    // 通話向けの加工は切る
    expect(mic.getUserMedia).toHaveBeenCalledWith({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    // A2 = 110Hz は、ギターの5弦
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('A2、合っています'));
    expect(screen.getByText('A2').className).toContain('font-bold');

    // 少し高い音
    tone.current = 110 * 2 ** (20 / 1200);
    await waitFor(() => screen.getByText(/20セント高い/));

    unmount();
    expect(mic.track.stop).toHaveBeenCalled();
    expect(mic.close).toHaveBeenCalled();
  });

  it('ベースの動画では、ベースの弦を並べる', () => {
    fakeMic({ current: null });
    render(<TunerDialog instrument="bass" onClose={() => {}} />);
    const strings = screen.getByRole('list', { name: 'ベースのレギュラーチューニング' });
    expect(strings.textContent).toBe('E1A1D2G2');
    expect(screen.getByRole('button', { name: 'ベース' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('マイクを許可されなければ、許可の仕方と「もう一度」を出す', async () => {
    const mic = fakeMic({ current: null });
    mic.getUserMedia.mockRejectedValueOnce(new DOMException('denied', 'NotAllowedError'));
    render(<TunerDialog instrument="guitar" onClose={() => {}} />);
    await screen.findByText(/このサイトにマイクを許可して/);
    await userEvent.click(screen.getByRole('button', { name: 'もう一度' }));
    expect(mic.getUserMedia).toHaveBeenCalledTimes(2);
    await screen.findByText('弦を1本ずつ鳴らしてください');
  });

  it('ツールのボタンで窓を開き、「終了」で閉じる。プレイヤーを離れても閉じる', async () => {
    const mic = fakeMic({ current: 110 });
    const { rerender } = render(<ToolsPanel disabled={false} instrument="guitar" active />);
    await userEvent.click(screen.getByRole('button', { name: /^チューナー/ }));
    screen.getByRole('dialog', { name: 'チューナー' });
    await userEvent.click(screen.getByRole('button', { name: '終了' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mic.track.stop).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole('button', { name: /^チューナー/ }));
    await waitFor(() => expect(mic.getUserMedia).toHaveBeenCalledTimes(2));
    rerender(<ToolsPanel disabled={false} instrument="guitar" active={false} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    rerender(<ToolsPanel disabled={false} instrument="guitar" active />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('プリロールのボタンでオンにすると、何秒前からを選べる', async () => {
    render(<ToolsPanel disabled={false} instrument="guitar" active />);
    const button = screen.getByRole('button', { name: /^プリロール/ });
    expect(screen.queryByLabelText('A点の何秒前から')).toBeNull();
    await userEvent.click(button);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    await userEvent.selectOptions(screen.getByLabelText('A点の何秒前から'), '3');
    expect(button.textContent).toContain('3秒前から');
    await userEvent.click(button);
    expect(screen.queryByLabelText('A点の何秒前から')).toBeNull();
  });
});
