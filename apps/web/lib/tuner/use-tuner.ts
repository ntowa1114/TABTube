'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { detectPitch, median } from './pitch';

export type TunerStatus = 'idle' | 'starting' | 'listening' | 'denied' | 'unsupported' | 'error';

/** 測る間隔。画面の更新に十分で、計算の負担も小さい */
const INTERVAL_MS = 60;
/** ぶれを抑えるために使う、直近の値の数 */
const SMOOTHING = 5;
/** 音が止んでから、表示を消すまで */
const HOLD_MS = 1200;

/**
 * マイクの音から、鳴っている音の高さを測る。
 * 音は端末の中で数値にするだけで、録音も送信もしない。止めたら、マイクもすぐ手放す。
 */
export function useTuner() {
  const [status, setStatus] = useState<TunerStatus>('idle');
  const [frequency, setFrequency] = useState<number | null>(null);
  const stopRef = useRef<() => void>(() => {});
  /** 許可を待つ間に止められたら、あとから届いたマイクは使わない */
  const generation = useRef(0);

  /** マイクを手放す。許可を待っている途中なら、届いたあとに手放す */
  const release = useCallback(() => {
    generation.current++;
    stopRef.current();
    stopRef.current = () => {};
  }, []);

  const stop = useCallback(() => {
    release();
    setFrequency(null);
    setStatus((s) => (s === 'listening' || s === 'starting' ? 'idle' : s));
  }, [release]);

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof AudioContext === 'undefined') {
      setStatus('unsupported');
      return;
    }
    stopRef.current();
    const mine = ++generation.current;
    setStatus('starting');
    let stream: MediaStream;
    try {
      // 弦の音をそのまま拾うため、通話向けの加工は切る
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
    } catch (e) {
      const name = e instanceof DOMException ? e.name : '';
      if (mine === generation.current) {
        setStatus(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'error');
      }
      return;
    }
    if (mine !== generation.current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 4096;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const recent: number[] = [];
    let lastHeard = 0;
    const timer = window.setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      const measured = detectPitch(samples, context.sampleRate);
      const now = performance.now();
      if (measured === null) {
        if (now - lastHeard > HOLD_MS) {
          recent.length = 0;
          setFrequency(null);
        }
        return;
      }
      // 別の弦に移ったら（半音より大きく離れたら）、前の値は捨てる
      if (recent.length && Math.abs(12 * Math.log2(measured / median(recent))) > 0.5) {
        recent.length = 0;
      }
      recent.push(measured);
      if (recent.length > SMOOTHING) recent.shift();
      lastHeard = now;
      setFrequency(median(recent));
    }, INTERVAL_MS);

    stopRef.current = () => {
      window.clearInterval(timer);
      stream.getTracks().forEach((track) => track.stop());
      void context.close();
    };
    setStatus('listening');
  }, []);

  // 画面を離れたら止める（マイクを使い続けない）
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === 'hidden') stop();
    };
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      release();
    };
  }, [stop, release]);

  return { status, frequency, start, stop };
}
