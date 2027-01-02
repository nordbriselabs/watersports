// CPU-FFT der Windsee: dieselbe Kaskade wie auf der Grafikkarte, damit das Brett auf den sichtbaren Wellen liegt.
import { G, TAU } from './mathe.js';
import { baueH0, kaskadenFuer, wellenzahl } from './spektrum.js';

const bitrev = (n, bits) => { let r = 0; for (let i = 0; i < bits; i++) { r = (r << 1) | (n & 1); n >>= 1; } return r; };

function fft1(re, im, n, inv) {
  const bits = Math.log2(n);
  for (let i = 0; i < n; i++) { const j = bitrev(i, bits); if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1, ang = (inv ? TAU : -TAU) / len, wr0 = Math.cos(ang), wi0 = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let wr = 1, wi = 0;
      for (let j = 0; j < half; j++) {
        const a = i + j, b = a + half, tr = wr * re[b] - wi * im[b], ti = wr * im[b] + wi * re[b];
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const nr = wr * wr0 - wi * wi0; wi = wr * wi0 + wi * wr0; wr = nr;
      }
    }
  }
}

function fft2(re, im, N, inv) {
  const r = new Float32Array(N), m = new Float32Array(N);
  for (let y = 0; y < N; y++) { const o = y * N; for (let x = 0; x < N; x++) { r[x] = re[o + x]; m[x] = im[o + x]; } fft1(r, m, N, inv); for (let x = 0; x < N; x++) { re[o + x] = r[x]; im[o + x] = m[x]; } }
  for (let x = 0; x < N; x++) { for (let y = 0; y < N; y++) { r[y] = re[y * N + x]; m[y] = im[y * N + x]; } fft1(r, m, N, inv); for (let y = 0; y < N; y++) { re[y * N + x] = r[y]; im[y * N + x] = m[y]; } }
}

class Kaskade {
  constructor(N, spec) {
    this.N = N; this.L = spec.L; this.k0 = spec.k0; this.k1 = spec.k1;
    this.h0 = null; this.om = null; this.t = 1e9;
    const n = N * N; this.h = new Float32Array(n); this.dx = new Float32Array(n); this.dz = new Float32Array(n);
    this.hx = new Float32Array(n); this.hz = new Float32Array(n); this.xx = new Float32Array(n); this.xz = new Float32Array(n); this.zz = new Float32Array(n);
    this.u = new Float32Array(n); this.v = new Float32Array(n); this.w = new Float32Array(n);
    this.re = new Float32Array(n); this.im = new Float32Array(n);
  }
  setzen(h0, om) { this.h0 = h0; this.om = om; this.t = 1e9; }
  ifftFeld(fuellen, ziel) {
    const { N, re, im } = this; re.fill(0); im.fill(0); fuellen(re, im); fft2(re, im, N, true); ziel.set(re);
  }
  evolve(t, chop) {
    if (Math.abs(t - this.t) < 1e-7) return; this.t = t;
    const { N, L, h0, om } = this, n = N * N;
    const Hre = this.Hre ||= new Float32Array(n), Him = this.Him ||= new Float32Array(n);
    const Wre = this.Wre ||= new Float32Array(n), Wim = this.Wim ||= new Float32Array(n);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const id = j * N + i, i2 = ((N - i) % N), j2 = ((N - j) % N), id2 = j2 * N + i2;
      const ww = om[id], w = ww * t, c = Math.cos(w), s = Math.sin(w);
      const ar = h0[id * 2], ai = h0[id * 2 + 1], br = h0[id2 * 2], bi = -h0[id2 * 2 + 1];
      const Are = ar * c - ai * s, Aim = ar * s + ai * c, Bre = br * c + bi * s, Bim = -br * s + bi * c;
      Hre[id] = Are + Bre; Him[id] = Aim + Bim;
      Wre[id] = ww * (-Aim + Bim); Wim[id] = ww * (Are - Bre); // ḣ = iω A − iω B
    }
    this.ifftFeld((re, im) => { re.set(Hre); im.set(Him); }, this.h);
    this.ifftFeld((re, im) => {
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const id = j * N + i, kx = wellenzahl(i, N, L), kz = wellenzahl(j, N, L), k = Math.hypot(kx, kz) || 1;
        const hr = Hre[id], hi = Him[id]; re[id] = hi * kx / k * chop; im[id] = -hr * kx / k * chop;
      }
    }, this.dx);
    this.ifftFeld((re, im) => {
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const id = j * N + i, kx = wellenzahl(i, N, L), kz = wellenzahl(j, N, L), k = Math.hypot(kx, kz) || 1;
        const hr = Hre[id], hi = Him[id]; re[id] = hi * kz / k * chop; im[id] = -hr * kz / k * chop;
      }
    }, this.dz);
    this.ifftFeld((re, im) => { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const id = j * N + i, kx = wellenzahl(i, N, L); re[id] = -Him[id] * kx; im[id] = Hre[id] * kx; } }, this.hx);
    this.ifftFeld((re, im) => { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const id = j * N + i, kz = wellenzahl(j, N, L); re[id] = -Him[id] * kz; im[id] = Hre[id] * kz; } }, this.hz);
    this.ifftFeld((re, im) => {
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const id = j * N + i, kx = wellenzahl(i, N, L), kz = wellenzahl(j, N, L), k = Math.hypot(kx, kz) || 1;
        re[id] = Hre[id] * kx * kx / k * chop; im[id] = Him[id] * kx * kx / k * chop;
      }
    }, this.xx);
    this.ifftFeld((re, im) => {
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const id = j * N + i, kx = wellenzahl(i, N, L), kz = wellenzahl(j, N, L), k = Math.hypot(kx, kz) || 1;
        re[id] = Hre[id] * kx * kz / k * chop; im[id] = Him[id] * kx * kz / k * chop;
      }
    }, this.xz);
    this.ifftFeld((re, im) => {
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const id = j * N + i, kx = wellenzahl(i, N, L), kz = wellenzahl(j, N, L), k = Math.hypot(kx, kz) || 1;
        re[id] = Hre[id] * kz * kz / k * chop; im[id] = Him[id] * kz * kz / k * chop;
      }
    }, this.zz);
    this.ifftFeld((re, im) => { re.set(Wre); im.set(Wim); }, this.w);
    this.ifftFeld((re, im) => {
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const id = j * N + i, kx = wellenzahl(i, N, L), kz = wellenzahl(j, N, L), k = Math.hypot(kx, kz) || 1;
        re[id] = Wim[id] * kx / k * chop; im[id] = -Wre[id] * kx / k * chop;
      }
    }, this.u);
    this.ifftFeld((re, im) => {
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const id = j * N + i, kx = wellenzahl(i, N, L), kz = wellenzahl(j, N, L), k = Math.hypot(kx, kz) || 1;
        re[id] = Wim[id] * kz / k * chop; im[id] = -Wre[id] * kz / k * chop;
      }
    }, this.v);
  }
  probe(feld, x, z) {
    const N = this.N, u = ((x / this.L) % 1 + 1) % 1 * N, v = ((z / this.L) % 1 + 1) % 1 * N;
    const i = Math.floor(u), j = Math.floor(v), fx = u - i, fz = v - j, i1 = (i + 1) % N, j1 = (j + 1) % N;
    const a = feld[j * N + i], b = feld[j * N + i1], c = feld[j1 * N + i], d = feld[j1 * N + i1];
    return (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + d * fx) * fz;
  }
}

export class CpuOzean {
  constructor() { this.an = false; this.N = 64; this.kaskaden = []; this.chop = 0.78; this.t = 0; }
  bauen(N, nKas, wind, ang, Hs, Lp, seed = 7) {
    this.N = N; this.an = true; this.wind = wind; this.ang = ang; this.Hs = Hs; this.Lp = Lp; this.chop = Hs > 1.4 ? 0.42 : Hs > 0.9 ? 0.5 : 0.62;
    const specs = kaskadenFuer(nKas); this.kaskaden = specs.map(s => new Kaskade(N, s));
    specs.forEach((s, i) => { const { h0, om } = baueH0(N, s.L, s.k0, s.k1, wind, ang, Hs, Lp, seed + i * 17); this.kaskaden[i].setzen(h0, om); });
    this.t = 1e9; this.tick(0);
    let sum = 0, n = 0; const o = {};
    for (let j = 0; j < 24; j++) for (let i = 0; i < 24; i++) { this.sample(i * 7.3, j * 5.1, o); sum += o.h * o.h; n++; }
    const ist = 4 * Math.sqrt(sum / n), s = Math.max(0.05, Hs) * (Hs > 1.4 ? 0.34 : Hs > 0.9 ? 0.60 : 0.78) / Math.max(ist, 1e-4);
    // Nach dem Skalieren die Felder neu rechnen. Sonst bleibt die See bei t = 0 auf der unskalierten Höhe, und der nächste Tick auf 0 wird übersprungen
    if (Math.abs(s - 1) > 0.02) { for (const k of this.kaskaden) { for (let i = 0; i < k.h0.length; i++) k.h0[i] *= s; k.t = 1e9; } this.t = 1e9; this.tick(0); }
  }
  aus() { this.an = false; }
  tick(t) { if (!this.an) return; this.t = t; for (const k of this.kaskaden) k.evolve(t, this.chop); }
  sample(x, z, o) {
    let h = 0, X = 0, Z = 0, hx = 0, hz = 0, xx = 0, xz = 0, zz = 0, u = 0, v = 0, w = 0;
    for (const k of this.kaskaden) {
      h += k.probe(k.h, x, z); X += k.probe(k.dx, x, z); Z += k.probe(k.dz, x, z);
      hx += k.probe(k.hx, x, z); hz += k.probe(k.hz, x, z);
      xx += k.probe(k.xx, x, z); xz += k.probe(k.xz, x, z); zz += k.probe(k.zz, x, z);
      u += k.probe(k.u, x, z); v += k.probe(k.v, x, z); w += k.probe(k.w, x, z);
    }
    o.h = h; o.X = X; o.Z = Z; o.hx = hx; o.hz = hz; o.xx = xx; o.xz = xz; o.zz = zz; o.u = u; o.v = v; o.w = w; return o;
  }
  hoehe(x, z) { const o = {}; this.sample(x, z, o); return o.h; }
}
