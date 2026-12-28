// Ton ohne Dateien: Rauschen und Schwingungen werden gefiltert. Wind mit Böen und Pfeifen, Wasser am Board,
// Brandung aus der Richtung des Ufers, Möwen, Blätter und im Gebirge Kuhglocken
import { clamp } from './mathe.js';
const R = Math.random;
export class Sound {
  constructor() { this.on = false; this.muted = false; }
  start(ctx) {
    if (this.on) { this.x.resume?.(); return; } try { const x = this.x = ctx || new (window.AudioContext || window.webkitAudioContext)(), n = x.createBuffer(2, x.sampleRate * 5, x.sampleRate); for (let c = 0; c < 2; c++) { const d = n.getChannelData(c); let l = 0; for (let i = 0; i < d.length; i++) { const w = R() * 2 - 1; l = (l + 0.04 * w) / 1.04; d[i] = w * 0.35 + l * 4; } const m = 4000; for (let i = 0; i < m; i++) d[i] = d[i] * (i / m) + d[d.length - m + i] * (1 - i / m); } this.b = n; // Anfang und Ende gehen ohne Knacken ineinander über
      const cp = x.createDynamicsCompressor(); cp.threshold.value = -16; cp.ratio.value = 8; cp.connect(x.destination); this.m = x.createGain(); this.m.gain.value = this.muted ? 0 : 0.5; this.m.connect(cp);
      const ch = (type, f, q) => { const s = x.createBufferSource(), F = x.createBiquadFilter(), g = x.createGain(); s.buffer = n; s.loop = true; s.loopEnd = 5 - 4000 / x.sampleRate; F.type = type; F.frequency.value = f; F.Q.value = q; g.gain.value = 0; s.connect(F).connect(g).connect(this.m); s.start(0, R() * 4); return { F, g }; };
      this.low = ch('lowpass', 170, 0.3); this.mid = ch('bandpass', 480, 0.7); this.whi = ch('bandpass', 1500, 9); this.hiss = ch('highpass', 1400, 0.3); this.gur = ch('bandpass', 520, 1.6); this.sea = ch('lowpass', 380, 0.3); this.leaf = ch('bandpass', 3600, 0.6); this.rain = ch('highpass', 2600, 0.3);
      const o = x.createOscillator(), og = x.createGain(); o.type = 'triangle'; o.frequency.value = 190; og.gain.value = 0; o.connect(og).connect(this.m); o.start(); this.hum = { F: o, g: og }; Object.assign(this, { on: true, gu: 1, gt: 1, gn: 0, sl: 0, wave: 1.5, bird: 2, cow: 3, lap: 0 }); } catch { }
  }
  // Pause und Hintergrund: Der ganze Ton steht still
  ruhe(v) { if (this.on) this.x[v ? 'suspend' : 'resume']().catch(() => {}); }
  mute(v) { this.muted = v; if (this.on) this.m.gain.value = v ? 0 : 0.5; }
  // aw scheinbarer Wind, v Fahrt, fly Luft oder Sturz, foil, slam Schlag aufs Wasser, line Leinenzug, shore Abstand zum Ufer, pan Richtung dorthin, Hs Wellenhöhe, wave Brandung, trees, alp, rain, gulls Liste [Abstand, Richtung]
  tick(dt, q) {
    if (!this.on) return; const t = this.x.currentTime, s = (c, v, k = 0.12) => c.g.gain.setTargetAtTime(v, t, k), f = (c, v, k = 0.12) => c.F.frequency.setTargetAtTime(v, t, k);
    if ((this.gn -= dt) < 0) { this.gn = 0.35 + R() * 1.6; this.gt = 0.62 + R() * 0.76; } this.gu += (this.gt - this.gu) * Math.min(1, dt * 1.8); const w = q.aw * this.gu, e = clamp(w / 18, 0, 1.3); // Böen: im Ohr schwankt der Wind stärker als am Segel
    s(this.low, 0.5 * e * e); f(this.low, 110 + w * 9); s(this.mid, 0.34 * e ** 1.4); f(this.mid, 300 + w * 24); s(this.whi, 0.05 * clamp((w - 8) / 12, 0, 1) + 0.05 * clamp(q.line, 0, 1.6)); f(this.whi, 900 + w * 46 + 260 * q.line);
    if ((this.sl -= dt) < 0) { this.sl = 0.05 + R() * 0.12; this.lap = 0.45 + R() * 0.8; } const wet = q.fly ? 0 : q.foil ? 0.22 : 1, v = q.v; s(this.hiss, wet * clamp((v - 2) / 34, 0, 0.3) * (0.7 + 0.4 * this.lap), 0.05); f(this.hiss, 2100 - 70 * Math.min(v, 14)); s(this.gur, wet * clamp(v / 14, 0.05, 0.34) * this.lap, 0.05); f(this.gur, 330 + 22 * v + 160 * this.lap, 0.05);
    s(this.hum, q.foil && !q.fly ? 0.012 * clamp((v - 6) / 6, 0, 1) : 0); f(this.hum, 120 + v * 14); const near = clamp(1 - q.shore / 420, 0, 1); s(this.sea, (q.wave ? 0.16 : 0.03) + 0.2 * near * clamp(q.Hs, 0.1, 1.4), 0.5); s(this.leaf, q.trees ? 0.10 * near * near * clamp(w / 10, 0, 1.2) : 0, 0.4); s(this.rain, 0.11 * (+q.rain || 0)); /* rain: an, aus oder Stärke 0 bis 1 */
    if ((this.wave -= dt) < 0) { this.wave = 2.2 + R() * 3.4; const g = near ** 1.5 * clamp(0.1 + q.Hs * 0.55, 0.05, 0.75); if (g > 0.02) this.wash(g, q.pan); }
    if (q.gulls?.length && (this.bird -= dt) < 0) { this.bird = 2.5 + R() * 9; const [d, p] = q.gulls[Math.floor(R() * q.gulls.length)]; if (d < 170) this.gull(0.10 / (1 + d / 34), p); }
    if (q.alp && (this.cow -= dt) < 0) { this.cow = 0.5 + R() * 5; if (near > 0.2) this.bell(0.020 * near, q.pan + R() * 0.6 - 0.3); }
  }
  out(g, pan) { const p = this.x.createStereoPanner?.(); if (!p) return g.connect(this.m); p.pan.value = clamp(pan || 0, -0.9, 0.9); g.connect(p).connect(this.m); }
  burst(type, d, pan) { const x = this.x, s = x.createBufferSource(), f = x.createBiquadFilter(), g = x.createGain(), t = x.currentTime; s.buffer = this.b; s.loop = true; f.type = type; s.connect(f).connect(g); this.out(g, pan); s.start(t, R() * 4, d); return [f, g, t]; }
  // Eine Welle läuft aus: anrollen, brechen, zurückziehen
  wash(v, pan) { const [f, g, t] = this.burst('lowpass', 5, pan), a = 0.7 + R() * 0.7; f.frequency.setValueAtTime(240, t); f.frequency.linearRampToValueAtTime(1500 + 900 * v, t + a); f.frequency.exponentialRampToValueAtTime(420, t + 4.6); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * 0.55, t + a); g.gain.exponentialRampToValueAtTime(0.0008, t + 4.7); }
  zug(d) { if (!this.on) return; const [f, g, t] = this.burst('bandpass', 0.42, 0); f.Q.value = 1.1; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(700 + 700 * d, t + 0.16); f.frequency.exponentialRampToValueAtTime(260, t + 0.38); g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.45, t + 0.12); g.gain.exponentialRampToValueAtTime(0.001, t + 0.4); } // Wing schlägt durch die Luft
  whoosh() { if (!this.on) return; const [f, g, t] = this.burst('bandpass', 1.5, 0); f.Q.value = 1.4; f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(1500, t + 0.55); f.frequency.exponentialRampToValueAtTime(320, t + 1.3); g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(1.2, t + 0.5); g.gain.exponentialRampToValueAtTime(0.001, t + 1.4); }
  splash(v) { if (!this.on) return; { const [f, g, t] = this.burst('lowpass', 0.95, R() * 0.4 - 0.2); f.frequency.setValueAtTime(4200, t); f.frequency.exponentialRampToValueAtTime(420, t + 0.8); g.gain.setValueAtTime(v * 0.8, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.9); } if (v > 0.25) { const [f, g, t] = this.burst('lowpass', 0.4, 0); f.frequency.setValueAtTime(190, t); f.frequency.exponentialRampToValueAtTime(60, t + 0.3); g.gain.setValueAtTime(v * 1.3, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.36); } }
  // Möwenruf: gezogener Ton, der hochspringt und abfällt, in Reihen
  gull(v, pan) {
    const x = this.x, n = R() < 0.4 ? 1 : 3 + Math.floor(R() * 4), k = 0.9 + R() * 0.25, F = x.createBiquadFilter(), g0 = x.createGain(); F.type = 'bandpass'; F.frequency.value = 1900 * k; F.Q.value = 0.9; g0.gain.value = v; F.connect(g0); this.out(g0, pan);
    for (let i = 0; i < n; i++) { const t = x.currentTime + i * (0.27 + R() * 0.05), d = n < 2 ? 0.62 : 0.2, o = x.createOscillator(), g = x.createGain(), top = (n < 2 ? 1250 : 1420 - i * 45) * k; o.type = 'sawtooth'; o.frequency.setValueAtTime(top * 0.62, t); o.frequency.exponentialRampToValueAtTime(top, t + d * 0.28); o.frequency.exponentialRampToValueAtTime(top * 0.68, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + d * 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(F); o.start(t); o.stop(t + d + 0.03); }
  }
  bell(v, pan) { const x = this.x, t = x.currentTime, k = 0.85 + R() * 0.4, g0 = x.createGain(); g0.gain.value = v; this.out(g0, pan); for (const [f, a, d] of [[620, 1, 0.5], [935, 0.7, 0.35], [1530, 0.4, 0.2], [2210, 0.2, 0.1]]) { const o = x.createOscillator(), g = x.createGain(); o.frequency.value = f * k; g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(0.0005, t + d); o.connect(g).connect(g0); o.start(t); o.stop(t + d); } }
}
