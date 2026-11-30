"use client";

import { useEffect, useState } from "react";

/**
 * Live input level (0..1) of a mic stream, for the device-check meter.
 * Uses the Web Audio API locally; nothing is sent anywhere.
 */
export function useMicLevel(stream: MediaStream | null): number {
  const [level, setLevel] = useState(0);

  useEffect(() => {
    if (!stream || stream.getAudioTracks().length === 0) {
      setLevel(0);
      return;
    }
    const ctx = new AudioContext();
    void ctx.resume().catch(() => undefined);
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser);

    const samples = new Float32Array(analyser.fftSize);
    let smoothed = 0;
    let lastUpdate = 0;
    let raf = 0;

    const tick = (now: number) => {
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const s of samples) sum += s * s;
      const rms = Math.sqrt(sum / samples.length);
      // Map -60 dB (quiet room) .. -10 dB (loud voice) onto 0..1.
      const db = 20 * Math.log10(rms + 1e-8);
      const target = Math.min(1, Math.max(0, (db + 60) / 50));
      // Rise fast, fall slowly, like a real level meter.
      smoothed = target > smoothed ? target * 0.6 + smoothed * 0.4 : target * 0.15 + smoothed * 0.85;
      if (now - lastUpdate > 60) {
        lastUpdate = now;
        setLevel(smoothed);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      source.disconnect();
      void ctx.close();
    };
  }, [stream]);

  return level;
}
