let context: AudioContext | null = null;

/** The "pock" of a pickleball on a paddle, synthesised: a short noise tick over a decaying ~1.2 kHz knock. */
export function playPock(strength = 1) {
  context ??= new AudioContext();
  const ctx = context;
  void ctx.resume();
  const now = ctx.currentTime;
  const out = ctx.createGain();
  out.gain.value = 0.35 * strength;
  out.connect(ctx.destination);

  const knock = ctx.createOscillator();
  const knockGain = ctx.createGain();
  knock.frequency.setValueAtTime(1250 + Math.random() * 80, now);
  knock.frequency.exponentialRampToValueAtTime(900, now + 0.05);
  knockGain.gain.setValueAtTime(0.9, now);
  knockGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
  knock.connect(knockGain).connect(out);
  knock.start(now);
  knock.stop(now + 0.08);

  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.012), ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length);
  const tick = ctx.createBufferSource();
  const band = ctx.createBiquadFilter();
  tick.buffer = buffer;
  band.type = "bandpass";
  band.frequency.value = 2200;
  tick.connect(band).connect(out);
  tick.start(now);
}
