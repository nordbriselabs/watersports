// Verkehr auf dem Wasser: Die anderen sehen den Spieler kommen. Wer ausweichen muss, sagen die Vorfahrtsregeln, ohne Regel machen die anderen Platz. Wer in sie hineinfährt, stürzt mit ihnen.
// Jeder andere fährt auf seiner Bahn. ox, oz ist der Abstand davon, wx, wz sein Tempo beim Ausweichen, bog wie stark sich die Bahn gerade krümmt (rad/s)
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const SICHT = 3, SCHRITT = 0.5; // Sekunden, so weit schaut er voraus
const KURZ = 1; // Sekunden: So kurz vorher plant er nicht mehr um. Wer da noch auf ihn einlenkt, trifft
const PLATZ = 3.5; // Meter, so viel Abstand will er halten
const QUER = 3.2, ZUG = 6; // schneller als QUER (m/s) weicht er nicht aus, und das Lenken braucht Zeit (ZUG, m/s²). Darum kommt man an ihn heran, wenn man es darauf anlegt
const WEIT = 10; // Meter, weiter fährt er nicht von seiner Bahn weg
const NAH = 1.3, HOCH = 1.7; // Meter: So nah berühren sich zwei Fahrer, und so weit oben fliegt man über den anderen hinweg
const FERN = 4.5, FRIST = 2.5; // Sekunden: So weit voraus entscheidet sich, wer ausweicht, und so viel Zeit bekommt der Spieler dafür mindestens
const ZULETZT = 0.45; // Sekunden: Wer Vorfahrt hat, hält bis dahin Kurs und reißt erst dann herum
const ENG = 6, FREI = ENG + 1.5; // Meter: So nah zählt als Begegnung, und ab FREI ist sie vorbei
const RICHTUNG = Array.from({ length: 12 }, (_, i) => [Math.sin(i * Math.PI / 6), Math.cos(i * Math.PI / 6)]), weg = new Float64Array(2 * (FERN / SCHRITT + 1));

// So ändert sich der Abstand (ux, uz), wenn beide n Schritte weiterfahren wie bisher: der andere mit (vx, vz) in einer Kurve (bog), der Spieler geradeaus
function voraus(n, ux, uz, vx, vz, bog, pvx, pvz) { let gx = ux, gz = uz; for (let i = 0; i <= n; i++) { weg[2 * i] = gx; weg[2 * i + 1] = gz; const a = bog * (i + 0.5) * SCHRITT, c = Math.cos(a), s = Math.sin(a); gx += (vx * c + vz * s - pvx) * SCHRITT; gz += (vz * c - vx * s - pvz) * SCHRITT; } }

// Wer hat Vorfahrt, a oder b? Beide sind { x, z, vx, vz }, wd zeigt, wohin der Wind weht. Kollisionsverhütungsregeln 12 und 13:
// hol: Wer überholt, weicht aus. bug: Wind von rechts vor Wind von links. luv: bei Wind von derselben Seite Lee vor Luv. ich: ob es a ist
export function vorfahrt(a, b, wd) {
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), hinten = (v, s) => s * (dx * v.vx + dz * v.vz) < -0.383 * d * Math.hypot(v.vx, v.vz); /* mehr als 22,5° hinter querab */ const ha = hinten(a, 1), hb = hinten(b, -1);
  if (ha !== hb) return { ich: ha, regel: 'hol' };
  const rechts = v => wd.x * v.vz - wd.z * v.vx > 0; if (rechts(a) !== rechts(b)) return { ich: rechts(a), regel: 'bug' };
  return { ich: dx * wd.x + dz * wd.z < 0, regel: 'luv' };
}

// Die Rolle in einer Begegnung: f.rolle = { ich: der Spieler hat Vorfahrt, regel, t: Sekunden bis zur engsten Stelle }. Sie steht fest, bis beide aneinander vorbei sind. Ohne Wind (wd) gilt keine Regel
function rolle(f, dt, x, z, vx, vz, bog, P, wd) {
  if (!wd) { f.rolle = null; f.gef = 0; return; }
  const pvx = P.vx || 0, pvz = P.vz || 0, pv = Math.hypot(pvx, pvz), v = Math.hypot(vx, vz), ux = x - P.x, uz = z - P.z, w = Math.atan2(pvx, pvz), dreht = Math.abs(Math.atan2(Math.sin(w - (f.pw ?? w)), Math.cos(w - (f.pw ?? w)))) > 0.8 * dt; f.pw = w; let m = 1e9, t = 0;
  if (Math.hypot(ux, uz) < FREI + FERN * (v + pv)) { voraus(FERN / SCHRITT, ux, uz, vx, vz, bog, pvx, pvz); for (let i = 0; i < FERN / SCHRITT; i++) { const px = weg[2 * i], pz = weg[2 * i + 1], dx = weg[2 * i + 2] - px, dz = weg[2 * i + 3] - pz, l = dx * dx + dz * dz, q = l > 0 ? clamp(-(px * dx + pz * dz) / l, 0, 1) : 0, e = Math.hypot(px + dx * q, pz + dz * q); if (e < m - 0.01) { m = e; t = (i + q) * SCHRITT; } } }
  const halst = v < 2 || Math.abs(bog) > 0.25; // Wer halst, weicht aus
  if (f.rolle) { f.rolle.t = t; if (halst) f.rolle.ich = true; f.gef = m > FREI || t < 0.05 ? f.gef - dt : 0.4; if (f.gef <= 0) { f.rolle = null; f.gef = 0; } return; }
  f.gef = m < ENG && t > 0.05 && !dreht ? (f.gef || 0) + dt : 0; if (f.gef < 0.2) return;
  const r = halst ? { ich: true, regel: '' } : vorfahrt({ x: P.x, z: P.z, vx: pvx, vz: pvz }, { x, z, vx, vz }, wd); if (r.ich || t > FRIST) { f.rolle = { ...r, t }; f.gef = 0.4; }
}

// x, z: wo er gerade ist, vx, vz: Fahrt auf der Bahn, P: der Spieler, tief(x, z): ob dort Platz zum Fahren ist, fest: Er kann gerade nicht lenken, wd: wohin der Wind weht, wenn die Vorfahrtsregeln gelten
export function weiche(f, dt, x, z, vx, vz, P, tief, fest, wd) {
  f.wx ??= 0; f.wz ??= 0; const v = Math.hypot(vx, vz), bog = v > 1 && f.bv > 1 ? clamp((vx * f.bz - vz * f.bx) / (v * f.bv * dt), -1, 1) : 0; f.bx = vx; f.bz = vz; f.bv = v; if (!fest || f.um > 0) rolle(f, dt, x, z, vx, vz, bog, P, f.um > 0 ? null : wd); const halt = f.rolle && !f.rolle.ich; /* Er hat Vorfahrt und hält Kurs */
  if (!fest) {
    const r = Math.hypot(f.ox, f.oz), k = r > 0.01 ? Math.min(1.8, r * 0.5) / r : 0; let zx = -f.ox * k, zz = -f.oz * k; // freie Bahn: in Ruhe zurück
    const ux = x - P.x, uz = z - P.z, pvx = P.vx || 0, pvz = P.vz || 0, rx = vx + f.wx - pvx, rz = vz + f.wz - pvz, bis = -(ux * rx + uz * rz) / Math.max(1, rx * rx + rz * rz); /* Sekunden bis zur engsten Stelle */ const jetzt = halt && !f.rolle.los && bis > 0 && bis < ZULETZT; if (jetzt) f.rolle.los = true; if (bis > 0 && bis < KURZ && ux * ux + uz * uz < 225 && !jetzt) { zx = f.zx ?? 0; zz = f.zz ?? 0; } else if (halt && !jetzt) zx = zz = 0; else if (Math.hypot(ux, uz) < PLATZ + SICHT * (v + QUER + Math.hypot(pvx, pvz))) {
      voraus(SICHT / SCHRITT, ux, uz, vx, vz, bog, pvx, pvz);
      const eng = (a, b) => { let m = 1e9; for (let i = 0; i < SICHT / SCHRITT; i++) { const t = i * SCHRITT, px = weg[2 * i] + a * t, pz = weg[2 * i + 1] + b * t, dx = weg[2 * i + 2] + a * (t + SCHRITT) - px, dz = weg[2 * i + 3] + b * (t + SCHRITT) - pz, l = dx * dx + dz * dz, q = l > 0 ? clamp(-(px * dx + pz * dz) / l, 0, 1) : 0; m = Math.min(m, Math.hypot(px + dx * q, pz + dz * q)); } return m; }; // engste Begegnung, wenn er mit (a, b) ausweicht
      const preis = (a, b) => 3 * Math.max(0, PLATZ - eng(a, b)) + 0.5 * Math.hypot(a - zx, b - zz) + 0.35 * Math.hypot(a - f.wx, b - f.wz);
      if (eng(zx, zz) < PLATZ) { let am = preis(zx, zz), ax = zx, az = zz; const nimm = (a, b) => { const p = preis(a, b); if (p < am) { am = p; ax = a; az = b; } }; nimm(0, 0); // zu eng: Er nimmt die kleinste Kursänderung, die reicht, und bleibt möglichst bei der, die er schon fährt
        for (const [a, b] of RICHTUNG) if (tief(x + a * 6, z + b * 6)) for (const q of [0.35, 0.7, 1]) nimm(a * QUER * q, b * QUER * q); zx = ax; zz = az; }
    }
    f.zx = zx; f.zz = zz; const ax = zx - f.wx, az = zz - f.wz, a = Math.hypot(ax, az), j = a > ZUG * dt ? ZUG * dt / a : 1; f.wx += ax * j; f.wz += az * j;
  }
  f.ox += f.wx * dt; f.oz += f.wz * dt; const r = Math.hypot(f.ox, f.oz); if (r > WEIT) { f.ox *= WEIT / r; f.oz *= WEIT / r; }
}

// Ob die beiden sich seit dem letzten Bild berührt haben. Zählt den ganzen Weg dazwischen, sonst führe man bei wenigen Bildern je Sekunde durch ihn hindurch
export function beruehrt(f, x, y, z, P) {
  const bx = x - P.x, bz = z - P.z, ax = f.rx ?? bx, az = f.rz ?? bz, dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz; f.rx = bx; f.rz = bz; if (l > 16) return false; // so weit springt nur, wer neu gestartet ist
  const t = l > 0 ? clamp(-(ax * dx + az * dz) / l, 0, 1) : 0; return Math.hypot(ax + dx * t, az + dz * t) < NAH && Math.abs((P.y || 0) - y) < HOCH;
}

// Nach dem Zusammenstoß liegt der andere im Wasser (um: Sekunden, kipp: wie weit er umgefallen ist, ks: nach welcher Seite), rappelt sich auf und fährt weiter.
// ruhe: So lange kann ihn danach keiner umfahren. dx, dz: wohin der Stoß geht, yaw: wohin er schaut
export function umwerfen(f, dx, dz, yaw) { f.um = 5; f.ruhe = 9; f.ks = dx * Math.cos(yaw) - dz * Math.sin(yaw) < 0 ? -1 : 1; f.wx = (f.wx || 0) + dx * 0.3; f.wz = (f.wz || 0) + dz * 0.3; }
export function liegt(f, dt) { // liefert, ob er noch im Wasser liegt
  f.um = Math.max(0, (f.um || 0) - dt); f.ruhe = Math.max(0, (f.ruhe || 0) - dt); const u = f.um > 0, k = u ? 1 : 0; f.kipp = k + ((f.kipp || 0) - k) * Math.exp(-dt * (u ? 8 : 2.2)); if (!u && f.kipp < 0.002) f.kipp = 0; if (u) { const b = Math.exp(-dt * 2.5); f.wx = (f.wx || 0) * b; f.wz = (f.wz || 0) * b; } return u;
}
