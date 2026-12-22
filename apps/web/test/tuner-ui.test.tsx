import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Tuner } from '@/components/player/Tuner';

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
  it('マイクで測り、音名とずれを出す。止めたらマイクを手放す', async () => {
    const tone = { current: 110 as number | null };
    const mic = fakeMic(tone);
    render(<Tuner instrument="guitar" active />);
    await userEvent.click(screen.getByRole('button', { name: 'マイクで測る' }));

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

    await userEvent.click(screen.getByRole('button', { name: '止める' }));
    expect(mic.track.stop).toHaveBeenCalled();
    expect(mic.close).toHaveBeenCalled();
    screen.getByRole('button', { name: 'マイクで測る' });
  });

  it('ベースの動画では、ベースの弦を並べる', () => {
    render(<Tuner instrument="bass" active />);
    const strings = screen.getByRole('list', { name: 'ベースのレギュラーチューニング' });
    expect(strings.textContent).toBe('E1A1D2G2');
    expect(screen.getByRole('button', { name: 'ベース' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('マイクを許可されなければ、許可の仕方を出す', async () => {
    const mic = fakeMic({ current: null });
    mic.getUserMedia.mockRejectedValue(new DOMException('denied', 'NotAllowedError'));
    render(<Tuner instrument="guitar" active />);
    await userEvent.click(screen.getByRole('button', { name: 'マイクで測る' }));
    await screen.findByText(/このサイトにマイクを許可して/);
  });

  it('プレイヤーを離れたら止める', async () => {
    const mic = fakeMic({ current: 110 });
    const { rerender } = render(<Tuner instrument="guitar" active />);
    await userEvent.click(screen.getByRole('button', { name: 'マイクで測る' }));
    await screen.findByRole('button', { name: '止める' });
    rerender(<Tuner instrument="guitar" active={false} />);
    expect(mic.track.stop).toHaveBeenCalled();
  });
});
