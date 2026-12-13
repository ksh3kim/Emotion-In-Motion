// 소리 — 파일 없이 Web Audio로 그 자리에서 만드는 소리입니다.
// 첫 클릭(또는 키 입력) 때 켜지고, 오른쪽 위 버튼으로 끄고 켤 수 있습니다. 끈 상태는 페이지를 옮겨도 유지됩니다.
// 각 페이지는 useSound(만들기 함수)로 자기 소리를 등록하고, 작품 안에서 snd.emit('이름')·snd.tick(dt, 상태)를 부릅니다.
const KEY = 'eim-sound';
const store = {
  get() { try { return localStorage.getItem(KEY); } catch { return null; } },
  set(v) { try { localStorage.setItem(KEY, v); } catch { /* 저장 못 해도 괜찮음 */ } },
};

let enabled = store.get() !== 'off';
let ctx = null, master = null, A = null, voice = null, builder = null, button = null;
const VOLUME = 3.2;

// ---------- 소리 재료 ----------
function makeKit(ctx, dry, wet) {
  const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  const route = (node, pan = 0, rev = 0.3) => {
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    node.connect(p);
    p.connect(dry);
    if (rev > 0) { const s = ctx.createGain(); s.gain.value = rev; p.connect(s); s.connect(wet); }
    return p;
  };
  const env = (g, t0, peak, attack, decay) => {
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
  };
  const last = new Map();

  return {
    ctx,
    now: () => ctx.currentTime,
    // 같은 소리가 너무 자주 나지 않게
    every(key, sec) {
      const t = ctx.currentTime;
      if (t - (last.get(key) ?? -99) < sec) return false;
      last.set(key, t);
      return true;
    },
    // 한 번 울리는 음
    tone(freq, { type = 'sine', gain = 0.1, attack = 0.005, decay = 0.8, glideTo, glide, cutoff, pan = 0, rev = 0.3, when = 0, detune = 0 } = {}) {
      const t0 = ctx.currentTime + when;
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t0 + (glide ?? attack + decay));
      osc.detune.value = detune;
      const g = ctx.createGain();
      env(g, t0, gain, attack, decay);
      let n = osc;
      if (cutoff) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; osc.connect(f); n = f; }
      n.connect(g);
      route(g, pan, rev);
      osc.start(t0);
      osc.stop(t0 + attack + decay + 0.05);
    },
    // 한 번 지나가는 바람·숨 같은 소리
    noise({ type = 'bandpass', freq = 1200, sweepTo, Q = 1, gain = 0.1, attack = 0.02, decay = 0.6, pan = 0, rev = 0.3, when = 0 } = {}) {
      const t0 = ctx.currentTime + when;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = type; f.Q.value = Q;
      f.frequency.setValueAtTime(freq, t0);
      if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t0 + attack + decay);
      const g = ctx.createGain();
      env(g, t0, gain, attack, decay);
      src.connect(f); f.connect(g);
      route(g, pan, rev);
      src.start(t0, Math.random() * 1.5);
      src.stop(t0 + attack + decay + 0.05);
    },
    // 계속 깔리는 화음
    pad({ freqs, type = 'sine', gain = 0.04, cutoff = 1200, q = 0.5, detune = 6, pan = 0, rev = 0.5, fadeIn = 2 }) {
      const out = ctx.createGain();
      out.gain.value = 0;
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass'; filt.frequency.value = cutoff; filt.Q.value = q;
      filt.connect(out);
      route(out, pan, rev);
      const oscs = [];
      freqs.forEach((fr) => [-1, 1].forEach((s) => {
        const o = ctx.createOscillator();
        o.type = type; o.frequency.value = fr; o.detune.value = s * detune;
        const g = ctx.createGain(); g.gain.value = 1 / (freqs.length * 2);
        o.connect(g); g.connect(filt); o.start();
        oscs.push(o);
      }));
      out.gain.setTargetAtTime(gain, ctx.currentTime, fadeIn / 3);
      const at = (p, v, tc) => p.setTargetAtTime(v, ctx.currentTime, tc);
      return {
        gain(v, tc = 0.3) { at(out.gain, v, tc); },
        cutoff(v, tc = 0.3) { at(filt.frequency, v, tc); },
        freqs(list, tc = 0.6) { oscs.forEach((o, i) => at(o.frequency, list[(i >> 1) % list.length], tc)); },
        detune(c, tc = 0.3) { oscs.forEach((o, i) => at(o.detune, (i % 2 ? 1 : -1) * c, tc)); },
      };
    },
    // 계속 깔리는 바람·마찰 같은 소리
    bed({ type = 'bandpass', freq = 800, Q = 1, gain = 0.03, pan = 0, rev = 0.3 } = {}) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf; src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type; f.frequency.value = freq; f.Q.value = Q;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g);
      route(g, pan, rev);
      src.start();
      g.gain.setTargetAtTime(gain, ctx.currentTime, 0.6);
      const at = (p, v, tc) => p.setTargetAtTime(v, ctx.currentTime, tc);
      return {
        gain(v, tc = 0.2) { at(g.gain, v, tc); },
        freq(v, tc = 0.2) { at(f.frequency, v, tc); },
        q(v, tc = 0.2) { at(f.Q, v, tc); },
      };
    },
  };
}

// 공간감을 주는 잔향 (만든 잡음을 천천히 줄여서 씀)
function impulse(ctx, sec = 2.8) {
  const len = ctx.sampleRate * sec;
  const b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  return b;
}

function ensureContext() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.ratio.value = 3;
  master.connect(comp); comp.connect(ctx.destination);
  const dry = ctx.createGain();
  dry.connect(master);
  const verb = ctx.createConvolver();
  verb.buffer = impulse(ctx);
  const wet = ctx.createGain(); wet.gain.value = 0.55;
  verb.connect(wet); wet.connect(master);
  A = makeKit(ctx, dry, verb);
  ctx.onstatechange = updateButton;
  return ctx;
}

function begin() {
  if (!enabled || !ensureContext()) return;
  ctx.resume().then(() => {
    if (!voice && builder) voice = builder(A) || {};
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(VOLUME, ctx.currentTime, 0.4);
    updateButton();
  }).catch(() => {});
}

function silence(thenSuspend) {
  if (!ctx) return;
  master.gain.cancelScheduledValues(ctx.currentTime);
  master.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
  if (thenSuspend) setTimeout(() => { if (!enabled) ctx.suspend(); }, 500);
}

const running = () => ctx && ctx.state === 'running';

function updateButton() {
  if (!button) return;
  button.textContent = enabled ? '소리 끄기' : '소리 켜기';
  button.setAttribute('aria-pressed', String(enabled));
}

function makeButton() {
  button = document.createElement('button');
  button.type = 'button';
  button.className = 'sound-toggle';
  const pager = document.querySelector('.topbar .pager');
  if (pager) pager.prepend(button);
  else { button.classList.add('floating'); (document.querySelector('.ui') || document.body).appendChild(button); }
  button.addEventListener('click', () => {
    if (enabled && !running()) { begin(); return; } // 켜져 있지만 아직 시작 전이면 시작만
    enabled = !enabled;
    store.set(enabled ? 'on' : 'off');
    if (enabled) begin(); else silence(true);
    updateButton();
  });
  updateButton();
}

// 첫 클릭·키 입력 때 시작 (브라우저는 사용자의 동작 없이는 소리를 막음)
function onGesture(e) {
  if (e.target === button) return;
  if (enabled && !running()) begin();
}
window.addEventListener('pointerdown', onGesture, true);
window.addEventListener('keydown', onGesture, true);
// 페이지를 떠날 때는 소리를 부드럽게 줄임
window.addEventListener('eim:leave', () => silence(false));
window.addEventListener('pageshow', (e) => { if (e.persisted && enabled && running()) master.gain.setTargetAtTime(VOLUME, ctx.currentTime, 0.4); });

export function useSound(build) {
  builder = build;
  makeButton();
  // 같은 사이트 안에서 넘어온 경우 브라우저가 바로 허락해 주기도 함
  if (enabled && navigator.userActivation?.hasBeenActive) begin();
  return {
    emit(name, ...args) { if (voice && enabled && running()) voice[name]?.(...args); },
    tick(dt, state) { if (voice && enabled && running()) voice.tick?.(dt, state); },
  };
}

// 음 이름 → 주파수 (예: 'A3', 'C#4')
const NOTE = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
export function hz(name) {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  const semi = NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) - 4) * 12;
  return 440 * Math.pow(2, semi / 12);
}
