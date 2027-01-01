// JONSWAP-Spektrum der Windsee, aufgeteilt auf Kaskaden. Dieselben Zahlen gelten für Bild und Physik.
import { G, TAU } from './mathe.js';

export const KASKADE = [
  { L: 173, k0: 0, k1: 0.18 },
  { L: 47, k0: 0.18, k1: 0.72 },
  { L: 13.7, k0: 0.72, k1: 4.2 },
];

const hash = (i, j, s) => {
  let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
};
const gauss = (i, j, s) => {
  const u = Math.max(1e-7, hash(i, j, s)), v = hash(i, j, s + 19);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v);
};

export function jonswap(omega, wp, alpha, gamma) {
  if (omega < 1e-4) return 0;
  const sig = omega <= wp ? 0.07 : 0.09;
  const r = Math.exp(-((omega - wp) ** 2) / (2 * sig * sig * wp * wp));
  return alpha * G * G / omega ** 5 * Math.exp(-1.25 * (wp / omega) ** 4) * gamma ** r;
}

export function wellenzahl(i, N, L) {
  const n = i < N / 2 ? i : i - N;
  return TAU * n / L;
}

// h0 für eine Kaskade. wind: m/s, ang: Windrichtung, Hs: signifikante Höhe, Lp: Länge der Hauptwelle
export function baueH0(N, L, k0, k1, wind, ang, Hs, Lp, seed = 7) {
  const h0 = new Float32Array(N * N * 2), om = new Float32Array(N * N);
  const U = Math.max(2.5, wind), wp = Math.sqrt(TAU * G / Math.max(Lp, 2.2));
  const alpha = 0.076 * (U * U / (Math.max(Lp, 8) * G)) ** 0.22, gamma = 3.3;
  const wx = Math.cos(ang), wz = Math.sin(ang), dk = TAU / L;
  let m0 = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const kx = wellenzahl(i, N, L), kz = wellenzahl(j, N, L), k = Math.hypot(kx, kz), id = j * N + i;
    om[id] = k > 1e-6 ? Math.sqrt(G * k) : 0;
    if (k < 1e-5 || k < k0 || k >= k1) continue;
    const omega = om[id], S = jonswap(omega, wp, alpha, gamma);
    const dwdk = 0.5 * Math.sqrt(G / k), Sk = S * dwdk / k;
    const c = (kx * wx + kz * wz) / k, spread = Math.max(0, c) ** 2 * 0.92 + 0.08;
    const kurz = Math.exp(-k * k * 0.16), P = Math.max(0, Sk * spread * kurz);
    const amp = Math.sqrt(P * dk * dk * 0.5);
    h0[id * 2] = gauss(i, j, seed) * amp;
    h0[id * 2 + 1] = gauss(i, j, seed + 3) * amp;
    m0 += P * dk * dk;
  }
  const ziel = Math.max(0.02, Hs) / 4, ist = Math.sqrt(Math.max(m0, 1e-10)), s = ziel / ist;
  for (let i = 0; i < h0.length; i++) h0[i] *= s;
  return { h0, om };
}

export function kaskadenFuer(n) {
  return KASKADE.slice(0, Math.max(1, Math.min(3, n)));
}
