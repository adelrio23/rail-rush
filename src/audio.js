// Rail Rush — Procedural Web Audio SFX & Capacitor Haptics
let ctx = null;
let muted = false;
let adMuted = false;
let hapticsEnabled = true;

function getCtx() {
  if (muted || adMuted) return null;
  if (!ctx && typeof window !== 'undefined') {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

export function setMuted(v) { muted = !!v; }
export function isMuted() { return muted; }
export function setAdMuted(v) { adMuted = !!v; }
export function setHapticsEnabled(v) { hapticsEnabled = !!v; }
export function isHapticsEnabled() { return hapticsEnabled; }

function getHaptics() {
  if (!hapticsEnabled || typeof window === 'undefined') return null;
  return window.Capacitor?.Plugins?.Haptics || null;
}

export function hapticImpact(style = 'LIGHT') {
  const h = getHaptics();
  if (h?.impact) h.impact({ style }).catch(() => {});
}

export function hapticSelect() {
  const h = getHaptics();
  if (h?.selectionChanged) h.selectionChanged().catch(() => {});
}

export function hapticNotify(type = 'SUCCESS') {
  const h = getHaptics();
  if (h?.notification) h.notification({ type }).catch(() => {});
}

function tone(freq, dur, type = 'sine', vol = 0.14, freqEnd = null, delay = 0) {
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (freqEnd !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + dur);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(vol, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

function noiseBurst(dur = 0.08, vol = 0.08, highpass = 1200) {
  const ac = getCtx();
  if (!ac) return;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filt = ac.createBiquadFilter();
  filt.type = 'highpass';
  filt.frequency.value = highpass;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(vol, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  src.connect(filt);
  filt.connect(gain);
  gain.connect(ac.destination);
  src.start();
}

export function sfxSwipe() {
  tone(260, 0.09, 'triangle', 0.11, 520);
  noiseBurst(0.06, 0.04, 1800);
  hapticSelect();
}

export function sfxInvalidEdge() {
  tone(160, 0.09, 'sawtooth', 0.08, 110);
  hapticImpact('LIGHT');
}

export function sfxJump() {
  tone(240, 0.16, 'sine', 0.13, 660);
  tone(420, 0.12, 'triangle', 0.07, 880, 0.03);
  hapticImpact('LIGHT');
}

export function sfxRoll() {
  tone(320, 0.13, 'triangle', 0.11, 120);
  noiseBurst(0.09, 0.05, 800);
  hapticImpact('LIGHT');
}

export function sfxSlam() {
  tone(180, 0.14, 'triangle', 0.16, 65);
  noiseBurst(0.08, 0.07, 400);
  hapticImpact('MEDIUM');
}

const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
export function sfxCoin(combo = 1) {
  const idx = Math.min(PENTATONIC.length - 1, Math.max(0, (combo - 1) % PENTATONIC.length));
  const f = PENTATONIC[idx];
  tone(f, 0.11, 'sine', 0.12, f * 1.25);
  tone(f * 2, 0.07, 'triangle', 0.05, f * 2.1, 0.02);
  hapticSelect();
}

export function sfxNearMiss() {
  tone(480, 0.12, 'triangle', 0.1, 960);
  tone(720, 0.14, 'sine', 0.09, 1200, 0.04);
  hapticImpact('MEDIUM');
}

export function sfxSlingshot() {
  tone(330, 0.22, 'sine', 0.13, 990);
  tone(660, 0.24, 'triangle', 0.11, 1480, 0.04);
  tone(990, 0.20, 'sine', 0.09, 1760, 0.09);
  hapticNotify('SUCCESS');
}

export function sfxSectorWarp() {
  tone(220, 0.36, 'sine', 0.11, 660);
  tone(440, 0.32, 'triangle', 0.08, 880, 0.08);
  hapticImpact('MEDIUM');
}

export function sfxPowerup() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
    tone(f, 0.14, 'triangle', 0.11, f * 1.04, i * 0.045);
  });
  hapticNotify('SUCCESS');
}

export function sfxFeverStart() {
  [392, 523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
    tone(f, 0.24, 'sawtooth', 0.06, f * 1.08, i * 0.04);
    tone(f, 0.26, 'sine', 0.09, f * 1.03, i * 0.04);
  });
  hapticNotify('SUCCESS');
}

export function sfxShieldBreak() {
  tone(640, 0.18, 'sawtooth', 0.12, 180);
  noiseBurst(0.14, 0.1, 900);
  hapticImpact('HEAVY');
}

export function sfxCrash() {
  tone(190, 0.26, 'triangle', 0.16, 48);
  tone(380, 0.18, 'sine', 0.09, 90, 0.02);
  noiseBurst(0.18, 0.11, 500);
  hapticImpact('HEAVY');
}

export function sfxClick() {
  tone(540, 0.055, 'triangle', 0.08, 680);
  hapticSelect();
}

export function sfxPurchase() {
  [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
    tone(f, 0.18, 'triangle', 0.12, f * 1.02, i * 0.055);
  });
  hapticNotify('SUCCESS');
}

export function sfxReward() {
  [587.33, 739.99, 880, 1174.66].forEach((f, i) => {
    tone(f, 0.16, 'sine', 0.12, f * 1.03, i * 0.05);
  });
  hapticNotify('SUCCESS');
}
