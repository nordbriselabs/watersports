// Windfeld eines Reviers: Wo bremst das Land den Wind, wo liegt ein Windloch, wie böig ist es und wie weit konnten die Wellen anlaufen?
// Das Raster ist in den Wind gedreht und wird einmal von Luv nach Lee durchlaufen. Jede Zeile kennt nur die davor:
// Über Land bremst die Rauigkeit, über Wasser erholt sich der Wind. Hinter Wald, Häusern und Dünen liegt ein Windschatten, der nach
// etwa 20 Höhen verschwunden ist (Messungen an Windschutzhecken: in 5 Höhen Abstand halber Wind, in 10 drei Viertel, in 20 fast alles).
const C = 14, RAND = 420, VOLL = 3000; // Maschenweite, Vorlauf in Luv, Seeweg der offenen See in m
const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
// Landart 0 offen, 1 Wald, 2 Kies und Sand, 3 bebaut, 4 Wasser, 5 Gebüsch: Wind über dieser Fläche, Unruhe, Höhe und Dichte des Bewuchses
const ART = [[0.8, 0.42, 0, 0], [0.55, 1, 14, 0.72], [0.88, 0.3, 0, 0], [0.62, 0.85, 6, 0.5], [1, 0.1, 0, 0], [0.72, 0.65, 3.4, 0.5]];

// Höhe und Landart rund ums Revier, einmal je Spot. boden(x, z): Höhe über dem Wasser, art(x, z): Landart, baum: Höhe des Waldes
export function rauigkeit(boden, art, [x0, x1, z0, z1], baum = 14) {
  x0 -= RAND; z0 -= RAND; const nx = Math.ceil((x1 + RAND - x0) / C), nz = Math.ceil((z1 + RAND - z0) / C), h = new Float32Array(nx * nz), k = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + (i + 0.5) * C, z = z0 + (j + 0.5) * C, y = boden(x, z), a = art(x, z); h[j * nx + i] = Math.min(Math.max(y, 0), 14); k[j * nx + i] = y < 0.05 ? 4 : a === 4 ? 0 : a; }
  return { x0, z0, nx, nz, h, k, baum };
}

// Feld für die Windrichtung (dx, dz). see: Seeweg in m, nach dem die Wellen ihre volle Höhe haben
// ruhe(x, z): Anteil der Wellen, der hinter Sandbänken noch ankommt, die das Windfeld nicht kennt
export function windfeld(R, [x0, x1, z0, z1], dx, dz, see, ruhe) {
  const ecken = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]], A = ecken.map(([x, z]) => x * dx + z * dz), B = ecken.map(([x, z]) => -x * dz + z * dx), a0 = Math.min(...A), b0 = Math.min(...B), na = Math.ceil((Math.max(...A) - a0) / C), nb = Math.ceil((Math.max(...B) - b0) / C), vor = Math.ceil(RAND / C);
  const T = Array.from({ length: 6 }, () => new Float32Array(nb)), [f, g, tu, fe, h0, hd] = T, hk = new Float32Array(nb), z = new Float32Array(nb), out = Array.from({ length: 4 }, () => new Float32Array(na * nb));
  const zelle = (i, j) => { const a = a0 + (i + 0.5) * C, b = b0 + (j + 0.5) * C, x = a * dx - b * dz, y = a * dz + b * dx, u = Math.min(R.nx - 1, Math.max(0, Math.floor((x - R.x0) / C))), v = Math.min(R.nz - 1, Math.max(0, Math.floor((y - R.z0) / C))); return v * R.nx + u; };
  const quer = r => { z.set(r); for (let j = 0; j < nb; j++) r[j] = z[j] * 0.8 + (z[Math.max(0, j - 1)] + z[Math.min(nb - 1, j + 1)]) * 0.1; }; // Wirbel mischen seitlich
  for (let i = -vor; i < na; i++) {
    for (let j = 0; j < nb; j++) {
      const q = zelle(i, j), art = R.k[q], [e, t, hoch, dicht] = ART[art], wasser = art === 4, ob = art === 1 ? R.baum : hoch, top = R.h[q] + ob;
      if (i === -vor) { f[j] = e; g[j] = 1 - (1 - e) * 0.45; tu[j] = t; fe[j] = wasser ? VOLL : 0; }
      f[j] += (e - f[j]) * (1 - Math.exp(-C / (wasser ? 240 : 170))); g[j] += (1 - (1 - e) * 0.45 - g[j]) * (1 - Math.exp(-C / 420)); tu[j] += (t - tu[j]) * (1 - Math.exp(-C / (wasser ? 320 : 150))); fe[j] = wasser ? fe[j] + C : 0;
      hd[j] += C; if (top > 0.5 && top >= h0[j] - hd[j] / 14) { h0[j] = top; hd[j] = 0; hk[j] = (ob * dicht + R.h[q] * 0.4) / top; }
      if (i < 0) continue; const o = i * nb + j, D = h0[j] ? hk[j] * Math.exp(-((hd[j] / h0[j] / 11) ** 1.5)) : 0;
      out[0][o] = f[j] * (1 - D); out[1][o] = g[j] * (1 - D * ss(0.2, 1.2, h0[j] / 18)); out[2][o] = Math.min(1, tu[j] + 0.6 * D); out[3][o] = Math.min(1, Math.sqrt(fe[j] / see));
    }
    quer(f); quer(g); quer(tu); quer(fe);
  }
  for (let j = 0; j < nb; j++) { let top = 0, d = 0, k = 0; for (let i = na - 1; i >= 0; i--) { const q = zelle(i, j), a = R.k[q], ob = a === 1 ? R.baum : ART[a][2]; d += C; if (ob && ob >= top - d / 6) { top = ob; d = 0; k = ART[a][3]; } if (top) out[0][i * nb + j] *= 1 - 0.3 * k * Math.exp(-d / (3 * top)); } } // vor einem Hindernis staut sich der Wind
  for (const r of out) for (let n = 0; n < 2; n++) { const w = r.slice(); for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) { const o = i * nb + j, l = j ? o - 1 : o, m = j < nb - 1 ? o + 1 : o, u = i ? o - nb : o, v = i < na - 1 ? o + nb : o; r[o] = w[o] * 0.4 + (w[l] + w[m] + w[u] + w[v]) * 0.15; } }
  if (ruhe) for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) { const a = a0 + (i + 0.5) * C, b = b0 + (j + 0.5) * C; out[3][i * nb + j] *= ruhe(a * dx - b * dz, a * dz + b * dx); }
  // Die gewählte Windstärke gilt draußen auf dem Wasser, wo es am besten weht
  const frei = []; for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) if (R.k[zelle(i, j)] === 4) frei.push(out[0][i * nb + j]); frei.sort((a, b) => a - b); const n = 1 / (frei[Math.floor(frei.length * 0.85)] || 1), d = new Uint8Array(na * nb * 4);
  for (let o = 0; o < na * nb; o++) { d[o * 4] = 255 * Math.min(1, Math.max(0.25, out[0][o] * n)); d[o * 4 + 1] = 255 * Math.min(1, Math.max(0.3, out[1][o])); d[o * 4 + 2] = 255 * out[2][o]; d[o * 4 + 3] = 255 * out[3][o]; }
  return { d, na, nb, a0, b0, wa: na * C, wb: nb * C, dx, dz };
}
// Kanal k an der Stelle x, z (0 Wind am Wasser, 1 Wind in 18 m Höhe, 2 Unruhe, 3 Wellenhöhe), jeweils 0 bis 1. Rechnet wie die Grafikkarte
export function lies(F, x, z, k) {
  const c = v => Math.min(1, Math.max(0, v)), u = c((-x * F.dz + z * F.dx - F.b0) / F.wb) * F.nb - 0.5, v = c((x * F.dx + z * F.dz - F.a0) / F.wa) * F.na - 0.5, i = Math.max(0, Math.floor(u)), j = Math.max(0, Math.floor(v)), i1 = Math.min(F.nb - 1, i + 1), j1 = Math.min(F.na - 1, j + 1), p = Math.max(0, u - i), q = Math.max(0, v - j), d = F.d, n = F.nb;
  return ((d[(j * n + i) * 4 + k] * (1 - p) + d[(j * n + i1) * 4 + k] * p) * (1 - q) + (d[(j1 * n + i) * 4 + k] * (1 - p) + d[(j1 * n + i1) * 4 + k] * p) * q) / 255;
}
