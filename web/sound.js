// The sounds of the office: the music of the jukebox, and the gong. The browser makes them on the
// spot, so there are no sound files. Nothing sounds before someone has clicked something.

// The dancers in world/cast.blood move to this beat (`GROOVE`), about 96 a minute.
const BEAT = 2 * Math.PI / 10.05, AHEAD = 0.45, LOUD = 0.85;
// Four bars of chords, as notes on the piano, with the bass first.
const BARS = [[38, 53, 57, 60, 64], [43, 53, 57, 59, 64], [36, 52, 55, 59, 62], [33, 52, 55, 60, 64]];
const TUNE = [72, 74, 76, 79, 81, 84];

let ctx = null, out = null, band = null, noise = null, timer = 0, step = 0, at = 0, spot = 2;
let listening = false, speaking = false;

const pitch = (n) => 440 * 2 ** ((n - 69) / 12);
const chance = (p) => Math.random() < p;

function open() {
  if (!ctx) {
    const Audio = window.AudioContext ?? window.webkitAudioContext;
    if (!Audio) return false;
    ctx = new Audio();
    out = new GainNode(ctx, { gain: 1 });
    out.connect(new DynamicsCompressorNode(ctx, { threshold: -14, ratio: 5 })).connect(ctx.destination);
    noise = new AudioBuffer({ length: ctx.sampleRate, sampleRate: ctx.sampleRate });
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  ctx.resume();
  level();
  return true;
}

// The music goes down while someone talks, and away while the office listens to you.
function level() { out?.gain.setTargetAtTime(listening ? 0 : speaking ? 0.16 : 1, ctx.currentTime, 0.08); }
document.addEventListener('listening', (e) => { listening = e.detail; level(); });
document.addEventListener('speaking', (e) => { speaking = e.detail; level(); });
document.addEventListener('visibilitychange', () => { if (ctx) { if (document.hidden) ctx.suspend(); else ctx.resume(); } });

// One tone that starts at once and dies away.
function tone(to, t, f, { loud = 0.2, last = 1, type = 'sine', rise = 0.006, slide = 0 }) {
  const o = new OscillatorNode(ctx, { type, frequency: f }), g = new GainNode(ctx, { gain: 0 });
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + last);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(loud, t + rise);
  g.gain.exponentialRampToValueAtTime(0.0004, t + last);
  o.connect(g).connect(to);
  o.start(t);
  o.stop(t + last + 0.05);
}

function hiss(to, t, { loud, last, from }) {
  const s = new AudioBufferSourceNode(ctx, { buffer: noise }), g = new GainNode(ctx, { gain: loud });
  g.gain.setValueAtTime(loud, t);
  g.gain.exponentialRampToValueAtTime(0.0004, t + last);
  s.connect(new BiquadFilterNode(ctx, { type: 'highpass', frequency: from })).connect(g).connect(to);
  s.start(t, Math.random() * 0.8, last + 0.05);
}

// An electric piano: the note, a soft octave and a little bell.
function piano(to, t, n, loud, last) {
  tone(to, t, pitch(n), { loud, last, type: 'triangle' });
  tone(to, t, pitch(n + 12), { loud: loud * 0.22, last: last * 0.6 });
  tone(to, t, pitch(n) * 7, { loud: loud * 0.04, last: 0.16 });
}

// Half a beat of music. Every second half comes a little late, which makes it swing.
function play(n, t) {
  const half = n % 8, bar = BARS[(n >> 3) % 4], late = half % 2 ? BEAT * 0.09 : 0;
  t += late;
  if (half === 0 || half === 3) for (const [i, k] of bar.slice(1).entries()) piano(band, t + i * 0.012, k, half ? 0.045 : 0.075, half ? 0.9 : 2.2);
  if (half === 0 || half === 5 || (half === 7 && chance(0.4))) tone(band, t, pitch(bar[0]), { loud: 0.3, last: half ? 0.4 : 0.8, type: 'triangle' });
  if (half === 0 || half === 5) tone(band, t, 120, { loud: 0.5, last: 0.22, slide: 42 });
  if (half === 2 || half === 6) { hiss(band, t, { loud: 0.11, last: 0.13, from: 1700 }); tone(band, t, 190, { loud: 0.1, last: 0.09 }); }
  hiss(band, t, { loud: half % 2 ? 0.018 : 0.034, last: 0.045, from: 7500 });
  if (((n >> 5) % 2 || half > 3) && chance(half % 2 ? 0.35 : 0.5)) {
    spot = Math.max(0, Math.min(TUNE.length - 1, spot + Math.floor(Math.random() * 3) - 1));
    piano(band, t, TUNE[spot], 0.06, 0.8);
  }
}

export function music(on) {
  if (on === !!timer) return;
  if (!on) {
    clearInterval(timer);
    timer = 0;
    band.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
    return;
  }
  if (!open()) return;
  band = new GainNode(ctx, { gain: LOUD });
  band.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 5200 })).connect(out);
  step = 0; at = ctx.currentTime + 0.06;
  const go = () => {
    // After a pause of the page it carries on from now, without catching up.
    if (at < ctx.currentTime) at = ctx.currentTime + 0.05;
    while (at < ctx.currentTime + AHEAD) { play(step++, at); at += BEAT / 2; }
  };
  timer = setInterval(go, 120);
  go();
}
export const playing = () => !!timer;

export function gong() {
  if (!open()) return;
  const t = ctx.currentTime + 0.02;
  // The parts of a gong's sound do not fit like those of a string, and the high ones bloom late.
  for (const [k, loud, last, rise] of [[1, 0.34, 5.5, 0.01], [1.48, 0.2, 4.4, 0.02], [2.09, 0.16, 3.6, 0.06], [2.56, 0.13, 3.1, 0.12], [3.39, 0.1, 2.6, 0.18], [4.08, 0.07, 2.1, 0.24], [5.2, 0.04, 1.6, 0.3]]) tone(out, t, 92 * k, { loud: loud * 0.75, last, rise });
  hiss(out, t, { loud: 0.05, last: 0.08, from: 900 });
}
