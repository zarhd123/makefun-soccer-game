// Kampung Kick — all sound is synthesised with WebAudio, no audio files.
// Whistles, boot kicks, and a crowd that swells when the ball crosses the line.

let ctx = null;
let master = null;
let crowdGain = null;
let crowdSource = null;
let muted = false;

function ensureContext() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  startCrowdBed();
  return ctx;
}

export function unlockAudio() {
  const c = ensureContext();
  if (c && c.state === 'suspended') void c.resume();
}

// A looped bed of crowd murmur: filtered noise, quiet until a goal swells it.
function startCrowdBed() {
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  crowdSource = ctx.createBufferSource();
  crowdSource.buffer = buf;
  crowdSource.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 480;
  filter.Q.value = 0.6;
  crowdGain = ctx.createGain();
  crowdGain.gain.value = 0.035;
  crowdSource.connect(filter);
  filter.connect(crowdGain);
  crowdGain.connect(master);
  crowdSource.start();
}

export function setCrowdExcitement(level) {
  if (!crowdGain || !ctx) return;
  const target = 0.035 + level * 0.16;
  crowdGain.gain.setTargetAtTime(target, ctx.currentTime, 0.4);
}

function tone(freqStart, freqEnd, duration, type, volume, when = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + duration);
  gain.gain.setValueAtTime(volume, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

export function playKick(power = 1) {
  tone(160, 55, 0.12, 'sine', 0.5 * power);
  tone(90, 40, 0.1, 'triangle', 0.3 * power);
}

export function playPass() {
  tone(220, 110, 0.08, 'sine', 0.3);
}

export function playBounce() {
  tone(130, 70, 0.06, 'sine', 0.18);
}

export function playClick() {
  tone(660, 520, 0.06, 'square', 0.12);
}

export function playWhistle(blasts = 1) {
  if (!ctx || muted) return;
  for (let b = 0; b < blasts; b++) {
    const t0 = ctx.currentTime + b * 0.35;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = 2350;
    lfo.frequency.value = 28;
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.22, t0 + 0.02);
    gain.gain.setValueAtTime(0.22, t0 + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.3);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + 0.32);
    lfo.start(t0);
    lfo.stop(t0 + 0.32);
  }
}

// The goal cheer: crowd swell plus a rising whistle of air horns.
export function playGoalCheer() {
  if (!ctx || muted) return;
  setCrowdExcitement(1);
  tone(392, 392, 0.5, 'sawtooth', 0.1);
  tone(523, 523, 0.5, 'sawtooth', 0.08, 0.05);
  tone(659, 659, 0.6, 'sawtooth', 0.08, 0.1);
  setTimeout(() => setCrowdExcitement(0.25), 2600);
}

export function playSave() {
  tone(300, 180, 0.15, 'triangle', 0.25);
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() {
  return muted;
}
