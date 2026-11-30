/**
 * Plays a short two-note chime, generated in the browser (no audio file),
 * so the user can check their speakers or headphones before joining.
 */
export async function playChime(): Promise<void> {
  const ctx = new AudioContext();
  await ctx.resume();
  const start = ctx.currentTime + 0.03;
  const notes = [659.25, 880]; // E5, then A5

  notes.forEach((freq, i) => {
    const t = start + i * 0.18;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.22, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 1);
  });

  await new Promise((resolve) => setTimeout(resolve, 1300));
  await ctx.close();
}
