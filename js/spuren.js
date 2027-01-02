// Spuren auf dem Wasser: Kielwasser und Gischt am Board, dazu die Gischt, die der Wind von den Kämmen reißt
import { clamp, rr, sstep } from './mathe.js';
import { cfg, kf } from './einstellungen.js';

export function spuren(lage, { water, waves, puff }) {
  let wk = 0; const sd = {};
  // Kielwasser und Kantengischt. fx, fz: Fahrtrichtung
  function wakeFx(dt, fx, fz) {
    const { P, st, craft } = lage; const v = P.u, ln = { wind: 1, kite: craft.direct ? 0.75 : 0.5, wing: 0.7 }[cfg.sport]; if (v < 0.7) return; const foil = P.foil > 0.5, bx = P.x - fx * ln * 0.8, bz = P.z - fz * ln * 0.8, k = clamp(v / 9, 0, 1); wk += dt * (foil ? 14 : 34);
    while (wk > 1) { wk--; if (foil) water.spawn(bx, bz, rr(0.1), rr(0.1), 0.14, 0.32, 1.6); else { const o = 0.2 + 0.34 * k; for (const s of [-1, 1]) water.spawn(bx + fz * s * 0.16, bz - fx * s * 0.16, fz * s * o, -fx * s * o, 0.17 + 0.1 * k, 0.55 + 0.35 * k, 2.1); if (v > 4) water.spawn(bx, bz, 0, 0, 0.26, 0.85, 1.5); } }
    if (foil && (cfg.sport === 'wing' || kf()) && Math.random() < dt * 18 * Math.max(0.4, v - 3.2)) { const x = P.x - fx * 0.22, z = P.z - fz * 0.22, y = waves.height(x, z); puff(x, y + 0.04, z, P.vx * 0.35 + rr(0.9), 0.7 + Math.random() * 0.18 * v, P.vz * 0.35 + rr(0.9), 0.06 + Math.random() * 0.12, 0.28 + Math.random() * 0.3); if (Math.random() < 0.45) puff(x + rr(0.08), y + 0.02, z + rr(0.08), rr(0.6), 0.35 + Math.random() * 0.8, rr(0.6), 0.04 + Math.random() * 0.08, 0.22); } // der Mast schneidet die Oberfläche und wirft Gischt
    if (foil) return; const c = Math.abs(P.yr), edge = cfg.sport === 'kite' ? st.hike * 0.9 : 0, n = (v - 4) * 0.05 * (0.5 + c * 2.2 + edge * 1.8); const q = c > 0.35 ? -Math.sign(P.yr) : cfg.sport === 'kite' ? -st.side : 0;
    for (let i = 0; i < n + Math.random() - 0.3; i++) { const l = Math.random() * ln - ln * 0.7, u = q || (Math.random() < 0.5 ? 1 : -1); puff(P.x + fx * l + fz * u * 0.2, P.y + 0.02, P.z + fz * l - fx * u * 0.2, P.vx * 0.45 + fz * u * (1 + c * 2 + edge * 2) + rr(0.5), 0.8 + Math.random() * (1 + c * 2 + edge * 1.4), P.vz * 0.45 - fx * u * (1 + c * 2 + edge * 2) + rr(0.5), 0.05 + Math.random() * 0.13, 0.35 + Math.random() * 0.5); }
    if (cfg.sport !== 'kite' || P.wv && craft.direct) { // Im Bogen drückt die Kante einen Wasserfächer nach außen, auf der Welle auch das Waveboard. Beim Windsurfen sprüht es im Gleiten auch geradeaus
      const pr = clamp(v * c / 13 - 0.25, 0, 1.3) + (P.wv ? 0.12 : 0.6) * sstep(6, 13, v), o = -Math.sign(P.yr) || 1; /* auf der Welle gleitet das Brett bergab und sprüht nur in der Kurve */ if (pr < 0.05) return; P.fan = (P.fan || 0) + dt * (cfg.sport === 'kite' ? 170 : 400) * pr * P.B.wet;
      while (P.fan > 1) { P.fan--; const s = c > 0.35 ? o : Math.random() < 0.5 ? 1 : -1, l = -ln * (0.25 + Math.random() * 0.6), a = (1.3 + Math.random() * 3.2) * (0.5 + 0.6 * pr), t = Math.random() * dt, b = 0.35 + Math.random() * 0.3; puff(P.x + fx * l + fz * s * 0.24 - P.vx * t, P.y + 0.02, P.z + fz * l - fx * s * 0.24 - P.vz * t, P.vx * b + fz * s * a, 0.8 + Math.random() * 2.6 * pr, P.vz * b - fx * s * a, 0.08 + Math.random() * 0.26, 0.3 + Math.random() * 0.6); } return; }
    if (v < 5) return; // Gischtfahne der Kante: verlässt das Board hinten in Lee, wächst mit Tempo und Kantendruck
    const pr = clamp(P.pull / 640, 0.18, 1.45) * sstep(4.4, 12.5, v) * (0.72 + 0.55 * (P.edge || 0.6)), s = -st.side; P.fan = (P.fan || 0) + dt * 360 * pr * (P.B ? P.B.wet : 1);
    while (P.fan > 1) { P.fan--; const l = -0.15 - Math.random() * 0.55, o = (1.6 + Math.random() * 2.9) * (0.62 + 0.55 * pr), t = Math.random() * dt, b = 0.52 + Math.random() * 0.28; puff(P.x + fx * l + fz * s * 0.2 - P.vx * t, P.y + 0.03, P.z + fz * l - fx * s * 0.2 - P.vz * t, P.vx * b + fz * s * o, 1.0 + Math.random() * 2.8 * pr, P.vz * b - fx * s * o, 0.11 + Math.random() * 0.28, 0.38 + Math.random() * 0.58); }
    if (v < 4.2 && P.B && P.B.wet > 0.4 && Math.random() < dt * 18) puff(P.x - fx * 0.2, P.y + 0.02, P.z - fz * 0.2, P.vx * 0.3 + rr(0.6), 0.35 + Math.random() * 0.5, P.vz * 0.3 + rr(0.6), 0.06 + Math.random() * 0.08, 0.28); /* vor dem Angleiten schiebt das Brett Wasser vor sich her */
  }
  // Fliegende Gischt ab 18 Knoten und an der brechenden Welle
  function spindrift(dt) {
    const { P, W, rig, camPos, camYaw } = lage; const n = { 12: 0, 18: 1, 25: 5, 33: 11 }[cfg.wind], Hs = waves.u.uHs.value; for (let i = 0; i < n * dt * 60; i++) { const x = camPos.x + Math.sin(camYaw) * 22 + rr(24), z = camPos.z + Math.cos(camYaw) * 22 + rr(24), h = waves.chop(x, z); if (h > Hs * (cfg.wind > 30 ? 0.3 : 0.42)) puff(x, h + waves.swell(x, z, sd).h + 0.05, z, W.x * 0.6 + rr(1), 0.5 + Math.random() * 1.1, W.z * 0.6 + rr(1), 0.16 + Math.random() * 0.4 * rig, 0.5 + Math.random() * 0.7); }
    if (waves.s.mode === 1) { waves.swell(P.x, P.z, sd); if (sd.H > 0.9 && Math.abs(sd.xp - P.x) < 45 && Math.abs(sd.zc - P.z) < 40) for (let i = 0; i < 2; i++) { const x = sd.xp - Math.random() * 9 + 3, hh = waves.height(x, sd.zc); puff(x, hh + 0.1, sd.zc + 0.4, rr(0.8) + W.x * 0.12, 1 + Math.random() * 2.2, waves.s.c * (0.5 + Math.random() * 0.7), 0.15 + Math.random() * 0.35, 0.6 + Math.random() * 0.7); } }
  }
  return { wakeFx, spindrift };
}
