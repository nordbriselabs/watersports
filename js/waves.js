// Wellenmodell: dieselbe Formel läuft hier (Physik) und im Wasser-Shader (Bild).
import * as THREE from 'three';
import { lies } from './wind.js';
import { G, TAU, sstep } from './mathe.js';
import { CpuOzean } from './fft.js';
// Wasserteilchen laufen auf Kreisbahnen: am Kamm nach vorn, im Tal zurück. Jeder Punkt der Fläche hat deshalb einen
// Ruhepunkt q und liegt waagerecht um D(q) daneben. Kämme werden dadurch enger, Täler weiter.
export const SHARP = 1.6, MEAN = 0.32;
export const SWAY = 0.5; // waagerechter Ausschlag je Teilwelle, halbe Wellenhöhe wie bei Tiefwasserwellen
export const PEAK = 150, LINKS = 6; // m und m/s: Abstand der Stellen, an denen eine Brandungswelle zu brechen beginnt, und wie schnell sie von dort nach -x aufreißt
const fract = x => x - Math.floor(x);
const mix = (a, b, t) => a + (b - a) * t;
// Zahl der Teilwellen. Am Handy weniger: Jede kostet an jedem Punkt des Netzes Rechenzeit
export const N = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches ? 10 : 16;
// Seegang je Windstärke (Knoten): signifikante Höhe in m, Länge der Hauptwelle in m
export const SEA = { brouwersdam: { 12: [0.32, 11], 18: [0.7, 18], 25: [1.25, 28], 33: [1.9, 40] }, reschensee: { 12: [0.12, 4], 18: [0.28, 6.6], 25: [0.55, 10.5], 33: [0.9, 15] }, ellenbogen: { 12: [0.08, 3.2], 18: [0.17, 4.8], 25: [0.32, 7.5], 33: [0.5, 10] }, gold: { 12: [0.11, 3.8], 18: [0.24, 6], 25: [0.45, 9.5], 33: [0.7, 13] },
  epplesee: { 12: [0.06, 2.6], 18: [0.14, 4.1], 25: [0.26, 6.2], 33: [0.42, 8.5] },
  kapstadt: { 12: [0.22, 8], 18: [0.45, 12], 25: [0.75, 18], 33: [1.15, 26] },
  maasvlakte: { 12: [0.3, 10], 18: [0.62, 16], 25: [1.05, 25], 33: [1.6, 35] },
  plobsheim: { 12: [0.1, 3.6], 18: [0.23, 5.8], 25: [0.44, 9], 33: [0.7, 12.5] },
  lauterbourg: { 12: [0.07, 2.8], 18: [0.15, 4.4], 25: [0.28, 6.6], 33: [0.45, 9] } };
// Umrechnung: eine Teilwelle mit Höhe 1 hat eine Streuung von 0,36, Hs ist das Vierfache der Streuung
const NORM = 1 / (4 * 0.36 * 0.8);
// Anteil der Fläche, der je Windstärke gerade bricht
const BREAK = { 12: 0.004, 18: 0.016, 25: 0.045, 33: 0.1 };
// Spektrum der Windsee: Gewicht je Wellenlänge (als Anteil der Hauptwelle). Zwischen den Stützstellen wird über den Logarithmus gemischt
const RATIO = [1.15, 0.8, 0.56, 0.38, 0.25, 0.165, 0.108, 0.07, 0.046], WEIGHT = [0.75, 1, 0.95, 0.85, 0.8, 0.75, 0.7, 0.65, 0.6], KURZ = 0.55; // kürzere Wellen zeigt das feine Netz um den Fahrer; Physik und Shader rechnen dieselben Teilwellen
const gewicht = r => { let i = 0; while (i < RATIO.length - 2 && r < RATIO[i + 1]) i++; const t = Math.min(1, Math.max(0, Math.log(RATIO[i] / r) / Math.log(RATIO[i] / RATIO[i + 1]))); return mix(WEIGHT[i], WEIGHT[i + 1], t) * r ** 1.12; };

// Ohne Windfeld weht es überall gleich und die Wellen sind überall ausgewachsen
const OFFEN = new THREE.DataTexture(new Uint8Array([255, 255, 26, 255]), 1, 1); OFFEN.needsUpdate = true;
export class Waves {
  constructor() {
    this.t = 0; this.ts = 0; this.comp = []; this.fftOn = true; this.fftN = typeof matchMedia === 'function' ? 128 : 64; this.fftK = 3; this.cpu = new CpuOzean();
    this.u = {
      uW: { value: Array.from({ length: N }, () => new THREE.Vector4()) },   // dx, dz, k, amp
      uP: { value: new Float32Array(N) },                                     // Phase
      uS: { value: new THREE.Vector4() },                                     // Höhe, Tempo, Abstand, Brechzone z
      uS2: { value: new THREE.Vector4() },                                    // Peel-Tempo, Front, Rücken, Modus
      uSatz: { value: 0 }, // 1: Die Dünung kommt in deutlichen Sets, dazwischen ist Ruhe
      uWild: { value: 0 }, // wie unregelmäßig die Dünung läuft, 0: gerade, gleiche Kämme
      uRitt: { value: new THREE.Vector3(1e6, 0, 1) }, // Welle, auf der der Fahrer reitet: Nummer, x der Brechkante, Richtung, in die sie bricht (1 oder -1)
      uRit2: { value: new THREE.Vector3(0, 0, 9) }, // wie weit sie sich schon aufgebaut hat (0 bis 1), ihre volle Höhe in m, Tempo der Brechkante (nur für tick und Vorausschau)
      uTs: { value: 0 }, uHs: { value: 1 }, uCapJ: { value: 0 }, uGu: { value: new THREE.Vector4(1, 0, 0, 1) },
      uDk: { value: 0 }, uDt: { value: null }, uDb: { value: new THREE.Vector4(0, 0, 1, 1) }, uSh: { value: new THREE.Vector4(0, 1, 12, 0) }, uWf: { value: OFFEN }, uWb: { value: new THREE.Vector4(0, 0, 1, 1) }, // Höhenkarte des Grunds, ihr Ausschnitt, Auslaufen am Ufer (Höhe, Takt, Dichte)
    };
  }
  // Windsee aus Höhe und Länge: kurze Wellen reiten auf langen, Steilheit nimmt zum kurzen Ende leicht ab
  setSea([Hs, Lp], ang, k = 1, wind = 0, quer = null) {
    // Alle Teilwellen liegen im Band, das das Netz zeigen kann. Ihre Längen stehen in krummen Verhältnissen, damit sich das Bild nicht wiederholt.
    // Dicht benachbarte Längen schweben gegeneinander: So entstehen Wellengruppen von selbst
    const lo = Math.max(RATIO[RATIO.length - 1], Math.min(0.5, KURZ / Lp)), hi = RATIO[0]; let r = 29; const R = () => (r = r * 16807 % 2147483647) / 2147483647;
    const rat = Array.from({ length: N }, (_, i) => hi * (lo / hi) ** ((i + 0.15 + 0.7 * R()) / N)), a = rat.map(gewicht), n = Math.sqrt(a.reduce((s, v) => s + v * v, 0));
    this.setChop(rat.map(v => v * Lp), a.map(v => v / n * Hs * k * NORM), ang, quer); this.u.uHs.value = Math.max(0.05, Hs * k);
    this.seeHs = Hs * k; this.seeLp = Lp; this.seeAng = ang; this.seeWind = (wind || 18) * 0.5144;
    this.brech = (BREAK[wind] || 0) * Math.min(1, 0.15 + Hs * 0.55);
    // Erst die See dieser Stufe bauen, dann die Brechschwelle daran messen. Sonst gilt die Schwelle der vorigen Stufe oder des vorigen Windes
    this.baueFft(); this.u.uCapJ.value = this.capJ(this.brech);
  }
  setFft(an, N = this.fftN, kask = this.fftK) { this.fftOn = !!an; this.fftN = N; this.fftK = kask; this.baueFft(); if (this.brech != null) this.u.uCapJ.value = this.capJ(this.brech); }
  baueFft() { if (!this.fftOn) { this.cpu.aus(); return; } this.cpu.bauen(this.fftN, this.fftK, this.seeWind || 9, this.seeAng || 0, this.seeHs || 0.3, this.seeLp || 8); this.cpu.tick(this.t); }
  // Höhenkarte des Grunds: d Höhen in m (Wasserstand 0), n Punkte je Seite, b Ausschnitt [x, z, Breite, Tiefe]
  setGround(map, tex) { this.map = map; if (tex) { this.u.uDt.value = tex; this.u.uDb.value.set(...map.b); } }
  ground(x, z) {
    const m = this.map; if (!m) return -50; const n = m.n, c = v => Math.min(0.998, Math.max(0.002, v)), u = c((x - m.b[0]) / m.b[2]) * n - 0.5, v = c((z - m.b[1]) / m.b[3]) * n - 0.5, i = Math.max(0, Math.floor(u)), j = Math.max(0, Math.floor(v)), i1 = Math.min(n - 1, i + 1), j1 = Math.min(n - 1, j + 1), p = Math.max(0, u - i), q = Math.max(0, v - j), d = m.d;
    return (d[j * n + i] * (1 - p) + d[j * n + i1] * p) * (1 - q) + (d[j1 * n + i] * (1 - p) + d[j1 * n + i1] * p) * q;
  }
  // Auslaufende Wellen am Ufer. Über trockenem Grund steigt und fällt der Wasserstand als Ganzes, dadurch wandert die Wasserlinie
  shore(x, z) {
    const S = this.u.uSh.value, d = -this.ground(x, z); if (d > 1.4 || S.x <= 0) return 0; const f = S.y * this.ts + S.z * Math.max(d, 0) + 1.4 * Math.sin(x * 0.013 + z * 0.017) + 0.8 * Math.sin(x * 0.047 - z * 0.039), s = 0.5 + 0.5 * Math.sin(f + 0.6 * Math.sin(f));
    return S.x * ((s - 0.35) * (1 - sstep(0.15, 1.2, d)) + 0.9 * s ** 4 * sstep(0, 0.2, d) * (1 - sstep(0.45, 1.3, d)));
  }
  // Windfeld aus wind.js, null: überall offener Wind
  setField(F) {
    if (F === this.F) return; this.F = F; let t = OFFEN; if (F) { t = F.tex ||= new THREE.DataTexture(F.d, F.nb, F.na); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; this.u.uWb.value.set(F.a0, F.b0, F.wa, F.wb); } this.u.uWf.value = t;
  }
  // Wind am Ort: lo am Wasser, hi in 18 m Höhe (beide 0 bis 1), tu Unruhe
  wind(x, z, o) { const F = this.F; o.lo = F ? lies(F, x, z, 0) : 1; o.hi = F ? lies(F, x, z, 1) : 1; o.tu = F ? lies(F, x, z, 2) : 0.1; return o; }
  sea(x, z) { return this.F ? lies(this.F, x, z, 3) : 1; }
  setWind(dx, dz, speed, amt) { this.g = { dx, dz, speed, amt }; }
  // Böenfeld, zieht mit dem Wind übers Wasser (0 bis 1). Hinter Land sind die Böen kürzer und zerrissen
  gust(x, z) {
    const u = this.u.uGu.value, a = u.x * x + u.y * z - u.z, b = -u.y * x + u.x * z, s = Math.sin(a * 0.023 + 1.7 * Math.sin(b * 0.019)) * 0.55 + Math.sin(a * 0.041 - b * 0.027 + 2.1) * 0.45;
    const g = sstep(0.1, 0.8, s), t = this.F ? lies(this.F, x, z, 2) * 0.55 : 0.055; return g + (sstep(-0.2, 0.9, Math.sin(a * 0.105 + 1.3 * Math.sin(b * 0.083)) * 0.5 + Math.sin(a * 0.068 + b * 0.121 + 1) * 0.5) - g) * t;
  }
  env(x, z) { return 0.86 + 0.3 * Math.sin(x * 0.021 + z * 0.013 - this.ts * 0.09) * Math.sin(z * 0.024 - x * 0.011 + this.ts * 0.07); }
  // lens: Wellenlängen, amp: Skala, dir: Windrichtung (Winkel), quer: Winkel, aus dem jede dritte der kurzen Teilwellen kommt. Sie laufen schräg durch die Windsee, das Wasser kabbelt leicht
  setChop(lens, amps, ang, quer = null) {
    // Lange Wellen laufen fast mit dem Wind, kurze fächern weit auf. Richtung und Phase sind gewürfelt, aber immer gleich
    let r = 53; const R = () => (r = r * 16807 % 2147483647) / 2147483647, n = lens.length;
    this.comp = lens.map((L, i) => {
      const a = (quer !== null && i % 3 === 2 && i >= n / 2 ? quer - 0.35 : ang) + (i % 2 ? -1 : 1) * (0.06 + 1.15 * (i / (n - 1)) ** 0.8) * (0.45 + 0.55 * R()), k = TAU / L, p = R() * TAU;
      return { dx: Math.cos(a), dz: Math.sin(a), k, a: amps[i], w: Math.sqrt(G * k), p, ph: (Math.sqrt(G * k) * this.t + p) % TAU };
    });
    for (let i = 0; i < N; i++) { const c = this.comp[i]; if (c) this.u.uW.value[i].set(c.dx, c.dz, c.k, c.a); else this.u.uW.value[i].set(1, 0, 1, 0); }
  }
  setSwell({ H, c, L, bz, vp, wf, wb, mode, wild = 0, set = 0 }) {
    this.s = { H, c, L, bz, vp, wf, wb, mode, wild, set }; this.u.uWild.value = wild; this.u.uSatz.value = set; this.u.uRitt.value.set(1e6, 0, 1); this.u.uRit2.value.set(0, 0, 9);
    this.u.uS.value.set(H, c, L, bz); this.u.uS2.value.set(vp, wf, wb, mode);
  }
  tick(dt) {
    const R = this.u.uRitt.value, Q = this.u.uRit2.value; if (R.x < 1e6) { Q.x = Math.min(1, Q.x + dt / 2); R.y += R.z * Q.z * dt; }
    this.t += dt; this.ts += dt; this.u.uTs.value = this.ts; if (this.g) this.u.uGu.value.set(this.g.dx, this.g.dz, this.t * this.g.speed * 0.8, this.g.amt);
    this.comp.forEach((c, i) => { c.ph = (c.w * this.t + c.p) % TAU; this.u.uP.value[i] = c.ph; });
    if (this.fftOn) this.cpu.tick(this.t);
  }
  // Windsee am Ruhepunkt: Höhe h, Versatz X/Z, Ableitungen nach dem Ruhepunkt, Tempo des Teilchens
  raw(x, z, o) {
    if (this.fftOn && this.cpu.an) {
      this.cpu.sample(x, z, o);
      const n = this.env(x, z) * (this.map ? mix(0.06, 1, sstep(0, 1.6, -this.ground(x, z))) : 1) * this.sea(x, z);
      o.h *= n; o.X *= n; o.Z *= n; o.hx *= n; o.hz *= n; o.xx *= n; o.xz *= n; o.zz *= n; o.u *= n; o.v *= n; o.w *= n; return o;
    }
    let h = 0, X = 0, Z = 0, hx = 0, hz = 0, xx = 0, xz = 0, zz = 0, u = 0, v = 0, w = 0;
    for (const c of this.comp) {
      if (!c.a) continue; const th = c.k * (c.dx * x + c.dz * z) - c.ph, s = Math.sin(th), q = Math.cos(th), e = Math.exp(SHARP * (s - 1)), d = SWAY * c.a, g = c.a * SHARP * q * e, j = d * c.k * s, m = d * c.w * s;
      h += c.a * (e - MEAN); X += d * q * c.dx; Z += d * q * c.dz; hx += g * c.k * c.dx; hz += g * c.k * c.dz; xx -= j * c.dx * c.dx; xz -= j * c.dx * c.dz; zz -= j * c.dz * c.dz; u += m * c.dx; v += m * c.dz; w -= g * c.w;
    }
    const n = this.env(x, z) * (this.map ? mix(0.06, 1, sstep(0, 1.6, -this.ground(x, z))) : 1) * this.sea(x, z); o.h = h * n; o.X = X * n; o.Z = Z * n; o.hx = hx * n; o.hz = hz * n; o.xx = xx * n; o.xz = xz * n; o.zz = zz * n; o.u = u * n; o.v = v * n; o.w = w * n; return o;
  }
  // Ruhepunkt, dessen Wasser gerade bei x,z liegt
  rest(x, z, o = {}) {
    let a = x, b = z;
    for (let i = 0; i < 10; i++) { this.raw(a, b, o); const ex = x - a - o.X, ez = z - b - o.Z; if (ex * ex + ez * ez < 1e-6) break; const A = 1 + o.xx, B = o.xz, C = 1 + o.zz, D = A * C - B * B; if (Math.abs(D) < 1e-4) break; a += (C * ex - B * ez) / D; b += (A * ez - B * ex) / D; }
    o.x = a; o.z = b; return o;
  }
  // Verdichtung der Fläche: 1 in Ruhe, klein am Kamm. Unter der Schwelle bricht die Welle.
  capJ(part) {
    if (!part) return -9; const J = [], o = {}, a = {}, b = {}, map = this.map, F = this.F; this.map = this.F = null; let r = 11; const R = () => (r = r * 16807 % 2147483647) / 2147483647;
    // FFT-Schaum misst die Jacobi aus dem Versatz, Gerstner aus den Ableitungen. Die Schwelle folgt derselben Rechnung
    if (this.fftOn && this.cpu.an) { const h = 0.6; for (let i = 0; i < 6000; i++) { const x = R() * 4000, z = R() * 4000; this.raw(x, z, o); this.raw(x + h, z, a); this.raw(x, z + h, b); const xx = (a.X - o.X) / h, zx = (a.Z - o.Z) / h, xz = (b.X - o.X) / h, zz = (b.Z - o.Z) / h; J.push((1 + xx) * (1 + zz) - xz * zx); } }
    else for (let i = 0; i < 6000; i++) { this.raw(R() * 4000, R() * 4000, o); J.push((1 + o.xx) * (1 + o.zz) - o.xz * o.xz); }
    this.map = map; this.F = F; return J.sort((a, b) => a - b)[Math.floor(part * J.length)];
  }
  chop(x, z) { return this.rest(x, z, tr).h; }
  // Brandungswelle an Position x,z: Höhe h, Abstand vor dem Kamm d, Schaum f. rd: Richtung, in die sie bricht
  // reite: Welle n baut sich für den Reiter in zwei Sekunden bis zur Höhe H auf, wird steil, bricht ab der Stelle x und läuft von dort nach rd. Bricht sie schon, muss x ihre Brechkante sein, sonst spränge das Weißwasser
  reite(n, x, rd, H) { this.u.uRitt.value.set(n, x, rd); this.u.uRit2.value.set(0, H, this.s.vp); }
  swell(x, z, o = {}, ts = this.ts) {
    const S = this.s; o.h = 0; o.f = 0; o.d = 99; o.H = 0; o.xp = -999; o.zc = 0; o.rd = 1;
    if (S.mode < 0.5) return o;
    const s = z - S.c * ts, n = Math.floor(s / S.L + 0.5), W = S.wild, sin = Math.sin, r2 = fract(n * 0.7548777), r3 = fract(n * 0.5698403), v = W ? W * (5 * sin(x * 0.009 + n * 2.4) + 3 * sin(x * 0.023 - n * 1.7) + 10 * (r2 - 0.5)) : 0, d = s - n * S.L - v, zc = S.c * ts + n * S.L; // v: So weit läuft der Kamm hier vor oder hinterher
    const r = fract(n * 0.6180339), satzH = S.set ? mix(satz(n), dreier(n), S.set) : satz(n), bz = S.bz + S.set * 140 * (1.12 - satzH), /* kleine Wellen brechen später */ tb = (zc - bz) / S.c - W * (1.2 + 1.5 * sin(x * 0.013 + n * 3.1)), R = this.u.uRitt.value, Q = this.u.uRit2.value, ri = n === R.x, a = ri ? Q.x : 0;
    // Brechstellen: alle PEAK m eine, je Welle woanders. Von dort läuft das Weißwasser mit S.vp nach +x und langsamer nach -x, bis die ganze Welle gebrochen ist
    let brN = 0, nearN = 0, onN = 0, dn = 1e9, xp = 0, rd = 1; for (let i = Math.floor(x / PEAK) - 1, e = i + 3; i < e; i++) { const t = Math.max(0, tb - 2.5 * fract(n * 0.7548777 + i * 0.5698403)), q = (i + 0.6 * fract(n * 0.6180339 + i * 0.7548777)) * PEAK, re = x - q - S.vp * t, li = q - LINKS * t - x, g = Math.max(re, li), k = sstep(0, 3, t); brN = Math.max(brN, k * (1 - sstep(-7, 5, g))); nearN = Math.max(nearN, k * Math.exp(-((g / 16) ** 2))); if (g < dn) { dn = g; onN = k; rd = re >= li ? 1 : -1; xp = rd > 0 ? q + S.vp * t : q - LINKS * t; } }
    if (ri) { rd = R.z; xp = R.y + rd * Q.z * (ts - this.ts); } const dx = (x - xp) * rd;
    const flach = 0.3 + 0.25 * S.set, shoal = flach + (1 - flach) * sstep(S.bz - 170, S.bz + 10, zc), tiefe = this.map ? -this.ground(x, z) : 50, fade = mix(1 - sstep(-75, -8, zc), 1 - sstep(-50, -8, zc), a), on = Math.max(a, onN);
    const grund = sstep(0.1, 1.6, tiefe), Hv = S.H * satzH * (0.94 + 0.12 * r) * (1 + W * (0.14 * sin(x * 0.017 + n * 1.9) + 0.1 * sin(x * 0.041 - n * 2.6) + 0.45 * (r3 - 0.5))) * shoal;
    const luecke = W ? mix(1, sstep(-0.5, 0.1, sin(x * 0.019 + n * 2.9) + 0.6 * sin(x * 0.047 + n * 1.3) + 0.25), W) : 1, flachBr = sstep(0, 3, tb) * (1 - sstep(0.55, 0.8, tiefe / Hv)); /* zu flach für ihre Höhe: Da bricht sie überall */
    const br = mix(Math.max(brN * luecke, flachBr), 1 - sstep(-7, 5, dx), a), near = mix(nearN, Math.exp(-((dx / 16) ** 2)), a), Hn = Hv * fade * mix(1, 0.5, br) * grund;
    // Die gerittene Welle: an der Brechkante am höchsten und steil, zur Schulter hin läuft sie aus
    const H = mix(Hn, Q.y * fade * mix(1, 0.6, br) * mix(1, 0.5, sstep(16, 80, dx)) * sstep(0, 0.9, tiefe), a), tasche = Math.exp(-((Math.max(0, dx - 16) / 24) ** 2));
    const wf = mix(mix(S.wf * mix(1.5, 1, near), S.wf * 0.75, br), mix(mix(S.wf * 1.2, Math.max(2.2, 1.25 * H), tasche), S.wf * 0.75, br), a), p = d > 0 ? Math.exp(-((d / wf) ** 2)) : Math.exp(-((d / S.wb) ** 2));
    o.h = H * p - H * 0.13 * Math.exp(-(((d - 2.3 * S.wf) / (1.3 * S.wf)) ** 2));
    o.d = d; o.H = H; o.xp = xp; o.zc = zc + v; o.n = n; o.rd = rd; o.wf = wf; o.on = on;
    o.f = br * sstep(wf * 2, wf * 0.6, d) * (d > 0 ? 1 : Math.exp(d / 9)) * (1 - sstep(-32, -8, zc)); // das Weißwasser rollt fast bis an den Strand
    return o;
  }
  height(x, z) { const q = this.rest(x, z, tr); return q.h + this.swell(q.x, q.z, tmp).h + this.shore(q.x, q.z); }
  // Strömung der Windsee in tiefe m unter der Oberfläche: Die Kreisbahnen der Teilchen werden nach unten kleiner, kurze Wellen reichen kaum hinab
  strom(x, z, tiefe, o) {
    const q = this.rest(x, z, tr); let u = 0, v = 0, w = 0;
    if (this.fftOn && this.cpu.an) { const fade = Math.exp(-tiefe * 0.35); o.u = q.u * fade; o.v = q.v * fade; o.w = q.w * fade; }
    else { for (const c of this.comp) { if (!c.a) continue; const th = c.k * (c.dx * q.x + c.dz * q.z) - c.ph, s = Math.sin(th), e = Math.exp(-c.k * tiefe), m = SWAY * c.a * c.w * s * e; u += m * c.dx; v += m * c.dz; w -= c.a * SHARP * Math.cos(th) * Math.exp(SHARP * (s - 1)) * c.w * e; }
      const n = this.env(q.x, q.z) * (this.map ? mix(0.06, 1, sstep(0, 1.6, -this.ground(q.x, q.z))) : 1) * this.sea(q.x, q.z); o.u = u * n; o.v = v * n; o.w = w * n; }
    const S = this.s; if (S.mode === 1) { const h = this.swell(q.x, q.z, tmp).h; o.w += (this.swell(q.x, q.z, tmp, this.ts + 0.03).h - h) / 0.03 * Math.exp(-tiefe / (2.2 * S.wf)); } /* auch die lange Brandungswelle hebt und senkt das Wasser */ return o;
  }
  // Höhe in t Sekunden: Die Brandungswelle wandert bis dahin weiter
  ahead(x, z, t) { const q = this.rest(x, z, tr); return q.h + this.swell(q.x, q.z, tmp, this.ts + t).h + this.shore(q.x, q.z); }
  // Wie ahead, nur läuft auch die Windsee weiter: auf eine Sekunde im Voraus stimmt es auf gut 10 cm
  voraus(x, z, t) { if (this.fftOn) { const t0 = this.t; this.t += t; this.cpu.tick(this.t); const h = this.ahead(x, z, t); this.t = t0; this.cpu.tick(this.t); return h; } for (const c of this.comp) c.ph += c.w * t; const h = this.ahead(x, z, t); for (const c of this.comp) c.ph -= c.w * t; return h; }
  // Alles, was ein Körper vom Wasser spürt: Höhe h, Neigung sx/sz, Strömung vx/vz und ht, die Änderung der Höhe am festen Ort
  surface(x, z, o = {}) {
    const q = this.rest(x, z, tr), e = 0.35, S = this.s, a = this.swell(q.x, q.z, tmp), h = a.h, f = a.f, gx = (this.swell(q.x + e, q.z, tmp).h - this.swell(q.x - e, q.z, tmp).h) / (2 * e), gz = (this.swell(q.x, q.z + e, tmp).h - this.swell(q.x, q.z - e, tmp).h) / (2 * e), st = S.mode === 1 ? (this.swell(q.x, q.z, tmp, this.ts + 0.03).h - h) / 0.03 : 0;
    const A = 1 + q.xx, B = q.xz, C = 1 + q.zz, D = A * C - B * B, r = this.shore(q.x, q.z), hx = q.hx + gx + (r ? (this.shore(q.x + e, q.z) - r) / e : 0), hz = q.hz + gz + (r ? (this.shore(q.x, q.z + e) - r) / e : 0);
    o.h = q.h + h + r; o.sx = (C * hx - B * hz) / D; o.sz = (A * hz - B * hx) / D; o.ht = q.w + st - o.sx * q.u - o.sz * q.v;
    if (this.fftOn) { const d = 0.01; o.sx = (this.height(x + d, z) - this.height(x - d, z)) / (2 * d); o.sz = (this.height(x, z + d) - this.height(x, z - d)) / (2 * d); }
    o.vx = q.u; o.vz = q.v + (S.mode === 1 ? h * 1.1 + f * S.c * 0.45 : 0); return o; // in der Brandung schiebt die Welle selbst, das Weißwasser am stärksten
  }
}
const tmp = {}, tr = {};
// Wellen kommen in Sätzen: ein paar große hintereinander, dazwischen kleinere. Anteil der vollen Höhe für Welle n
export const satz = n => 0.7 + 0.42 * (0.5 + 0.5 * Math.cos(TAU * (n / 6.5 + 0.1))) ** 0.8;

// Sets wie an der Atlantikküste: drei große Wellen, davor und danach je eine mittlere, dann zwei kleine
export const dreier = n => 0.46 + 0.66 * sstep(-0.6, 0.6, Math.cos(TAU * n / 7));

export const SHORE_GLSL = /* glsl */`
uniform sampler2D uDt; uniform vec4 uDb,uSh; uniform float uTs;
float ground(vec2 p){ return texture2D(uDt,clamp((p-uDb.xy)/uDb.zw,.002,.998)).r; }
float swash(vec2 p,float d){ float f=uSh.y*uTs+uSh.z*max(d,0.)+1.4*sin(p.x*.013+p.y*.017)+.8*sin(p.x*.047-p.y*.039); return .5+.5*sin(f+.6*sin(f)); }
float shore(vec2 p){ float d=-ground(p); if(d>1.4||uSh.x<=0.) return 0.; float s=swash(p,d);
  return uSh.x*((s-.35)*(1.-smoothstep(.15,1.2,d))+.9*s*s*s*s*smoothstep(0.,.2,d)*(1.-smoothstep(.45,1.3,d))); }`;
export const WAVE_GLSL = /* glsl */`
uniform vec4 uW[${N}]; uniform float uP[${N}]; uniform vec4 uS, uS2; uniform vec4 uGu,uWb; uniform sampler2D uWf; uniform float uDk,uWild,uSatz; uniform vec3 uRitt,uRit2;
${SHORE_GLSL}
// Windfeld: Wind am Wasser, Wind oben, Unruhe, Wellenhöhe
vec4 windf(vec2 p){ return texture2D(uWf,clamp((vec2(dot(p,vec2(-uGu.y,uGu.x)),dot(p,uGu.xy))-uWb.yx)/uWb.wz,0.,1.)); }
float gust(vec2 p){ float a=dot(p,uGu.xy)-uGu.z, b=dot(p,vec2(-uGu.y,uGu.x));
  float g=smoothstep(.1,.8,sin(a*.023+1.7*sin(b*.019))*.55+sin(a*.041-b*.027+2.1)*.45);
  return mix(g,smoothstep(-.2,.9,sin(a*.105+1.3*sin(b*.083))*.5+sin(a*.068+b*.121+1.)*.5),windf(p).b*.55); }
// x: Höhe, y: Schaum, w: Nähe zur Brechkante
// e: Abstand vor dem Kamm, Höhe, Breite der Front, Abstand zur Brechkante (99, solange die Welle nicht bricht)
vec4 swellE(vec2 p,out vec4 e){ e=vec4(0.,0.,1.,99.);
  if(uS2.w<.5) return vec4(0.);
  float s=p.y-uS.y*uTs, n=floor(s/uS.z+.5), d=s-n*uS.z-uWild*(5.*sin(p.x*.009+n*2.4)+3.*sin(p.x*.023-n*1.7)+10.*(fract(n*.7548777)-.5)), zc=uS.y*uTs+n*uS.z;
  float r=fract(n*.6180339), sH=mix(.7+.42*pow(.5+.5*cos(6.2831853*(n/6.5+.1)),.8),.46+.66*smoothstep(-.6,.6,cos(6.2831853*n/7.)),uSatz), tb=(zc-uS.w-uSatz*140.*(1.12-sH))/uS.y-uWild*(1.2+1.5*sin(p.x*.013+n*3.1)), ri=1.-step(.5,abs(n-uRitt.x)), a=ri*uRit2.x, dR=(p.x-uRitt.y)*uRitt.z;
  float brN=0.,nearN=0.,lipN=0.,dN=99.,i0=floor(p.x/${PEAK}.)-1.; for(int j=0;j<3;j++){ float i=i0+float(j), t=max(0.,tb-2.5*fract(n*.7548777+i*.5698403)), q=(i+.6*fract(n*.6180339+i*.7548777))*${PEAK}., g=max(p.x-q-uS2.x*t,q-${LINKS}.*t-p.x), k=smoothstep(0.,3.,t);
    brN=max(brN,k*(1.-smoothstep(-7.,5.,g))); nearN=max(nearN,k*exp(-g*g/256.)); lipN=max(lipN,k*smoothstep(-9.,-1.,g)*smoothstep(13.,2.,g)); dN=min(dN,mix(99.,g,k)); }
  float flach=.3+.25*uSatz, shoal=flach+(1.-flach)*smoothstep(uS.w-170.,uS.w+10.,zc), fade=mix(1.-smoothstep(-75.,-8.,zc),1.-smoothstep(-50.,-8.,zc),a), tiefe=-ground(p);
  float Hv=uS.x*sH*(.94+.12*r)*(1.+uWild*(.14*sin(p.x*.017+n*1.9)+.1*sin(p.x*.041-n*2.6)+.45*(fract(n*.5698403)-.5)))*shoal;
  float br=mix(max(brN*mix(1.,smoothstep(-.5,.1,sin(p.x*.019+n*2.9)+.6*sin(p.x*.047+n*1.3)+.25),uWild),smoothstep(0.,3.,tb)*(1.-smoothstep(.55,.8,tiefe/Hv))),1.-smoothstep(-7.,5.,dR),a), near=mix(nearN,exp(-dR*dR/256.),a);
  float H=mix(Hv*fade*mix(1.,.5,br)*smoothstep(.1,1.6,tiefe),uRit2.y*fade*mix(1.,.6,br)*mix(1.,.5,smoothstep(16.,80.,dR))*smoothstep(0.,.9,tiefe),a);
  float ta=max(0.,dR-16.)/24., wf=mix(mix(uS2.y*mix(1.5,1.,near),uS2.y*.75,br),mix(mix(uS2.y*1.2,max(2.2,1.25*H),exp(-ta*ta)),uS2.y*.75,br),a), q=d>0.?exp(-d*d/(wf*wf)):exp(-d*d/(uS2.z*uS2.z));
  float e2=(d-2.3*uS2.y)/(1.3*uS2.y);
  float weit=1.-smoothstep(-32.,-8.,zc), lip=mix(lipN,smoothstep(-9.,-1.,dR)*smoothstep(13.,2.,dR),a)*smoothstep(1.,2.,H);
  float f=br*smoothstep(wf*2.,wf*.6,d)*(d>0.?1.:max(exp(d/9.),.88*exp(d/22.)))*weit; /* der Schaum, der hinter dem Brecher liegen bleibt, ist nur Bild: Die Physik schiebt dort nicht */
  f=max(f, lip*smoothstep(.9,1.,q)*.9); f=max(f, a*smoothstep(45.,8.,dR)*smoothstep(.95,1.,q)*(.35+.25*sin(p.x*1.3+uTs*3.)*sin(p.x*.37-uTs))); // vor der Lippe fiedert der Kamm
  e=vec4(d,H,wf,mix(dN,dR,a));
  return vec4(H*q-H*.13*exp(-e2*e2), f, 0., near*q*step(1.,H));
}
vec4 swell(vec2 p){ vec4 e; return swellE(p,e); }
// Windsee am Ruhepunkt p. o: Höhe und Ableitungen, D: Versatz, G: Ableitungen des Versatzes (xx, xz, zz). Zurück kommt, wie hoch die See hier steht (Hüllkurve, Ufer, Seeweg)
float chop(vec2 p,float dist,out vec3 o,out vec2 D,out vec3 G){
  o=vec3(0.); D=vec2(0.); G=vec3(0.);
  for(int i=0;i<${N};i++){ vec4 w=uW[i]; float a=w.w*exp(-dist*w.z*uDk);
    float th=w.z*dot(w.xy,p)-uP[i], s=sin(th), c=cos(th), e=exp(${SHARP}*(s-1.)), d=${SWAY.toFixed(3)}*a;
    o.x+=a*(e-${MEAN}); o.yz+=a*${SHARP}*c*e*w.z*w.xy; D+=d*c*w.xy; G-=d*w.z*s*vec3(w.x*w.x,w.x*w.y,w.y*w.y); }
  float n=.86+.3*sin(p.x*.021+p.y*.013-uTs*.09)*sin(p.y*.024-p.x*.011+uTs*.07); n*=mix(.06,1.,smoothstep(0.,1.6,-ground(p)))*windf(p).a; o*=n; D*=n; G*=n; return n;
}`;
