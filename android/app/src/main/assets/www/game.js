/* ============================================================
   FABLEDEVIL — a clean little rage platformer ;)
   Canvas platformer. Every trap is perfectly planned.
   ============================================================ */
"use strict";

const W = 960, H = 540;
const cv = document.getElementById("game");
const ctx = cv.getContext("2d");

// ---------------------------------------------------------------- helpers
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const aabb = (a, b) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const R = (x, y, w, h) => ({ x, y, w, h });
const FONT = "'Outfit', system-ui, -apple-system, sans-serif";
const SERIF = "'Cinzel', Georgia, 'Times New Roman', serif";

// ---------------------------------------------------------------- theme
const PALETTES = {
  dark: {
    paper: "#14161d", paper2: "#1c1f29", ink: "#ece8df",
    grid: "rgba(236,232,223,0.045)", vignette: "rgba(0,0,0,0.30)",
    danger: "#ff5d52", accent: "#ffb24d", door: "#ffb24d",
    trap: "#ece8df", mark: "#ffb24d",
    blood: "#ff5d52", bloodDark: "#b83a31", dust: "#565b69",
    metal: "#2c3140", crack: "rgba(18,20,27,0.5)", wipe: "#0b0c11",
    shadow: "rgba(0,0,0,0.28)",
  },
  light: {
    paper: "#f5f2ea", paper2: "#e8e2d6", ink: "#1c1e26",
    grid: "rgba(28,30,38,0.05)", vignette: "rgba(70,55,40,0.06)",
    danger: "#e5463c", accent: "#ef7c1b", door: "#ef7c1b",
    trap: "#1c1e26", mark: "#ef7c1b",
    blood: "#e5463c", bloodDark: "#a8322a", dust: "#c0b8a8",
    metal: "#c9c2b3", crack: "rgba(245,242,234,0.55)", wipe: "#1c1e26",
    shadow: "rgba(40,35,28,0.14)",
  },
  // DEVIL custom mode: LIMBO-style monochrome occult horror
  devil: {
    paper: "#262626", paper2: "#121212", ink: "#050505",
    grid: "rgba(234,234,234,0.025)", vignette: "rgba(0,0,0,0.9)",
    danger: "#8B0000", accent: "#EAEAEA", door: "#8B0000",
    trap: "#EAEAEA", mark: "#8a8a8a",
    blood: "#8B0000", bloodDark: "#5a0000", dust: "#3a3a3a",
    metal: "#121212", crack: "rgba(5,5,5,0.65)", wipe: "#050505",
    shadow: "rgba(0,0,0,0.55)",
  },
};
let theme = PALETTES.dark;
const THEME_ORDER = ["dark", "light", "devil"];
const isDevilTheme = () => theme === PALETTES.devil;

const motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
let reducedMotion = motionQuery.matches;
if (motionQuery.addEventListener) motionQuery.addEventListener("change", (e) => { reducedMotion = e.matches; });

function applyTheme(mode, save = true) {
  if (!PALETTES[mode]) mode = "dark";
  theme = PALETTES[mode];
  document.documentElement.setAttribute("data-theme", mode);
  if (save) { try { localStorage.setItem("fd_theme", mode); } catch {} }
  const t = document.getElementById("ic-theme");
  if (t) t.innerHTML = mode === "devil" ? MOON_PATH : mode === "dark" ? SUN_PATH : MOON_PATH;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", mode === "devil" ? "#050505" : "#14161d");
  const db = document.getElementById("devil-btn");
  if (db) {
    db.textContent = mode === "devil" ? "DEVIL MODE: ON" : "DEVIL MODE";
    db.setAttribute("aria-pressed", mode === "devil" ? "true" : "false");
  }
  // lock the light/dark toggle while DEVIL Mode is active, restore it when off
  const tb = document.getElementById("btn-theme");
  if (tb) {
    tb.classList.toggle("hidden", mode === "devil");
    tb.disabled = mode === "devil";
    tb.setAttribute("aria-hidden", mode === "devil" ? "true" : "false");
  }
}
function currentMode() { return document.documentElement.getAttribute("data-theme") || "dark"; }
function toggleTheme() {
  if (currentMode() === "devil") return;
  const i = THEME_ORDER.indexOf(currentMode());
  applyTheme(THEME_ORDER[(i + 1) % THEME_ORDER.length]);
}

// ---------------------------------------------------------------- audio
const AudioFX = (() => {
  let ac = null, muted = false;
  const ensure = () => {
    if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === "suspended") ac.resume();
    return ac;
  };
  function tone(freq, dur, type = "square", vol = 0.12, slide = 0) {
    if (muted) return;
    const a = ensure();
    const o = a.createOscillator(), g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, a.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), a.currentTime + dur);
    g.gain.setValueAtTime(vol, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
    o.connect(g).connect(a.destination);
    o.start();
    o.stop(a.currentTime + dur + 0.02);
  }
  function noise(dur, vol = 0.25, lp = 900) {
    if (muted) return;
    const a = ensure();
    const len = Math.floor(a.sampleRate * dur);
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = a.createBufferSource();
    src.buffer = buf;
    const f = a.createBiquadFilter();
    f.type = "lowpass"; f.frequency.value = lp;
    const g = a.createGain(); g.gain.value = vol;
    src.connect(f).connect(g).connect(a.destination);
    src.start();
  }
  // ---- DEVIL mode procedural soundscape (Web Audio only, no audio files)
  let amb = null;
  let wantAmb = false;
  let hbNext = 0;
  function distortion(a, amount = 60) {
    const n = 1024, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + amount) * x * 20 * Math.PI / 180) / (Math.PI + amount * Math.abs(x));
    }
    const ws = a.createWaveShaper();
    ws.curve = curve;
    ws.oversample = "2x";
    return ws;
  }
  function startAmb() {
    if (amb || muted) return;
    try {
      const a = ensure();
      const master = a.createGain();
      master.gain.setValueAtTime(0.0001, a.currentTime);
      master.gain.exponentialRampToValueAtTime(0.17, a.currentTime + 1.8);
      master.connect(a.destination);
      const oscs = [];
      const mkOsc = (type, freq, gain, lp) => {
        const o = a.createOscillator(), g = a.createGain();
        o.type = type; o.frequency.value = freq; g.gain.value = gain;
        if (lp) {
          const f = a.createBiquadFilter();
          f.type = "lowpass"; f.frequency.value = lp; f.Q.value = 1.2;
          o.connect(f).connect(g).connect(master);
        } else o.connect(g).connect(master);
        o.start();
        oscs.push(o);
        return g;
      };
      // low ominous drone: sub sine, triangle, detuned saw through a dark lowpass
      mkOsc("sine", 43, 0.55, 0);
      mkOsc("triangle", 64.5, 0.22, 0);
      mkOsc("sawtooth", 86, 0.16, 140);
      mkOsc("sine", 29, 0.3, 0);
      // slow breathing pad
      const padGain = mkOsc("sine", 129, 0.06, 260);
      const lfo = a.createOscillator(), lfoGain = a.createGain();
      lfo.type = "sine"; lfo.frequency.value = 0.07; lfoGain.gain.value = 0.05;
      lfo.connect(lfoGain).connect(padGain.gain);
      lfo.start(); oscs.push(lfo);
      // ambient wind: looping filtered noise with slow moving bandpass and swell
      const len = Math.floor(a.sampleRate * 2);
      const buf = a.createBuffer(1, len, a.sampleRate);
      const d = buf.getChannelData(0);
      let lw = 0;
      for (let i = 0; i < len; i++) {
        lw = lw * 0.96 + (Math.random() * 2 - 1) * 0.04;
        d[i] = lw * 6;
      }
      const src = a.createBufferSource(); src.buffer = buf; src.loop = true;
      const bp = a.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 420; bp.Q.value = 0.9;
      const wg = a.createGain(); wg.gain.value = 0.11;
      const wlfo = a.createOscillator(), wlfoGain = a.createGain();
      wlfo.type = "sine"; wlfo.frequency.value = 0.09; wlfoGain.gain.value = 180;
      wlfo.connect(wlfoGain).connect(bp.frequency);
      const wlfo2 = a.createOscillator(), wlfo2Gain = a.createGain();
      wlfo2.type = "sine"; wlfo2.frequency.value = 0.13; wlfo2Gain.gain.value = 0.05;
      wlfo2.connect(wlfo2Gain).connect(wg.gain);
      src.connect(bp).connect(wg).connect(master);
      src.start(); wlfo.start(); wlfo2.start(); oscs.push(wlfo, wlfo2);
      amb = { a, master, src, oscs };
    } catch { amb = null; }
  }
  function stopAmb() {
    if (!amb) return;
    const { a, master, src, oscs } = amb;
    amb = null;
    try {
      master.gain.cancelScheduledValues(a.currentTime);
      master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), a.currentTime);
      master.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.5);
      setTimeout(() => {
        for (const o of oscs) { try { o.stop(); } catch {} }
        try { src.stop(); } catch {}
        try { master.disconnect(); } catch {}
      }, 650);
    } catch {}
  }
  function thump(a, f0, f1, dur, vol, t0) {
    const o = a.createOscillator(), g = a.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(f0, t0);
    o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(a.destination);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }
  // heartbeat: near = 0 (far from traps) .. 1 (touching a trap)
  function heartbeat(near) {
    if (muted) return;
    try {
      const a = amb ? amb.a : ensure();
      const now = a.currentTime;
      if (hbNext < now - 0.5) hbNext = now + 0.25;
      if (now < hbNext) return;
      hbNext = now + 1.1 - 0.74 * near;
      const vol = 0.08 + near * 0.14;
      thump(a, 62, 32, 0.16, vol, now);
      thump(a, 54, 28, 0.14, vol * 0.65, now + 0.14);
    } catch {}
  }
  // death: heavy low thud + distorted low-pitched screech
  function devilDeath() {
    if (muted) return;
    try {
      const a = ensure();
      const t = a.currentTime;
      thump(a, 110, 26, 0.42, 0.34, t);
      const nb = a.createBuffer(1, Math.floor(a.sampleRate * 0.3), a.sampleRate);
      const nd = nb.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = (Math.random() * 2 - 1) * (1 - i / nd.length);
      const ns = a.createBufferSource(); ns.buffer = nb;
      const nf = a.createBiquadFilter(); nf.type = "lowpass"; nf.frequency.value = 220;
      const ng = a.createGain(); ng.gain.value = 0.3;
      ns.connect(nf).connect(ng).connect(a.destination); ns.start(t);
      const o = a.createOscillator(), g = a.createGain(), bp = a.createBiquadFilter();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(230, t);
      o.frequency.exponentialRampToValueAtTime(52, t + 0.62);
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(900, t);
      bp.frequency.exponentialRampToValueAtTime(180, t + 0.62);
      bp.Q.value = 2.5;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.2, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
      o.connect(distortion(a, 80)).connect(bp).connect(g).connect(a.destination);
      o.start(t); o.stop(t + 0.75);
    } catch {}
  }
  return {
    init: ensure,
    setDevilAmbience: (on) => {
      wantAmb = !!on;
      if (wantAmb && !muted) startAmb(); else stopAmb();
    },
    heartbeat,
    devilDeath,
    jump: () => tone(330, 0.12, "square", 0.08, 260),
    land: () => noise(0.06, 0.10, 500),
    death: () => { noise(0.25, 0.3, 700); tone(160, 0.3, "sawtooth", 0.14, -110); },
    pop: () => tone(700, 0.07, "square", 0.09, 300),
    rumble: () => noise(0.35, 0.22, 220),
    slam: () => { noise(0.18, 0.3, 350); tone(90, 0.18, "sine", 0.2, -40); },
    poof: () => tone(500, 0.16, "triangle", 0.1, -320),
    bounce: () => tone(300, 0.18, "sine", 0.12, 520),
    zap: () => { tone(1200, 0.12, "sawtooth", 0.07, -700); noise(0.07, 0.1, 1600); },
    beep: () => tone(900, 0.04, "square", 0.04),
    win: () => { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.16, "square", 0.09), i * 90)); },
    laugh: () => { [300, 260, 300, 260, 220].forEach((f, i) => setTimeout(() => tone(f, 0.09, "sawtooth", 0.06), i * 110)); },
    toggleMute: () => {
      muted = !muted;
      try { localStorage.setItem("fd_muted", muted ? "1" : "0"); } catch {}
      if (!muted && wantAmb) startAmb(); else if (muted) stopAmb();
      return muted;
    },
    setMuted: (v) => {
      muted = !!v;
      if (!muted && wantAmb) startAmb(); else if (muted) stopAmb();
      return muted;
    },
    isMuted: () => muted,
  };
})();

// ---------------------------------------------------------------- input
const keys = {};
let jumpBuffered = 0;
addEventListener("keydown", (e) => {
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "].includes(e.key)) e.preventDefault();
  if (!keys[e.code]) {
    if (["Space", "ArrowUp", "KeyW"].includes(e.code)) jumpBuffered = 0.12;
  }
  keys[e.code] = true;
  if (e.code === "KeyR" && Game.state === "play") Game.restartLevel();
  if (e.code === "Escape" && closeDrawer()) return;
  if (e.code === "Escape" || e.code === "KeyP") {
    if (Game.state === "play" || Game.state === "paused") {
      e.preventDefault();
      Game.setPaused(Game.state !== "paused");
    }
  }
  if (e.code === "KeyM") setMuteIcon(AudioFX.toggleMute());
  if (e.code === "KeyT") toggleTheme();
  if (e.code === "KeyF") toggleFullscreen();
  AudioFX.init();
});
addEventListener("keyup", (e) => (keys[e.code] = false));

// touch input (mobile)
const touch = { left: false, right: false, jump: false };
const IS_TOUCH = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;

const heldLeft = () => keys["ArrowLeft"] || keys["KeyA"] || touch.left;
const heldRight = () => keys["ArrowRight"] || keys["KeyD"] || touch.right;
const heldJump = () => keys["Space"] || keys["ArrowUp"] || keys["KeyW"] || touch.jump;

// ---------------------------------------------------------------- particles
const particles = [];
function spawnBlood(x, y) {
  for (let i = 0; i < 26; i++) {
    const a = rand(-Math.PI, 0), s = rand(120, 420);
    particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      r: rand(2.5, 6), life: rand(0.5, 1.1), t: 0,
      color: Math.random() < 0.8 ? theme.blood : theme.bloodDark, grav: true,
    });
  }
}
function spawnDust(x, y, n = 6, color = null) {
  for (let i = 0; i < n; i++) {
    particles.push({
      x: x + rand(-10, 10), y, vx: rand(-60, 60), vy: rand(-90, -20),
      r: rand(2, 4.5), life: rand(0.25, 0.5), t: 0, color: color || theme.dust, grav: false,
    });
  }
}
function spawnPoof(x, y) {
  for (let i = 0; i < 14; i++) {
    const a = rand(0, Math.PI * 2), s = rand(40, 160);
    particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      r: rand(3, 7), life: rand(0.3, 0.55), t: 0, color: theme.mark, grav: false,
    });
  }
}
// DEVIL mode death: dissolve into black smoke
function spawnDeathSmoke(x, y) {
  for (let i = 0; i < 24; i++) {
    const a = rand(-Math.PI, 0), s = rand(20, 120);
    particles.push({
      x: x + rand(-10, 10), y: y + rand(-14, 12), vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20,
      r: rand(3, 7), grow: rand(9, 20), life: rand(0.45, 1.0), t: 0,
      color: "#050505", grav: false, smoke: true,
    });
  }
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.t += dt;
    if (p.t > p.life) { particles.splice(i, 1); continue; }
    if (p.smoke) {
      p.r += p.grow * dt;
      p.vx *= Math.max(0, 1 - 1.5 * dt);
      p.vy = p.vy * Math.max(0, 1 - 0.8 * dt) - 26 * dt;
    } else if (p.grav) p.vy += 1300 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
}
function drawParticles() {
  for (const p of particles) {
    ctx.globalAlpha = (p.smoke ? 0.72 : 1) * (1 - p.t / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- DEVIL mode: ash particles + parallax backdrop
const ash = [];
function initAsh() {
  for (let i = 0; i < 58; i++) {
    ash.push({
      x: rand(0, W), y: rand(0, H), r: rand(0.7, 2.3),
      vx: rand(-9, 9), vy: rand(-17, -4), ph: rand(0, 6.28), sp: rand(0.4, 1.1),
    });
  }
}
function updateAsh(dt, t) {
  if (!ash.length) initAsh();
  for (const a of ash) {
    a.x += (a.vx + Math.sin(t * a.sp + a.ph) * 7) * dt;
    a.y += a.vy * dt;
    if (a.y < -6) { a.y = H + 6; a.x = rand(0, W); }
    if (a.x < -8) a.x = W + 8; else if (a.x > W + 8) a.x = -8;
  }
}
function drawAsh(t) {
  ctx.save();
  ctx.fillStyle = "#c9c9c9";
  for (const a of ash) {
    ctx.globalAlpha = 0.14 + 0.22 * (0.5 + 0.5 * Math.sin(t * a.sp * 1.7 + a.ph));
    ctx.beginPath();
    ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Generated once: dead twisted trees, hanging chains, inverted crosses, occult sigils
const DEVIL_DECOR = (() => {
  const rng = makeRng(6661);
  const trees = [];
  for (let i = 0; i < 7; i++) {
    const segs = [];
    const grow = (x, y, ang, len, w, depth) => {
      const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
      segs.push({ x1: x, y1: y, x2, y2, w });
      if (depth <= 0 || len < 12) return;
      const n = rng() < 0.35 ? 3 : 2;
      for (let k = 0; k < n; k++) {
        grow(x2, y2, ang + (rng() - 0.5) * 1.5 + (k - (n - 1) / 2) * 0.55,
          len * (0.6 + rng() * 0.22), w * 0.62, depth - 1);
      }
    };
    grow(0, 0, -Math.PI / 2 + (rng() - 0.5) * 0.35, 150 + rng() * 60, 11 + rng() * 5, 5);
    trees.push({ x: -140 + i * (1320 / 6) + (rng() - 0.5) * 60, y: 480 + (rng() - 0.5) * 16, segs });
  }
  const chains = [];
  for (let i = 0; i < 9; i++) {
    chains.push({
      x: 30 + i * 118 + (rng() - 0.5) * 40, len: 90 + rng() * 240,
      sway: 0.4 + rng() * 0.8, phase: rng() * 6.28, link: 12 + rng() * 4,
    });
  }
  const crosses = [];
  for (let i = 0; i < 5; i++) {
    crosses.push({ x: 100 + i * 190 + (rng() - 0.5) * 60, y: 20 + rng() * 80, s: 0.75 + rng() * 0.5, tilt: (rng() - 0.5) * 0.3 });
  }
  const sigils = [];
  for (let i = 0; i < 4; i++) {
    sigils.push({ x: 130 + i * 250 + (rng() - 0.5) * 40, y: 110 + rng() * 250, r: 34 + rng() * 26, phase: rng() * 6.28, kind: i % 2 });
  }
  return { trees, chains, crosses, sigils };
})();

function drawSigil(s, t) {
  const pulse = 0.26 + 0.24 * (0.5 + 0.5 * Math.sin(t * 0.9 + s.phase));
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.globalAlpha = pulse;
  ctx.shadowBlur = 16;
  ctx.shadowColor = s.kind === 0 ? "#8B0000" : "#EAEAEA";
  if (s.kind === 0) {
    ctx.strokeStyle = "#EAEAEA";
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(0, 0, s.r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, s.r * 0.82, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i <= 5; i++) {
      const a = -Math.PI / 2 + ((i * 2) % 5) * (Math.PI * 2 / 5);
      const x = Math.cos(a) * s.r * 0.82, y = Math.sin(a) * s.r * 0.82;
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.closePath(); ctx.stroke();
  } else {
    ctx.strokeStyle = "#8B0000";
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, 0, s.r * 0.9, 0, Math.PI * 2); ctx.stroke();
    // inverted cross
    ctx.beginPath();
    ctx.moveTo(0, -s.r * 1.1); ctx.lineTo(0, s.r * 1.1);
    ctx.moveTo(-s.r * 0.55, s.r * 0.45); ctx.lineTo(s.r * 0.55, s.r * 0.45);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(0, s.r * 0.45, s.r * 0.22, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

function drawDevilBackground(t) {
  ctx.fillStyle = "#262626";
  ctx.fillRect(0, 0, W, H);

  const px = Game.player ? Game.player.x : 480;
  const drift = (px - 480);

  // low fog wash
  const fog = ctx.createLinearGradient(0, 0, 0, H);
  fog.addColorStop(0, "rgba(18,18,18,0.85)");
  fog.addColorStop(0.42, "rgba(38,38,38,0)");
  fog.addColorStop(1, "rgba(5,5,5,0.8)");
  ctx.fillStyle = fog;
  ctx.fillRect(0, 0, W, H);

  // far layer: dead twisted trees
  ctx.save();
  ctx.translate(drift * -0.06, 0);
  ctx.strokeStyle = "#1a1a1a";
  ctx.lineCap = "round";
  for (const tr of DEVIL_DECOR.trees) {
    for (const sg of tr.segs) {
      ctx.lineWidth = sg.w;
      ctx.beginPath();
      ctx.moveTo(tr.x + sg.x1, tr.y + sg.y1);
      ctx.lineTo(tr.x + sg.x2, tr.y + sg.y2);
      ctx.stroke();
    }
  }
  ctx.restore();

  // mid layer: inverted crosses
  ctx.save();
  ctx.translate(drift * -0.13, 0);
  ctx.strokeStyle = "#0d0d0d";
  ctx.lineCap = "butt";
  for (const c of DEVIL_DECOR.crosses) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(Math.PI + c.tilt);
    ctx.lineWidth = 6 * c.s;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(0, 74 * c.s);
    ctx.moveTo(-20 * c.s, 52 * c.s); ctx.lineTo(20 * c.s, 52 * c.s);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // sigils: pale pentagrams + crimson inverted-cross seals
  ctx.save();
  ctx.translate(drift * -0.1, 0);
  for (const s of DEVIL_DECOR.sigils) drawSigil(s, t);
  ctx.restore();

  // near layer: hanging chains
  ctx.save();
  ctx.translate(drift * -0.2, 0);
  ctx.strokeStyle = "#080808";
  ctx.lineWidth = 1.8;
  for (const ch of DEVIL_DECOR.chains) {
    const sw = Math.sin(t * ch.sway + ch.phase) * 6;
    for (let y = 0; y < ch.len; y += ch.link) {
      const f = y / ch.len;
      ctx.beginPath();
      ctx.ellipse(ch.x + sw * f * f, y + ch.link * 0.5, ch.link * 0.28, ch.link * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------- blood stains (persist until respawn)
let stains = [];
function addStain(x, y) {
  for (let i = 0; i < 8; i++) stains.push({ x: x + rand(-26, 26), y: y + rand(-4, 4), r: rand(3, 9) });
}

// ================================================================ TRAPS
// Every trap implements: update(dt,g), solids() -> [rects], kills() -> [rects], draw()

class CollapseFloor {
  constructor(rect, trigger, opts = {}) {
    this.rect = { ...rect };
    this.trigger = trigger;
    this.shakeTime = opts.shakeTime ?? 0.18;
    this.delay = opts.delay ?? 0;
    this.reset();
  }
  reset() { this.state = "idle"; this.t = 0; this.dy = 0; this.vy = 0; }
  update(dt, g) {
    if (this.state === "idle" && aabb(g.player, this.trigger)) {
      this.state = "wait"; this.t = 0;
    } else if (this.state === "wait") {
      this.t += dt;
      if (this.t >= this.delay) { this.state = "shake"; this.t = 0; AudioFX.rumble(); g.shake(4, 0.18); }
    } else if (this.state === "shake") {
      this.t += dt;
      if (this.t >= this.shakeTime) { this.state = "fall"; AudioFX.pop(); }
    } else if (this.state === "fall") {
      this.vy += 2400 * dt;
      this.dy += this.vy * dt;
    }
  }
  solids() { return this.state === "fall" ? [] : [this.rect]; }
  kills() { return []; }
  draw() {
    if (this.dy > H) return;
    const r = this.rect;
    let ox = 0;
    if (this.state === "shake") ox = rand(-2.5, 2.5);
    ctx.fillStyle = theme.ink;
    if (this.state === "fall") {
      const n = Math.max(2, Math.floor(r.w / 46));
      const cw = r.w / n;
      for (let i = 0; i < n; i++) {
        const wob = Math.sin(i * 7.3) * this.dy * 0.18;
        ctx.fillRect(r.x + i * cw + 1, r.y + this.dy + wob, cw - 2, r.h);
      }
    } else {
      ctx.fillRect(r.x + ox, r.y, r.w, r.h);
    }
  }
}

class PopSpikes {
  constructor(x, y, w, trigger, opts = {}) {
    this.x = x; this.y = y; this.w = w;
    this.dir = opts.dir ?? "up";
    this.size = opts.size ?? 26;
    this.delay = opts.delay ?? 0;
    this.trigger = trigger; // null => periodic
    this.period = opts.period ?? 0;
    this.phase = opts.phase ?? 0;
    this.holdOut = opts.holdOut ?? 0.8;
    this.speed = opts.speed ?? 14;
    this.reset();
  }
  reset() { this.out = 0; this.state = this.trigger ? "idle" : "cycle"; this.t = -this.delay; this.ct = this.phase; }
  update(dt, g) {
    if (this.state === "idle") {
      if (aabb(g.player, this.trigger)) { this.state = "popping"; this.t = -this.delay; }
    } else if (this.state === "popping") {
      this.t += dt;
      if (this.t >= 0) {
        if (this.out === 0) AudioFX.pop();
        this.out = clamp(this.out + this.speed * dt, 0, 1);
      }
    } else if (this.state === "cycle") {
      this.ct += dt;
      const cyc = this.ct % this.period;
      if (cyc < this.holdOut) {
        if (this.out < 0.1) AudioFX.pop();
        this.out = clamp(this.out + this.speed * dt, 0, 1);
      } else {
        this.out = clamp(this.out - this.speed * 0.6 * dt, 0, 1);
      }
    }
  }
  solids() { return []; }
  kills() {
    if (this.out < 0.45) return [];
    const h = this.size * this.out - 6;
    if (this.dir === "up") return [R(this.x + 4, this.y - h, this.w - 8, h)];
    return [R(this.x + 4, this.y, this.w - 8, h)];
  }
  draw() {
    if (this.out <= 0.01) return;
    const h = this.size * this.out;
    const n = Math.max(2, Math.round(this.w / 18));
    const sw = this.w / n;
    ctx.fillStyle = theme.trap;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const bx = this.x + i * sw;
      if (this.dir === "up") {
        ctx.moveTo(bx, this.y);
        ctx.lineTo(bx + sw / 2, this.y - h);
        ctx.lineTo(bx + sw, this.y);
      } else {
        ctx.moveTo(bx, this.y);
        ctx.lineTo(bx + sw / 2, this.y + h);
        ctx.lineTo(bx + sw, this.y);
      }
    }
    ctx.fill();
  }
}

class FallBlock {
  constructor(rect, trigger, opts = {}) {
    this.home = { ...rect };
    this.trigger = trigger;
    this.shakeT = opts.shakeTime ?? 0.12;
    this.floorY = opts.floorY ?? 480;
    this.reset();
  }
  reset() { this.rect = { ...this.home }; this.state = "idle"; this.t = 0; this.vy = 0; }
  update(dt, g) {
    if (this.state === "idle" && aabb(g.player, this.trigger)) {
      this.state = "shake"; this.t = 0; AudioFX.rumble();
    } else if (this.state === "shake") {
      this.t += dt;
      if (this.t > this.shakeT) this.state = "fall";
    } else if (this.state === "fall") {
      this.vy += 3000 * dt;
      this.rect.y += this.vy * dt;
      if (this.rect.y + this.rect.h >= this.floorY) {
        this.rect.y = this.floorY - this.rect.h;
        this.state = "landed";
        AudioFX.slam();
        g.shake(7, 0.22);
        spawnDust(this.rect.x + this.rect.w / 2, this.floorY, 12);
      }
    }
  }
  solids() { return this.state === "fall" ? [] : [this.rect]; }
  kills() { return this.state === "fall" ? [R(this.rect.x + 3, this.rect.y + 4, this.rect.w - 6, this.rect.h - 4)] : []; }
  draw() {
    const r = this.rect;
    let ox = this.state === "shake" ? rand(-2, 2) : 0;
    ctx.fillStyle = theme.trap;
    ctx.fillRect(r.x + ox, r.y, r.w, r.h);
    ctx.strokeStyle = theme.crack;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(r.x + r.w * 0.3 + ox, r.y);
    ctx.lineTo(r.x + r.w * 0.45 + ox, r.y + r.h * 0.5);
    ctx.lineTo(r.x + r.w * 0.32 + ox, r.y + r.h);
    ctx.stroke();
  }
}

class Crusher {
  constructor(x, w, opts = {}) {
    this.x = x; this.w = w;
    this.topY = opts.topY ?? 0;
    this.headH = opts.headH ?? 46;
    this.floorY = opts.floorY ?? 480;
    this.period = opts.period ?? 0;
    this.phase = opts.phase ?? 0;
    this.trigger = opts.trigger ?? null;
    this.slamSpeed = opts.slamSpeed ?? 1500;
    this.upSpeed = opts.upSpeed ?? 240;
    this.holdT = opts.hold ?? 0.32;
    this.reset();
  }
  reset() {
    this.y = this.topY;
    this.state = this.trigger ? "armed" : "waiting";
    this.t = this.phase;
    this.slammed = false;
  }
  update(dt, g) {
    const maxY = this.floorY - this.headH;
    if (this.state === "armed") {
      if (aabb(g.player, this.trigger)) { this.state = "slam"; }
    } else if (this.state === "waiting") {
      this.t += dt;
      if (this.t >= this.period) { this.t = 0; this.state = "slam"; }
    } else if (this.state === "slam") {
      this.y += this.slamSpeed * dt;
      if (this.y >= maxY) {
        this.y = maxY;
        this.state = "hold"; this.t = 0;
        if (!this.slammed) { AudioFX.slam(); g.shake(6, 0.18); spawnDust(this.x + this.w / 2, this.floorY, 10); }
        this.slammed = true;
      }
    } else if (this.state === "hold") {
      this.t += dt;
      if (this.t >= this.holdT) this.state = "rise";
    } else if (this.state === "rise") {
      this.y -= this.upSpeed * dt;
      if (this.y <= this.topY) {
        this.y = this.topY;
        this.slammed = false;
        this.state = this.trigger ? "spent" : "waiting";
        this.t = 0;
      }
    }
  }
  headRect() { return R(this.x, this.y, this.w, this.headH); }
  solids() { return [this.headRect()]; }
  kills() {
    if (this.state === "slam") return [R(this.x + 2, this.y + this.headH - 14, this.w - 4, 16)];
    return [];
  }
  draw() {
    ctx.fillStyle = theme.metal;
    ctx.fillRect(this.x + this.w / 2 - 9, this.topY, 18, this.y - this.topY + 4);
    const h = this.headRect();
    ctx.fillStyle = theme.trap;
    ctx.fillRect(h.x, h.y, h.w, h.h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(h.x, h.y + h.h - 12, h.w, 12);
    ctx.clip();
    ctx.fillStyle = theme.accent;
    for (let i = -1; i < h.w / 16 + 1; i++) {
      ctx.beginPath();
      ctx.moveTo(h.x + i * 16, h.y + h.h);
      ctx.lineTo(h.x + i * 16 + 8, h.y + h.h - 12);
      ctx.lineTo(h.x + i * 16 + 16, h.y + h.h - 12);
      ctx.lineTo(h.x + i * 16 + 8, h.y + h.h);
      ctx.fill();
    }
    ctx.restore();
  }
}

class CrumblePlatform {
  constructor(rect, opts = {}) {
    this.home = { ...rect };
    this.delay = opts.delay ?? 0.35;
    this.reset();
  }
  reset() { this.rect = { ...this.home }; this.state = "idle"; this.t = 0; this.vy = 0; }
  update(dt, g) {
    if (this.state === "idle") {
      const p = g.player;
      const standing = p.grounded &&
        Math.abs(p.y + p.h - this.rect.y) < 3 &&
        p.x + p.w > this.rect.x && p.x < this.rect.x + this.rect.w;
      if (standing) { this.state = "shaking"; this.t = 0; AudioFX.rumble(); }
    } else if (this.state === "shaking") {
      this.t += dt;
      if (this.t >= this.delay) this.state = "fall";
    } else if (this.state === "fall") {
      this.vy += 2400 * dt;
      this.rect.y += this.vy * dt;
    }
  }
  solids() { return this.state === "fall" ? [] : [this.rect]; }
  kills() { return []; }
  draw() {
    if (this.rect.y > H + 40) return;
    const ox = this.state === "shaking" ? rand(-2, 2) : 0;
    ctx.fillStyle = theme.ink;
    ctx.fillRect(this.rect.x + ox, this.rect.y, this.rect.w, this.rect.h);
    ctx.fillStyle = theme.crack;
    for (let i = 1; i < 3; i++)
      ctx.fillRect(this.rect.x + (this.rect.w / 3) * i - 1 + ox, this.rect.y + 2, 2, this.rect.h - 4);
  }
}

class SlidingHole {
  constructor(x0, x1, opts = {}) {
    this.x0 = x0; this.x1 = x1;
    this.y = opts.y ?? 480;
    this.h = opts.h ?? 60;
    this.gapW = opts.gapW ?? 92;
    this.startGap = opts.startGap ?? x1 - 100;
    this.speed = opts.speed ?? 130;
    this.trigger = opts.trigger ?? null;
    this.homing = opts.homing ?? true;
    this.reset();
  }
  reset() { this.gx = this.startGap; this.active = !this.trigger; }
  update(dt, g) {
    if (!this.active && this.trigger && aabb(g.player, this.trigger)) { this.active = true; AudioFX.rumble(); }
    if (!this.active) return;
    const target = clamp(g.player.x + g.player.w / 2, this.x0 + this.gapW / 2 + 4, this.x1 - this.gapW / 2 - 4);
    const d = target - this.gx;
    const step = clamp(d, -this.speed * dt, this.speed * dt);
    this.gx += step;
  }
  solids() {
    const gl = this.gx - this.gapW / 2, gr = this.gx + this.gapW / 2;
    const out = [];
    if (gl > this.x0 + 2) out.push(R(this.x0, this.y, gl - this.x0, this.h));
    if (gr < this.x1 - 2) out.push(R(gr, this.y, this.x1 - gr, this.h));
    return out;
  }
  kills() { return []; }
  draw() {
    ctx.fillStyle = theme.ink;
    for (const s of this.solids()) ctx.fillRect(s.x, s.y, s.w, s.h);
    const gl = this.gx - this.gapW / 2, gr = this.gx + this.gapW / 2;
    ctx.fillStyle = theme.ink;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      ctx.moveTo(gl, this.y + i * 18);
      ctx.lineTo(gl + 7, this.y + i * 18 + 9);
      ctx.lineTo(gl, this.y + i * 18 + 18);
      ctx.moveTo(gr, this.y + i * 18);
      ctx.lineTo(gr - 7, this.y + i * 18 + 9);
      ctx.lineTo(gr, this.y + i * 18 + 18);
    }
    ctx.fill();
  }
}

class StaticSpikes {
  constructor(x, y, w, opts = {}) {
    this.x = x; this.y = y; this.w = w;
    this.size = opts.size ?? 26;
    this.dir = opts.dir ?? "up";
  }
  reset() {}
  update() {}
  solids() { return []; }
  kills() {
    if (this.dir === "up") return [R(this.x + 4, this.y - this.size + 8, this.w - 8, this.size - 8)];
    return [R(this.x + 4, this.y, this.w - 8, this.size - 8)];
  }
  draw() {
    const n = Math.max(2, Math.round(this.w / 18)), sw = this.w / n;
    ctx.fillStyle = theme.trap;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const bx = this.x + i * sw;
      if (this.dir === "up") {
        ctx.moveTo(bx, this.y); ctx.lineTo(bx + sw / 2, this.y - this.size); ctx.lineTo(bx + sw, this.y);
      } else {
        ctx.moveTo(bx, this.y); ctx.lineTo(bx + sw / 2, this.y + this.size); ctx.lineTo(bx + sw, this.y);
      }
    }
    ctx.fill();
  }
}

class InvertZone {
  constructor(rect) { this.rect = rect; }
  reset() {}
  update(dt, g) { if (aabb(g.player, this.rect)) g.invertControls = true; }
  solids() { return []; }
  kills() { return []; }
  draw() {
    ctx.save();
    ctx.globalAlpha = 0.07;
    ctx.fillStyle = theme.mark;
    ctx.fillRect(this.rect.x, this.rect.y, this.rect.w, this.rect.h);
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = theme.mark;
    ctx.font = `900 30px ${FONT}`;
    ctx.textAlign = "center";
    ctx.translate(this.rect.x + this.rect.w / 2, this.rect.y + 60);
    ctx.rotate(Math.PI);
    ctx.fillText("?", 0, 0);
    ctx.restore();
  }
}

// ---------------------------------------------------------------- NEW TRAPS

class MovingPlatform {
  // ferries the player. Moves between (x,y) and (toX,toY) with easing + pause at ends.
  constructor(rect, opts = {}) {
    this.w = rect.w; this.h = rect.h;
    this.ax = rect.x; this.ay = rect.y;
    this.bx = opts.toX ?? rect.x; this.by = opts.toY ?? rect.y;
    this.speed = opts.speed ?? 80;
    this.phase = opts.phase ?? 0;
    this.pause = opts.pause ?? 0;
    this.reset();
  }
  reset() {
    const dist = Math.hypot(this.bx - this.ax, this.by - this.ay) || 1;
    this.travel = dist / this.speed;
    this.cycle = this.travel * 2 + this.pause * 2;
    this.t = this.phase * this.cycle;
    const p = this._posAt(this.t);
    this.px = p.x; this.py = p.y; this.dx = 0; this.dy = 0;
  }
  _posAt(t) {
    let u = ((t % this.cycle) + this.cycle) % this.cycle;
    let f;
    if (u < this.travel) f = u / this.travel;
    else if (u < this.travel + this.pause) f = 1;
    else if (u < this.travel * 2 + this.pause) f = 1 - (u - this.travel - this.pause) / this.travel;
    else f = 0;
    const e = easeInOut(f);
    return { x: lerp(this.ax, this.bx, e), y: lerp(this.ay, this.by, e) };
  }
  update(dt, g) {
    const prevx = this.px, prevy = this.py;
    this.t += dt;
    const p = this._posAt(this.t);
    this.px = p.x; this.py = p.y;
    this.dx = this.px - prevx; this.dy = this.py - prevy;
    const pl = g.player;
    const onTop = pl.vy >= -1 &&
      pl.x + pl.w > prevx + 2 && pl.x < prevx + this.w - 2 &&
      Math.abs((pl.y + pl.h) - prevy) <= 8;
    if (onTop) { pl.x += this.dx; pl.y += this.dy; }
  }
  solids() { return [R(this.px, this.py, this.w, this.h)]; }
  kills() { return []; }
  draw() {
    ctx.fillStyle = theme.ink;
    roundRect(this.px, this.py, this.w, this.h, 4); ctx.fill();
    ctx.fillStyle = theme.paper;
    for (let i = 0; i < 3; i++)
      ctx.fillRect(this.px + this.w / 2 - 14 + i * 12, this.py + this.h / 2 - 1.5, 6, 3);
  }
}

class Conveyor {
  // a solid belt that pushes whoever stands on it.
  constructor(rect, opts = {}) {
    this.rect = { ...rect };
    this.dir = opts.dir ?? 1;
    this.force = opts.force ?? 150;
    this.reset();
  }
  reset() { this.t = 0; }
  update(dt, g) {
    this.t += dt * this.dir;
    const p = g.player, r = this.rect;
    const standing = p.grounded && Math.abs((p.y + p.h) - r.y) < 4 &&
      p.x + p.w > r.x && p.x < r.x + r.w;
    if (standing) p.x += this.dir * this.force * dt;
  }
  solids() { return [this.rect]; }
  kills() { return []; }
  draw() {
    const r = this.rect;
    ctx.fillStyle = theme.ink;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.save();
    ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
    ctx.fillStyle = theme.paper;
    const off = (this.t * 70) % 40;
    for (let x = r.x - 40 + off; x < r.x + r.w; x += 40) {
      ctx.beginPath();
      if (this.dir > 0) {
        ctx.moveTo(x, r.y + 10); ctx.lineTo(x + 12, r.y + r.h / 2); ctx.lineTo(x, r.y + r.h - 10);
      } else {
        ctx.moveTo(x + 12, r.y + 10); ctx.lineTo(x, r.y + r.h / 2); ctx.lineTo(x + 12, r.y + r.h - 10);
      }
      ctx.lineWidth = 3; ctx.strokeStyle = theme.paper; ctx.stroke();
    }
    ctx.restore();
  }
}

class Spring {
  // non-solid bounce pad. preserves horizontal momentum for running spring-jumps.
  constructor(x, y, opts = {}) {
    this.x = x; this.y = y; this.w = opts.w ?? 50; this.h = opts.h ?? 14;
    this.power = opts.power ?? -980;
    this.reset();
  }
  reset() { this.c = 0; }
  update(dt, g) {
    this.c = Math.max(0, this.c - dt * 5);
    const p = g.player;
    const overX = p.x + p.w > this.x + 3 && p.x < this.x + this.w - 3;
    const bottom = p.y + p.h;
    if (overX && p.vy >= 0 && bottom >= this.y - 6 && bottom <= this.y + 40) {
      p.y = this.y - p.h;
      p.vy = this.power;
      p.grounded = false;
      this.c = 1;
      AudioFX.bounce();
      spawnDust(this.x + this.w / 2, this.y, 6);
    }
  }
  solids() { return []; }
  kills() { return []; }
  draw() {
    const comp = this.c * 6;
    const top = this.y + comp;
    ctx.strokeStyle = theme.mark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    const coils = 3;
    for (let i = 0; i <= coils; i++) {
      const yy = lerp(this.y + this.h + 6, top + 4, i / coils);
      const xx = this.x + (i % 2 === 0 ? 6 : this.w - 6);
      if (i === 0) ctx.moveTo(this.x + 6, yy); else ctx.lineTo(xx, yy);
    }
    ctx.stroke();
    ctx.fillStyle = theme.mark;
    roundRect(this.x, top, this.w, 7, 3); ctx.fill();
  }
}

class Saw {
  // spinning blade gliding along a polyline (ping-pong).
  constructor(path, opts = {}) {
    this.path = path.map((p) => ({ ...p }));
    this.r = opts.r ?? 22;
    this.speed = opts.speed ?? 130;
    this.reset();
  }
  reset() {
    this.seg = 0; this.dir = 1; this.f = 0; this.spin = 0;
    this.x = this.path[0].x; this.y = this.path[0].y;
  }
  update(dt) {
    this.spin += dt * 9;
    if (this.path.length < 2) return;
    const a = this.path[this.seg];
    const b = this.path[this.seg + this.dir];
    if (!b) { this.dir *= -1; return; }
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    this.f += (this.speed * dt) / len;
    while (this.f >= 1) {
      this.f -= 1;
      this.seg += this.dir;
      if (this.seg + this.dir < 0 || this.seg + this.dir >= this.path.length) {
        this.dir *= -1;
      }
    }
    const a2 = this.path[this.seg], b2 = this.path[this.seg + this.dir] || a2;
    this.x = lerp(a2.x, b2.x, this.f);
    this.y = lerp(a2.y, b2.y, this.f);
  }
  solids() { return []; }
  kills() { return [R(this.x - this.r * 0.66, this.y - this.r * 0.66, this.r * 1.32, this.r * 1.32)]; }
  draw() {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.spin);
    ctx.fillStyle = theme.trap;
    const teeth = 10;
    ctx.beginPath();
    for (let i = 0; i < teeth; i++) {
      const a0 = (i / teeth) * Math.PI * 2;
      const a1 = ((i + 0.5) / teeth) * Math.PI * 2;
      ctx.lineTo(Math.cos(a0) * this.r, Math.sin(a0) * this.r);
      ctx.lineTo(Math.cos(a1) * this.r * 0.74, Math.sin(a1) * this.r * 0.74);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = theme.paper;
    ctx.beginPath(); ctx.arc(0, 0, this.r * 0.26, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

class Laser {
  // telegraphed beam. off -> warn -> fire, cyclic.
  constructor(opts = {}) {
    this.x = opts.x; this.y = opts.y; this.len = opts.len ?? 400;
    this.vertical = opts.vertical ?? false;
    this.thick = opts.thick ?? 10;
    this.period = opts.period ?? 2.2;
    this.warn = opts.warn ?? 0.55;
    this.fire = opts.fire ?? 0.5;
    this.phase = opts.phase ?? 0;
    this.reset();
  }
  reset() { this.t = this.phase * this.period; this.fired = false; }
  update(dt) {
    this.t += dt;
    const st = this._state();
    if (st === "fire" && !this.fired) { AudioFX.zap(); this.fired = true; }
    if (st !== "fire") this.fired = false;
    if (st === "warn" && Math.random() < 0.06) AudioFX.beep();
  }
  _state() {
    const u = this.t % this.period;
    if (u < this.period - this.warn - this.fire) return "off";
    if (u < this.period - this.fire) return "warn";
    return "fire";
  }
  _beam() {
    return this.vertical
      ? R(this.x - this.thick / 2, this.y, this.thick, this.len)
      : R(this.x, this.y - this.thick / 2, this.len, this.thick);
  }
  solids() { return []; }
  kills() { return this._state() === "fire" ? [this._beam()] : []; }
  draw() {
    const st = this._state();
    // emitter nubs
    ctx.fillStyle = theme.metal;
    if (this.vertical) {
      ctx.fillRect(this.x - 8, this.y - 8, 16, 8);
      ctx.fillRect(this.x - 8, this.y + this.len, 16, 8);
    } else {
      ctx.fillRect(this.x - 8, this.y - 8, 8, 16);
      ctx.fillRect(this.x + this.len, this.y - 8, 8, 16);
    }
    if (st === "off") return;
    const b = this._beam();
    if (st === "warn") {
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = theme.danger;
      ctx.setLineDash([8, 8]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (this.vertical) { ctx.moveTo(this.x, this.y); ctx.lineTo(this.x, this.y + this.len); }
      else { ctx.moveTo(this.x, this.y); ctx.lineTo(this.x + this.len, this.y); }
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = theme.danger;
      ctx.fillRect(b.x - 4, b.y - 4, b.w + 8, b.h + 8);
      ctx.globalAlpha = 1;
      ctx.fillStyle = theme.danger;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = theme.paper;
      ctx.globalAlpha = 0.5;
      if (this.vertical) ctx.fillRect(b.x + b.w / 2 - 1, b.y, 2, b.h);
      else ctx.fillRect(b.x, b.y + b.h / 2 - 1, b.w, 2);
      ctx.restore();
    }
  }
}

class Teleporter {
  // step in A -> appear at B (and back if twoWay).
  constructor(ax, ay, bx, by, opts = {}) {
    const w = opts.w ?? 30, h = opts.h ?? 48;
    this.a = R(ax, ay, w, h);
    this.b = R(bx, by, w, h);
    this.twoWay = opts.twoWay ?? true;
    this.reset();
  }
  reset() { this.cool = 0; this.t = 0; }
  update(dt, g) {
    this.t += dt;
    this.cool = Math.max(0, this.cool - dt);
    if (this.cool > 0) return;
    const p = g.player;
    const warp = (from, to) => {
      spawnPoof(from.x + from.w / 2, from.y + from.h / 2);
      p.x = to.x + to.w / 2 - p.w / 2;
      p.y = to.y + to.h - p.h;
      p.vx = 0;
      this.cool = 0.45;
      AudioFX.poof();
      spawnPoof(to.x + to.w / 2, to.y + to.h / 2);
    };
    if (aabb(p, this.a)) warp(this.a, this.b);
    else if (this.twoWay && aabb(p, this.b)) warp(this.b, this.a);
  }
  solids() { return []; }
  kills() { return []; }
  _portal(r) {
    ctx.save();
    ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
    ctx.strokeStyle = theme.mark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, r.w / 2, r.h / 2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = theme.mark;
    ctx.beginPath();
    ctx.ellipse(0, 0, r.w / 2 - 2, r.h / 2 - 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.7;
    ctx.strokeStyle = theme.mark;
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const a = this.t * 2 + i * 2.1;
      ctx.beginPath();
      ctx.ellipse(0, 0, (r.w / 2 - 4) * (0.4 + 0.2 * i), (r.h / 2 - 4) * (0.4 + 0.2 * i), a, 0, Math.PI * 1.4);
      ctx.stroke();
    }
    ctx.restore();
  }
  draw() { this._portal(this.a); this._portal(this.b); }
}

class Button {
  // floor switch. sets g.flags[key]. momentary or latching.
  constructor(x, y, key, opts = {}) {
    this.x = x; this.y = y; this.w = opts.w ?? 44; this.h = 10;
    this.key = key;
    this.momentary = opts.momentary ?? false;
    this.reset();
  }
  reset() { this.pressed = false; this.dip = 0; }
  update(dt, g) {
    const hit = R(this.x, this.y - 8, this.w, this.h + 12);
    const on = aabb(g.player, hit);
    if (this.momentary) { this.pressed = on; }
    else if (on) { if (!this.pressed) AudioFX.beep(); this.pressed = true; }
    g.flags[this.key] = this.pressed;
    this.dip = clamp(this.dip + (this.pressed ? 1 : -1) * dt * 8, 0, 1);
  }
  solids() { return []; }
  kills() { return []; }
  draw() {
    ctx.fillStyle = theme.metal;
    ctx.fillRect(this.x + 4, this.y + 4, this.w - 8, this.h);
    ctx.fillStyle = this.pressed ? theme.mark : theme.ink;
    roundRect(this.x, this.y + this.dip * 5, this.w, 7, 3); ctx.fill();
  }
}

class Gate {
  // solid when closed; slides into the ceiling when its flag opens it.
  constructor(rect, key, opts = {}) {
    this.rect = { ...rect };
    this.key = key;
    this.invert = opts.invert ?? false;
    this.reset();
  }
  reset() { this.open = 0; }
  update(dt, g) {
    let want = !!g.flags[this.key];
    if (this.invert) want = !want;
    this.open = clamp(this.open + (want ? 1 : -1) * dt * 4, 0, 1);
  }
  _cur() {
    const r = this.rect;
    const shift = this.open * (r.h + 4);
    return R(r.x, r.y - shift, r.w, r.h);
  }
  solids() { return this.open > 0.92 ? [] : [this._cur()]; }
  kills() { return []; }
  draw() {
    const c = this._cur();
    ctx.fillStyle = theme.ink;
    ctx.fillRect(c.x, c.y, c.w, c.h);
    ctx.fillStyle = theme.mark;
    for (let i = 0; i < 3; i++) ctx.fillRect(c.x + c.w / 2 - 2, c.y + 10 + i * (c.h / 3), 4, c.h / 6);
  }
}

class BlinkPlatform {
  // solid platform that phases in and out on a timer.
  constructor(rect, opts = {}) {
    this.rect = { ...rect };
    this.period = opts.period ?? 1.8;
    this.onFrac = opts.onFrac ?? 0.5;
    this.phase = opts.phase ?? 0;
    this.reset();
  }
  reset() { this.t = this.phase * this.period; }
  update(dt) { this.t += dt; }
  _on() { return (this.t % this.period) < this.period * this.onFrac; }
  solids() { return this._on() ? [this.rect] : []; }
  kills() { return []; }
  draw() {
    const on = this._on();
    const r = this.rect;
    if (on) {
      ctx.fillStyle = theme.ink;
      roundRect(r.x, r.y, r.w, r.h, 4); ctx.fill();
    } else {
      ctx.save();
      ctx.globalAlpha = 0.18;
      ctx.strokeStyle = theme.ink;
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 2;
      roundRect(r.x, r.y, r.w, r.h, 4); ctx.stroke();
      ctx.restore();
    }
  }
}

class Pendulum {
  // swinging spiked bob mounted at (px,py).
  constructor(px, py, opts = {}) {
    this.px = px; this.py = py;
    this.len = opts.len ?? 380;
    this.amp = opts.amp ?? 0.85;
    this.speed = opts.speed ?? 1.6;
    this.r = opts.r ?? 18;
    this.phase = opts.phase ?? 0;
    this.reset();
  }
  reset() { this.t = this.phase; }
  update(dt) { this.t += dt; }
  _ang() { return Math.sin(this.t * this.speed) * this.amp; }
  _bob() { const a = this._ang(); return { x: this.px + Math.sin(a) * this.len, y: this.py + Math.cos(a) * this.len }; }
  solids() { return []; }
  kills() { const b = this._bob(); return [R(b.x - this.r * 0.66, b.y - this.r * 0.66, this.r * 1.32, this.r * 1.32)]; }
  draw() {
    const b = this._bob();
    ctx.strokeStyle = theme.metal;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(this.px, this.py); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.fillStyle = theme.ink;
    ctx.beginPath(); ctx.arc(this.px, this.py, 5, 0, Math.PI * 2); ctx.fill();
    // spiked bob
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.fillStyle = theme.trap;
    const teeth = 8;
    ctx.beginPath();
    for (let i = 0; i < teeth; i++) {
      const a0 = (i / teeth) * Math.PI * 2;
      const a1 = ((i + 0.5) / teeth) * Math.PI * 2;
      ctx.lineTo(Math.cos(a0) * this.r, Math.sin(a0) * this.r);
      ctx.lineTo(Math.cos(a1) * this.r * 0.7, Math.sin(a1) * this.r * 0.7);
    }
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

class Turret {
  // fires projectiles horizontally on a timer.
  constructor(x, y, opts = {}) {
    this.x = x; this.y = y;
    this.dir = opts.dir ?? -1;
    this.period = opts.period ?? 1.6;
    this.speed = opts.speed ?? 260;
    this.phase = opts.phase ?? 0;
    this.r = opts.r ?? 7;
    this.reset();
  }
  reset() { this.t = this.phase * this.period; this.shots = []; }
  update(dt) {
    this.t += dt;
    if (this.t >= this.period) { this.t -= this.period; this.shots.push({ x: this.x, y: this.y }); AudioFX.pop(); }
    for (const s of this.shots) s.x += this.dir * this.speed * dt;
    this.shots = this.shots.filter((s) => s.x > -30 && s.x < W + 30);
  }
  solids() { return []; }
  kills() { return this.shots.map((s) => R(s.x - this.r, s.y - this.r, this.r * 2, this.r * 2)); }
  draw() {
    ctx.fillStyle = theme.metal;
    ctx.fillRect(this.x - (this.dir < 0 ? 4 : 14), this.y - 11, 18, 22);
    ctx.fillRect(this.x + (this.dir < 0 ? -14 : 6), this.y - 4, 10, 8);
    ctx.fillStyle = theme.danger;
    for (const s of this.shots) {
      ctx.beginPath(); ctx.arc(s.x, s.y, this.r, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// ---------------------------------------------------------------- door
function drawDoorShape(x, y, w, h, color = null) {
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + 14);
  ctx.quadraticCurveTo(x, y, x + w / 2, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + 14);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
  if (!color && isDevilTheme()) {
    // dark arch with a crimson glowing rim and pale sigil mark
    ctx.fillStyle = "#050505";
    ctx.fill();
    ctx.save();
    ctx.strokeStyle = "#8B0000";
    ctx.lineWidth = 2;
    ctx.shadowColor = "#8B0000";
    ctx.shadowBlur = 12;
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = "#EAEAEA";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y + 16); ctx.lineTo(x + w / 2, y + h - 16);
    ctx.moveTo(x + w / 2 - 7, y + h - 26); ctx.lineTo(x + w / 2 + 7, y + h - 26);
    ctx.stroke();
    ctx.restore();
    return;
  }
  ctx.fillStyle = color || theme.door;
  ctx.fill();
  ctx.fillStyle = theme.paper;
  ctx.beginPath();
  ctx.arc(x + w - 9, y + h / 2 + 4, 3.4, 0, Math.PI * 2);
  ctx.fill();
}

class FakeDoor {
  constructor(x, y, opts = {}) {
    this.x = x; this.y = y; this.w = 38; this.h = 64;
    this.label = opts.label ?? null;
    this.reset();
  }
  reset() { this.sprung = false; this.out = 0; }
  update(dt, g) {
    if (!this.sprung && aabb(g.player, R(this.x - 2, this.y, this.w + 4, this.h))) {
      this.sprung = true;
      AudioFX.laugh();
    }
    if (this.sprung) this.out = clamp(this.out + 16 * dt, 0, 1);
  }
  solids() { return []; }
  kills() { return this.out > 0.4 ? [R(this.x - 6, this.y, this.w + 12, this.h)] : []; }
  draw() {
    drawDoorShape(this.x, this.y, this.w, this.h);
    if (this.label) {
      ctx.fillStyle = isDevilTheme() ? "#9a9a9a" : theme.ink;
      ctx.globalAlpha = 0.6;
      ctx.font = `italic 15px ${FONT}`;
      ctx.textAlign = "center";
      ctx.fillText(this.label, this.x + this.w / 2, this.y - 12);
      ctx.globalAlpha = 1;
    }
    if (this.out > 0.01) {
      const n = 4;
      ctx.fillStyle = theme.ink;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const by = this.y + this.h - i * (this.h / n);
        const len = 30 * this.out;
        ctx.moveTo(this.x + 4, by);
        ctx.lineTo(this.x - len, by - this.h / n / 2);
        ctx.lineTo(this.x + 4, by - this.h / n);
        ctx.moveTo(this.x + this.w - 4, by);
        ctx.lineTo(this.x + this.w + len, by - this.h / n / 2);
        ctx.lineTo(this.x + this.w - 4, by - this.h / n);
      }
      ctx.fill();
    }
  }
}

class Door {
  constructor(positions, opts = {}) {
    this.positions = positions.map((p) => ({ ...p }));
    this.fleeDist = opts.fleeDist ?? 110;
    this.w = 38; this.h = 64;
    this.reset();
  }
  reset() { this.i = 0; this.poofT = 0; }
  get pos() { return this.positions[this.i]; }
  update(dt, g) {
    this.poofT = Math.max(0, this.poofT - dt);
    if (this.i < this.positions.length - 1) {
      const p = g.player;
      const dx = (p.x + p.w / 2) - (this.pos.x + this.w / 2);
      const dy = (p.y + p.h / 2) - (this.pos.y + this.h / 2);
      if (Math.hypot(dx, dy) < this.fleeDist) {
        spawnPoof(this.pos.x + this.w / 2, this.pos.y + this.h / 2);
        this.i++;
        this.poofT = 0.25;
        spawnPoof(this.pos.x + this.w / 2, this.pos.y + this.h / 2);
        AudioFX.poof();
        if (this.i === this.positions.length - 1) AudioFX.laugh();
      }
    }
  }
  playerWins(p) {
    const r = R(this.pos.x + 6, this.pos.y + 6, this.w - 12, this.h - 6);
    return this.i === this.positions.length - 1 && aabb(p, r);
  }
  draw() {
    const s = this.poofT > 0 ? 1 + this.poofT * 1.2 : 1;
    ctx.save();
    ctx.translate(this.pos.x + this.w / 2, this.pos.y + this.h);
    ctx.scale(s, s);
    ctx.translate(-(this.w / 2), -this.h);
    drawDoorShape(0, 0, this.w, this.h);
    ctx.restore();
  }
}

// ---------------------------------------------------------------- occult traps (DEVIL mode only)
// They stay dormant in dark/light themes, so those themes play exactly as before.

class ShadowHands {
  // Black silhouette hands burst out of the floor when the player steps close.
  constructor(x, y, w, opts = {}) {
    this.x = x; this.y = y; this.w = w;
    this.dist = opts.dist ?? 46;
    this.reach = opts.reach ?? 70;
    this.hold = opts.hold ?? 0.42;
    this.n = opts.count ?? Math.max(2, Math.round(w / 24));
    const rng = makeRng((opts.seed ?? 99) + Math.round(x * 7));
    this.fingers = [];
    for (let i = 0; i < this.n; i++) {
      this.fingers.push({
        fx: (i + 0.5) / this.n, tilt: (rng() - 0.5) * 0.5,
        h: 0.72 + rng() * 0.28, spread: 0.7 + rng() * 0.5, seed: rng() * 6.28,
      });
    }
    this.reset();
  }
  reset() { this.state = "idle"; this.out = 0; this.t = 0; }
  update(dt, g) {
    if (!isDevilTheme()) { if (this.state !== "idle") this.reset(); return; }
    if (this.state === "idle") {
      const p = g.player;
      const cx = p.x + p.w / 2;
      const inX = cx > this.x - this.dist && cx < this.x + this.w + this.dist;
      const nearY = p.y + p.h > this.y - 140 && p.y < this.y + 40;
      if (inX && nearY) { this.state = "burst"; this.t = 0; AudioFX.rumble(); }
    } else if (this.state === "burst") {
      this.t += dt;
      this.out = clamp(this.t / 0.07, 0, 1);
      if (this.out >= 1) { this.state = "hold"; this.t = 0; }
    } else if (this.state === "hold") {
      this.t += dt;
      if (this.t >= this.hold) { this.state = "retract"; this.t = 0; }
    } else {
      this.t += dt;
      this.out = clamp(1 - this.t / 0.34, 0, 1);
      if (this.out <= 0) this.reset();
    }
  }
  solids() { return []; }
  kills() {
    if (!isDevilTheme() || this.state !== "hold") return [];
    const h = this.reach * this.out;
    return [R(this.x + 6, this.y - h, this.w - 12, h)];
  }
  draw() {
    if (!isDevilTheme() || this.out <= 0.01) return;
    const reach = this.reach * this.out;
    ctx.save();
    for (const f of this.fingers) {
      const baseX = this.x + this.w * f.fx;
      const hgt = reach * f.h;
      const handTop = this.y - hgt;
      const wob = Math.sin(this.t * 22 + f.seed) * 3 * this.out;
      // forearm
      ctx.fillStyle = "#050505";
      ctx.strokeStyle = "rgba(234,234,234,0.3)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(baseX - 7, this.y + 2);
      ctx.quadraticCurveTo(baseX - 4 + wob, this.y - hgt * 0.5, baseX - 6 + f.tilt * 12, handTop);
      ctx.lineTo(baseX + 6 + f.tilt * 12, handTop);
      ctx.quadraticCurveTo(baseX + 4 + wob, this.y - hgt * 0.5, baseX + 7, this.y + 2);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      // palm
      const px = baseX + f.tilt * 12, py = handTop + 4;
      ctx.beginPath();
      ctx.ellipse(px, py, 9, 10, f.tilt * 0.4, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      // clawing fingers: thick black, then a pale rim so they read on dark floors
      ctx.beginPath();
      for (let k = -2; k <= 2; k++) {
        const fa = -Math.PI / 2 + k * 0.32 * f.spread + f.tilt * 0.5;
        const fl = (k === 0 ? 20 : 15) * (0.55 + 0.45 * this.out);
        const fx1 = px + Math.cos(fa) * 6, fy1 = py + Math.sin(fa) * 6;
        const kx = px + Math.cos(fa + 0.25 * k) * fl * 0.6 + wob * 0.6;
        const ky = py + Math.sin(fa + 0.25 * k) * fl * 0.6;
        const tx = px + Math.cos(fa - 0.3 * k) * fl, ty = py + Math.sin(fa - 0.3 * k) * fl;
        ctx.moveTo(fx1, fy1);
        ctx.quadraticCurveTo(kx, ky, tx, ty);
      }
      ctx.lineCap = "round";
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = "#050505";
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(234,234,234,0.32)";
      ctx.stroke();
      ctx.lineCap = "butt";
    }
    ctx.restore();
  }
}

class WatchingEye {
  // Giant glowing eye in the background. Stand still > 1.5s: it turns crimson and drops the floor.
  constructor(x, y, opts = {}) {
    this.x = x; this.y = y;
    this.r = opts.r ?? 64;
    this.maxStill = opts.maxStill ?? 1.5;
    this.reset();
  }
  reset() {
    this.stillT = 0; this.lx = 0; this.ly = 0;
    this.collapseT = -1; this.holeRect = null;
  }
  update(dt, g) {
    if (!isDevilTheme()) { if (this.holeRect || this.collapseT >= 0) this.reset(); return; }
    const p = g.player;
    const tx = p.x + p.w / 2 - this.x, ty = p.y + p.h / 2 - this.y;
    const len = Math.hypot(tx, ty) || 1;
    const reach = this.r * 0.34;
    this.lx = lerp(this.lx, (tx / len) * reach, Math.min(1, dt * 6));
    this.ly = lerp(this.ly, (ty / len) * reach, Math.min(1, dt * 6));
    if (this.collapseT < 0) {
      const still = g.state === "play" && p.grounded && Math.abs(p.vx) < 4 && Math.abs(p.vy) < 4;
      if (still) this.stillT += dt; else this.stillT = 0;
      if (this.stillT > this.maxStill) {
        this.stillT = 0; this.collapseT = 0;
        AudioFX.rumble(); g.shake(6, 0.3);
      }
    } else {
      this.collapseT += dt;
      if (this.collapseT >= 0.16 && !this.holeRect) {
        this.openHole(g);
        AudioFX.slam();
      }
    }
  }
  openHole(g) {
    const p = g.player;
    const base = [...g.level.solids];
    for (const t of g.level.traps) if (t !== this) base.push(...t.solids());
    const feet = R(p.x, p.y + p.h - 4, p.w, 12);
    let sup = null;
    for (const s of base) if (aabb(feet, s)) { if (!sup || s.y < sup.y) sup = s; }
    if (!sup) { this.holeRect = R(p.x - 6, p.y + p.h, p.w + 12, 40); return; }
    const hx = clamp(p.x - 26, sup.x, sup.x + sup.w);
    const hw = Math.min(p.w + 52, sup.x + sup.w - hx);
    this.holeRect = R(hx, sup.y, hw, sup.h);
  }
  holes() { return this.holeRect ? [this.holeRect] : []; }
  solids() { return []; }
  kills() { return []; }
  draw() {
    if (!isDevilTheme()) return;
    const cx = this.x, cy = this.y, r = this.r;
    const crim = this.collapseT >= 0;
    const col = crim ? "#c11212" : "#EAEAEA";
    // open hole: cracked, torn floor edge
    if (this.holeRect) {
      const h = this.holeRect;
      ctx.save();
      ctx.strokeStyle = "#8B0000";
      ctx.shadowColor = "#8B0000";
      ctx.shadowBlur = 12;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(h.x, h.y); ctx.lineTo(h.x, h.y + 18);
      ctx.moveTo(h.x + h.w, h.y); ctx.lineTo(h.x + h.w, h.y + 18);
      const n = 5;
      for (let i = 0; i <= n; i++) {
        const jx = h.x + (h.w * i) / n;
        const jy = h.y + ((i * 37) % 23) - 6;
        i ? ctx.lineTo(jx, jy) : ctx.moveTo(jx, jy);
      }
      ctx.stroke();
      ctx.restore();
    }
    // outer glow + dark socket
    ctx.save();
    ctx.shadowColor = crim ? "rgba(193,18,18,0.95)" : "rgba(234,234,234,0.6)";
    ctx.shadowBlur = 38;
    ctx.fillStyle = "#050505";
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 1.14, r * 0.64, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // glowing sclera
    ctx.save();
    ctx.shadowColor = col;
    ctx.shadowBlur = 26;
    ctx.fillStyle = crim ? "#8B0000" : "#EAEAEA";
    ctx.globalAlpha = crim ? 0.92 : 0.82;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r, r * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // iris + pupil that track the player
    const ix = cx + this.lx * (crim ? 1 : 0.8), iy = cy + this.ly * 0.7;
    ctx.save();
    ctx.strokeStyle = crim ? "#EAEAEA" : "#8B0000";
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.arc(ix, iy, r * 0.34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#050505";
    ctx.beginPath();
    ctx.arc(ix, iy, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
    if (crim) {
      // crimson veins while it stares you down
      ctx.strokeStyle = "#8B0000";
      ctx.lineWidth = 1.2;
      ctx.globalAlpha = 0.9;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r * 0.35, cy + Math.sin(a) * r * 0.18);
        ctx.lineTo(cx + Math.cos(a) * r * 0.95, cy + Math.sin(a) * r * 0.46);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

class FalseRitualDoor {
  // Touch the fake exit: crimson pentagram, reversed left/right, screen glitch, then the real exit opens.
  constructor(fakePos, realPos, opts = {}) {
    this.fakePos = { ...fakePos };
    this.realPos = { ...realPos };
    this.w = 38; this.h = 64;
    this.ritualTime = opts.ritualTime ?? 1.15;
    this.reset();
  }
  reset() {
    this.phase = "fake";
    this.t = 0;
    this.realT = 0;
    this.poofT = 0;
    this.pos = { ...this.fakePos };
  }
  update(dt, g) {
    this.poofT = Math.max(0, this.poofT - dt);
    if (!isDevilTheme()) { if (this.phase !== "fake") this.reset(); return; }
    if (this.phase === "fake") {
      const p = g.player;
      const r = R(this.fakePos.x + 6, this.fakePos.y + 6, this.w - 12, this.h - 4);
      if (g.state === "play" && aabb(p, r)) {
        this.phase = "ritual"; this.t = 0;
        g.glitch = 0.55;
        g.shake(8, 0.5);
        AudioFX.laugh();
        AudioFX.rumble();
        spawnPoof(this.fakePos.x + this.w / 2, this.fakePos.y + this.h / 2);
      }
    } else if (this.phase === "ritual") {
      this.t += dt;
      g.invertControls = true;                 // left/right are reversed during the ritual
      g.glitch = Math.max(g.glitch, 0.2);
      if (this.t >= this.ritualTime) {
        this.phase = "real"; this.t = 0; this.realT = 0;
        this.pos = { ...this.realPos };
        this.poofT = 0.3;
        g.glitch = Math.max(g.glitch, 0.4);
        spawnPoof(this.realPos.x + this.w / 2, this.realPos.y + this.h / 2);
        AudioFX.poof();
        AudioFX.laugh();
      }
    } else {
      this.realT += dt;
    }
  }
  playerWins(p) {
    if (isDevilTheme() && this.phase !== "real") return false;
    const r = R(this.pos.x + 6, this.pos.y + 6, this.w - 12, this.h - 6);
    return aabb(p, r);
  }
  draw() {
    if (isDevilTheme() && this.phase === "ritual") return;
    const s = this.poofT > 0 ? 1 + this.poofT * 1.2 : 1;
    ctx.save();
    ctx.translate(this.pos.x + this.w / 2, this.pos.y + this.h);
    ctx.scale(s, s);
    ctx.translate(-(this.w / 2), -this.h);
    drawDoorShape(0, 0, this.w, this.h);
    ctx.restore();
  }
  // drawn by Game above the floor so the pentagram burns on top of it
  drawOverlay() {
    if (!isDevilTheme()) return;
    if (this.phase === "ritual") {
      const cx = this.fakePos.x + this.w / 2, fy = this.fakePos.y + this.h;
      const grow = clamp(this.t / 0.45, 0, 1);
      const glow = 0.55 + 0.45 * Math.sin(this.t * 26);
      this.drawPentagram(cx, fy, 46 * grow, glow);
      // flickering inverted cross where the fake door stood
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.45 * Math.abs(Math.sin(this.t * 21));
      ctx.strokeStyle = "#EAEAEA";
      ctx.shadowColor = "#8B0000"; ctx.shadowBlur = 16;
      ctx.lineWidth = 2.4;
      const mx = cx, my = this.fakePos.y + 18;
      ctx.beginPath();
      ctx.moveTo(mx, my - 16); ctx.lineTo(mx, my + 20);
      ctx.moveTo(mx - 11, my + 4); ctx.lineTo(mx + 11, my + 4);
      ctx.stroke();
      ctx.restore();
    } else if (this.phase === "real" && this.realT < 1.2) {
      const cx = this.realPos.x + this.w / 2, fy = this.realPos.y + this.h;
      this.drawPentagram(cx, fy, 46, clamp(1 - this.realT / 1.2, 0, 1) * 0.8);
    }
  }
  drawPentagram(cx, y, r, alpha) {
    if (r <= 0.5 || alpha <= 0.01) return;
    ctx.save();
    ctx.translate(cx, y - 4);
    ctx.scale(1, 0.34);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = "#8B0000";
    ctx.shadowColor = "#8B0000";
    ctx.shadowBlur = 18;
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i <= 5; i++) {
      const a = -Math.PI / 2 + ((i * 2) % 5) * (Math.PI * 2 / 5);
      const x = Math.cos(a) * r, yy = Math.sin(a) * r;
      if (i) ctx.lineTo(x, yy); else ctx.moveTo(x, yy);
    }
    ctx.closePath(); ctx.stroke();
    ctx.restore();
  }
}

// ---------------------------------------------------------------- decor text
class Note {
  constructor(x, y, text, opts = {}) {
    this.x = x; this.y = y; this.text = text;
    this.size = opts.size ?? 16;
    this.angle = opts.angle ?? 0;
  }
  reset() {} update() {} solids() { return []; } kills() { return []; }
  draw() {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);
    ctx.fillStyle = isDevilTheme() ? "#9a9a9a" : theme.ink;
    ctx.globalAlpha = isDevilTheme() ? 0.6 : 0.36;
    ctx.font = `italic ${this.size}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.fillText(this.text, 0, 0);
    ctx.restore();
  }
}

// ================================================================ LEVELS
const floorSeg = (x0, x1, y = 480) => R(x0, y, x1 - x0, H - y);
const wallL = () => R(-40, -200, 40, H + 400);
const wallR = () => R(W, -200, 40, H + 400);
const roof = (h = 30) => R(0, 0, W, h);

const LEVELS = [
  // ---------------------------------------------------- 1
  {
    name: "NOTHING TO SEE HERE",
    build: () => ({
      spawn: { x: 60, y: 440 },
      door: new FalseRitualDoor({ x: 876, y: 416 }, { x: 350, y: 416 }),
      solids: [floorSeg(0, 400), floorSeg(500, 960), wallL(), wallR()],
      traps: [
        new FakeDoor(270, 416, { label: "totally real" }),
        new CollapseFloor(R(400, 480, 100, 60), R(330, 300, 30, 180)),
        new FallBlock(R(570, 40, 64, 42), R(530, 200, 120, 280), { shakeTime: 0.06 }),
        new ShadowHands(650, 480, 84),
        new PopSpikes(760, 480, 80, R(708, 330, 26, 150), { delay: 0.04 }),
        new WatchingEye(480, 128),
        new Note(165, 430, "just walk to the door :)"),
      ],
    }),
  },
  // ---------------------------------------------------- 2
  {
    name: "TRUST ISSUES",
    build: () => ({
      spawn: { x: 60, y: 440 },
      door: new Door([{ x: 876, y: 416 }]),
      solids: [floorSeg(0, 200), floorSeg(760, 960), wallL(), wallR()],
      traps: [
        new FallBlock(R(150, 40, 64, 42), R(110, 220, 100, 260), { shakeTime: 0.04 }),
        new CrumblePlatform(R(270, 408, 92, 16), { delay: 0.32 }),
        new CrumblePlatform(R(430, 360, 92, 16), { delay: 0.32 }),
        new CrumblePlatform(R(590, 408, 92, 16), { delay: 0.18 }),
        new FallBlock(R(440, 40, 70, 42), R(430, 200, 92, 170), { floorY: 540 }),
        new PopSpikes(764, 480, 70, R(700, 330, 20, 150), { delay: 0.02 }),
        new Note(310, 380, "they look sturdy", { angle: -0.05 }),
      ],
    }),
  },
  // ---------------------------------------------------- 3
  {
    name: "POINTY SITUATION",
    build: () => ({
      spawn: { x: 50, y: 440 },
      door: new Door([{ x: 880, y: 416 }]),
      solids: [floorSeg(0, 960), wallL(), wallR()],
      traps: [
        new FallBlock(R(110, 40, 60, 42), R(60, 220, 70, 260), { shakeTime: 0.03 }),
        new PopSpikes(220, 480, 64, null, { period: 1.7, phase: 0.0, holdOut: 0.75 }),
        new PopSpikes(330, 480, 64, null, { period: 1.7, phase: 0.28, holdOut: 0.75 }),
        new PopSpikes(440, 480, 64, null, { period: 1.7, phase: 0.56, holdOut: 0.75 }),
        new PopSpikes(550, 480, 64, null, { period: 1.7, phase: 0.84, holdOut: 0.75 }),
        new PopSpikes(660, 480, 64, null, { period: 1.7, phase: 1.12, holdOut: 0.75 }),
        new PopSpikes(790, 480, 76, R(742, 330, 18, 150), { delay: 0.02 }),
        new Note(120, 420, "find the rhythm", { angle: 0.04 }),
      ],
    }),
  },
  // ---------------------------------------------------- 4
  {
    name: "THE SKY IS FALLING",
    build: () => ({
      spawn: { x: 55, y: 440 },
      door: new Door([{ x: 876, y: 416 }]),
      solids: [floorSeg(0, 960), roof(40), wallL(), wallR()],
      traps: [
        new PopSpikes(130, 480, 60, R(75, 380, 20, 100), { delay: 0.03 }),
        new FallBlock(R(200, 40, 64, 42), R(180, 200, 104, 280)),
        new FallBlock(R(360, 40, 64, 42), R(340, 200, 104, 280)),
        new FallBlock(R(520, 40, 64, 42), R(500, 200, 104, 280)),
        new FallBlock(R(600, 40, 60, 42), R(550, 220, 40, 260), { shakeTime: 0.28 }),
        new FallBlock(R(680, 40, 64, 42), R(660, 200, 104, 280)),
        new FallBlock(R(820, 40, 76, 42), R(770, 200, 40, 280), { shakeTime: 0.02 }),
        new Note(120, 100, "look up.", { size: 14 }),
      ],
    }),
  },
  // ---------------------------------------------------- 5  (NEW: moving platform)
  {
    name: "GOING UP?",
    build: () => ({
      spawn: { x: 60, y: 440 },
      door: new Door([{ x: 884, y: 416 }]),
      solids: [floorSeg(0, 300), floorSeg(620, 960), wallL(), wallR()],
      traps: [
        new FakeDoor(200, 416, { label: "shortcut" }),
        new MovingPlatform(R(300, 452, 100, 16), { toX: 520, speed: 95, pause: 0.5 }),
        new FallBlock(R(690, 40, 64, 42), R(640, 220, 110, 280), { shakeTime: 0.05 }),
        new Note(120, 430, "hop on. free ride :)"),
        new PopSpikes(806, 480, 70, R(706, 330, 18, 150), { delay: 0.03 }),
      ],
    }),
  },
  // ---------------------------------------------------- 6  (fleeing door)
  {
    name: "COME BACK HERE!",
    build: () => ({
      spawn: { x: 60, y: 440 },
      door: new Door(
        [
          { x: 870, y: 416 },
          { x: 470, y: 416 },
          { x: 120, y: 416 },
          { x: 856, y: 288 },
        ],
        { fleeDist: 105 }
      ),
      solids: [floorSeg(0, 960), R(640, 420, 92, 14), R(800, 352, 160, 16), wallL(), wallR()],
      traps: [
        new PopSpikes(652, 420, 68, R(640, 320, 92, 100), { delay: 0.45 }),
        new Note(760, 250, "it just wants a hug"),
      ],
    }),
  },
  // ---------------------------------------------------- 7  (NEW: conveyor)
  {
    name: "TREADMILL DAY",
    build: () => ({
      spawn: { x: 150, y: 440 },
      door: new Door([{ x: 884, y: 416 }]),
      solids: [floorSeg(120, 960), wallL(), wallR()],
      traps: [
        new ShadowHands(210, 480, 76),
        new Conveyor(R(300, 480, 320, 60), { dir: -1, force: 165 }),
        new Note(450, 430, "keep walking →"),
        new PopSpikes(812, 480, 66, R(720, 330, 16, 150), { delay: 0.04 }),
      ],
    }),
  },
  // ---------------------------------------------------- 8  (sliding hole)
  {
    name: "THE FLOOR HATES YOU",
    build: () => ({
      spawn: { x: 55, y: 440 },
      door: new Door([{ x: 880, y: 416 }]),
      solids: [wallL(), wallR()],
      traps: [
        new SlidingHole(0, 960, { gapW: 96, startGap: 760, speed: 150, trigger: R(120, 300, 20, 180) }),
        new PopSpikes(806, 480, 64, R(756, 330, 16, 150), { delay: 0.03 }),
        new WatchingEye(480, 118),
        new Note(420, 420, "the hole is friendly", { angle: -0.03 }),
      ],
    }),
  },
  // ---------------------------------------------------- 9  (NEW: spring)
  {
    name: "BOING",
    build: () => ({
      spawn: { x: 60, y: 440 },
      door: new Door([{ x: 884, y: 226 }]),
      solids: [floorSeg(0, 440), R(480, 290, 480, 16), wallL(), wallR()],
      traps: [
        new Spring(360, 480, { power: -1220 }),
        new Note(160, 430, "trampoline time"),
        new PopSpikes(700, 290, 60, R(580, 200, 18, 90), { delay: 0.3 }),
      ],
    }),
  },
  // ---------------------------------------------------- 10 (invert)
  {
    name: "?NOISUFNOC",
    build: () => ({
      spawn: { x: 55, y: 440 },
      door: new Door([{ x: 880, y: 416 }]),
      solids: [floorSeg(0, 350), floorSeg(430, 540), floorSeg(620, 960), wallL(), wallR()],
      traps: [
        new InvertZone(R(280, 0, 420, 480)),
        new ShadowHands(180, 480, 80),
        new ShadowHands(660, 480, 80),
        new StaticSpikes(355, 540, 70, { dir: "up", size: 40 }),
        new StaticSpikes(545, 540, 70, { dir: "up", size: 40 }),
        new PopSpikes(700, 480, 64, R(648, 330, 16, 150), { delay: 0.4 }),
        new Note(490, 300, "sdrawkcab", { size: 18 }),
      ],
    }),
  },
  // ---------------------------------------------------- 11 (NEW: blink platforms)
  {
    name: "NOW YOU SEE IT",
    build: () => ({
      spawn: { x: 60, y: 440 },
      door: new Door([{ x: 884, y: 416 }]),
      solids: [floorSeg(0, 250), floorSeg(740, 960), wallL(), wallR()],
      traps: [
        new BlinkPlatform(R(300, 430, 96, 16), { period: 1.7, onFrac: 0.62, phase: 0.0 }),
        new BlinkPlatform(R(444, 400, 96, 16), { period: 1.7, onFrac: 0.62, phase: 0.34 }),
        new BlinkPlatform(R(588, 430, 96, 16), { period: 1.7, onFrac: 0.62, phase: 0.68 }),
        new Note(150, 430, "now you don't"),
        new PopSpikes(806, 480, 66, R(720, 330, 16, 150), { delay: 0.05 }),
      ],
    }),
  },
  // ---------------------------------------------------- 12 (fake doors)
  {
    name: "PICK A DOOR",
    build: () => ({
      spawn: { x: 55, y: 440 },
      door: new FalseRitualDoor({ x: 884, y: 416 }, { x: 48, y: 416 }),
      solids: [floorSeg(0, 960), wallL(), wallR()],
      traps: [
        new WatchingEye(480, 118),
        new FakeDoor(380, 416, { label: "definitely this one" }),
        new FakeDoor(600, 416, { label: "or this one?" }),
        new FallBlock(R(800, 40, 70, 42), R(745, 200, 50, 280), { shakeTime: 0.05 }),
        new PopSpikes(700, 480, 70, R(560, 330, 30, 150), { delay: 0.85 }),
        new Note(884 + 19, 396, "scam", { size: 13, angle: 0.06 }),
      ],
    }),
  },
  // ---------------------------------------------------- 13 (NEW: saw)
  {
    name: "SAW IT COMING",
    build: () => ({
      spawn: { x: 55, y: 440 },
      door: new Door([{ x: 884, y: 416 }]),
      solids: [floorSeg(0, 960), roof(30), wallL(), wallR()],
      traps: [
        new Saw([{ x: 300, y: 444 }, { x: 640, y: 444 }], { r: 24, speed: 165 }),
        new Saw([{ x: 520, y: 90 }, { x: 520, y: 430 }], { r: 22, speed: 185 }),
        new Note(150, 430, "perfectly safe"),
        new PopSpikes(820, 480, 64, R(740, 330, 16, 150), { delay: 0.04 }),
      ],
    }),
  },
  // ---------------------------------------------------- 14 (crushers)
  {
    name: "FLAT EARTH SOCIETY",
    build: () => ({
      spawn: { x: 50, y: 440 },
      door: new Door([{ x: 880, y: 416 }]),
      solids: [floorSeg(0, 960), roof(36), wallL(), wallR()],
      traps: [
        new Crusher(230, 92, { topY: 36, period: 1.9, phase: 0.0 }),
        new Crusher(450, 92, { topY: 36, period: 1.9, phase: 0.95 }),
        new Crusher(640, 92, { topY: 36, period: 1.9, phase: 0.45 }),
        new Crusher(806, 100, { topY: 36, trigger: R(770, 320, 12, 160), slamSpeed: 2100 }),
        new Note(340, 110, "nice and flat here"),
      ],
    }),
  },
  // ---------------------------------------------------- 15 (NEW: laser)
  {
    name: "SAY CHEESE",
    build: () => ({
      spawn: { x: 55, y: 440 },
      door: new Door([{ x: 884, y: 416 }]),
      solids: [floorSeg(0, 960), roof(30), wallL(), wallR()],
      traps: [
        new Laser({ x: 300, y: 30, len: 418, vertical: true, period: 2.2, warn: 0.55, fire: 0.5, phase: 0.0 }),
        new Laser({ x: 480, y: 30, len: 418, vertical: true, period: 2.2, warn: 0.55, fire: 0.5, phase: 0.5 }),
        new Laser({ x: 660, y: 30, len: 418, vertical: true, period: 2.2, warn: 0.55, fire: 0.5, phase: 1.0 }),
        new ShadowHands(180, 480, 80),
        new WatchingEye(390, 112),
        new Note(150, 430, "hold still"),
        new PopSpikes(820, 480, 64, R(740, 330, 16, 150), { delay: 0.04 }),
      ],
    }),
  },
  // ---------------------------------------------------- 16 (NEW: teleporter)
  {
    name: "MIND THE GAP",
    build: () => ({
      spawn: { x: 55, y: 440 },
      door: new Door([{ x: 884, y: 416 }]),
      solids: [floorSeg(0, 360), floorSeg(620, 960), wallL(), wallR()],
      traps: [
        new StaticSpikes(360, 540, 260, { dir: "up", size: 44 }),
        new Teleporter(300, 432, 648, 432, { w: 30, h: 48, twoWay: false }),
        new Note(170, 430, "step in →"),
        new PopSpikes(806, 480, 66, R(720, 330, 16, 150), { delay: 0.05 }),
      ],
    }),
  },
  // ---------------------------------------------------- 17 (NEW: pendulum)
  {
    name: "TICK TOCK",
    build: () => ({
      spawn: { x: 55, y: 440 },
      door: new Door([{ x: 884, y: 416 }]),
      solids: [floorSeg(0, 960), roof(30), wallL(), wallR()],
      traps: [
        new Pendulum(240, 30, { len: 400, amp: 0.85, speed: 1.6, r: 18, phase: 0.0 }),
        new Pendulum(470, 30, { len: 400, amp: 0.85, speed: 1.6, r: 18, phase: 1.1 }),
        new Pendulum(700, 30, { len: 400, amp: 0.85, speed: 1.6, r: 18, phase: 2.2 }),
        new Note(150, 430, "mind the swing"),
        new PopSpikes(844, 480, 58, R(764, 330, 14, 150), { delay: 0.04 }),
      ],
    }),
  },
  // ---------------------------------------------------- 18 (NEW: turret)
  {
    name: "INCOMING",
    build: () => ({
      spawn: { x: 55, y: 440 },
      door: new Door([{ x: 884, y: 416 }]),
      solids: [floorSeg(0, 960), wallL(), wallR()],
      traps: [
        new Turret(942, 430, { dir: -1, period: 1.3, speed: 300, phase: 0.0 }),
        new Turret(942, 388, { dir: -1, period: 1.7, speed: 250, phase: 0.6 }),
        new Note(150, 430, "duck! (you can't)"),
        new PopSpikes(300, 480, 64, null, { period: 1.8, phase: 0, holdOut: 0.7 }),
      ],
    }),
  },
  // ---------------------------------------------------- 19 (NEW: button + gate)
  {
    name: "PRESS TO WIN",
    build: () => ({
      spawn: { x: 55, y: 440 },
      door: new Door([{ x: 884, y: 416 }]),
      solids: [floorSeg(0, 960), wallL(), wallR()],
      traps: [
        new Button(330, 470, "g", { momentary: false }),
        new ShadowHands(470, 480, 80),
        new Gate(R(620, 300, 28, 180), "g"),
        new FakeDoor(720, 416, { label: "this way!" }),
        new PopSpikes(812, 480, 66, R(740, 330, 16, 150), { delay: 0.05 }),
        new Note(352, 440, "press to open the gate"),
      ],
    }),
  },
  // ---------------------------------------------------- 20 (NEW: ferries + spikes)
  {
    name: "ELEVATOR ACTION",
    build: () => ({
      spawn: { x: 55, y: 440 },
      door: new Door([{ x: 884, y: 416 }]),
      solids: [floorSeg(0, 300), floorSeg(660, 960), R(450, 330, 120, 16), wallL(), wallR()],
      traps: [
        new StaticSpikes(300, 540, 360, { dir: "up", size: 46 }),
        new MovingPlatform(R(300, 452, 120, 16), { toY: 320, speed: 62, pause: 0.45 }),
        new MovingPlatform(R(560, 320, 120, 16), { toY: 452, speed: 62, pause: 0.45, phase: 0.5 }),
        new Note(150, 430, "going up ↑"),
        new PopSpikes(812, 480, 64, R(740, 330, 16, 150), { delay: 0.05 }),
      ],
    }),
  },
  // ---------------------------------------------------- 21 (NEW: conveyor + crushers)
  {
    name: "RUNAWAY BELT",
    build: () => ({
      spawn: { x: 80, y: 440 },
      door: new Door([{ x: 884, y: 416 }]),
      solids: [floorSeg(0, 960), roof(30), wallL(), wallR()],
      traps: [
        new ShadowHands(160, 480, 76),
        new Conveyor(R(260, 480, 420, 60), { dir: 1, force: 150 }),
        new Crusher(360, 90, { topY: 30, period: 1.7, phase: 0.0 }),
        new Crusher(520, 90, { topY: 30, period: 1.7, phase: 0.85 }),
        new Crusher(660, 90, { topY: 30, period: 1.7, phase: 0.4 }),
        new Note(150, 430, "belt + hammers, fun"),
        new PopSpikes(812, 480, 64, R(740, 330, 16, 150), { delay: 0.04 }),
      ],
    }),
  },
  // ---------------------------------------------------- 22 (NEW: springs)
  {
    name: "SPRING FEVER",
    build: () => ({
      spawn: { x: 60, y: 440 },
      door: new Door([{ x: 884, y: 416 }]),
      solids: [floorSeg(0, 300), floorSeg(460, 650), floorSeg(790, 960), wallL(), wallR()],
      traps: [
        new StaticSpikes(300, 540, 160, { dir: "up", size: 44 }),
        new StaticSpikes(650, 540, 140, { dir: "up", size: 44 }),
        new Spring(250, 480, { power: -1080 }),
        new Spring(600, 480, { power: -1080 }),
        new Note(150, 430, "run and bounce →"),
        new PopSpikes(820, 480, 64, R(742, 330, 16, 150), { delay: 0.05 }),
      ],
    }),
  },
  // ---------------------------------------------------- 23 (NEW: blink + saw)
  {
    name: "PEEKABOO",
    build: () => ({
      spawn: { x: 55, y: 440 },
      door: new Door([{ x: 884, y: 416 }]),
      solids: [floorSeg(0, 260), floorSeg(700, 960), wallL(), wallR()],
      traps: [
        new StaticSpikes(260, 540, 440, { dir: "up", size: 46 }),
        new BlinkPlatform(R(320, 420, 100, 16), { period: 1.6, onFrac: 0.6, phase: 0.0 }),
        new BlinkPlatform(R(540, 420, 100, 16), { period: 1.6, onFrac: 0.6, phase: 0.5 }),
        new Saw([{ x: 480, y: 150 }, { x: 480, y: 360 }], { r: 22, speed: 180 }),
        new Note(150, 430, "time it"),
        new PopSpikes(806, 480, 66, R(720, 330, 16, 150), { delay: 0.05 }),
      ],
    }),
  },
  // ---------------------------------------------------- 24 (NEW: turret + laser)
  {
    name: "CROSSFIRE",
    build: () => ({
      spawn: { x: 55, y: 440 },
      door: new Door([{ x: 884, y: 416 }]),
      solids: [floorSeg(0, 960), roof(30), wallL(), wallR()],
      traps: [
        new Turret(942, 430, { dir: -1, period: 1.2, speed: 300 }),
        new Laser({ x: 430, y: 30, len: 418, vertical: true, period: 2.0, warn: 0.5, fire: 0.45, phase: 0.0 }),
        new Laser({ x: 620, y: 30, len: 418, vertical: true, period: 2.0, warn: 0.5, fire: 0.45, phase: 0.5 }),
        new Note(150, 430, "crossfire!"),
        new PopSpikes(280, 480, 64, null, { period: 1.7, phase: 0, holdOut: 0.7 }),
      ],
    }),
  },
  // ---------------------------------------------------- 25 (NEW: teleporter + platform)
  {
    name: "PORTAL HOPPER",
    build: () => ({
      spawn: { x: 55, y: 440 },
      door: new Door([{ x: 884, y: 196 }]),
      solids: [floorSeg(0, 300), floorSeg(640, 960), R(760, 260, 200, 16), wallL(), wallR()],
      traps: [
        new StaticSpikes(300, 540, 340, { dir: "up", size: 46 }),
        new MovingPlatform(R(320, 452, 100, 16), { toX: 520, speed: 95, pause: 0.4 }),
        new Teleporter(700, 432, 820, 222, { w: 30, h: 48, twoWay: false }),
        new Note(150, 430, "ride, then warp up"),
        new PopSpikes(806, 260, 60, R(720, 180, 16, 80), { delay: 0.05 }),
      ],
    }),
  },
  // ---------------------------------------------------- 26 (NEW: pop spikes + lasers)
  {
    name: "RHYTHM HELL",
    build: () => ({
      spawn: { x: 55, y: 440 },
      door: new Door([{ x: 884, y: 416 }]),
      solids: [floorSeg(0, 960), roof(30), wallL(), wallR()],
      traps: [
        new PopSpikes(240, 480, 64, null, { period: 1.5, phase: 0.0, holdOut: 0.7 }),
        new PopSpikes(360, 480, 64, null, { period: 1.5, phase: 0.3, holdOut: 0.7 }),
        new PopSpikes(480, 480, 64, null, { period: 1.5, phase: 0.6, holdOut: 0.7 }),
        new Laser({ x: 600, y: 30, len: 418, vertical: true, period: 1.8, warn: 0.45, fire: 0.4, phase: 0.0 }),
        new Laser({ x: 720, y: 30, len: 418, vertical: true, period: 1.8, warn: 0.45, fire: 0.4, phase: 0.9 }),
        new WatchingEye(480, 108),
        new Note(150, 430, "feel the beat"),
        new PopSpikes(844, 480, 58, R(770, 330, 14, 150), { delay: 0.04 }),
      ],
    }),
  },
  // ---------------------------------------------------- 27 (NEW: mixed sampler)
  {
    name: "KITCHEN SINK",
    build: () => ({
      spawn: { x: 55, y: 440 },
      door: new Door([{ x: 884, y: 416 }]),
      solids: [floorSeg(0, 360), floorSeg(540, 960), roof(30), wallL(), wallR()],
      traps: [
        new Conveyor(R(120, 480, 200, 60), { dir: 1, force: 120 }),
        new StaticSpikes(360, 540, 180, { dir: "up", size: 44 }),
        new MovingPlatform(R(360, 452, 100, 16), { toX: 450, speed: 80, pause: 0.4 }),
        new Saw([{ x: 660, y: 150 }, { x: 660, y: 360 }], { r: 20, speed: 170 }),
        new Crusher(770, 90, { topY: 30, period: 1.8, phase: 0.3 }),
        new Note(150, 430, "a bit of everything"),
        new PopSpikes(844, 480, 58, R(800, 330, 14, 150), { delay: 0.04 }),
      ],
    }),
  },
  // ---------------------------------------------------- 28 (NEW: trust nobody)
  {
    name: "TRUST NOBODY",
    build: () => ({
      spawn: { x: 55, y: 440 },
      door: new FalseRitualDoor({ x: 884, y: 416 }, { x: 48, y: 416 }),
      solids: [floorSeg(0, 620), floorSeg(770, 960), wallL(), wallR()],
      traps: [
        new ShadowHands(160, 480, 80),
        new FakeDoor(300, 416, { label: "100% real" }),
        new FakeDoor(520, 416, { label: "trust me" }),
        new CollapseFloor(R(620, 480, 150, 60), R(560, 300, 30, 180)),
        new Button(700, 470, "x", { momentary: false }),
        new FallBlock(R(820, 40, 70, 42), R(790, 200, 40, 280), { shakeTime: 0.05 }),
        new Note(150, 430, "trust nobody"),
      ],
    }),
  },
  // ---------------------------------------------------- 29 (the gauntlet)
  {
    name: "THE OLD GAUNTLET",
    build: () => ({
      spawn: { x: 45, y: 440 },
      door: new Door(
        [
          { x: 884, y: 416 },
          { x: 70, y: 200 },
        ],
        { fleeDist: 70 }
      ),
      solids: [
        floorSeg(0, 230), floorSeg(360, 960, 480),
        R(40, 264, 130, 16), R(205, 336, 90, 14), R(330, 410, 80, 14),
        wallL(), wallR(),
      ],
      traps: [
        new CollapseFloor(R(230, 480, 130, 60), R(170, 280, 24, 200)),
        new FallBlock(R(420, 40, 64, 42), R(400, 200, 104, 280)),
        new SlidingHole(500, 790, { gapW: 88, startGap: 740, speed: 135, trigger: R(470, 300, 20, 180) }),
        new PopSpikes(800, 480, 70, R(750, 330, 20, 150), { delay: 0.05 }),
        new PopSpikes(218, 336, 64, R(205, 240, 90, 96), { delay: 0.5 }),
        new Note(600, 430, "almost there :)"),
        new Note(105, 240, "ok fine. you earned it.", { size: 13 }),
      ],
    }),
  },
  // ---------------------------------------------------- 30 (NEW: finale)
  {
    name: "THE FINAL FABLE",
    build: () => ({
      spawn: { x: 50, y: 440 },
      door: new Door(
        [
          { x: 884, y: 416 },
          { x: 110, y: 236 },
        ],
        { fleeDist: 78 }
      ),
      solids: [floorSeg(0, 250), floorSeg(700, 960), R(40, 300, 210, 16), roof(30), wallL(), wallR()],
      traps: [
        new Spring(150, 480, { power: -1000 }),
        new MovingPlatform(R(280, 452, 100, 16), { toX: 560, speed: 100, pause: 0.35 }),
        new Saw([{ x: 470, y: 150 }, { x: 470, y: 430 }], { r: 22, speed: 190 }),
        new Laser({ x: 610, y: 30, len: 418, vertical: true, period: 1.9, warn: 0.45, fire: 0.4 }),
        new PopSpikes(806, 480, 66, R(720, 330, 16, 150), { delay: 0.05 }),
        new StaticSpikes(250, 540, 450, { dir: "up", size: 44 }),
        new Note(150, 250, "the devil's last laugh"),
      ],
    }),
  },
];

function buildEndlessLevel(stage) {
  const traps = [];
  const slots = 8, startX = 244, step = 70;
  const count = Math.min(3 + Math.floor(stage / 2), slots);
  const chosen = [];
  while (chosen.length < count) {
    const n = Math.floor(Math.random() * slots);
    if (!chosen.includes(n)) chosen.push(n);
  }
  chosen.sort((a, b) => a - b);
  const faster = (base, min) => Math.max(min, base - stage * 0.04);
  for (const n of chosen) {
    const x = startX + n * step;
    const pool = ["spikes", "spikes", "crusher", "saw"];
    if (stage >= 3) pool.push("laser", "pendulum");
    if (stage >= 5) pool.push("conveyor");
    const type = pool[Math.floor(Math.random() * pool.length)];
    if (type === "spikes") {
      traps.push(new PopSpikes(x, 480, 56, null, {
        period: faster(2.0, 1.15),
        phase: rand(0, 1.6),
        holdOut: Math.max(0.45, 0.75 - stage * 0.01),
      }));
    } else if (type === "crusher") {
      traps.push(new Crusher(x - 4, 70, { topY: 0, period: faster(1.9, 1.05), phase: rand(0, 1.5) }));
    } else if (type === "saw") {
      traps.push(new Saw([{ x: x - 34, y: 448 }, { x: x + 54, y: 448 }], {
        r: 20,
        speed: Math.min(240, 140 + stage * 6),
      }));
    } else if (type === "laser") {
      traps.push(new Laser({
        x: x + 28, y: 0, len: 480, vertical: true,
        period: faster(2.2, 1.2),
        warn: Math.max(0.32, 0.5 - stage * 0.008),
        fire: 0.42,
        phase: rand(0, 1.5),
      }));
    } else if (type === "pendulum") {
      traps.push(new Pendulum(x + 28, 0, {
        len: 432, amp: 0.38, speed: Math.min(2.2, 1.4 + stage * 0.03), r: 18, phase: rand(0, 3),
      }));
    } else {
      traps.push(new Conveyor(R(x, 480, 70, 60), {
        dir: Math.random() < 0.5 ? -1 : 1,
        force: Math.min(185, 115 + stage * 4),
      }));
    }
  }
  if (stage >= 4 && Math.random() < 0.6) {
    traps.push(new Turret(942, 430, {
      dir: -1,
      period: faster(1.9, 1.0),
      speed: Math.min(340, 240 + stage * 6),
      phase: rand(0, 1.2),
    }));
  }
  traps.push(new Note(140, 420, "endless · stage " + stage, { size: 14 }));
  return {
    name: "ENDLESS",
    spawn: { x: 60, y: 440 },
    door: new Door([{ x: 884, y: 416 }]),
    solids: [floorSeg(0, 960), wallL(), wallR()],
    traps,
  };
}

const DEATH_LINES = [
  "OUCH.", "LOL.", "SKILL ISSUE.", "SO CLOSE.", "AGAIN?", "PERFECTLY PLANNED.",
  "YOU FELL FOR IT.", "THE DEVIL LAUGHS.", "CLASSIC.", "WHO PUT THAT THERE?",
  "OOPS.", "TRY WALKING SLOWER.", "THAT ONE'S ON YOU.", "HE-HE.", "NICE ONE.",
];
const ROASTS = [
  [0, "wait... flawless?!"],
  [25, "pretty respectable, honestly."],
  [75, "the devil enjoyed every single one."],
  [150, "have you considered walking?"],
  [9999, "the floor knows you personally now."],
];

// ================================================================ GAME
const Game = {
  state: "menu",
  levelIndex: 0,
  level: null,
  player: null,
  deaths: 0,
  invertControls: false,
  flags: {},
  deathT: 0,
  deathLine: "",
  winT: 0,
  shakeAmt: 0,
  shakeT: 0,
  wipe: 0,
  wipeDir: 0,
  wipeNext: null,
  time: 0,
  endless: false,
  endlessStage: 0,
  levelT: 0,
  winNewBest: false,
  runDeaths: 0,
  runFull: false,
  flash: 0,
  deathX: 0,
  deathY: 0,
  blinkT: 0,
  eyeTrail: [],
  glitch: 0,

  shake(amt, t) {
    if (reducedMotion) return;
    this.shakeAmt = Math.max(this.shakeAmt, amt);
    this.shakeT = Math.max(this.shakeT, t);
  },

  setLevel(def, index) {
    this.levelIndex = index;
    this.flags = {};
    this.level = typeof def.build === "function" ? def.build() : def;
    this.level.name = def.name;
    this.spawnPlayer();
    stains = [];
    particles.length = 0;
    this.levelT = 0;
    this.winNewBest = false;
    this.glitch = 0;
    document.getElementById("hud-levelname").textContent = this.endless ? "ENDLESS" : def.name;
    document.getElementById("hud-levelnum").textContent = this.endless ? this.endlessStage : index + 1;
    updateTimerHud();
    updateBestHud();
  },

  loadLevel(i) {
    this.endless = false;
    this.setLevel(LEVELS[i], i);
  },

  reloadLevel() {
    if (this.endless) {
      this.flags = {};
      for (const t of this.level.traps) t.reset();
      this.level.door.reset();
      this.spawnPlayer();
      stains = [];
      particles.length = 0;
      this.levelT = 0;
      this.winNewBest = false;
      this.glitch = 0;
      updateTimerHud();
      updateBestHud();
      return;
    }
    this.setLevel(LEVELS[this.levelIndex], this.levelIndex);
  },

  spawnPlayer() {
    const s = this.level.spawn;
    this.eyeTrail = [];
    this.player = {
      x: s.x, y: s.y, w: 26, h: 32,
      vx: 0, vy: 0,
      grounded: false, coyote: 0, face: 1,
      squash: 0, jumping: false,
    };
  },

  setPaused(on) {
    if (on) {
      if (this.state !== "play") return;
      this.state = "paused";
      for (const k in keys) keys[k] = false;
      touch.left = touch.right = touch.jump = false;
      jumpBuffered = 0;
      pauseEl.classList.remove("hidden");
      setTouchControlsVisible(false);
    } else {
      if (this.state !== "paused") return;
      this.state = "play";
      pauseEl.classList.add("hidden");
      setTouchControlsVisible(true);
    }
    updatePauseBtn();
  },

  restartLevel() {
    this.reloadLevel();
    this.state = "play";
  },

  die(x, y) {
    if (this.state !== "play") return;
    this.deaths++;
    this.runDeaths++;
    saveProgress();
    updateDeathHud();
    if (isDevilTheme()) AudioFX.devilDeath(); else AudioFX.death();
    if (isDevilTheme()) {
      // dissolve into black smoke + crimson splatter + screen flash
      spawnDeathSmoke(x, y);
      spawnBlood(x, y);
      this.flash = 1;
    } else {
      spawnBlood(x, y);
    }
    addStain(x, Math.min(y + 20, 478));
    this.shake(isDevilTheme() ? 12 : 9, isDevilTheme() ? 0.4 : 0.3);
    this.state = "dead";
    this.deathT = 0;
    this.deathX = x;
    this.deathY = y;
    this.deathLine = DEATH_LINES[Math.floor(Math.random() * DEATH_LINES.length)];
  },

  winLevel() {
    this.state = "win";
    this.winT = 0;
    AudioFX.win();
    if (this.endless) {
      if (this.endlessStage > getEndlessBest()) setEndlessBest(this.endlessStage);
    } else {
      const done = getDone();
      done[this.levelIndex] = true;
      saveDone(done);
      const bests = getBests();
      const prev = bests[this.levelIndex];
      if (prev == null || this.levelT < prev) {
        bests[this.levelIndex] = this.levelT;
        saveBests(bests);
        this.winNewBest = true;
      }
    }
    updateBestHud();
  },

  startWipe(cb) {
    if (reducedMotion) { cb(); return; }
    this.wipeDir = 1;
    this.wipeNext = cb;
  },

  update(dt) {
    AudioFX.setDevilAmbience(isDevilTheme() && (this.state === "play" || this.state === "paused" || this.state === "dead" || this.state === "win" || this.state === "betweenLevels"));
    if (this.state === "paused") return;
    this.time += dt;
    this.shakeT = Math.max(0, this.shakeT - dt);
    if (this.shakeT <= 0) this.shakeAmt = 0;
    this.flash = Math.max(0, this.flash - dt * 2.6);
    this.glitch = Math.max(0, this.glitch - dt);
    updateParticles(dt);
    if (isDevilTheme()) {
      this.blinkT += dt;
      updateAsh(dt, this.time);
    }

    if (this.wipeDir !== 0) {
      this.wipe += this.wipeDir * dt * 3;
      if (this.wipeDir > 0 && this.wipe >= 1) {
        this.wipe = 1;
        if (this.wipeNext) this.wipeNext();
        this.wipeNext = null;
        this.wipeDir = -1;
      } else if (this.wipeDir < 0 && this.wipe <= 0) {
        this.wipe = 0; this.wipeDir = 0;
      }
    }

    if (this.state === "play") this.updatePlay(dt);
    else if (this.state === "dead") {
      this.deathT += dt;
      for (const t of this.level.traps) t.update(dt, this);
      if (this.deathT > 0.85) {
        this.state = "respawning";
        this.startWipe(() => { this.reloadLevel(); this.state = "play"; });
      }
    } else if (this.state === "win") {
      this.winT += dt;
      if (this.winT > 0.8) {
        this.state = "betweenLevels";
        if (this.endless) {
          this.startWipe(() => {
            this.endlessStage++;
            this.setLevel(buildEndlessLevel(this.endlessStage), -1);
            this.state = "play";
          });
        } else if (this.levelIndex + 1 >= LEVELS.length) {
          this.startWipe(() => showEnd());
        } else {
          this.startWipe(() => { this.setLevel(LEVELS[this.levelIndex + 1], this.levelIndex + 1); this.state = "play"; });
        }
      }
    }
  },

  // removes the floor rects cut open by WatchingEye holes
  subtractHoles(rects) {
    const holes = [];
    if (this.level) for (const t of this.level.traps) if (t.holes) holes.push(...t.holes());
    if (!holes.length) return rects;
    const out = [];
    for (const s of rects) {
      let parts = [s];
      for (const h of holes) {
        const next = [];
        for (const r of parts) {
          if (!aabb(r, h)) { next.push(r); continue; }
          const lw = h.x - r.x, rw = (r.x + r.w) - (h.x + h.w);
          if (lw > 0) next.push(R(r.x, r.y, lw, r.h));
          if (rw > 0) next.push(R(h.x + h.w, r.y, rw, r.h));
        }
        parts = next;
      }
      out.push(...parts);
    }
    return out;
  },

  collectSolids() {
    const out = [...this.level.solids];
    for (const t of this.level.traps) out.push(...t.solids());
    return this.subtractHoles(out);
  },

  // 0 = far from traps, 1 = touching a trap (drives the heartbeat speed)
  trapProximity() {
    const p = this.player;
    if (!p) return 0;
    const pcx = p.x + p.w / 2, pcy = p.y + p.h / 2;
    let best = 260;
    for (const t of this.level.traps) {
      const rects = [];
      if (t.kills) rects.push(...t.kills());
      if (t.trigger) rects.push(t.trigger);
      if (t.rect) rects.push(t.rect);
      if (typeof t.x === "number" && typeof t.y === "number" && typeof t.w === "number") {
        rects.push(R(t.x, t.y, t.w, t.h ?? 40));
      }
      for (const r of rects) {
        const dx = Math.max(r.x - pcx, 0, pcx - (r.x + r.w));
        const dy = Math.max(r.y - pcy, 0, pcy - (r.y + r.h));
        best = Math.min(best, Math.hypot(dx, dy));
      }
    }
    return clamp(1 - best / 240, 0, 1);
  },

  updatePlay(dt) {
    const p = this.player;
    this.levelT += dt;
    updateTimerHud();
    this.invertControls = false;

    for (const t of this.level.traps) t.update(dt, this);
    this.level.door.update(dt, this);
    if (isDevilTheme()) AudioFX.heartbeat(this.trapProximity());

    let dir = 0;
    if (heldLeft()) dir -= 1;
    if (heldRight()) dir += 1;
    if (this.invertControls) dir = -dir;
    if (dir !== 0) p.face = dir;

    const SPEED = 265;
    const accel = p.grounded ? 2600 : 1800;
    const target = dir * SPEED;
    if (target > p.vx) p.vx = Math.min(target, p.vx + accel * dt);
    else if (target < p.vx) p.vx = Math.max(target, p.vx - accel * dt);

    jumpBuffered = Math.max(0, jumpBuffered - dt);
    p.coyote = p.grounded ? 0.1 : Math.max(0, p.coyote - dt);
    if (jumpBuffered > 0 && p.coyote > 0) {
      p.vy = -645;
      p.grounded = false;
      p.coyote = 0;
      p.jumping = true;
      jumpBuffered = 0;
      AudioFX.jump();
      spawnDust(p.x + p.w / 2, p.y + p.h, 4);
    }
    if (p.vy >= 0) p.jumping = false;
    if (!heldJump() && p.jumping && p.vy < -220) { p.vy = -220; p.jumping = false; }

    p.vy = Math.min(p.vy + 2150 * dt, 980);

    const solids = this.collectSolids();
    const wasGrounded = p.grounded;

    p.x += p.vx * dt;
    for (const s of solids) {
      if (aabb(p, s)) {
        if (p.vx > 0) p.x = s.x - p.w;
        else if (p.vx < 0) p.x = s.x + s.w;
        else p.x = p.x + p.w / 2 < s.x + s.w / 2 ? s.x - p.w : s.x + s.w;
        p.vx = 0;
      }
    }

    p.y += p.vy * dt;
    p.grounded = false;
    for (const s of solids) {
      if (aabb(p, s)) {
        if (p.vy > 0) {
          p.y = s.y - p.h;
          p.grounded = true;
          if (!wasGrounded && p.vy > 350) { AudioFX.land(); spawnDust(p.x + p.w / 2, p.y + p.h, 5); p.squash = 0.12; }
          p.vy = 0;
        } else if (p.vy < 0) {
          p.y = s.y + s.h;
          p.vy = 0;
        }
      }
    }
    p.squash = Math.max(0, p.squash - dt);

    for (const s of solids) {
      if (aabb(R(p.x + 4, p.y + 4, p.w - 8, p.h - 8), s)) {
        this.die(p.x + p.w / 2, p.y + p.h / 2);
        return;
      }
    }

    for (const t of this.level.traps) {
      for (const k of t.kills()) {
        if (aabb(p, k)) { this.die(p.x + p.w / 2, p.y + p.h / 2); return; }
      }
    }

    if (p.y > H + 40) {
      this.die(p.x + p.w / 2, H - 10);
      return;
    }

    if (isDevilTheme()) {
      this.eyeTrail.push({ x: p.x, y: p.y, t: this.time, face: p.face });
      if (this.eyeTrail.length > 8) this.eyeTrail.shift();
    }

    if (this.level.door.playerWins(p)) this.winLevel();
  },

  // ============================================================== draw
  draw() {
    const devil = isDevilTheme();
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = devil ? "#050505" : theme.paper;
    ctx.fillRect(0, 0, W, H);

    if (this.shakeAmt > 0) {
      ctx.translate(rand(-this.shakeAmt, this.shakeAmt), rand(-this.shakeAmt, this.shakeAmt));
    }
    if (devil && this.glitch > 0.001) {
      ctx.translate(rand(-1, 1) * this.glitch * 9, rand(-1, 1) * this.glitch * 4);
    }

    if (this.level) {
      if (devil) {
        drawDevilBackground(this.time);
      } else {
        ctx.strokeStyle = theme.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = 0; x <= W; x += 48) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
        for (let y = 0; y <= H; y += 48) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
        ctx.stroke();
      }

      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = theme.blood;
      for (const s of stains) {
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      this.level.door.draw();

      ctx.fillStyle = theme.ink;
      for (const s of this.subtractHoles(this.level.solids)) {
        if (s.x < -20 || s.x > W) continue;
        ctx.fillRect(s.x, s.y, s.w, s.h);
      }

      for (const t of this.level.traps) t.draw();
      if (this.level.door.drawOverlay) this.level.door.drawOverlay();

      if (this.state === "play" || this.state === "win" || this.state === "betweenLevels" ||
          (this.state === "dead" && devil && this.deathT < 0.42)) this.drawPlayer();

      drawParticles();
      if (devil) drawAsh(this.time);

      // vignette (heavy in DEVIL mode for a claustrophobic frame)
      if (devil) {
        const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 1.02);
        vg.addColorStop(0, "rgba(0,0,0,0)");
        vg.addColorStop(0.52, "rgba(0,0,0,0.36)");
        vg.addColorStop(1, "rgba(0,0,0,0.95)");
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, W, H);
      } else {
        const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.34, W / 2, H / 2, H * 0.95);
        vg.addColorStop(0, "rgba(0,0,0,0)");
        vg.addColorStop(1, theme.vignette);
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, W, H);
      }

      // screen glitch: crimson/white bars + torn scanlines (False Ritual Door)
      if (devil && this.glitch > 0.001) {
        const ga = clamp(this.glitch * 2.4, 0, 1);
        ctx.save();
        for (let i = 0; i < 10; i++) {
          const gy = rand(0, H), gh = rand(3, 24);
          ctx.globalAlpha = rand(0.06, 0.2) * ga;
          ctx.fillStyle = Math.random() < 0.5 ? "#8B0000" : "#EAEAEA";
          ctx.fillRect(rand(-30, 30) * ga, gy, W, gh);
        }
        ctx.globalAlpha = 0.5 * ga;
        ctx.fillStyle = "#050505";
        for (let y = 0; y < H; y += 5) if (Math.random() < 0.22) ctx.fillRect(0, y, W, 2);
        ctx.restore();
      }

      // death flash: crimson + pale white burst
      if (devil && this.flash > 0.001) {
        ctx.save();
        ctx.fillStyle = "#8B0000";
        ctx.globalAlpha = this.flash * 0.5;
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#EAEAEA";
        ctx.globalAlpha = this.flash * 0.32;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }

      const textFont = devil ? SERIF : FONT;
      if (this.state === "dead" || this.state === "respawning") {
        const a = clamp(this.deathT * 4, 0, 1);
        ctx.globalAlpha = a;
        ctx.fillStyle = devil ? "#8B0000" : theme.danger;
        ctx.font = `900 ${devil ? 50 : 58}px ${textFont}`;
        ctx.textAlign = "center";
        const wob = Math.sin(this.time * 30) * 2 * (1 - this.deathT);
        ctx.fillText(this.deathLine, W / 2 + wob, H / 2 - 30);
        ctx.globalAlpha = 1;
      }

      if (this.state === "win" || this.state === "betweenLevels") {
        const a = clamp(this.winT * 5, 0, 1);
        ctx.globalAlpha = a;
        ctx.fillStyle = devil ? "#EAEAEA" : theme.accent;
        ctx.font = `900 ${devil ? 44 : 52}px ${textFont}`;
        ctx.textAlign = "center";
        const last = !this.endless && this.levelIndex + 1 >= LEVELS.length;
        ctx.fillText(last ? "WHAT?!" : "FINE. NEXT.", W / 2, H / 2 - 40);
        ctx.font = `700 ${devil ? 18 : 20}px ${textFont}`;
        ctx.fillStyle = devil ? "#bdbdbd" : theme.ink;
        ctx.globalAlpha = a * 0.75;
        const timeMsg = fmtTime(this.levelT) + (this.winNewBest && !this.endless ? " · NEW BEST" : "");
        ctx.fillText(timeMsg, W / 2, H / 2 - 4);
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();

    if (this.wipe > 0.001) {
      const maxR = Math.hypot(W, H) / 2 + 40;
      const r = (1 - this.wipe) * maxR;
      ctx.fillStyle = theme.wipe;
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      ctx.arc(W / 2, H / 2, Math.max(r, 0), 0, Math.PI * 2, true);
      ctx.fill();
    }
  },

  drawPlayer() {
    const p = this.player;
    const devil = isDevilTheme();
    const dying = this.state === "dead" && devil;
    if (dying && this.deathT > 0.42) return;
    const squashY = p.squash > 0 ? 1 - p.squash * 2.2 : 1;
    const stretchY = !p.grounded ? clamp(1 + Math.abs(p.vy) / 2600, 1, 1.18) : squashY;
    const sx = 1 / stretchY;
    const cx = p.x + p.w / 2, by = p.y + p.h;

    if (dying) {
      ctx.save();
      ctx.globalAlpha = clamp(1 - this.deathT / 0.42, 0, 1);
    }

    // ground shadow
    if (p.grounded && !dying) {
      ctx.save();
      ctx.globalAlpha = devil ? 0.75 : 0.5;
      ctx.fillStyle = theme.shadow;
      ctx.beginPath();
      ctx.ellipse(cx, by + 2, p.w * 0.6, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // DEVIL mode: glowing eye trail echoes
    if (devil && !dying) {
      ctx.save();
      ctx.fillStyle = "#EAEAEA";
      for (const tr of this.eyeTrail) {
        const age = this.time - tr.t;
        if (age <= 0.01 || age > 0.16) continue;
        ctx.globalAlpha = (1 - age / 0.16) * 0.4;
        for (const ex of [-5, 6]) {
          ctx.beginPath();
          ctx.ellipse(tr.x + p.w / 2 + ex + tr.face * 3, tr.y + 11, 3.4, 4.2, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(cx, by);
    ctx.scale(sx, stretchY);

    ctx.fillStyle = devil ? "#050505" : theme.ink;
    roundRect(-p.w / 2, -p.h, p.w, p.h, 7);
    ctx.fill();

    const lookX = p.face * 3;
    const lookY = clamp(p.vy / 700, -2.5, 2.5);
    const ex1 = -5 + lookX, ex2 = 6 + lookX, ey = -p.h + 11;

    if (devil) {
      // glowing pale eyes that blink
      const blink = ((this.blinkT + 1.1) % 3.6) > 3.44;
      if (!dying) {
        if (blink) {
          ctx.strokeStyle = "#EAEAEA";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(ex1 - 4, ey); ctx.lineTo(ex1 + 4, ey);
          ctx.moveTo(ex2 - 4, ey); ctx.lineTo(ex2 + 4, ey);
          ctx.stroke();
        } else {
          ctx.save();
          ctx.shadowColor = "rgba(234,234,234,0.95)";
          ctx.shadowBlur = 14;
          ctx.fillStyle = "#EAEAEA";
          ctx.beginPath();
          ctx.ellipse(ex1, ey, 4.2, 5.4, 0, 0, Math.PI * 2);
          ctx.ellipse(ex2, ey, 4.2, 5.4, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          ctx.fillStyle = "#050505";
          ctx.beginPath();
          ctx.ellipse(ex1 + p.face * 1.2, ey + lookY, 1.3, 3.2, 0, 0, Math.PI * 2);
          ctx.ellipse(ex2 + p.face * 1.2, ey + lookY, 1.3, 3.2, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      ctx.fillStyle = theme.paper;
      ctx.beginPath();
      ctx.ellipse(ex1, ey, 4.6, 5.6, 0, 0, Math.PI * 2);
      ctx.ellipse(ex2, ey, 4.6, 5.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = theme.ink;
      ctx.beginPath();
      ctx.arc(ex1 + p.face * 1.4, ey + lookY, 2, 0, Math.PI * 2);
      ctx.arc(ex2 + p.face * 1.4, ey + lookY, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    if (dying) ctx.restore();

    if (p.grounded && Math.abs(p.vx) > 180 && Math.random() < 0.25) {
      spawnDust(p.x + p.w / 2 - p.face * 10, p.y + p.h, 1);
    }
  },
};

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---------------------------------------------------------------- progress / DOM
function getDone() {
  try { return JSON.parse(localStorage.getItem("fd_done")) || {}; } catch { return {}; }
}
function saveDone(done) {
  try { localStorage.setItem("fd_done", JSON.stringify(done)); } catch {}
}
function getBests() {
  try { return JSON.parse(localStorage.getItem("fd_best")) || {}; } catch { return {}; }
}
function saveBests(bests) {
  try { localStorage.setItem("fd_best", JSON.stringify(bests)); } catch {}
}
function getEndlessBest() {
  try { return parseInt(localStorage.getItem("fd_endless_best")) || 0; } catch { return 0; }
}
function setEndlessBest(n) {
  try { localStorage.setItem("fd_endless_best", String(n)); } catch {}
}
function getRunBest() {
  try {
    const v = localStorage.getItem("fd_run_best");
    return v === null ? null : parseInt(v);
  } catch { return null; }
}
function setRunBest(n) {
  try { localStorage.setItem("fd_run_best", String(n)); } catch {}
}
function saveProgress() {
  try { localStorage.setItem("fd_deaths", Game.deaths); } catch {}
}
function loadProgress() {
  try {
    let d = localStorage.getItem("fd_deaths");
    if (d === null) d = localStorage.getItem("ld_deaths"); // migrate from Level Devil
    Game.deaths = parseInt(d) || 0;
    if (!localStorage.getItem("fd_done")) {
      const old = localStorage.getItem("ld_done");
      if (old) localStorage.setItem("fd_done", old);
    }
  } catch { Game.deaths = 0; }
}
function updateDeathHud() {
  document.getElementById("hud-deaths").textContent = Game.deaths;
  document.getElementById("menu-deaths").textContent = Game.deaths;
}
function fmtTime(t) { return t.toFixed(2) + "s"; }
let timerHudText = "";
function updateTimerHud() {
  const el = document.getElementById("hud-timer");
  if (!el) return;
  const txt = fmtTime(Game.levelT);
  if (txt !== timerHudText) { el.textContent = txt; timerHudText = txt; }
}
function updateBestHud() {
  const el = document.getElementById("hud-best");
  if (!el) return;
  let txt = "";
  if (!Game.endless && Game.levelIndex >= 0) {
    const b = getBests()[Game.levelIndex];
    if (b != null) txt = "best " + fmtTime(b);
  }
  el.textContent = txt;
}

const menuEl = document.getElementById("menu");
const hudEl = document.getElementById("hud");
const endEl = document.getElementById("end-screen");
const pauseEl = document.getElementById("pause-overlay");
const touchEl = document.getElementById("touch-controls");

// ---------------------------------------------------------------- topbar controls (theme / mute / fullscreen)
const SUN_PATH = '<svg viewBox="0 0 24 24" width="20" height="20"><circle cx="12" cy="12" r="4.4" fill="currentColor"/><g stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5 5l1.9 1.9M17.1 17.1L19 19M19 5l-1.9 1.9M6.9 17.1L5 19"/></g></svg>';
const MOON_PATH = '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.4 6.4 0 0 0 10.5 10.5z" fill="currentColor"/></svg>';
const VOL_ON = '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 8.5a4 4 0 0 1 0 7M18.5 6a7.5 7.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const VOL_OFF = '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const FS_ON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
const FS_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/></svg>';

function setMuteIcon(muted) {
  const el = document.getElementById("ic-mute");
  if (el) el.innerHTML = muted ? VOL_OFF : VOL_ON;
}
function fsElement() {
  const d = document;
  return d.fullscreenElement || d.webkitFullscreenElement || d.msFullscreenElement || null;
}
function setFsIcon() {
  const el = document.getElementById("ic-fs");
  if (el) el.innerHTML = fsElement() ? FS_ON : FS_OFF;
}
async function toggleFullscreen() {
  const d = document;
  const el = d.documentElement;
  try {
    if (!fsElement()) {
      const req = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
      if (req) await req.call(el);
      // on phones, try to lock to landscape once we are in fullscreen
      if (IS_TOUCH && screen.orientation && screen.orientation.lock) {
        try { await screen.orientation.lock("landscape"); } catch {}
      }
    } else {
      const exit = d.exitFullscreen || d.webkitExitFullscreen || d.msExitFullscreen;
      if (exit) await exit.call(d);
      try { if (IS_TOUCH && screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch {}
    }
  } catch {}
  setFsIcon();
  fit();
  setTimeout(fit, 120);
}
const onFsChange = () => { setFsIcon(); fit(); setTimeout(fit, 80); };
document.addEventListener("fullscreenchange", onFsChange);
document.addEventListener("webkitfullscreenchange", onFsChange);
document.addEventListener("MSFullscreenChange", onFsChange);

// rotate hint button: go fullscreen, lock landscape, or rotate the app with CSS as a fallback
async function rotateToLandscape() {
  const d = document;
  try {
    if (!fsElement()) {
      const el = d.documentElement;
      const req = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
      if (req) await req.call(el);
    }
  } catch {}
  let locked = false;
  try {
    if (screen.orientation && screen.orientation.lock) {
      await screen.orientation.lock("landscape");
      locked = true;
    }
  } catch {}
  if (!locked) locked = matchMedia("(orientation: landscape)").matches;
  document.documentElement.classList.toggle("force-landscape", !locked);
  fit();
  setTimeout(fit, 250);
}
const rotateHintBtn = document.getElementById("rotate-hint");
if (rotateHintBtn) rotateHintBtn.addEventListener("click", rotateToLandscape);

function updatePauseBtn() {
  const bp = document.getElementById("btn-pause");
  if (bp) bp.classList.toggle("hidden", !(Game.state === "play" || Game.state === "paused"));
}

// side drawer: one top-right button opens pause / theme / sound / fullscreen
function setDrawer(open) {
  const drawer = document.getElementById("side-drawer");
  const scrim = document.getElementById("drawer-scrim");
  const bd = document.getElementById("btn-drawer");
  if (!drawer) return;
  drawer.classList.toggle("open", open);
  if (scrim) scrim.classList.toggle("hidden", !open);
  if (bd) bd.setAttribute("aria-expanded", open ? "true" : "false");
  drawer.setAttribute("aria-hidden", open ? "false" : "true");
}
function closeDrawer() {
  const drawer = document.getElementById("side-drawer");
  if (!drawer || !drawer.classList.contains("open")) return false;
  setDrawer(false);
  return true;
}

function wireTopbar() {
  const bd = document.getElementById("btn-drawer");
  const scrim = document.getElementById("drawer-scrim");
  const bt = document.getElementById("btn-theme");
  const bm = document.getElementById("btn-mute");
  const bf = document.getElementById("btn-fs");
  const bp = document.getElementById("btn-pause");
  if (bd) bd.addEventListener("click", () => {
    const drawer = document.getElementById("side-drawer");
    setDrawer(!(drawer && drawer.classList.contains("open")));
  });
  if (scrim) scrim.addEventListener("click", () => setDrawer(false));
  if (bt) bt.addEventListener("click", () => { toggleTheme(); closeDrawer(); });
  if (bp) bp.addEventListener("click", () => { closeDrawer(); if (Game.state === "play" || Game.state === "paused") Game.setPaused(Game.state !== "paused"); });
  if (bm) bm.addEventListener("click", () => { AudioFX.init(); setMuteIcon(AudioFX.toggleMute()); closeDrawer(); });
  if (bf) bf.addEventListener("click", () => { toggleFullscreen(); closeDrawer(); });
  setMuteIcon(AudioFX.isMuted());
  setFsIcon();
}

// ---------------------------------------------------------------- touch controls
function bindHold(id, on, off) {
  const el = document.getElementById(id);
  const press = (e) => { e.preventDefault(); el.classList.add("held"); AudioFX.init(); on(); };
  const release = (e) => { e.preventDefault(); el.classList.remove("held"); off(); };
  el.addEventListener("pointerdown", press);
  el.addEventListener("pointerup", release);
  el.addEventListener("pointercancel", release);
  el.addEventListener("pointerleave", release);
  el.addEventListener("contextmenu", (e) => e.preventDefault());
}
bindHold("tc-left", () => (touch.left = true), () => (touch.left = false));
bindHold("tc-right", () => (touch.right = true), () => (touch.right = false));
bindHold("tc-jump",
  () => { touch.jump = true; jumpBuffered = 0.12; },
  () => (touch.jump = false)
);
document.getElementById("tc-restart").addEventListener("pointerdown", (e) => {
  e.preventDefault();
  if (Game.state === "play") Game.restartLevel();
});

function setTouchControlsVisible(v) {
  touchEl.classList.toggle("hidden", !(v && IS_TOUCH));
}

function updateEndlessLabel() {
  const b = document.getElementById("endless-btn");
  if (!b) return;
  const best = getEndlessBest();
  b.textContent = best > 0 ? "ENDLESS MODE · best " + best : "ENDLESS MODE";
}

function buildLevelGrid() {
  const grid = document.getElementById("level-grid");
  grid.innerHTML = "";
  const done = getDone();
  const bests = getBests();
  let unlockedUpTo = 0;
  for (let i = 0; i < LEVELS.length; i++) { if (done[i]) unlockedUpTo = i + 1; }
  for (let i = 0; i < LEVELS.length; i++) {
    const b = document.createElement("button");
    b.textContent = i + 1;
    b.disabled = i > unlockedUpTo;
    if (done[i]) b.classList.add("done");
    if (bests[i] != null) b.title = "best " + fmtTime(bests[i]);
    b.addEventListener("click", () => startGame(i));
    grid.appendChild(b);
  }
  updateEndlessLabel();
}

function resetProgress() {
  if (!confirm("Reset all progress? Unlocked levels, deaths, best times, and endless best will be cleared.")) return;
  try {
    ["fd_deaths", "fd_done", "fd_best", "fd_run_best", "fd_endless_best", "ld_deaths", "ld_done"]
      .forEach((k) => localStorage.removeItem(k));
  } catch {}
  Game.deaths = 0;
  Game.runDeaths = 0;
  updateDeathHud();
  buildLevelGrid();
}

function beginGame(def, index) {
  AudioFX.init();
  closeDrawer();
  if (IS_TOUCH && !fsElement()) toggleFullscreen();
  menuEl.classList.add("hidden");
  endEl.classList.add("hidden");
  pauseEl.classList.add("hidden");
  hudEl.classList.remove("hidden");
  setTouchControlsVisible(true);
  Game.setLevel(def, index);
  Game.state = "play";
  if (reducedMotion) { Game.wipe = 0; Game.wipeDir = 0; }
  else { Game.wipe = 1; Game.wipeDir = -1; }
  updatePauseBtn();
}

function startGame(i) {
  Game.endless = false;
  Game.endlessStage = 0;
  Game.runDeaths = 0;
  Game.runFull = i === 0;
  beginGame(LEVELS[i], i);
}

function startEndless() {
  Game.endless = true;
  Game.endlessStage = 1;
  Game.runDeaths = 0;
  Game.runFull = false;
  beginGame(buildEndlessLevel(1), -1);
}

function showMenu() {
  Game.endless = false;
  Game.state = "menu";
  pauseEl.classList.add("hidden");
  Game.wipe = 0;
  Game.wipeDir = 0;
  buildLevelGrid();
  updateDeathHud();
  menuEl.classList.remove("hidden");
  endEl.classList.add("hidden");
  hudEl.classList.add("hidden");
  setTouchControlsVisible(false);
  updatePauseBtn();
}

function showEnd() {
  Game.state = "end";
  hudEl.classList.add("hidden");
  pauseEl.classList.add("hidden");
  setTouchControlsVisible(false);
  endEl.classList.remove("hidden");
  document.getElementById("end-deaths").textContent = Game.deaths;
  let roast = ROASTS[ROASTS.length - 1][1];
  for (const [n, t] of ROASTS) { if (Game.deaths <= n) { roast = t; break; } }
  document.getElementById("end-roast").textContent = roast;
  let runBest = getRunBest();
  let newBest = false;
  if (Game.runFull && (runBest === null || Game.runDeaths < runBest)) {
    runBest = Game.runDeaths;
    setRunBest(runBest);
    newBest = true;
  }
  document.getElementById("end-run-deaths").textContent = Game.runDeaths;
  document.getElementById("end-run-best").textContent =
    runBest === null ? "—" : runBest + (newBest ? " (new best!)" : "");
  updatePauseBtn();
}

document.getElementById("play-btn").addEventListener("click", () => startGame(0));
document.getElementById("end-menu-btn").addEventListener("click", showMenu);
document.getElementById("endless-btn").addEventListener("click", startEndless);
document.getElementById("reset-btn").addEventListener("click", resetProgress);
const devilBtn = document.getElementById("devil-btn");
if (devilBtn) devilBtn.addEventListener("click", () => applyTheme(currentMode() === "devil" ? "dark" : "devil"));
document.getElementById("pause-resume-btn").addEventListener("click", () => Game.setPaused(false));
document.getElementById("pause-menu-btn").addEventListener("click", showMenu);

// ---------------------------------------------------------------- layout / overlays sizing
function fit() {
  const root = document.documentElement;
  // drop the CSS rotation once the device is really in landscape
  if (root.classList.contains("force-landscape") && window.innerWidth > window.innerHeight) {
    root.classList.remove("force-landscape");
  }
  const rotated = root.classList.contains("force-landscape");
  let vw = window.innerWidth;
  let vh = (window.visualViewport && window.visualViewport.height) || window.innerHeight;
  if (rotated) { const t = vw; vw = vh; vh = t; }
  const pad = IS_TOUCH ? 0 : 36;
  const scale = Math.min((vw - pad) / W, (vh - pad) / H);
  const cw = Math.round(W * scale), ch = Math.round(H * scale);
  cv.style.width = cw + "px";
  cv.style.height = ch + "px";
  for (const el of [menuEl, hudEl, endEl, pauseEl]) {
    el.style.width = cw + "px";
    el.style.height = el === hudEl ? "auto" : ch + "px";
    el.style.left = `calc(50% - ${cw / 2}px)`;
    el.style.top = `calc(50% - ${ch / 2}px)`;
  }
  // portrait rotate hint
  const rot = document.getElementById("rotate-hint");
  if (rot) rot.classList.toggle("show", IS_TOUCH && !rotated && window.innerWidth < window.innerHeight);
}

// ---------------------------------------------------------------- PWA: service worker + install popup
if ("serviceWorker" in navigator) {
  const regSW = () => navigator.serviceWorker.register("sw.js").catch(() => {});
  if (document.readyState === "complete") regSW();
  else addEventListener("load", regSW);
}
(function initInstallPrompt() {
  const popup = document.getElementById("install-popup");
  if (!popup) return;
  const yesBtn = document.getElementById("install-yes");
  const noBtn = document.getElementById("install-no");
  const msgEl = document.getElementById("install-msg");
  const titleEl = document.getElementById("install-title");
  const SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;
  let deferred = null;
  let mode = "prompt";
  const isStandalone = () =>
    matchMedia("(display-mode: standalone)").matches ||
    matchMedia("(display-mode: fullscreen)").matches ||
    navigator.standalone === true;
  const snoozed = () => {
    try {
      const t = Number(localStorage.getItem("fd_install_snooze") || 0);
      return Date.now() - t < SNOOZE_MS;
    } catch { return false; }
  };
  const snooze = () => { try { localStorage.setItem("fd_install_snooze", String(Date.now())); } catch {} };
  const show = () => { if (!isStandalone() && !snoozed()) popup.classList.remove("hidden"); };
  const hide = () => popup.classList.add("hidden");
  addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e;
    mode = "prompt";
    setTimeout(show, 1800);
  });
  addEventListener("appinstalled", () => { deferred = null; snooze(); hide(); });
  yesBtn.addEventListener("click", async () => {
    if (mode === "ios" || !deferred) { hide(); return; }
    const ev = deferred;
    deferred = null;
    hide();
    try {
      ev.prompt();
      const choice = await ev.userChoice;
      if (choice && choice.outcome === "accepted") snooze();
    } catch {}
  });
  noBtn.addEventListener("click", () => { snooze(); hide(); });
  // iOS Safari has no beforeinstallprompt: show manual instructions once
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (isIOS && !isStandalone() && !snoozed() && IS_TOUCH) {
    mode = "ios";
    if (titleEl) titleEl.textContent = "INSTALL FABLEDEVIL";
    if (msgEl) msgEl.textContent = "Tap Share, then \"Add to Home Screen\".";
    if (yesBtn) yesBtn.textContent = "GOT IT";
    if (noBtn) noBtn.classList.add("hidden");
    setTimeout(show, 2500);
  }
})();
addEventListener("resize", fit);
if (window.visualViewport) window.visualViewport.addEventListener("resize", fit);

// ---------------------------------------------------------------- boot
(function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem("fd_theme"); } catch {}
  if (!saved) saved = matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  applyTheme(saved, false);
})();
try { AudioFX.setMuted(localStorage.getItem("fd_muted") === "1"); } catch {}
wireTopbar();
loadProgress();
updateDeathHud();
buildLevelGrid();
fit();

// ---------------------------------------------------------------- main loop
let last = performance.now();
function frame(now) {
  let dt = (now - last) / 1000;
  last = now;
  dt = Math.min(dt, 1 / 30);
  Game.update(dt);
  Game.draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
