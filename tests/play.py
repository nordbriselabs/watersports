"""Spielt alle Sportarten im Headless-Chromium durch und misst Tempo und Kite-Sprünge.

Einrichten:  npm install && pip install playwright && playwright install chromium
Starten:     python3 tests/play.py [Ordner für Screenshots] [--teil fahrten|sturz|wasser|tricks|tricks2|12|18|25|33]
Ohne --teil läuft alles. Einen vorhandenen Browser nennt die Umgebungsvariable CHROMIUM.
"""
import argparse
import os
import pathlib
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import ablauf

ROOT = pathlib.Path(__file__).resolve().parent.parent
THREE = ROOT / "node_modules/three/build"
ARGS = argparse.ArgumentParser()
ARGS.add_argument("out", nargs="?", type=pathlib.Path)
ARGS.add_argument("--teil", choices=["meistern", "landen", "welle", "welle2", "welle3", "welle4", "wellenkite", "wellenleinen", "wellenturns", "kapstadt", "maasvlakte", "bigair", "kicker", "pause", "tagesfahrt", "tagesfahrt2", "tagesfahrt3", "offline", "installieren", "tasten", "fahrten", "foiler", "sturz", "wasser", "ufer", "ufer2", "reviere", "reviere2", "menue", "quer", "bretter", "leben", "wenden", "wenden2", "wenden3", "gleitwende", "kurzhalse", "stoss", "kurse", "halsen", "halsen2", "wingwende", "windwende", "schlaufen", "antritt", "druck", "flug", "wind", "skurve", "strand", "stufen", "stufen2", "stufen3", "stufen4", "stufen5", "material", "material2", "direkt", "direkt2", "direkt3", "freestyle", "freestyle2", "wellentricks", "wellentricks2", "wellentricks3", "kfoil", "kfoil2", "kfoil3", "foilluft", "gewicht", "neu", "stall", "kitestart", "wasserstart", "groesse", "vorfahrt", "landung", "haltung", "intro", "luft", "weite", "leinen", "skala", "absprung", "tricks", "tricks2", "grafik", "tageslauf", "wetter", "bildrate", "12", "18", "25", "33"])
ARGS = ARGS.parse_args()
OUT = ARGS.out

# Fährt einen Sport mit einfachem Autopiloten, meldet Höchsttempo und Einblendungen.
RIDE = """([sport, spot, wind, sec]) => {
  Object.assign(T.cfg, { sport, spot, wind, light: 'tag' }); T.play();
  let vmax = 0, last = '', bad = false; const log = []; T.inp.ax = 0;
  for (let i = 0; i < sec * 60; i++) {
    T.advance(1 / 60); vmax = Math.max(vmax, T.P.u * 3.6); bad ||= !Number.isFinite(T.P.x + T.P.y + T.P.z);
    if (T.msg() !== last) log.push(last = T.msg());
  }
  T.inp.btn = false; T.inp.ax = 0; for (let i = 0; i < 12; i++) T.draw(0.1);
  return { vmax: Math.round(vmax), bad, log, img: document.getElementById('c').toDataURL('image/jpeg', 0.9) };
}"""

# Reschensee: gegen den Kirchturm fahren, stürzen und mit Abstand neu starten, ohne wieder dagegen zu treiben
TURM = """sport => {
  Object.assign(T.cfg, { sport, spot: 'reschensee', wind: 18, light: 'tag' }); T.play(); for (let i = 0; i < 60; i++) T.advance(1 / 60);
  const [x, z] = T.SPOTS.reschensee.tower; T.P.x = x; T.P.z = z + 9; let hit = false, again = 0, was = true;
  for (let i = 0; i < 300 && !hit; i++) { T.P.yaw = Math.PI; T.P.vx = 0; T.P.vz = -4; T.advance(1 / 60); hit = !!T.dead && T.msg().includes('Kirchturm'); }
  for (let i = 0; i < 900; i++) { T.advance(1 / 60); if (T.dead && !was) again++; was = !!T.dead; }
  return { hit, again, back: !T.dead };
}"""

# Kite: springt nach verschieden langer Anfahrt bei Grün ab und misst die Höhe.
JUMP = """([wind, run0]) => {
  Object.assign(T.cfg, { sport: 'kite', spot: 'reschensee', wind }); T.play(); const run = n => { for (let i = 0; i < n; i++) T.advance(1 / 60); };
  run(Math.round(run0 * 60)); const v = Math.round(T.P.u * 3.6), pull = Math.round(T.P.K.T);
  T.keys.Space = 1; run(T.gruen); T.keys.Space = 0; const at = T.P.K.phi * T.P.K.ks; for (let i = 0; i < 150 && !T.P.air; i++) run(1);
  let h = T.P.maxh, t = 0; while (T.P.air && t < 20) { run(1); h = Math.max(h, T.P.maxh); t += 1 / 60; }
  return { at, v, pull, h: +h.toFixed(1), t: +t.toFixed(1) };
}"""

# Zu früh gegen Grün. Keine Landung darf zum Sturz führen.
POWER = """wind => {
  T.cfg.sport = 'kite'; // T.gruen hängt an der Sportart
  const run = n => { for (let i = 0; i < n; i++) T.advance(1 / 60); }, jump = (wait, hold) => {
    Object.assign(T.cfg, { sport: 'kite', spot: 'brouwersdam', wind }); T.play(); run(wait); T.keys.Space = 1; run(hold); T.keys.Space = 0;
    for (let i = 0; i < 200 && !T.P.air; i++) run(1); let vy = 0; for (let i = 0; i < 1200 && T.P.air; i++) { vy = -T.P.vy; run(1); } return { h: T.P.maxh, vy, fall: T.dead > 0 };
  };
  const mean = a => +(a.reduce((x, y) => x + y.h, 0) / a.length).toFixed(1), w = [600, 635, 670, 705, 740, 775, 810, 845, 880, 915, 950, 985], tap = w.map(x => jump(x, 5)), full = w.map(x => jump(x, T.gruen)), all = [...tap, ...full];
  return { tap: mean(tap), full: mean(full), max: +Math.max(...all.map(x => x.h)).toFixed(1), vy: +Math.max(...all.map(x => x.vy)).toFixed(1), falls: all.filter(x => x.fall).length };
}"""

# Tricks: Taste kurz drücken, bei der Landung muss der Trick gezählt sein.
TRICKS = """() => {
  const run = n => { for (let i = 0; i < n; i++) T.advance(1 / 60); }, out = {};
  for (const [key, name, len] of [['ArrowLeft', 'Backroll', 6], ['ArrowRight', 'Frontroll', 6], ['ArrowUp', 'Grab', 30], ['ArrowDown', 'Board-off', 6], ['Space', 'Kiteloop', 6]]) {
    Object.assign(T.cfg, { sport: 'kite', spot: 'reschensee', wind: 25 }); T.play(); run(800); T.keys.Space = 1; run(T.gruen); T.keys.Space = 0;
    for (let i = 0; i < 200 && !T.P.air; i++) run(1); run(25); T.keys[key] = 1; run(len); T.keys[key] = 0; for (let i = 0; i < 1200 && T.P.air; i++) run(1); run(1); out[name] = T.msg().includes(name) && !(T.dead > 0);
  }
  return out;
}"""

# Kiteloop: egal wann im Sprung gedrückt, er muss ganz herumfliegen, ziehen und sicher enden.
LOOPS = """wind => {
  const run = n => { for (let i = 0; i < n; i++) T.advance(1 / 60); }, r = { fail: [], turn: 999, pull: 0, gain: 0, n: 0, time: 0, slow: 1 };
  for (const wait of [2, 10, 20, 25, 45, 75]) {
    Object.assign(T.cfg, { sport: 'kite', spot: 'brouwersdam', wind }); T.play(); run(800); T.keys.Space = 1; run(T.gruen); T.keys.Space = 0;
    for (let i = 0; i < 250 && !T.P.air; i++) run(1); run(wait);
    T.keys.Space = 1; run(4); T.keys.Space = 0; for (let i = 0; i < 200 && !T.P.air; i++) run(1);
    const path = []; let turn = 0, sec = 0, pull = 0, lo = 999, hi = 0, wet = false; for (let i = 0; i < 1200 && T.P.air; i++) { const K = T.P.K; run(1); if (K.loop) { path.push([K.k.x * 22, K.k.y * 22, K.k.z * 22]); turn += Math.abs(K.turn) / 60; if (Math.abs(K.lt) < 6.2 && T.P.loops === 0) { sec += 1 / 60; const p = T.tempo(1 / 60); if (sec > 0.5) r.slow = Math.min(r.slow, p); } pull = Math.max(pull, K.T); lo = Math.min(lo, T.P.u); } if (turn) hi = Math.max(hi, T.P.u); if (K.down > 0) wet = true; }
    let wide = 0; for (let i = 0; i < path.length; i += 2) for (let j = i; j < path.length; j += 2) wide = Math.max(wide, Math.hypot(...path[i].map((v, a) => v - path[j][a]))); r.wide = Math.min(r.wide ?? 99, Math.round(wide));
    run(1); r.n++; r.time = Math.max(r.time, +sec.toFixed(2)); r.turn = Math.min(r.turn, Math.round(turn * 57.3)); r.pull += pull; r.gain += (hi - lo) * 3.6; if (!T.msg().includes('Kiteloop') || T.dead > 0 || wet) r.fail.push(wait);
  }
  r.pull = Math.round(r.pull / r.n); r.gain = Math.round(r.gain / r.n); return r;
}"""

# Zufällige Steuerung: Stick, Sprung, Power und Loop. Der Kite darf nie nach Luv fliegen, und nichts darf ungültig werden.
FUZZ = """wind => {
  Object.assign(T.cfg, { sport: 'kite', spot: 'reschensee', wind }); T.play();
  let seed = 7, lee = 9, bad = 0, air = 0, tmax = 0; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647, I = T.inp;
  for (let i = 0; i < 300; i++) {
    T.keys.Space = R() < 0.35 ? 1 : 0; I.pb = R() < 0.3; if (R() < 0.3) I.loop = true; I.ax = R() < 0.5 ? 0 : R() * 2 - 1; I.ay = R() * 2 - 1;
    for (let j = 20 + R() * 70; j > 0; j--) {
      T.advance(1 / 60); const K = T.P.K, w = Math.hypot(T.W.x, T.W.z);
      if (!Number.isFinite(T.P.x + T.P.y + T.P.z + K.T + K.k.x)) bad++; if (T.P.air) air++;
      if (K.down <= 0) lee = Math.min(lee, (K.k.x * T.W.x + K.k.z * T.W.z) / w); tmax = Math.max(tmax, K.T);
    }
  }
  T.keys.Space = 0; I.pb = I.loop = false; I.ax = I.ay = 0; return { lee: +lee.toFixed(2), bad, air: Math.round(air / 60), tmax: Math.round(tmax) };
}"""


# Einfacher Modus: Anluven darf die Seite nicht wechseln, eine Halse muss den Kite zügig mitnehmen.
TURNS = """wind => {
  const start = () => { Object.assign(T.cfg, { sport: 'kite', spot: 'brouwersdam', wind }); T.play(); for (let i = 0; i < 700; i++) T.advance(1 / 60); };
  const hold = (dir, sec) => { T.inp.ax = dir; let slack = 0; for (let i = 0; i < sec * 60; i++) { T.advance(1 / 60); if (T.P.K.T < 25) slack++; } T.inp.ax = 0; return slack / 60; };
  const lee = () => { const a = T.P.yaw - Math.atan2(T.W.x, T.W.z); return Math.sign(Math.sin(a)); };
  start(); const s = T.P.K.ks, l = lee(); hold(-l, 3); const up = T.P.K.ks === s && T.P.K.phi * s > 0.4;
  start(); T.P.wp = 99; /* sonst nimmt ihn je nach Phase eine Welle mit, und die Halse bleibt halb */ const n = -T.P.K.ks; T.inp.ax = lee(); let t = 0; const slack0 = [0];
  while (t < 10 && !(T.P.K.phi * n > 0.5 && lee() === n * -1)) { T.advance(1 / 60); t += 1 / 60; if (T.P.K.T < 25) slack0[0] += 1 / 60; if (t > 1.2) T.inp.ax = 0; }
  T.inp.ax = 0; return { up, jibe: +t.toFixed(1), slack: +slack0[0].toFixed(1) };
}"""

# Tempo und Höhe auf flachem Wasser: halber Wind, am Wind (nur kurz angetippt, dann losgelassen), voll angeluvt und Raumwind.
# Liefert je Kurs km/h und den gefahrenen Winkel zum Wind über Grund. Dazu die Zeit bis 25 km/h.
POLAR = """wind => {
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), out = {};
  const einmal = ctl => {
    Object.assign(T.cfg, { sport: 'kite', spot: 'reschensee', wind }); T.play(); let sum = 0, n = 0, x = 0, z = 0, t25 = 0;
    for (let i = 0; i < 1800; i++) {
      const o = wrap(T.P.yaw - Math.atan2(T.W.x, T.W.z)); T.inp.ax = ctl(i / 60, Math.sign(o) || 1, Math.abs(o)); T.advance(1 / 60); const v = Math.hypot(T.P.vx, T.P.vz) * 3.6;
      if (!t25 && v > 25) t25 = i / 60; if (i === 600) { x = T.P.x; z = T.P.z; } if (i >= 600) { sum += v; n++; }
    }
    T.inp.ax = 0; const dx = T.P.x - x, dz = T.P.z - z; return [sum / n, Math.acos(-(dx * T.W.x + dz * T.W.z) / Math.hypot(dx, dz) / Math.hypot(T.W.x, T.W.z)) * 57.3, t25];
  };
  const run = (name, ctl) => { const l = Array.from({ length: 5 }, () => einmal(ctl)), m = i => l.reduce((s, e) => s + e[i], 0) / l.length; out[name] = [Math.round(m(0)), Math.round(m(1)), +m(2).toFixed(1)]; }; // mehrere Läufe, sonst entscheidet eine einzelne Böe
  run('halb', () => 0); run('hoch', (t, s) => t > 6 && t < 7.2 ? -s : 0); run('voll', (t, s) => t > 6 ? -s : 0); run('raum', (t, s, o) => t > 6 ? Math.max(-0.4, Math.min(0.4, (o - 1.25) * 3)) * s : 0);
  return out;
}"""

# Trick-Menü: Jeder Trick jeder Sportart wird im Sprung angetippt, muss gezählt werden und sicher enden. Zu spät gewählt zählt er nicht.
# Seitenwechsel beim Kiten: jede Technik auf beiden Bugen fahren. Prüft Seite, Fußstellung, Dauer, Tempo danach und ob das Board oben bleibt
WENDEN = """([wind, spot]) => {
  T.R.setPixelRatio(1); T.R.setSize(64, 36, false); const run = n => { for (let i = 0; i < n; i++) T.advance(1 / 60); }, out = [];
  let home = null; const lee = () => Math.sign(Math.sin(T.P.yaw - Math.atan2(T.W.x, T.W.z)));
  const go = (id, bug) => { if (home) { T.P.x = home[0]; T.P.z = home[1]; run(30); } const l = lee(), s0 = T.score, name = T.wende(id); for (let i = 0; i < 120 && T.P.wish; i++) run(1); let t = 0, bad = false, deep = 0; while (name && t < 9 && T.P.mv) { run(1); t += 1 / 60; if (T.P.air && !T.P.hop || T.dead > 0) break; if (Math.round(t * 60) % 20 === 0) { T.draw(1 / 60); bad ||= T.rider.body.sk.bones.some(b => !b.matrixWorld.elements.every(Number.isFinite)); } }
    const r = { id, bug, ok: name, t: +t.toFixed(1), seite: lee() === l, sw: !!T.P.tw, pts: T.score - s0, sturz: T.dead > 0, luft: !!T.P.air && !T.P.hop, bad }; run(540); r.kmh = Math.round(T.P.u * 3.6); r.halt = lee() === (r.seite ? l : -l) && !!T.P.tw === r.sw; out.push(r); };
  const start = () => { Object.assign(T.cfg, { sport: 'kite', spot, wind }); T.play(); T.inp.ax = T.inp.ay = 0; run(600); }; start(); const x0 = T.P.x, z0 = T.P.z; // vor jeder Technik zurück in die Seemitte, sonst kommt bei viel Wind das Ufer dazwischen
  if (spot !== 'reschensee') { for (const id of ['hi', 'fi', 'w', 'wr']) { start(); go(id, 1); } return out; } // in den Wellen jedes Mal frisch, sonst kommt der Strand dazwischen
  home = [x0, z0]; for (const bug of [1, 2]) { go('hi', bug); go('fo', bug); go('fi', bug); go('ho', bug); go('wr', bug); go('fo', bug); go('w', bug); if (bug === 1 && out[0].bug === 1) { /* drei Seitenwechsel plus Wende: gerade Zahl, also einmal extra */ T.wende('w'); run(700); } }
  return out;
}"""
# Wende auf dem Twintip: in den Wind fahren, bis zum Stillstand abbremsen, mit dem anderen Boardende voran weiterfahren. Die Nase geht nie durch den Wind, und beim Wechsel der Richtung springt nichts im Bild
# hoch: größter Winkel zum Wind (Grad, 180 ist gegen den Wind), still: kleinstes Tempo in km/h, uhr: Kite dabei (Grad neben 12 Uhr), achse: schnellste Drehung des Boards, kamera: der Kamera (Grad/s), ruck: weitester Sprung eines Körperpunkts von Bild zu Bild (cm), luft: Board frei über dem Wasser (s)
GLEITWENDE = """([wind, spot, bug, halse]) => {
  const malen = T.R.render, D = 1 / 60, wr = a => Math.atan2(Math.sin(a), Math.cos(a)), off = () => wr(T.P.yaw - Math.atan2(T.W.x, T.W.z)), run = n => { for (let i = 0; i < n; i++) T.advance(D); }; T.R.render = () => {};
  Object.assign(T.cfg, { sport: 'kite', spot, wind, light: 'tag', dir: null, size: 'passt', kite: 'freeride', board: 'twintip', start: 'wasser' }); T.play(); T.inp.ax = T.inp.ay = 0; run(600); if (bug) { T.wende('w'); run(560); for (let i = 0; i < 180; i++) { T.advance(D); T.draw(D); } }
  let x0 = T.P.x, z0 = T.P.z; const V3 = T.cam.position.constructor, s = Math.sign(off()), q = T.score, w = [T.W.x, T.W.z], l = Math.hypot(...w), luv = () => -((T.P.x - x0) * w[0] + (T.P.z - z0) * w[1]) / l, r = { ok: false, v0: Math.round(T.P.u * 3.6), hoch: 0, still: 99, tStill: 0, uhr: 0, achse: 0, kamera: 0, ruck: 0, luft: 0, ende: 0, v3: 0, lose: 0 };
  const punkte = () => { const g = T.rider.g; return ['pel', 'che', 'fL', 'fR', 'hL', 'hR'].map(k => new V3().copy(T.rider.p[k]).applyMatrix4(g.matrixWorld).sub(new V3(T.P.x, T.P.y, T.P.z))); }, blick = () => { const v = new V3(); T.cam.getWorldDirection(v); return Math.atan2(v.x, v.z); };
  for (let i = 0; i < 30; i++) { T.advance(D); T.draw(D); } if (halse) { T.inp.ax = s; for (let i = 0; i < 240 && !(T.P.mv && Math.abs(off()) < 1.15); i++) { T.advance(D); T.draw(D); } T.inp.ax = 0; r.lee = Math.round(Math.abs(off()) * 57.3); } let p0 = punkte(), c0 = blick(), a0 = T.P.yaw; r.ok = T.wende('w'); let luft = 0; for (let i = 0; i < 180 && T.P.wish; i++) { T.advance(D); T.draw(D); p0 = punkte(); c0 = blick(); a0 = T.P.yaw; x0 = T.P.x; z0 = T.P.z; } /* über einem Wellenkamm beginnt sie erst nach dem Aufsetzen */
  for (let i = 1; i <= 480; i++) { T.advance(D); T.draw(D); if (T.dead > 0) { r.sturz = T.msg(); break; } const t = i * D, o = off(), v = T.P.u * 3.6, p = punkte(), c = blick(); if (!r.ende) { r.hoch = Math.max(r.hoch, Math.round(Math.abs(o) * 57.3)); if (v < r.still) { r.still = +v.toFixed(1); r.tStill = +t.toFixed(1); r.uhr = Math.round(T.P.K.phi * 57.3); } if (!T.P.mv) { r.ende = +t.toFixed(1); r.luv = +luv().toFixed(1); } }
    let a = Math.abs(wr(T.P.yaw - a0)); a = Math.min(a, Math.PI - a); r.achse = Math.max(r.achse, Math.round(a / D * 57.3)); r.kamera = Math.max(r.kamera, Math.round(Math.abs(wr(c - c0)) / D * 57.3)); if (t > 0.4 && T.P.mv) /* vorher greift die lose Hand zur Bar, danach lässt er sie wieder los */ p.forEach((e, k) => { r.ruck = Math.max(r.ruck, +(e.distanceTo(p0[k]) * 100).toFixed(1)); }); p0 = p; c0 = c; a0 = T.P.yaw; luft = T.P.mv && (T.P.B.dry > 0 || T.P.air) ? luft + D : 0; r.luft = Math.max(r.luft, +luft.toFixed(2)); if (T.P.mv) r.über = Math.max(r.über || 0, +(T.P.B.y - T.waves.height(T.P.x, T.P.z)).toFixed(2)); r.lose = Math.max(r.lose, +(T.P.K.s || 0).toFixed(1));
    if (r.still < 6 && !r.v3 && t > r.tStill + 3) r.v3 = Math.round(v); }
  r.v8 = Math.round(T.P.u * 3.6); r.seite = Math.sign(off()) === -s; r.sw = !!T.P.tw; r.haltung = T.st.face * Math.sign(off()) < 0; r.pts = T.score - q; T.R.render = malen; return r;
}"""
WENDE_FAHRTEN = ((12, "reschensee"), (25, "reschensee"), (18, "reschensee"), (33, "reschensee"), (25, "gold"), (33, "brouwersdam"))
# Bedienung dazu: Knopf, Menü beim Abfallen, Tasten und Abbruch durch Neustart
# Halse am Stick, vor allem aus dem Switch: eine kurze Kurve und fertig, auch mit wenig Fahrt und halb ausgelenktem Stick. t: Sekunden vom Druck auf den Stick bis zum Halbwindkurs auf der neuen Seite
KURZHALSE = """([wind, board]) => { const draw = T.R.render; T.R.render = () => {}; const D = 1 / 60, o = [], wr = a => Math.atan2(Math.sin(a), Math.cos(a)), off = () => wr(T.P.yaw - Math.atan2(T.W.x, T.W.z)), run = n => { for (let i = 0; i < n; i++) T.advance(D); };
  const start = nach => { Object.assign(T.cfg, { sport: 'kite', spot: 'reschensee', wind, board, kite: 'freeride', size: 'passt', light: 'tag', dir: null, start: 'wasser' }); T.play(); T.inp.ax = 0; run(600); if (nach === null) return; T.wende('hi'); for (let i = 0; i < 600 && T.P.mv; i++) run(1); run(Math.round(nach * 60)); };
  for (const nach of [null, 0, 0.5, 1, 4]) for (const stick of [1, 0.55, 'tipp']) { start(nach); const sw = !!T.P.tw, s = Math.sign(off()); T.inp.ax = s * (stick === 'tipp' ? 1 : stick); let t = 0, vmin = 99, T0 = 1e4; while (t < 12 && !(T.dead > 0) && !(off() * s < -1.4)) { run(1); if (!T.P.air) t += D; /* ein Hüpfer über eine Welle zählt nicht */ vmin = Math.min(vmin, T.P.u); if (stick === 'tipp' && T.P.jibe) T.inp.ax = 0; } /* tipp: nur anstoßen, dann loslassen */ T.inp.ax = 0; run(240); o.push({ nach, stick, sw, t: +t.toFixed(1), v: Math.round(vmin * 3.6), normal: !T.P.tw, seite: off() * s < 0, sturz: T.dead > 0, kite: !(T.P.K.down > 0) }); }
  /* nur etwas abfallen, ohne Halse, und eine angefangene Halse mit Gegenlenken abbrechen */ start(4); let s = Math.sign(off()); T.inp.ax = s; run(14); T.inp.ax = 0; run(240); const ab = off() * s > 0 && !!T.P.tw; start(4); s = Math.sign(off()); T.inp.ax = s; for (let i = 0; i < 200 && !T.P.jibe; i++) run(1); run(12); T.inp.ax = -s; run(60); T.inp.ax = 0; run(240); const zu = off() * s > 0 && !!T.P.tw && !T.P.mv; T.R.render = draw; return [o, ab, zu]; }"""
WENDEKNOPF = """() => {
  const run = n => { for (let i = 0; i < n; i++) T.advance(1 / 60); T.turnMenu(0.01); }, wm = document.getElementById('wm'), wk = document.getElementById('wk'), e = { preventDefault() {} }, key = code => dispatchEvent(new KeyboardEvent('keydown', { code })), lee = () => Math.sign(Math.sin(T.P.yaw - Math.atan2(T.W.x, T.W.z)));
  const start = sport => { Object.assign(T.cfg, { sport, spot: 'reschensee', wind: 18 }); T.play(); T.inp.ax = 0; run(600); }, open = () => wm.classList.contains('show'), ids = () => [...wm.children].map(b => b.dataset.id).join(), out = {};
  start('kite'); out.knopf = !wk.hidden && !open(); wk.onpointerdown(e); out.liste = open() && ids() === 'hi,fi,w,wr'; const box = [...wm.children].map(b => b.getBoundingClientRect()), hit = b => { const r = b.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return b.contains(t); }; out.frei = [...wm.children].every(hit) && box.every(r => r.top > 0 && r.right <= innerWidth && r.height >= 44 && r.width >= 80); out.passt = [...wm.children].every(b => b.scrollWidth <= b.clientWidth);
  wm.querySelector('[data-id=fi]').onpointerdown(e); out.tippen = T.P.mv?.id === 'fi' && !open(); run(300); out.switch = !!T.P.tw; key('KeyQ'); T.turnMenu(0.01); out.switchliste = open() && ids() === 'ho,fo'; key('Digit2'); out.taste = T.P.mv?.id === 'fo'; run(500); out.zurück = !T.P.tw;
  T.inp.ax = lee(); for (let i = 0; i < 90 && !open(); i++) run(1); out.abfallen = open() && !!T.P.jibe; wm.querySelector('[data-id=hi]').onpointerdown(e); T.inp.ax = 0; out.umwahl = T.P.mv?.id === 'hi'; run(500); out.danach = !!T.P.tw && !T.P.mv;
  start('kite'); let l = lee(); T.inp.ax = l; for (let i = 0; i < 400 && lee() === l; i++) run(1); T.inp.ax = 0; run(300); out.einfach = lee() === -l && !T.P.tw && !T.P.mv; T.wende('fi'); run(400); l = lee(); T.inp.ax = l; for (let i = 0; i < 400 && lee() === l; i++) run(1); T.inp.ax = 0; run(300); out.knueppelswitch = lee() === -l && !T.P.tw;
  T.wende('fi'); run(400); T.keys.Space = 1; run(T.gruen); T.keys.Space = 0; for (let i = 0; i < 200 && !T.P.air; i++) run(1); run(5); out.sprung = !!T.P.air && !T.P.tw && wk.hidden && !open(); start('kite'); T.wende('w'); run(60); start('kite'); out.neustart = !T.P.mv && !T.P.tw; start('wind'); out.windsurfen = !wk.hidden && !open() && T.wende('w');
  return out;
}"""
# Der Körper darf nicht verdreht sein: linke Hand, linker Fuß und linke Schulter liegen auf derselben Seite, Knie und Brust zeigen in dieselbe Richtung
VERDREHT = """([sport, spot]) => {
  T.R.setPixelRatio(1); T.R.setSize(64, 36, false);
  Object.assign(T.cfg, { sport, spot, wind: 18 }); T.play(); T.inp.ax = 0; for (let i = 0; i < 600; i++) { T.advance(1 / 60); } for (let i = 0; i < 40; i++) T.draw(1 / 30);
  const p = T.rider.p, w = p.ax.clone().normalize(), d = (a, b) => p[a].clone().sub(p[b]).dot(w), up = p.che.clone().sub(p.pel), f = p.ax.clone().cross(up).normalize(); T.inp.btn = false; return { fuss: +d('fL', 'fR').toFixed(2), hand: +d('hL', 'hR').toFixed(2), knie: +f.dot(p.kn.clone().normalize()).toFixed(2) };
}"""

MENU = """sport => {
  T.R.setPixelRatio(1); T.R.setSize(64, 36, false);
  const run = n => { for (let i = 0; i < n; i++) T.advance(1 / 60); }, out = {}; T.cfg.sport = sport; const tap = id => T.tm.querySelector(`[data-id="${id}"]`).onpointerdown({ preventDefault() {} });
  const start = () => { Object.assign(T.cfg, { sport, spot: 'reschensee', wind: 25 }); T.play(); run(800); T.inp.btn = false; T.inp.ax = 0; };
  const up = () => { if (sport === 'kite') { T.keys.Space = 1; run(T.gruen); T.keys.Space = 0; for (let i = 0; i < 200 && !T.P.air; i++) run(1); run(8); } else { T.P.load = 0; T.launch(8.2); run(4); } T.trickMenu(); };
  start(); up(); const ids = [...T.tm.children].map(b => b.dataset.id), shown = T.tm.classList.contains('show'); let bad = false;
  for (const id of ids) { start(); up(); const s0 = T.score, name = T.tm.querySelector(`[data-id="${id}"] b`).textContent; tap(id); for (let i = 0; i < 1200 && T.P.air; i++) { run(1); if (i % 12 === 0) { T.draw(1 / 60); bad ||= T.rider.body.sk.bones.some(b => !b.matrixWorld.elements.every(Number.isFinite)); } } out[name] = T.msg().includes(name) && !(T.dead > 0); }
  start(); up(); while (T.P.air && T.leftAir() > 0.2) run(1); T.trickMenu(); const late = [...T.tm.children].every(b => b.className === 'late'); tap(ids[0]); while (T.P.air) run(1); const none = !T.msg().includes(T.tm.children[0].firstChild.textContent);
  start(); T.choose(ids[0]); const pre = T.P.want === ids[0]; up(); for (let i = 0; i < 1200 && T.P.air; i++) run(1); return { out, shown, late, none, bad, pre: pre && T.msg().includes(T.tm.children[0].firstChild.textContent) };
}"""

# Sturz: Der Körper muss sich vom Board lösen, im Wasser treiben und danach wieder auf dem Board stehen.
FALL = """sport => {
  Object.assign(T.cfg, { sport, spot: 'reschensee', wind: 18 }); T.play(); for (let i = 0; i < 500; i++) T.advance(1 / 60); T.draw(1 / 60);
  T.crash('Test'); let bad = false, head = 9; for (let i = 0; i < 160; i++) { T.advance(1 / 60); if (i % 8 === 0) T.draw(1 / 60); const d = T.doll; if (d) { const h = d.p.head.x; head = h.y - T.waves.height(h.x, h.z); } T.scene.updateMatrixWorld(); bad ||= T.rider.body.sk.bones.some(b => !b.matrixWorld.elements.every(Number.isFinite)); }
  for (let i = 0; i < 60; i++) T.advance(1 / 60); T.draw(1 / 60); const P = T.P; return { bad, head: +head.toFixed(2), back: !T.doll && !(T.dead > 0), ok: Number.isFinite(P.x + P.y + P.z) };
}"""

# Fährt aufs Ufer zu: Das Board muss auf dem Grund liegen bleiben, nie darin versinken, und danach wieder ins Wasser kommen.
# Kite und Wing laufen langsam auf, sonst kommen sie mit voller Fahrt an und stürzen. Mit schnell hält er mindestens 8 m/s, dann muss das Foil stecken bleiben
# Kleine Karte: Farbe an vielen Stellen gegen den echten Grund, Fahrer im Bild, Pfeil und Weg passen zusammen
KARTE = """() => {
  T.hud(1); const el = document.getElementById('map'); if (el.hidden) return { hidden: true }; const v = T.mapView(), M = v.M, g = M.cv.getContext('2d'), p = v.at(T.P.x, T.P.z); let n = 0, ok = 0, land = 0;
  for (let j = 1; j < M.cv.height; j += 3) for (let i = 4; i < M.cv.width; i += 7) { const [x, z] = M.von(M.x0 + (i + 0.5) * M.m, M.z0 + (j + 0.5) * M.m), [a, b, w, l] = T.waves.map.b; if (x < a || x > a + w || z < b || z > b + l) continue; const y = T.waves.ground(x, z), c = g.getImageData(i, j, 1, 1).data; if (Math.abs(y) < 0.3) continue; n++; const isLand = c[0] > c[2]; land += isLand; ok += isLand === y > 0; }
  const w = T.SPOTS[T.cfg.spot].dreh || 0, q = v.at(T.P.x + 100 * Math.cos(w), T.P.z - 100 * Math.sin(w)) /* 100 m nach Osten */, c = el.getContext('2d').getImageData(Math.round(p[0]), Math.round(p[1]), 1, 1).data;
  return { hidden: false, n, ok: ok / n, land: land / n, in: p[0] >= 0 && p[1] >= 0 && p[0] <= 200 && p[1] <= 200, dir: Math.abs(q[0] - p[0] - 100 / M.m) < 0.1 && Math.abs(q[1] - p[1]) < 0.1, white: Math.min(c[0], c[1], c[2]) > 230 };
}"""
# Freie Windrichtung: Autopilot fährt überall los, der Wind weht wirklich aus der gewählten Richtung
RICHTUNG = """([sport, spot, dir]) => {
  Object.assign(T.cfg, { sport, spot, wind: 18, dir, light: 'tag' }); T.play(); let v = 0, bad = false, crash = ''; const a = dir * Math.PI / 180 - (T.SPOTS[spot].dreh || 0), W = [-Math.sin(a), Math.cos(a)]; /* dreh: Karte gegen Norden gedreht */
  for (let i = 0; i < 720; i++) { T.inp.pb = sport === 'wing' && T.P.foil < 0.5; /* bei ablandigem Wind muss man pumpen */ T.advance(1 / 60); const p = T.P; if (![p.x, p.y, p.z, p.yaw].every(Number.isFinite)) bad = true; v = Math.max(v, p.u * 3.6); if (T.dead > 0) crash ||= T.msg(); }
  T.inp.pb = false; T.cfg.dir = null; const w = Math.hypot(T.W.x, T.W.z) || 1; return { v: Math.round(v), bad, crash, gerade: (T.W.x * W[0] + T.W.z * W[1]) / w };
}"""


# Lage der Bretter im Wasser: Luft unter der Brettmitte in cm (negativ: eingetaucht), Tempo, größter Abstand
LAGE = """([sport, spot, wind, h]) => {
  const zeichne = T.R.render, C = T.cam.position.constructor, gap = [], v = []; T.R.render = () => {}; Object.assign(T.cfg, { sport, spot, wind, light: 'tag', dir: null }); T.play(); T.inp.btn = false; T.inp.ax = 0;
  for (let i = 0; i < 1500; i++) {
    T.advance(1 / 60); if (i < 300 || i % 4 || T.P.air || T.dead > 0) continue; T.draw(1 / 60); const g = T.rider.g.parent.parent; g.updateMatrixWorld(); const q = new C(0, -0.75 - h, 0).applyMatrix4(g.matrixWorld); gap.push((q.y - T.waves.height(q.x, q.z)) * 100); v.push(T.P.u * 3.6); }
  T.inp.btn = false; T.inp.ax = 0; T.R.render = zeichne; gap.sort((a, b) => a - b); v.sort((a, b) => a - b); return { n: gap.length, cm: +gap[gap.length >> 1].toFixed(1), v: Math.round(v[v.length >> 1]), max: Math.round(v[v.length - 1]) };
}"""
# Wingfoil: Start mit dem Foil ganz im Wasser, Pumpen, Abheben, zu schnell fahren. Foiltiefe in cm unter Wasser (negativ: in der Luft)
PUMPEN = """([spot, wind, knopf, stick]) => {
  const zeichne = T.R.render, C = T.cam.position.constructor; T.R.render = () => {}; Object.assign(T.cfg, { sport: 'wing', spot, wind, light: 'tag', dir: null }); T.play();
  const tief = y => { T.draw(1 / 60); const g = T.rider.g.parent.parent; g.updateMatrixWorld(); const q = new C(0, -0.75 + y, 0).applyMatrix4(g.matrixWorld); return (T.waves.height(q.x, q.z) - q.y) * 100; };
  let v0 = 0, start = 0, board = 0, fly = 0, vfly = 0, max = 0, luft = 99, warn = 0, sturz = '', t = 0, zug = 0, hub = [9, -9], bremst = false;
  for (let i = 0; i < 1500 && !sturz; i++) { const P = T.P; T.inp.btn = knopf && !fly; if (/Foil kommt hoch/.test(document.getElementById('tip').textContent) && P.ho > 0) { warn ||= i / 60; bremst = stick === 'klug'; } if (!(P.ho > 0)) bremst = false; /* Gewicht: ay 1 = nach vorn. Erst abheben, dann nach hinten lehnen, der Kluge geht bei der Warnung nach vorn */ T.inp.ay = !stick || !fly ? 0 : bremst ? 1 : warn && stick === 'klug' ? 0 : -1; /* nach der Warnung bleibt der Kluge in der Mitte */ T.advance(1 / 60); t = i / 60;
    if (T.dead > 0) { sturz = T.msg(); break; } if (i === 30) { start = tief(-0.89); board = -tief(-0.055); v0 = T.P.u * 3.6; } if (!fly && i < 200) { T.draw(1 / 60); const w = T.craft.wing.position.y; if (i > 40) hub = [Math.min(hub[0], w), Math.max(hub[1], w)]; } if (!fly && T.P.foil > 0.8) { fly = t; vfly = T.P.u * 3.6; } max = Math.max(max, T.P.u * 3.6); if (T.P.bre) luft = Math.min(luft, tief(-0.89)); }
  T.inp.btn = false; T.inp.ay = 0; T.R.render = zeichne; const r = x => +x.toFixed(1); return { v0: r(v0), start: r(start), board: r(board), fly: r(fly), vfly: r(vfly), max: r(max), luft: r(luft), hub: r((hub[1] - hub[0]) * 100), warn: r(warn), sturz, t: r(t) };
}"""
# Sprung: Bug steigt, Rigg und Fahrer bewegen sich, Landung ohne Sturz
SPRUNG = """([sport, spot, wind]) => {
  const zeichne = T.R.render; T.R.render = () => {}; Object.assign(T.cfg, { sport, spot, wind, light: 'tag', dir: null }); T.play(); for (let i = 0; i < 600; i++) T.advance(1 / 60);
  T.inp.btn = true; for (let i = 0; i < 35; i++) T.advance(1 / 60); T.inp.btn = false; let wait = 0; while (!T.P.air && wait < 90) { T.advance(1 / 60); wait++; } let nose = 0, end = 0, t = 0, h = 0, lo = 9, hi = 0; while (T.P.air && t < 6) { nose = Math.min(nose, T.st.bp + T.P.pit); end = T.st.bp + T.P.pit; h = Math.max(h, T.P.maxh); lo = Math.min(lo, T.st.hike); hi = Math.max(hi, T.st.hike); T.advance(1 / 60); t += 1 / 60; }
  T.R.render = zeichne; return { wait: +(wait / 60).toFixed(2), nose: Math.round(-nose * 57.3), end: Math.round(-end * 57.3), t: +t.toFixed(2), h: +h.toFixed(1), swing: +(hi - lo).toFixed(2), fall: T.dead > 0 };
}"""
# Lose Leinen und Stalls: Fahrten, bei denen sie entstehen oder nicht, und ob man den Kite fangen kann
STALL = """([art, wind, kite, vorher = 180]) => {
  const cl = x => Math.max(-1, Math.min(1, x)), wr = a => Math.atan2(Math.sin(a), Math.cos(a)), off = () => wr(T.P.yaw - Math.atan2(T.W.x, T.W.z)), hin = z => { const o = off(); T.inp.ax = cl(wr(o - (Math.sign(o) || 1) * z) * 3); }; T.R.render = () => {};
  Object.assign(T.cfg, { sport: 'kite', spot: 'lauterbourg', wind, light: 'tag', start: 'wasser', dir: null, kite, board: 'twintip', size: 'passt' }); T.play(); for (let i = 0; i < vorher; i++) T.advance(1 / 60); const K = T.P.K, x = T.P.x, z = T.P.z, o = { lose: 0, stall: '', n: 0, ende: '', ruck: 0, sag: 0 };
  if (art === 'normal' || art === 'vorwind') { let was = null; for (let i = 0; i < 2400; i++) { if (i % 400 === 0) { T.P.x = x; T.P.z = z; } if (art === 'vorwind') hin(0.12); else T.inp.ax = 0; T.advance(1 / 60); const q = T.P.K; o.lose = Math.max(o.lose, q.s || 0); if (q.stall && !was) { o.n++; o.stall ||= q.stall; } was = q.stall; if (!isFinite(q.k.x + q.T + T.P.x)) o.nan = 1; } T.inp.ax = 0; return o; }
  if (art === 'zeit') { let t = 0; for (; t < 400 && !K.stall; t++) { K.s = 1; T.inp.ax = 0; T.advance(1 / 60); } o.t = +(t / 60).toFixed(2); return o; }
  K.s = 1.5; K.stall = art; K.sz = K.re = 0; K.sd = 0.4; const ky = K.k.y; let t = 0;
  for (let i = 0; i < 900; i++) { const an = i > 24; hin(o.ende ? 1.5 : an ? 1.75 : 0.35); T.advance(1 / 60); if (i % 10 === 0) { T.draw(1 / 60); o.sag = Math.max(o.sag, T.st.sl); if (T.scene.children.some(c => !isFinite(c.position.x))) o.nan = 1; } if (!o.ende && (K.down > 0 || !K.stall)) { o.ende = K.down > 0 ? 'wasser' : 'gefangen'; t = i; o.sek = +(i / 60).toFixed(1); o.msg = T.msg(); o.tiefer = K.k.y < ky; } if (o.ende && i < t + 90) o.ruck = Math.max(o.ruck, Math.round(K.T)); if (o.ende && i > t + 420) break; }
  T.inp.ax = 0; o.wieder = K.down <= 0 && !K.stall && K.k.y > 0.1; o.sturz = T.dead > 0 ? T.msg() : ''; return o;
}"""

# Kitestart aus dem Wasser: Nach Front- oder Backstall fährt der Spieler dem Kite hinterher, bis er im Wasser liegt. Danach muss er ohne Satz im Bild wieder hochkommen und oben bleiben.
# ruck: größte Bewegung von Kite oder Kappe je Bild in Grad, sek: Zeit vom Absturz bis er fliegt, wieder: wie oft er in den 10 s danach noch einmal fällt, taucht: tiefster Punkt unter Wasser in m, Wellen am Flügelende eingerechnet
KITESTART = """([wind, art, lenk, kite, board]) => {
  const cl = x => Math.max(-1, Math.min(1, x)), wr = a => Math.atan2(Math.sin(a), Math.cos(a)), off = () => wr(T.P.yaw - Math.atan2(T.W.x, T.W.z)), hin = z => { const o = off(); T.inp.ax = cl(wr(o - (Math.sign(o) || 1) * z) * 3); }, w = (a, b) => Math.acos(Math.min(1, a.dot(b))) * 57.3; T.R.render = () => {};
  Object.assign(T.cfg, { sport: 'kite', spot: 'reschensee', wind, light: 'tag', start: 'wasser', dir: null, kite, board, size: 'passt' }); const L = [];
  for (let n = 0; n < 3; n++) { T.play(); for (let i = 0; i < 300 + n * 130; i++) T.advance(1 / 60); const K = T.P.K; K.s = 1.5; K.stall = art; K.sz = K.re = 0; K.sd = 0.4; for (let i = 0; i < 900 && K.stall && !(K.down > 0); i++) { hin(0.35); T.advance(1 / 60); T.draw(1 / 60); } if (!(K.down > 0)) K.down = 1; /* gefangen: trotzdem ins Wasser legen */
    const o = { sek: 0, ruck: 0, wieder: 0, taucht: 0, v: 99, sitzt: 0, sturz: '', nan: 0 }, g = T.craft.kite.g, X = T.cam.position.constructor, ob = () => new X(0, 1, 0).applyQuaternion(g.quaternion), p = new X(); let k = K.k.clone(), c = ob(), t = 0, los = 0, war = true;
    for (; t < 900 && los < 600; t++) { const ab = K.down > 0; if (ab) T.inp.ax = lenk ? -Math.sign(off()) : 0; else hin(1.6); T.advance(1 / 60); T.draw(1 / 60); const q = K.down > 0; if (los < 60) { o.ruck = Math.max(o.ruck, w(k, K.k), q ? w(c, ob()) : 0); } k.copy(K.k); c = ob(); if (!q) { if (!los) o.sek = +(t / 60).toFixed(1); los++; } if (q && !war) o.wieder++; war = q; o.v = Math.min(o.v, T.P.u); o.sitzt = Math.max(o.sitzt, T.st.auf || 0); if (q && K.nw?.f >= 1) for (const r of T.craft.kite.rand) { p.set(...r).applyMatrix4(g.matrixWorld); o.taucht = Math.min(o.taucht, p.y - T.waves.height(p.x, p.z)); } if (T.dead > 0) { o.sturz = T.msg(); break; } if (!isFinite(K.k.x + K.T + T.P.x + g.position.y)) o.nan = 1; }
    T.inp.ax = 0; o.ruck = +o.ruck.toFixed(1); o.taucht = +o.taucht.toFixed(2); o.v = +o.v.toFixed(1); o.sitzt = +o.sitzt.toFixed(1); L.push(o); }
  return L; }"""
# Kitegröße: 60 s auf Halbwind ('halb', 'lenkt': steuert gegen den Wind, sobald der Ring halb voll ist), am Wind ('luv') oder mit „Power“ ('power'). Alle 5 s zurück zum Start, sonst käme das Ufer.
# v: Tempo, luv: Höhe gegen den Wind in km/h, zug: N, ring: höchster Stand, warnt: wie oft er über die Hälfte steigt, sturz: Meldung, sek: wann. bahn: Fingerabdruck der Fahrt
GROESSE = """([wind, size, art, kite, board, spot]) => {
  const wr = a => Math.atan2(Math.sin(a), Math.cos(a)), off = () => wr(T.P.yaw - Math.atan2(T.W.x, T.W.z)), mal = Math.random; let seed = 7; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647; T.R.render = () => {}; T.inp.ax = T.inp.ay = 0; T.inp.pb = false;
  Object.assign(T.cfg, { sport: 'kite', spot, wind, light: 'tag', start: 'wasser', dir: null, kite, board, size }); (T.best.kite ||= {}).xp = 0; T.play(); for (let i = 0; i < 600; i++) { T.P.ov = 0; T.advance(1 / 60); } const x = T.P.x, z = T.P.z, o = { v: 0, luv: 0, zug: 0, ring: 0, warnt: 0, sturz: '', sek: 60, qm: T.P.K.A }; let n = 0, war = 0;
  if (art === 'luv') for (let i = 0; i < 300; i++) { T.inp.ax = -Math.sign(off()); T.advance(1 / 60); } T.inp.pb = art === 'power';
  for (let i = 0; i < 3600; i++) { if (i % 300 === 0) { T.P.x = x; T.P.z = z; } const P = T.P, r = P.ov || 0; T.inp.ax = art === 'luv' || art === 'lenkt' && r > 0.5 ? -Math.sign(off()) : 0; T.advance(1 / 60); if (T.dead > 0) { o.sturz = T.msg(); o.sek = +(i / 60).toFixed(1); break; }
    const w = Math.hypot(T.W.x, T.W.z); n++; o.v += P.u * 3.6; o.luv -= (P.vx * T.W.x + P.vz * T.W.z) / w * 3.6; o.zug += P.K.T; const q = P.ov || 0; o.ring = Math.max(o.ring, q); if (q >= 0.5 && war < 0.5) o.warnt++; war = q; if (!isFinite(P.x + P.K.T)) o.nan = 1; }
  Math.random = mal; T.inp.ax = 0; T.inp.pb = false; for (const k of ['v', 'luv', 'zug']) o[k] = +(o[k] / n).toFixed(1); o.ring = +o.ring.toFixed(2); return o; }"""
# Kite fällt mitten in Halse, Wende, Kurswechsel, Sprung oder Sturz ins Wasser, oder der Fahrer springt und wendet während des Starts: 13 s später (bei 12 kn 18 s) fährt er wieder normal, oder am Brouwersdam auf einer Welle schräg zum Strand. Ohne Lenken käme er bei viel Wind danach am Strand an
STARTRAND = """([spot, wind, board, kite]) => {
  T.R.render = () => {}; const out = {}, wr = a => Math.atan2(Math.sin(a), Math.cos(a)), off = () => wr(T.P.yaw - Math.atan2(T.W.x, T.W.z)), s = n => { for (let i = 0; i < n; i++) { T.advance(1 / 60); T.draw(1 / 60); } }, ab = () => { T.P.K.down = 1; }, halse = n => { for (let i = 0; i < 200 && !T.P.jibe; i++) { T.inp.ax = Math.sign(off()); s(1); } s(n); ab(); T.inp.ax = 0; };
  const F = { halse: () => halse(25), halseSpaet: () => halse(80), wende: () => { T.wende('w'); s(40); ab(); }, luv: () => { T.inp.ax = -Math.sign(off()); s(240); ab(); s(400); }, lee: () => { T.inp.ax = Math.sign(off()); s(20); ab(); s(300); }, sprung: () => { T.launch(6); s(20); ab(); }, sturz: () => { ab(); s(30); T.crash(); }, spaetSturz: () => { ab(); s(330); T.crash(); }, sprungImStart: () => { T.crash(); s(200); T.wende('w'); T.launch(6); } };
  for (const [name, f] of Object.entries(F)) { Object.assign(T.cfg, { sport: 'kite', spot, wind, light: 'tag', start: 'wasser', dir: null, kite, board, size: 'passt' }); T.play(); s(300); f(); T.inp.ax = 0; let fall = '', war = true; for (let i = 0; i < (wind > 12 ? 780 : 1080); i++) { s(1); const d = T.P.K.down > 0 || T.dead > 0; if (d && !war) fall += (T.dead > 0 ? T.msg() : 'Kite im Wasser') + ' nach ' + (i / 60).toFixed(1) + ' s '; war = d; }
    const P = T.P; out[name] = { v: Math.round(P.u * 3.6), kurs: Math.round(180 - Math.abs(off()) * 57.3), seite: Math.sign(off()) * P.K.ks, hoch: Math.round(Math.asin(P.K.k.y) * 57.3), fall, welle: !!P.wv, haengt: !!P.ws || P.K.down > 0 || T.st.auf > 0 }; }
  return out; }"""
# Höhe des Kites über dem Wasser beim Fahren, in Grad: Halbwind, Stick voll gegen den Wind gehalten und danach losgelassen. luv: Tempo genau gegen den Wind in km/h bei gehaltenem Stick
KITEHOCH = """([wind, kite]) => {
  const wr = a => Math.atan2(Math.sin(a), Math.cos(a)), off = () => wr(T.P.yaw - Math.atan2(T.W.x, T.W.z)), A = { halb: [], luv: [], los: [] }; T.R.render = () => {}; let v = 0, n = 0, lose = 0;
  Object.assign(T.cfg, { sport: 'kite', spot: 'reschensee', wind, light: 'tag', start: 'wasser', dir: null, kite, board: 'twintip', size: 'passt' });
  for (let k = 0; k < 4; k++) { T.play(); for (const [name, t, w] of [['halb', 480, 200], ['luv', 900, 300], ['los', 300, 120]]) for (let i = 0; i < t; i++) { const o = off(); T.inp.ax = name === 'luv' ? -Math.sign(o) : name === 'halb' ? Math.max(-1, Math.min(1, (Math.abs(o) - 1.57) * 3)) * Math.sign(o) : 0; T.advance(1 / 60); if (i > w && !T.P.air) { A[name].push(Math.asin(T.P.K.k.y) * 57.3); if (name === 'luv') { v -= (T.P.vx * T.W.x + T.P.vz * T.W.z) / Math.hypot(T.W.x, T.W.z) * 3.6; n++; } } if (T.P.K.s > 0.6) lose++; } }
  T.inp.ax = 0; const m = a => Math.round(a.sort((p, q) => p - q)[a.length >> 1]); return { halb: m(A.halb), luv: m(A.luv), los: m(A.los), hoehe: +(v / n).toFixed(1), lose }; }"""
# Wasserstart nach einem Sturz: erst sitzen, dann taucht der Kite ab und zieht den Fahrer hoch. kurs: erster Kurs zum Wind in Grad, wenn er steht, tief: tiefster Kite in Grad, lee: weitester Stand nach Lee,
# v4: km/h vier Sekunden nach dem Sitzen, am Ende fährt er Halbwind
WASSERSTART = """([wind, kite, board, spot]) => {
  const wr = a => Math.atan2(Math.sin(a), Math.cos(a)), off = () => wr(T.P.yaw - Math.atan2(T.W.x, T.W.z)), zu = () => 180 - Math.abs(off()) * 57.3; T.R.render = () => {};
  Object.assign(T.cfg, { sport: 'kite', spot, wind, light: 'tag', start: 'wasser', dir: null, kite, board, size: 'passt' }); const L = [];
  for (let n = 0; n < 3; n++) { T.play(); for (let i = 0; i < 400 + n * 170; i++) T.advance(1 / 60); T.crash(); for (let i = 0; i < 400 && T.dead > 0; i++) { T.advance(1 / 60); T.draw(1 / 60); }
    const o = { sitzt: 0, vsitz: 0, hoch0: Math.round(Math.asin(T.P.K.k.y) * 57.3), gegen: 0, kurs: 0, tief: 90, lee: 0, v4: 0, ende: 0, vende: 0, wieder: 0, unten: 0 }, sd = T.P.K.ks; let auf = 0;
    for (let i = 0; i < 660; i++) { T.inp.ax = 0; T.advance(1 / 60); T.draw(1 / 60); const P = T.P, K = P.K, ph = K.phi * sd; if (T.st.auf > 0.95 && !auf) { o.sitzt += 1 / 60; o.vsitz = Math.max(o.vsitz, P.u * 3.6); o.unten = Math.min(o.unten, P.y - T.waves.height(P.x, P.z)); } if (!auf) o.gegen = Math.min(o.gegen, ph); if (T.st.auf < 0.05 && !auf) { auf = i; } if (auf && i < auf + 100) o.kurs = Math.max(o.kurs, zu()); if (i < 330) { o.tief = Math.min(o.tief, Math.asin(K.k.y) * 57.3); if (P.ws) o.lee = Math.max(o.lee, (K.k.x * T.W.x + K.k.z * T.W.z) / Math.hypot(T.W.x, T.W.z)); } if (i === Math.round((1.2 + 4) * 60)) o.v4 = Math.hypot(P.vx, P.vz) * 3.6; if (T.dead > 0 || K.down > 0) o.wieder++; }
    o.ende = zu(); o.vende = Math.hypot(T.P.vx, T.P.vz) * 3.6; for (const k in o) o[k] = +o[k].toFixed(o[k] % 1 && Math.abs(o[k]) < 5 ? 2 : 0); L.push(o); }
  return L; }"""

# Nach einem normalen Sprung müssen die Leinen straff bleiben. lenk: Stick nach der Landung (0, luv, lee)
LANDUNG = """([spot, wind, kite, lenk, trick]) => {
  const wr = a => Math.atan2(Math.sin(a), Math.cos(a)), s = () => T.advance(1 / 60), o = { n: 0, stall: 0, lose: 0, wasser: 0, sturz: 0 }; T.R.render = () => {}; T.alle = true;
  for (const vor of [430, 570]) for (const laden of [T.gruen - 5, T.gruen, T.gruen + 5]) {
    Object.assign(T.cfg, { sport: 'kite', spot, wind, light: 'tag', dir: null, size: 'passt', kite, board: 'twintip', start: 'wasser' }); T.inp.ax = 0; T.keys.Space = 0; T.play(); for (let i = 0; i < vor; i++) s();
    T.keys.Space = 1; for (let i = 0; i < laden; i++) s(); T.keys.Space = 0; for (let i = 0; i < 220 && !T.P.air; i++) s();
    if (!T.P.air) continue; if (trick) { for (let i = 0; i < 12; i++) s(); T.choose(trick); }
    for (let i = 0; i < 900 && T.P.air; i++) s();
    if (T.dead > 0) { o.sturz++; continue; } o.n++; const sg = Math.sign(wr(T.P.yaw - Math.atan2(T.W.x, T.W.z))); let st = 0, lo = 0;
    for (let i = 0; i < 300 && !(T.dead > 0); i++) { T.inp.ax = i < 60 ? (lenk === 'luv' ? -sg : lenk === 'lee' ? sg : 0) * 0.8 : 0; s(); const K = T.P.K; if (K.stall) st = 1; if (K.s > 0.6) lo = 1; if (!isFinite(K.k.x + K.T + T.P.x)) o.nan = 1; if (K.down > 0) { o.wasser++; break; } }
    o.stall += st; o.lose += lo; }
  T.inp.ax = 0; T.alle = false; return o;
}"""

# Haltung beim Kiten: Bei viel Wind bleiben beide Hände an der Bar, bei wenig Wind lässt er die hintere ruhig los und greift nicht hektisch nach.
HAENDE = """([wind, spot]) => { const draw = T.R.render; T.R.render = () => {}; Object.assign(T.cfg, { sport: 'kite', spot, wind, light: 'tag', dir: null, size: 'passt', kite: 'freeride', board: 'twintip', start: 'wasser' }); T.play(); for (let i = 0; i < 400; i++) T.advance(1 / 60);
  const S = T.rider.sw, r = { frei: 0, kurz: 0, arm: 0, rauh: 0 }; let an = false, seit = 0 ; S.t = 0; for (let i = 0; i < 2700; i++) { T.advance(1 / 60); T.draw(1 / 60); const on = S.frei > 0.12; if (on !== an) { if (!on && seit < 45) r.kurz++; an = on; seit = 0; } seit++; r.frei += on / 2700; if (on) r.arm = Math.max(r.arm, S.arm.x.length() * (S.weich ?? 1)); r.rauh = Math.max(r.rauh, S.rauh || 0); }
  T.R.render = draw; for (const k in r) r[k] = +r[k].toFixed(2); return r; }"""
# Nach dem Sprung fährt er weiter wie vorher: Ferse nach Luv, auch wenn der Kite beim Aufsetzen tief vor dem Wind kurz von der anderen Seite zieht. bug: 1 erst halsen und auf dem anderen Bug springen
FUESSE = """([spot, wind, trick, bug]) => { const draw = T.R.render; T.R.render = () => {}; T.alle = true; const wr = a => Math.atan2(Math.sin(a), Math.cos(a)), lee = () => Math.sign(wr(T.P.yaw - Math.atan2(T.W.x, T.W.z))), s = () => T.advance(1 / 60), r = { n: 0, switch: 0, kurs: 0 };
  for (const vor of [500, 640, 780, 850]) { Object.assign(T.cfg, { sport: 'kite', spot, wind, light: 'tag', dir: null, size: 'passt', kite: 'freeride', board: 'twintip', start: 'wasser' }); T.inp.ax = 0; T.keys.Space = 0; T.play(); for (let i = 0; i < vor; i++) s();
    if (bug) { const a = lee(); T.wende('w'); for (let i = 0; i < 700 && (T.P.mv || i < 5); i++) s(); for (let i = 0; i < 240; i++) s(); if (lee() === a) continue; }
    T.keys.Space = 1; for (let i = T.gruen; i > 0; i--) s(); T.keys.Space = 0; for (let i = 0; i < 220 && !T.P.air; i++) s();
    if (!T.P.air) continue; if (trick) { for (let i = 0; i < 12; i++) s(); T.choose(trick); } const a = lee(); for (let i = 0; i < 1200 && T.P.air; i++) s(); if (T.dead > 0) continue; r.n++; if (lee() !== a) r.kurs++;
    let sw = 0; for (let i = 0; i < 180 && !(T.dead > 0) && !T.P.air; i++) { s(); if (T.st.face * lee() > 0) sw++; } if (sw > 5) r.switch++; }
  T.alle = false; T.R.render = draw; return r; }"""

# Pump-Knopf beim Wingen: kurze Züge heben das Foil und bringen Tempo, Dauerpumpen hebelt es aus. Der Knopf wird wie auf dem Handy gedrückt
DRUCK = """([spot, wind, art]) => {
  const malen = T.R.render, D = 1 / 60, b = document.getElementById('pump'), ev = (t, id = 7) => b.dispatchEvent(new PointerEvent(t, { pointerId: id, bubbles: true, cancelable: true })), an = () => ev('pointerdown'), aus = () => ev('pointerup'); T.R.render = () => {}; Object.assign(T.cfg, { sport: 'wing', spot, wind, light: 'tag', dir: null }); T.play(); T.inp.ax = T.inp.ay = 0; T.inp.btn = false; T.hud(1);
  const r = { sichtbar: !b.hidden, warn: 0, sturz: 0, msg: '', tip: '', druck: 0, ring: 0, wieder: 0 }; an(); let t = 0; for (; t < 20 && T.P.foil < 0.8; t += D) T.advance(D); aus(); r.fly = t; for (let i = 0; i < 240; i++) T.advance(D); const hoehe = () => T.P.y - T.waves.height(T.P.x, T.P.z); let h = 0, n = 0, v = 0, vor = 0, kopf = 0, raus = 0, v0 = 0;
  if (art === 'dauer' || art === 'bremse') an(); for (let i = 0; i < 900; i++) { t = i * D; if (art === 'zug') { if (i % 48 === 0) an(); if (i % 48 === 6) aus(); } if (art === 'bremse' && r.warn && t > r.warn + 0.5) { aus(); T.inp.ay = 1; } T.advance(D); T.draw(D); T.hud(D); if (T.dead > 0) { r.sturz = t; r.hang = +(t - raus).toFixed(2); r.msg = T.msg(); r.tip = document.getElementById('tip').textContent; break; } if (!r.warn && T.P.dk >= 0.68) r.warn = t; r.druck = Math.max(r.druck, T.P.dk); r.ring = Math.max(r.ring, +b.style.getPropertyValue('--d')); if (i > 240) { n++; h += hoehe(); v += T.P.u * 3.6; } if (T.P.bre) { if (!raus) { raus = t; v0 = T.P.u * 3.6; } r.brems = Math.round(v0 - T.P.u * 3.6); } } aus(); T.inp.ay = 0;
  if (r.sturz) { const fx = Math.sin(T.P.yaw), fz = Math.cos(T.P.yaw); for (let i = 0; i < 50 && T.doll; i++) { T.advance(D); const p = T.doll.p, l = k => p[k].x.x * fx + p[k].x.z * fz; vor = Math.max(vor, (l('head') - l('hipL'))); kopf = Math.max(kopf, l('hipL') - T.P.x * fx - T.P.z * fz); } for (let i = 0; i < 900 && (T.dead > 0 || T.P.foil < 0.8); i++) { T.inp.btn = false; T.advance(D); } r.wieder = T.P.foil >= 0.8 && !(T.dead > 0) && !T.P.bre; }
  T.R.render = malen; const f = x => +x.toFixed(2); return { ...r, fly: f(r.fly), warn: f(r.warn), sturz: f(r.sturz), druck: f(r.druck), hub: n ? Math.round(h / n * 100) : 0, kmh: n ? Math.round(v / n) : 0, vor: Math.round(vor * 100), gehalten: !!T.inp.pb };
}"""

# Wingfoil: Der Stick vor und zurück ist das Gewicht. Vorn sinkt das Foil bis zum Aufsetzen, hinten steigt es, ganz hinten bis zum Sturz
GEWICHT = """([spot, wind]) => {
  const malen = T.R.render, D = 1 / 60, cl = x => Math.max(-1, Math.min(1, x)), off = () => { const a = T.P.yaw - Math.atan2(T.W.x, T.W.z); return Math.atan2(Math.sin(a), Math.cos(a)); }, f = x => +x.toFixed(2); T.R.render = () => {};
  const lauf = (ay, sek, vor = 600) => { Object.assign(T.cfg, { sport: 'wing', spot, wind, light: 'tag', dir: null }); T.play(); const r = { h: 0, v: 0, auf: false, sturz: 0, warn: 0, tip: '', h1: 0, go1: 0, ring: 0, hueft: 0 }; let n = 0, h0 = 0;
    const tritt = (y, pb) => { T.inp.ax = cl((Math.abs(off()) - 1.75) * 3) * Math.sign(off()); T.inp.ay = y; T.inp.pb = pb && T.P.foil < 0.5; T.advance(D); }, hoehe = () => T.P.B.y - T.P.fw;
    for (let i = 0; i < vor; i++) tritt(0, true); r.v0 = Math.round(T.P.u * 3.6); for (let i = 0; i < 60; i++) { tritt(0, false); h0 += hoehe() / 60; }
    for (let i = 0; i < sek * 60; i++) { tritt(ay, false); if (i % 6 === 0) { T.draw(D); T.hud(0.1); const j = T.rider.body.j; r.hueft = f((j.pel.z - (j.fL.z + j.fR.z) / 2)); } const t = (i + 1) * D; if (T.dead > 0) { r.sturz = f(t); r.tip = document.getElementById('tip').textContent; break; } if (!r.warn && document.getElementById('tip').textContent.includes('kommt hoch')) r.warn = f(t); if (T.P.foil < 0.5) r.auf = true; if (i === 59) { r.h1 = f(hoehe() - h0); r.go1 = f(T.P.go); } r.ring = Math.max(r.ring, +document.getElementById('pump').style.getPropertyValue('--d')); if (i >= 120) { n++; r.h += hoehe(); r.v += T.P.u * 3.6; } }
    T.inp.ay = 0; r.h = n ? Math.round(r.h / n * 100) : 0; r.v = n ? Math.round(r.v / n) : 0; r.marke = +document.getElementById('pump').style.getPropertyValue('--g'); return r; };
  const start = ay => { Object.assign(T.cfg, { sport: 'wing', spot, wind, light: 'tag', dir: null }); T.play(); for (let i = 0; i < 900; i++) { T.inp.ax = cl((Math.abs(off()) - 1.75) * 3) * Math.sign(off()); T.inp.ay = ay; T.inp.pb = T.P.foil < 0.5; T.advance(D); if (T.P.up) { T.inp.ay = 0; return { t: f(i * D), v: f(T.P.u * 3.6) }; } } T.inp.ay = 0; return { t: 0, v: 0 }; };
  const o = { mitte: lauf(0, 20), vorn: lauf(0.5, 10), ganzvorn: lauf(1, 6), hinten: lauf(-0.5, 15), ganzhinten: lauf(-1, 12), ab: start(0), abHinten: start(-1), abVorn: start(1) }; T.R.render = malen; return o;
}"""

# In Wellen: Ist der Flügel aus dem Wasser, trägt er nicht mehr. Niemand fährt so weiter, entweder taucht er sofort wieder ein oder der Fahrer stürzt
RAUS = """([spot, wind]) => {
  const malen = T.R.render, D = 1 / 60, cl = x => Math.max(-1, Math.min(1, x)), off = () => { const a = T.P.yaw - Math.atan2(T.W.x, T.W.z); return Math.atan2(Math.sin(a), Math.cos(a)); }; T.R.render = () => {}; Object.assign(T.cfg, { sport: 'wing', spot, wind, light: 'tag', dir: null }); T.play(); const x0 = T.P.x, z0 = T.P.z; let lauf = 0, lang = 0, n = 0, sturz = 0, tot = false;
  for (let i = 0; i < 60 * 90; i++) { if (i && i % 1200 === 0 && !T.P.air && !(T.dead > 0)) { const P = T.P, h = T.waves.height(P.x, P.z); P.x = x0; P.z = z0; const d = T.waves.height(x0, z0) - h; P.B.y += d; P.y += d; P.fw += d; P.py += d; } /* an die alte Stelle setzen, auf gleicher Höhe über dem Wasser */ T.inp.ax = cl((Math.abs(off()) - 1.5) * 3) * Math.sign(off()); T.inp.btn = T.P.foil < 0.5; T.advance(D); const d = T.dead > 0; if (d && !tot) sturz++; tot = d; if (!d && !T.P.air && !T.P.bre && T.P.fz > 1 && T.P.foil > 0.5 && T.foilTiefe().m < 0) { if (!lauf) n++; lauf += D; lang = Math.max(lang, lauf); } else lauf = 0; }
  T.inp.ax = 0; T.inp.btn = false; T.R.render = malen; return { n, sturz, lang: +lang.toFixed(2) };
}"""

# Foil an der Luft: Abheben mit der Nase voran, in der Kurve tiefer fahren, Flügel aus dem Wasser heißt Sturz, ein kurzes Antippen der Oberfläche fängt der Fahrer ab
FOILLUFT = """([sport, wind, ex]) => {
  const malen = T.R.render, D = 1 / 60, cl = x => Math.max(-1, Math.min(1, x)), off = () => { const a = T.P.yaw - Math.atan2(T.W.x, T.W.z); return Math.atan2(Math.sin(a), Math.cos(a)); }, hoehe = () => T.P.B.y - T.waves.height(T.P.x, T.P.z); T.R.render = () => {};
  const tritt = i => { const P = T.P, f = P.foil > 0.5; T.inp.pb = sport === 'wing' && !f; T.advance(D); }, r = x => +x.toFixed(2), o = {};
  const start = () => { Object.assign(T.cfg, { sport, spot: 'reschensee', wind, light: 'tag', dir: null, size: 'passt', board: 'twintip', ...ex }); T.play(); T.inp.ax = T.inp.ay = 0; let nase = 0, ab = 0, i = 0; for (; i < 1500 && !(T.P.foil > 0.9 && T.P.fz > 1.5 && hoehe() > 0.36); i++) { tritt(i); if (T.P.up && T.P.foil < 0.9) { ab ||= i; nase = Math.max(nase, -T.P.pit); } } return [nase, i < 1500]; };
  const [nase, oben] = start(); let h = 0, eben = 0; for (let i = 0; i < 90; i++) { tritt(i); h += hoehe() / 90; eben += -T.P.pit / 90; } Object.assign(o, { oben, nase: r(nase), eben: r(eben), h: r(h) });
  { const s = Math.sign(off()); let hk = 0, tief = 9, lage = 0, n = 0; for (let i = 0; i < 100; i++) { T.inp.ax = s; tritt(i); if (i >= 40) { hk += hoehe(); n++; lage = Math.max(lage, Math.abs(T.P.rol)); } tief = Math.min(tief, T.foilTiefe().m); } T.inp.ax = 0; Object.assign(o, { kurve: r(hk / n), lage: r(lage), tief: r(tief), kurveSturz: T.dead > 0 }); }
  const heben = cm => { start(); for (let i = 0; i < 60; i++) tritt(i); const d = T.foilTiefe().m + cm / 100; T.P.B.y += d; T.P.y += d; const v0 = T.P.u; let t = 0; for (; t < 150 && !(T.dead > 0); t++) tritt(t); return [T.dead > 0 ? T.msg() : '', r(t * D), T.P.foil > 0.5, r(v0 * 3.6)]; };
  o.raus = heben(15); o.kurz = heben(1); T.inp.pb = false; T.R.render = malen; return o;
}"""

# Antritt, Drehen und Kamera beim Windsurfen und Wingen, danach vier Minuten Fahrt mit Sprüngen: Höhe und Tempo bleiben glaubwürdig
ANTRITT = """([sport, spot, wind]) => {
  const malen = T.R.render, D = 1 / 60, cl = x => Math.max(-1, Math.min(1, x)), off = () => { const a = T.P.yaw - Math.atan2(T.W.x, T.W.z); return Math.atan2(Math.sin(a), Math.cos(a)); }, wing = sport === 'wing'; T.R.render = () => {}; Object.assign(T.cfg, { sport, spot, wind, light: 'tag', dir: null }); T.play();
  const x0 = T.P.x, z0 = T.P.z, kurs = z => { T.inp.ax = cl((Math.abs(off()) - z) * 3) * Math.sign(off()); T.inp.btn = wing && T.P.foil < 0.5; }; let t35 = 0, dreh = 0, hoch = 0, top = 0, n = 0, la = 0; const nah = () => Math.hypot(T.cam.position.x - T.P.x, T.cam.position.z - T.P.z);
  let kam = [99, 0], seit = 0; for (let i = 0; i < 900; i++) { kurs(1.57); T.advance(D); T.draw(D); if (!t35 && T.P.u * 3.6 > 35) t35 = i * D; seit = T.P.air ? 0 : seit + 1; if (i > 600 && !(T.dead > 0) && seit > 45 && T.P.u * 3.6 > 30) kam = [nah(), T.cam.fov]; /* Kamera in voller Fahrt, nicht im Sprung oder Sturz. Nach einem Hüpfer über einen Kamm braucht sie eine Dreiviertelsekunde zurück */ } const s = Math.sign(off()); for (let i = 0; i < 60; i++) { T.inp.ax = s; T.advance(D); dreh = Math.max(dreh, Math.abs(T.P.yr) * 57.3); }
  for (let i = 0; i < 60 * 240; i++) { if (i % 1200 === 0 && !T.P.air) { T.P.x = x0; T.P.z = z0; } kurs([1.57, 1.05, 1.3, 1.8][Math.floor(i / 1200) % 4]); if (i % 420 < 35) T.inp.btn = true; T.advance(D); if (T.P.air) { hoch = Math.max(hoch, T.P.maxh); if (!la) n++; } la = T.P.air; if (!(T.dead > 0)) top = Math.max(top, T.P.u * 3.6); }
  T.inp.ax = 0; T.inp.btn = false; T.R.render = malen; const r = x => +x.toFixed(1); return { t35: r(t35), dreh: Math.round(dreh), hoch: r(hoch), top: Math.round(top), n, nah: r(kam[0]), fov: Math.round(kam[1]) };
}"""

# Halse beim Windsurfen und Wingen in beide Richtungen: Ablauf, Reichweite der Hände, Füße, Tempo. Danach eine abgebrochene Halse
HALSE = """([sport, spot, wind]) => {
  const wr = a => Math.atan2(Math.sin(a), Math.cos(a)), off = () => wr(T.P.yaw - Math.atan2(T.W.x, T.W.z)), D = 1 / 60, foil = sport === 'wing', rig = () => foil ? T.craft.wing : T.craft.sail.g; T.R.setPixelRatio(1); T.R.setSize(64, 36, false);
  Object.assign(T.cfg, { sport, spot, wind, light: 'tag', dir: null }); T.play(); const x0 = T.P.x, z0 = T.P.z, out = [], fahr = n => { for (let i = 0; i < n; i++) { T.inp.btn = foil && T.P.foil < 0.5; T.advance(D); T.draw(D); } T.inp.btn = false; }; const malen = T.R.render; T.R.render = () => {}; fahr(700);
  const V3 = T.cam.position.constructor, lage = () => { const g = rig(), a = new V3(0, 0, 1).applyQuaternion(g.quaternion); return foil ? [a, new V3(Math.sign(g.scale.x), 0, 0).applyQuaternion(g.quaternion)] : [a]; };
  for (let k = 0; k < 2; k++) { T.P.x = x0; T.P.z = z0; fahr(200); const s = Math.sign(off()), v0 = T.P.u * 3.6; let min = 99, dreh = 0, arm = 0, end = 0, schift = 0, fuss = 0, foilmin = 1, luft = 0; let q0 = lage();
    for (let i = 0; i < 600; i++) { const t = i * D; T.inp.ax = Math.sign(off()) === s || Math.abs(off()) < 1.4 ? s : 0; T.advance(D); T.draw(D); min = Math.min(min, T.P.u * 3.6); foilmin = Math.min(foilmin, T.P.foil); if (T.P.air) luft++; const J = T.P.jb, q = lage();
      const w = Math.max(...q.map((a, n) => a.angleTo(q0[n]))) / D; if (i > 2) dreh = Math.max(dreh, w); q0 = q; if (J && T.dead <= 0) for (const n of ['hL', 'hR']) { const h = T.rider.body.j?.[n]; if (h) arm = Math.max(arm, h.distanceTo(T.rider.p[n])); }
      if (!schift && T.st.sideT === -s) schift = t; if (!fuss && T.P.fs === -s) fuss = t; if (!end && schift && fuss && !J && !T.P.fp && t > 1) end = t; }
    T.inp.ax = 0; out.push({ v0: Math.round(v0), min: Math.round(min), foil: +foilmin.toFixed(1), schift: +schift.toFixed(1), fuss: +fuss.toFixed(1), end: +end.toFixed(1), dreh: +dreh.toFixed(1), arm: +arm.toFixed(2), luft, ok: T.st.side * -s > 0.9 && T.P.fs === -s && !T.P.jb && !T.dead }); }
  T.P.x = x0; T.P.z = z0; fahr(200); const s = Math.sign(off()); let tief = 9, qm = 0; for (let i = 0; i < 90 && Math.abs(off()) > 0.65; i++) { T.inp.ax = s; T.advance(D); T.draw(D); } for (let i = 0; i < 300; i++) { T.inp.ax = Math.abs(off()) < 1.4 ? -s : 0; T.advance(D); T.draw(D); qm = Math.max(qm, T.P.jb?.q || 0); tief = Math.min(tief, off() * s); } T.inp.ax = 0;
  T.R.render = malen; return { out, ab: { q: +qm.toFixed(2), tief: +tief.toFixed(2), ok: tief > 0 && T.st.side * s > 0.9 && T.P.fs === s && !T.P.jb } };
}"""

# Wende beim Wingen auf beiden Bugen: durch den Wind und nie vor den Wind, auf dem Foil bleiben, Hände am Wing, die Füße wechseln erst danach
WINGWENDE = """([spot, wind]) => {
  const D = 1 / 60, off = () => { const a = T.P.yaw - Math.atan2(T.W.x, T.W.z); return Math.atan2(Math.sin(a), Math.cos(a)); }, malen = T.R.render, V3 = T.cam.position.constructor; T.R.render = () => {};
  Object.assign(T.cfg, { sport: 'wing', spot, wind, light: 'tag', dir: null }); T.play(); const x0 = T.P.x, z0 = T.P.z, out = [], fahr = n => { for (let i = 0; i < n; i++) { T.inp.btn = T.P.foil < 0.5; T.advance(D); T.draw(D); } T.inp.btn = false; }, lage = () => { const g = T.craft.wing; return [new V3(0, 0, 1).applyQuaternion(g.quaternion), new V3(Math.sign(g.scale.x), 0, 0).applyQuaternion(g.quaternion)]; }; fahr(700);
  for (let k = 0; k < 4; k++) { const P = T.P, h = T.waves.height(P.x, P.z); P.x = x0; P.z = z0; { const d = T.waves.height(x0, z0) - h; P.B.y += d; P.y += d; P.fw += d; P.py += d; } /* auf gleicher Höhe über dem Wasser versetzen, sonst wirft es ihn vom Foil */ fahr(200); for (let i = 0; i < 1200 && (T.P.u < 5 || T.P.foil < 0.9 || !(T.P.fz > 2)); i++) fahr(1); const s = Math.sign(off()), s0 = T.score, v0 = T.P.u * 3.6, start = T.wende('w'); let min = 99, foil = 1, dreh = 0, arm = 0, end = 0, fuss = 0, luft = 0, im = false, lee = false, q0 = lage();
    for (let i = 0; i < 540; i++) { T.advance(D); T.draw(D); const t = i * D, q = lage(), J = T.P.jb; if (!end) { min = Math.min(min, T.P.u * 3.6); foil = Math.min(foil, T.P.foil); im ||= Math.abs(off()) > 3; lee ||= Math.abs(off()) < 0.8; } if (T.P.air) luft++; if (i > 2) dreh = Math.max(dreh, ...q.map((a, n) => a.angleTo(q0[n]) / D)); q0 = q;
      if (J) for (const n of ['hL', 'hR']) { const h = T.rider.body.j?.[n]; if (h) arm = Math.max(arm, h.distanceTo(T.rider.p[n])); } if (!end && !J) end = t; if (!fuss && T.P.fs === -s) fuss = t; }
    out.push({ v0: Math.round(v0), min: Math.round(min), foil: +foil.toFixed(2), end: +end.toFixed(1), fuss: +fuss.toFixed(1), dreh: +dreh.toFixed(1), arm: +arm.toFixed(2), pts: T.score - s0, wind: im, lee, luft, nachher: Math.round(T.P.u * 3.6), ok: start && Math.sign(off()) === -s && T.st.side * -s > 0.9 && T.P.fs === -s && !T.P.jb && !(T.dead > 0) }); }
  T.R.render = malen; return out;
}"""
# Halsen und Wenden aus dem Menü beim Wingfoilen: Jede endet auf der richtigen Seite und in der richtigen Stellung, Punkte gibt es einmal
# Die anderen auf dem Wasser zählen hier nicht (ruhe): Der Test setzt den Fahrer immer wieder an dieselbe Stelle, dort kreuzt sonst zufällig jemand
WINGTECH = """([wind]) => {
  const draw = T.R.render, D = 1 / 60, out = [], off = () => { const a = T.P.yaw - Math.atan2(T.W.x, T.W.z); return Math.atan2(Math.sin(a), Math.cos(a)); }; T.R.render = () => {}; Object.assign(T.cfg, { sport: 'wing', spot: 'reschensee', wind, light: 'tag', dir: null }); T.play();
  const x0 = T.P.x, z0 = T.P.z, fahr = n => { for (let i = 0; i < n; i++) { T.inp.pb = T.P.foil < 0.5; T.advance(D); } }; fahr(700);
  for (const id of ['w', 'dj', 'k', 'hi', 'ho', 'fi', 'wo', 'fi', 'fo', 'hi', 'wo', 'k', 'dj']) { T.P.x = x0; T.P.z = z0; fahr(300); for (let i = 0; i < 900 && (T.P.foil < 0.9 || T.P.u < 6); i++) fahr(1); const s = Math.sign(off()), sc = T.score, v0 = T.P.u * 3.6, falsch = ([...T.mates, ...T.foiler.dabei].forEach(f => { f.ruhe = 1e9; }), ['wo', 'ho', 'fo'].includes(id) ? ['w', 'dj', 'k', 'hi', 'fi'] : ['wo', 'ho', 'fo']).some(f => T.wende(f)), ok = T.wende(id); let t = 0, min = 99, foil = 1, end = 0, lee = false, luv = false, arm = 0, dreh = 0;
    for (let i = 0; i < 900; i++) { T.inp.pb = false; T.advance(D); t += D; if (i % 6 === 0) T.draw(D); if (!end) { min = Math.min(min, T.P.u * 3.6); foil = Math.min(foil, T.P.foil); lee ||= Math.abs(off()) < 0.5; luv ||= Math.abs(off()) > 2.9; dreh += Math.abs(T.P.yr) * D; if (T.P.jb && i % 6 === 0) for (const n of ['hL', 'hR']) { const h = T.rider.body.j?.[n]; if (h) arm = Math.max(arm, h.distanceTo(T.rider.p[n])); } if (!T.P.jb && !(T.P.fp > 0) || T.dead > 0) end = t; } if (end && t > end + 2.5) break; }
    out.push({ id, ok, falsch: !!falsch, neu: Math.sign(off()) !== s, lee, luv, v0: Math.round(v0), min: Math.round(min), foil: +foil.toFixed(2), end: +end.toFixed(1), dreh: +dreh.toFixed(1), arm: +arm.toFixed(2), pts: T.score - sc, tw: !!T.P.tw, toeside: T.P.fs !== Math.sign(off()), sturz: T.dead > 0, was: T.dead > 0 ? T.msg() : '' }); }
  if (T.P.tw) T.wende('fo'); T.R.render = draw; return out;
}"""
# Wenden und Halsen aus dem Menü beim Windsurfen: richtige Seite, richtiger Weg, Hände am Baum, kein ruckendes Segel. Zu langsam geht keine Halse
WINDTECH = """([wind, spot]) => {
  const draw = T.R.render, D = 1 / 60, out = [], V3 = T.cam.position.constructor, off = () => { const a = T.P.yaw - Math.atan2(T.W.x, T.W.z); return Math.atan2(Math.sin(a), Math.cos(a)); }; T.R.render = () => {}; Object.assign(T.cfg, { sport: 'wind', spot, wind, light: 'tag', dir: null }); T.play();
  const lahm = T.P.u < 7 && T.wende('dj'), x0 = T.P.x, z0 = T.P.z, fahr = n => { for (let i = 0; i < n; i++) T.advance(D); }; fahr(600);
  for (const id of ['w', 'ht', 'hp', 'dj', 'k', 'w', 'ht', 'hp', 'dj', 'k']) { T.P.x = x0; T.P.z = z0; fahr(400); for (let i = 0; i < 900 && (T.P.u < 8 || T.P.air); i++) fahr(1); const s = Math.sign(off()), sc = T.score, v0 = T.P.u * 3.6, ok = T.wende(id); let t = 0, min = 99, end = 0, lee = false, luv = false, arm = 0, dreh = 0, rigg = 0, q0 = null;
    for (let i = 0; i < 900; i++) { T.advance(D); T.draw(D); t += D; if (!end) { const q = new V3(0, 0, 1).applyQuaternion(T.craft.sail.g.quaternion); if (q0) rigg = Math.max(rigg, q.angleTo(q0) / D); q0 = q; min = Math.min(min, T.P.u * 3.6); lee ||= Math.abs(off()) < 0.5; luv ||= Math.abs(off()) > 2.9; dreh += Math.abs(T.P.yr) * D; if (T.P.jb) for (const n of ['hL', 'hR']) { const h = T.rider.body.j?.[n]; if (h) arm = Math.max(arm, h.distanceTo(T.rider.p[n])); } if (!T.P.jb || T.dead > 0) end = t; } if (end && t > end + 2.5) break; }
    out.push({ id, ok, neu: Math.sign(off()) !== s, lee, luv, v0: Math.round(v0), min: Math.round(min), end: +end.toFixed(1), dreh: +dreh.toFixed(1), rigg: +rigg.toFixed(1), arm: +arm.toFixed(2), pts: T.score - sc, fuss: T.P.fs === Math.sign(off()), sturz: T.dead > 0 ? T.msg() : '' }); }
  T.R.render = draw; return { lahm: !!lahm, out };
}"""
WINGKNOPF = """() => {
  const malen = T.R.render, wk = document.getElementById('wk'), D = 1 / 60, o = {}; T.R.render = () => {}; Object.assign(T.cfg, { sport: 'wing', spot: 'reschensee', wind: 18, light: 'tag', dir: null }); T.play(); document.getElementById('load')?.remove(); T.advance(D); T.turnMenu(D); o.verdrängtNix = wk.hidden && !T.wende('w');
  const fahr = n => { for (let i = 0; i < n; i++) { T.inp.btn = T.P.foil < 0.5; T.advance(D); } T.inp.btn = false; T.turnMenu(D); T.hud(1); }; fahr(700); const r = wk.getBoundingClientRect(); o.da = !wk.hidden && wk.textContent === 'Wenden' && r.width >= 44; o.frei = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === wk;
  const wm = document.getElementById('wm'); wk.onpointerdown({ preventDefault() {} }); o.auswahl = wm.classList.contains('show') && [...wm.children].map(b => b.dataset.id).join() === 'w,dj,k,hi,fi' && wk.hidden; wm.children[0].onpointerdown({ preventDefault() {} }); o.tippen = !!T.P.jb?.w && !wm.classList.contains('show'); fahr(700); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ' })); o.taste = wm.classList.contains('show'); dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit2' })); o.ziffer = !!T.P.jb?.duck; T.play(); o.neustart = !T.P.jb; T.cfg.sport = 'wind'; T.play(); fahr(500); o.windsurfen = !wk.hidden; wk.onpointerdown({ preventDefault() {} }); o.windAuswahl = [...wm.children].map(b => b.dataset.id).join() === 'w,hp,dj,ht,k' && wm.classList.contains('show'); wm.children[0].onpointerdown({ preventDefault() {} }); o.windTippen = !!T.P.jb?.w; T.R.render = malen; return o;
}"""
# Seitenwechsel ohne Fußwechsel: Die Füße dürfen sich gegen das Board nicht bewegen. Auf dem Twintip stecken sie immer in den Schlaufen
SCHLAUFEN = """board => {
  const malen = T.R.render, D = 1 / 60, out = []; T.R.render = () => {}; const V3 = T.cam.position.constructor;
  for (const id of board === 'direct' ? ['hi', 'w', 'wr', 'fi+wo', 'fi+ho'] : ['hi', 'fi', 'w', 'wr']) { Object.assign(T.cfg, { sport: 'kite', spot: 'reschensee', wind: 18, light: 'tag', dir: null, size: 'passt', kite: 'freeride', board }); T.play(); const run = n => { for (let i = 0; i < n; i++) { T.advance(D); if (n - i < 20) T.draw(D); } }; run(500); const [a, b] = id.split('+'); if (b) { T.wende(a); run(400); }
    const auf = () => { const m = T.craft.bd; m.updateMatrix(); const i = m.matrix.clone().invert(); return ['fL', 'fR'].map(k => { const v = new V3().copy(T.rider.p[k]).applyMatrix4(i); v.y = 0; return v; }); }, f0 = auf(), ok = T.wende(b || a); let weg = 0; for (let i = 0; i < 420; i++) { T.advance(D); T.draw(D); if (T.P.air && !T.P.hop) break; auf().forEach((v, k) => { weg = Math.max(weg, v.distanceTo(f0[k])); }); } out.push({ id, ok, weg: +weg.toFixed(3) }); }
  T.R.render = malen; return out;
}"""

# Tempo beim Absprung: Kurs halten (Grad zum Wind wie bei KURSE), auf Wunsch vorher S-Kurven mit „Power“, bei Grün loslassen.
# vor: km/h beim Druck auf den Knopf, ab: beim Verlassen des Wassers. Mittel aus vier Anläufen, sonst entscheidet eine Böe
# rasend: Anteil der Fahrt über 65 km/h in Prozent. Ganz null wird er nicht: Hüpft das Board über einen Kamm, bremst eine halbe Sekunde lang kein Wasser
ABSPRUNG = """([wind, grad, power, board, lv = 1]) => {
  const malen = T.R.render, D = 1 / 60, wr = a => Math.atan2(Math.sin(a), Math.cos(a)), r = { vor: 0, ab: 0, h: 0, max: 0, n: 0, sturz: 0 }; let b = 0, schnell = 0; T.R.render = () => {}; T.cfg.sport = 'kite';
  for (const lang of [480, 560, 640, 720]) {
    T.keys.Space = 0; T.inp.pb = false; Object.assign(T.cfg, { sport: 'kite', spot: 'gold', wind, dir: null, light: 'tag', size: 'passt', kite: 'freeride', board, start: 'wasser' }); (T.best.kite ||= {}).xp = T.schwelle(lv); T.play();
    const st = () => { const w = Math.atan2(T.W.x, T.W.z), s = Math.sign(wr(T.P.yaw - w)) || 1; T.inp.ax = Math.max(-1, Math.min(1, wr(T.P.yaw - w - s * (Math.PI - grad / 57.296)) * 2.5)); T.advance(D); if (!T.P.air) { const v = T.P.u * 3.6; r.max = Math.max(r.max, v); b++; schnell += v > 65; } };
    for (let i = 0; i < lang; i++) { T.inp.pb = power && i > lang - 150; st(); } T.inp.pb = false;
    const vor = T.P.u * 3.6; let ab = vor, h = 0; T.keys.Space = 1; for (let i = 0; i < T.gruen && !T.P.air; i++) st(); T.keys.Space = 0; for (let i = 0; i < 60 && !T.P.air; i++) { ab = T.P.u * 3.6; st(); }
    T.inp.ax = 0; if (!T.P.air || T.dead > 0) { r.sturz++; continue; } for (let i = 0; i < 1200 && T.P.air; i++) { T.advance(D); h = Math.max(h, T.P.maxh); } if (T.dead > 0) r.sturz++; r.vor += vor; r.ab += ab; r.h += h; r.n++;
  }
  T.R.render = malen; T.best.kite.xp = 0; for (const k of ['vor', 'ab', 'h']) r[k] = +(r[k] / r.n).toFixed(1); r.max = Math.round(r.max); r.weg = Math.round((1 - r.ab / r.vor) * 100); r.rasend = +(schnell / b * 100).toFixed(1); return r;
}"""
# Kicker: Am halben Wind fahren, bis der Sprungknopf „Kicker“ zeigt, nach einer Viertelsekunde drücken und bei Grün loslassen.
# art „ohne“ drückt nur, wenn keine Welle gemeldet ist, „frueh“ lässt zu früh los, „gelb“ kurz vor Grün, „knapp“ am Rand von Grün. lv: Level. steht: Der Balken ist 0,2 s nach dem Abheben noch zu sehen. warte: Sekunden bis zur ersten Meldung, rampe: So viele Meter liegt das Wasser beim Abheben höher als im Tal davor
KICKER = """([spot, wind, art, board, lv = 1]) => {
  const malen = T.R.render, D = 1 / 60, wr = a => Math.atan2(Math.sin(a), Math.cos(a)), out = [], knopf = document.getElementById('act'); T.R.render = () => {}; T.cfg.sport = 'kite';
  for (const lang of Array.from({ length: 14 }, (_, i) => 390 + i * 23)) {
    T.keys.Space = 0; T.inp.pb = false; Object.assign(T.cfg, { sport: 'kite', spot, wind, dir: null, light: 'tag', size: 'passt', kite: 'freeride', board, start: 'wasser' }); (T.best.kite ||= {}).xp = T.schwelle(lv); T.play(); let nr = 0;
    const st = () => { const w = Math.atan2(T.W.x, T.W.z), s = Math.sign(wr(T.P.yaw - w)) || 1; T.inp.ax = T.P.air ? 0 : Math.max(-1, Math.min(1, wr(T.P.yaw - w - s * Math.PI / 2) * 2.5)); T.advance(D); if (nr++ % 6 === 0) T.hud(0.1); }, meldet = () => knopf.classList.contains('kicker') && knopf.textContent === 'Kicker';
    for (let i = 0; i < lang; i++) st(); let t = 0; while (t < 30 && (T.P.air || (art === 'ohne' ? meldet() : !meldet()))) { st(); t += D; } if (t >= 30) { out.push({ warte: null }); continue; }
    for (let i = 0; i < 15; i++) st(); T.keys.Space = 1; for (let i = 0; i < (art === 'frueh' ? 12 : art === 'gelb' ? Math.round(T.gruen * 0.68) : art === 'knapp' ? T.gruen - 9 : T.gruen) && !T.P.air; i++) st(); T.keys.Space = 0; let los = 0, sagte = ''; const see = []; for (; los < 110 && !T.P.air && !(T.dead > 0); los++) { see.push(T.waves.height(T.P.x, T.P.z)); st(); T.hud(0.001); if (T.P.kw || T.P.air) sagte = document.getElementById('guete').textContent; }
    let h = 0, luft = 0, steht = false; for (; luft < 20 && T.P.air; luft += D) { st(); h = Math.max(h, T.P.maxh); if (luft < 0.2) steht = document.getElementById('skala').classList.contains('show'); } T.hud(0.1); out.push({ warte: +t.toFixed(1), h: +h.toFixed(1), luft: +luft.toFixed(1), los: +(los * D).toFixed(2), rampe: +(see.at(-1) - Math.min(...see.slice(-60))).toFixed(1), sturz: T.dead > 0 ? T.msg() : '', sagt: /Kicker/.test(document.getElementById('msg').textContent), guete: sagte, steht });
  }
  T.R.render = malen; T.best.kite.xp = 0; return out;
}"""
# Tempo je Kurs: Winkel zum wahren Wind in Grad, 90 ist Halbwind, mehr ist Raumwind
KURSE = """([sport, wind, winkel]) => {
  const cl = x => Math.max(-1, Math.min(1, x)), wr = a => Math.atan2(Math.sin(a), Math.cos(a)); Object.assign(T.cfg, { sport, spot: 'reschensee', wind, light: 'tag', dir: null }); T.play(); const x = T.P.x, z = T.P.z;
  return winkel.map(w => { let v = 0, n = 0; for (let i = 0; i < 2880; i++) { if (i % 300 === 0) { T.P.x = x + 40 * (i / 300 % 3 - 1); T.P.z = z + 30 * (i / 300 % 4 - 2); } /* andere Stelle, andere Böen */ const off = wr(T.P.yaw - Math.atan2(T.W.x, T.W.z)); T.inp.ax = cl((Math.abs(off) - (180 - w) / 57.3) * 3) * Math.sign(off); T.inp.btn = sport === 'wing' && T.P.foil < 0.5; T.advance(1 / 60); if (i > 480) { v += Math.hypot(T.P.vx, T.P.vz) * 3.6; n++; } } T.inp.ax = 0; T.inp.btn = false; return Math.round(v / n); });
}"""

# Handy quer: Fahrer und Kite gemeinsam im Bild, bei Sprung und Loop. Gerechnet wird nur die Kamera, nicht das Bild.
QUER = """wind => {
  const zeichne = T.R.render; T.R.render = () => {}; Object.assign(T.cfg, { sport: 'kite', spot: 'lauterbourg', wind, light: 'tag', size: 'passt', dir: null }); T.play();
  const V = T.P.K.k.clone(), n = { fahrt: 0, luft: 0 }, kite = { fahrt: 0, luft: 0 }, px = []; let mann = 0, loops = 0, was = 0;
  for (let i = 0; i < 1800; i++) { const p = T.P; T.inp.btn = i % 420 > 240 && i % 420 < 310 || (i > 900 && p.air && p.vy < 3 && p.vy > 1); T.advance(1 / 60); T.draw(1 / 60); if (T.P.K.loop && !was) loops++; was = T.P.K.loop; if (i < 150 || i % 3) continue;
    const q = T.P, k = q.air ? 'luft' : 'fahrt'; n[k]++; V.copy(q.K.k).multiplyScalar(22); V.x += q.x; V.y += q.y + 1; V.z += q.z; V.project(T.cam); if (V.z < 1 && Math.max(Math.abs(V.x), Math.abs(V.y)) < 1) kite[k]++;
    V.set(q.x, q.y + 1.8, q.z).project(T.cam); const y = V.y; V.set(q.x, q.y, q.z).project(T.cam); if (Math.abs(V.x) < 0.7 && V.y > -1 && y < 1) mann++; px.push((y - V.y) / 2 * innerHeight); }
  T.inp.btn = false; T.R.render = zeichne; const r = (a, b) => b ? Math.round(a / b * 100) : 100; px.sort((a, b) => a - b); return { fahrt: r(kite.fahrt, n.fahrt), luft: r(kite.luft, n.luft), mann: r(mann, n.fahrt + n.luft), px: Math.round(px[px.length >> 1]), loops };
}"""
# Anzeigen dürfen sich nicht überdecken
FREI = """tricks => { if (!document.getElementById('ruhe')) { const e = document.createElement('style'); e.id = 'ruhe'; e.textContent = '*{transition:none!important}'; document.head.append(e); } T.hud(1); const tm = document.getElementById('tm'), hc = document.getElementById('hud').classList; tm.classList.toggle('show', tricks === true); for (const c of ['tricks', 'luft']) hc.toggle(c, tricks === true); T.turnMenu(0.01); const wk = document.getElementById('wk'), wm = document.getElementById('wm'); if (tricks === 'wenden') { for (let i = 0; i < 300 && wk.hidden; i++) { T.advance(1 / 60); T.turnMenu(0.01); } wk.onpointerdown({ preventDefault() {} }); if (!wm.classList.contains('show')) return ['Wenden-Menü öffnet nicht']; } const R = ['v', 'sub', 'map', 'rose', 'kw', 'ics', 'stick', 'act', 'pump', 'wk', 'lp', 'tm', 'wm'].map(i => document.getElementById(i)).filter(e => e.offsetParent !== null && !e.hidden && getComputedStyle(e).visibility !== 'hidden').map(e => [e.id, e.getBoundingClientRect(), /^(stick|act|pump|wk|lp)$/.test(e.id) && !e.classList.contains('flat')]), o = [], mit = (p, q) => Math.hypot((p.left + p.right - q.left - q.right) / 2, (p.top + p.bottom - q.top - q.bottom) / 2) >= (p.width + q.width) / 2; /* runde Knöpfe dürfen sich mit den Ecken ihrer Kästen kreuzen */
  for (const [a, p, ka] of R) { if (p.left < 0 || p.top < 0 || p.right > innerWidth || p.bottom > innerHeight) o.push(a + ' außerhalb'); for (const [b, q, kb] of R) if (a < b && !(ka && kb && mit(p, q)) && p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) o.push(a + '/' + b); } if (tricks === true ? R.some(([a]) => !['v', 'tm', T.cfg.sport === 'kite' ? 'lp' : 'v'].includes(a)) || !R.some(([a]) => a === 'tm') || [...tm.children].some(b => b.scrollWidth > b.clientWidth || b.offsetHeight < 44) : R.some(([a]) => a === 'tm')) o.push('in der Luft bleibt nicht nur die Trickleiste: ' + R.map(([a]) => a)); if (T.cfg.sport === 'kite' && tricks !== 'wenden' && !R.some(([a]) => a === 'lp')) o.push('Loop fehlt'); tm.classList.remove('show'); hc.remove('tricks', 'luft'); T.turnMenu(9); return o; }"""
# Freier Blick im Sprung: Der Fahrer steht im Bild, keine Taste liegt über ihm, und er ist groß genug
LUFT = """sport => {
  const zeichne = T.R.render; T.R.render = () => {}; Object.assign(T.cfg, { sport, spot: 'gold', wind: 25, light: 'tag', size: 'passt', dir: null, kite: 'freeride', board: 'twintip' }); T.play(); T.alle = true; const s = n => { for (let i = 0; i < n; i++) { T.advance(1 / 60); T.draw(1 / 60); } }; s(500);
  if (sport === 'kite') { T.keys.Space = 1; s(T.gruen); T.keys.Space = 0; for (let i = 0; i < 200 && !T.P.air; i++) s(1); } else T.launch(8); T.hud(1); const tm = document.getElementById('tm'), V = T.cam.position.clone(), px = [], hc = document.getElementById('hud').classList; let n = 0, frei = 0, luft = 0, mitte = 0;
  while (T.P.air && n < 600) { s(1); if (T.P.air < 0.5 || !T.P.air) continue; T.hud(1 / 60); n++; const q = T.P, r = tm.getBoundingClientRect(), y = h => (1 - V.set(q.x, q.y + h, q.z).project(T.cam).y) / 2 * innerHeight, a = y(-0.15), b = y(1.75), x = Math.abs(V.x); px.push(a - b); if (b > 0 && a < r.top && x < 0.75) frei++; if (hc.contains('luft')) luft++; if (x < 0.4) mitte++; }
  T.R.render = zeichne; T.alle = false; px.sort((a, b) => a - b); return { n, frei: Math.round(frei / n * 100), luft: Math.round(luft / n * 100), mitte: Math.round(mitte / n * 100), px: Math.round(px[px.length >> 1]) };
}"""
# Sprungweite: Am See trägt der Wind nicht so hoch und weit wie an der Küste. Die Zeitlupe nach dem Absprung bleibt kurz
WEITE = """([spot, wind]) => {
  const out = [], run = n => { for (let i = 0; i < n; i++) T.advance(1 / 60); }; for (const w of [400, 450, 500, 550]) { Object.assign(T.cfg, { sport: 'kite', spot, wind, light: 'tag', dir: null, size: 'passt', kite: 'freeride', board: 'twintip' }); T.play(); run(w); T.keys.Space = 1; run(T.gruen); T.keys.Space = 0; for (let i = 0; i < 200 && !T.P.air; i++) run(1); let t = 0, e = 0, h = 0, x = T.P.x, z = T.P.z; while (T.P.air && e < 20) { const d = T.tempo(1 / 60) / 60; T.advance(d); t += d; e += 1 / 60; h = Math.max(h, T.P.maxh); } out.push([h, t, e - t, Math.hypot(T.P.x - x, T.P.z - z)]); }
  return [0, 1, 2, 3].map(k => +(out.reduce((a, b) => a + b[k], 0) / out.length).toFixed(1));
}"""
# Grafik: Alle Stufen laufen mit jeder Sportart ohne Fehler, die Bugwellen bleiben endlich, und die Automatik geht bei Ruckeln herunter und bei flüssigem Bild wieder herauf
GRAFIK = """() => {
  const o = { stufen: {}, voll: [] }, gl = T.R.getContext(), half = h => { const e = h >> 10 & 31, m = h & 1023; return (h >> 15 ? -1 : 1) * (e ? 2 ** (e - 15) * (1 + m / 1024) : 2 ** -14 * m / 1024); }; while (gl.getError());
  const hell = () => { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 32; c.height = 18; T.draw(1e-3); x.drawImage(T.R.domElement, 0, 0, 32, 18); const d = x.getImageData(0, 0, 32, 18).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += (d[i] + d[i + 1] + d[i + 2]) / 3; return Math.round(s / d.length * 4); };
  for (const g of ['niedrig', 'mittel', 'hoch', 'ultra']) { T.cfg.grafik = g; T.qualitaet(); const r = o.stufen[g] = { hell: {}, gl: 0 }; for (const [sport, spot] of [['wind', 'gold'], ['kite', 'brouwersdam'], ['wing', 'gold']]) { Object.assign(T.cfg, { sport, spot, wind: 25, light: 'tag', dir: null, start: 'wasser', board: 'twintip' }); T.play(false); for (let i = 0; i < 240; i++) { T.advance(1 / 60); if (i > 200 && i % 4 === 0) T.draw(1 / 15); } r.hell[sport] = hell(); const e = gl.getError(); if (e) r.gl = e; }
    const F = T.water.foam.a, n = F.width, px = new Uint16Array(n * n * 4); T.R.readRenderTargetPixels(F, 0, 0, n, n, px); let m = 0, gut = true; for (let i = 2; i < px.length; i += 4) { const v = half(px[i]); if ((px[i] >> 10 & 31) === 31) gut = false; m = Math.max(m, Math.abs(v)); } Object.assign(r, { schaum: n, netz: T.water.seg, gischt: T.spray.max, welle: +m.toFixed(3), endlich: gut, spiegel: T.water.u.uNah.value, glanz: !!T.glanz.bild }); }
  T.cfg.grafik = 'auto'; const A = new T.auto.constructor(false), lauf = (s, sek) => { for (let t = 0; t < sek; t += s) if (A.bild(s)) o.voll.push(A.stufe + ' ' + A.teil.toFixed(2)); }; lauf(0.04, 40); o.tief = [A.stufe, +A.teil.toFixed(2)]; lauf(0.012, 300); o.hoch = [A.stufe, +A.teil.toFixed(2)]; const B = new T.auto.constructor(true); for (let i = 0; i < 40000; i++) B.bild(0.0166); o.handy = [B.stufe, B.teil]; const C = new T.auto.constructor(false); for (let i = 0; i < 40000; i++) C.bild(0.008); o.rechner = C.stufe; T.qualitaet(); return o;
}"""
# Wechselhaftes Wetter: Der Himmel zieht zu, vor dem Schauer frischt es auf, dann regnet es, und alles ohne Sprung. Die Front wirft bei Sturm niemanden reihenweise um, festes Wetter bleibt unberührt
WETTER = """() => {
  const S = T.sky, u = T.water.u, D = 1 / 60, o = { nan: false, sprung: 0 }, draw = T.R.render, nur = S.malen, umg = S.umgebung, wr = a => Math.atan2(Math.sin(a), Math.cos(a)), cl = x => Math.max(-1, Math.min(1, x)); T.R.render = () => {}; S.malen = () => {}; S.umgebung = () => {};
  const los = (light, wind, sport, von) => { Object.assign(T.cfg, { sport, spot: 'gold', wind, light, dir: null, board: 'twintip', kite: 'freeride', size: 'passt', start: 'wasser' }); S.wuhr = von; T.play(false); T.inp.ax = 0; };
  const fahr = (sek, je) => { let d = 1, stuerze = 0, war = false; const wd0 = Math.atan2(T.W.x, T.W.z); for (let i = 0; i < sek * 60; i++) { const P = T.P; if (i % 1500 === 1499) d = -d; T.inp.ax = cl(-wr(wd0 + d * Math.PI / 2 - P.yaw) * 2.5); T.advance(D); T.draw(D); const tot = T.dead > 0; if (tot && !war) stuerze++; war = tot; je?.(i); } T.inp.ax = 0; return stuerze; };
  // 1. Von der Sonne in den Schauer: Licht, Dunst und Regen ändern sich stetig, der Wind frischt vor dem Regen auf
  los('wechsel', 18, 'wind', 60); const w = () => [S.sun.intensity / 4, u.uAmb.value, S.scene.fog.density * 300, u.uRg.value, u.uCap.value, u.uRough.value, S.r.toneMappingExposure]; let a = w(), vor = 0, nv = 0, fr = 0, nf = 0; o.si = [S.L.si]; o.regen = [u.uRg.value]; o.sicht = [T.scene.children.some(c => c === T.rain && c.visible)];
  fahr(140, () => { const b = w(), t = S.wuhr, m = Math.hypot(T.W.x, T.W.z); for (let k = 0; k < b.length; k++) { o.sprung = Math.max(o.sprung, Math.abs(b[k] - a[k])); if (!isFinite(b[k])) o.nan = true; } a = b; if (t > 70 && t < 118) { vor += m; nv++; } if (t > 132 && t < 160) { fr += m; nf++; } });
  o.uhr = +S.wuhr.toFixed(0); o.si.push(+S.L.si.toFixed(2)); o.regen.push(+u.uRg.value.toFixed(2)); o.sicht.push(T.rain.visible); o.dunst = +(S.scene.fog.density / 0.00028).toFixed(1); o.front = +(fr / nf / (vor / nv)).toFixed(2); o.sprung = +o.sprung.toFixed(3); o.kappen = +u.uCap.value.toFixed(2);
  // 2. Sturm: Die Front wirft kaum öfter um als derselbe Wind bei Sonne
  los('wechsel', 33, 'kite', 118); o.sturm = fahr(75); los('tag', 33, 'kite', 118); o.sonne = fahr(75);
  // 3. Festes Wetter kennt weder Front noch Regen, nach dem Schauer ist das Wasser wieder wie vorher
  o.fest = S.L.si === 3.6 && !T.rain.visible && u.uRg.value === 0 && u.uFog.value === 0.00028; T.cfg.light = 'regen'; T.setup(); o.dauer = T.rain.visible && u.uRg.value === 1; T.cfg.light = 'tag'; T.setup(); T.R.render = draw; S.malen = nur; S.umgebung = umg; return o; }"""
# Tageslauf: Die Sonne wandert, Licht und Himmel folgen ohne Sprung, und eine Fahrt bei festem Wetter bleibt davon unberührt
TAGESLAUF = """() => {
  const S = T.sky, u = T.water.u, o = { sprung: 0, el: [], az: 0, amb: [9, 0], nan: false }; Object.assign(T.cfg, { sport: 'wind', spot: 'gold', wind: 12, light: 'lauf', dir: null }); S.uhr = 0; T.play(false); const w = () => [S.sun.intensity / 4, u.uAmb.value, S.scene.fog.color.r, S.scene.fog.color.b, S.u.uSun.value.y, S.u.uSun.value.x, S.r.toneMappingExposure]; const nur = S.malen, umg = S.umgebung; S.malen = () => {}; S.umgebung = () => {}; let a = w();
  for (let i = 0; i < 804 * 4; i++) { S.tick(0.25); T.water.u.uAmb.value = S.L.amb; const b = w(); for (let k = 0; k < b.length; k++) { o.sprung = Math.max(o.sprung, Math.abs(b[k] - a[k])); if (!isFinite(b[k])) o.nan = true; } a = b; if (i % 400 === 0) o.el.push(+(S.L.el * 57.3).toFixed(0)); o.amb = [Math.min(o.amb[0], b[1]), Math.max(o.amb[1], b[1])]; } S.malen = nur; S.umgebung = umg; o.sprung = +o.sprung.toFixed(3);
  const env = S.env; S.uhr = 300; S.ut = 5.99; T.draw(1 / 60); T.draw(1 / 60); o.neu = S.env === env && T.scene.environment === env.texture; T.cfg.light = 'tag'; T.setup(); const f = [S.sun.intensity, S.u.uSun.value.x]; T.draw(0.1); o.fest = f[0] === S.sun.intensity && f[1] === S.u.uSun.value.x && S.L.si === 3.6; return o;
}"""
# Bildrate: dieselbe Fahrt mit 30, 60 und 144 Bildern je Sekunde landet am selben Ort. zeichne3d mischt die letzten beiden Schritte und stellt danach alles zurück. ruck: größter Sprung des gezeichneten Fahrers gegenüber gleichmäßiger Fahrt in cm
BILDRATE = """hz => { // eine Bildrate, immer gleich nach dem Laden, damit alle drei Durchgänge im selben Zustand beginnen
  const malen = T.R.render, zahl = Math.random, o = {}; T.R.render = () => {}; let s = 5; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (const sport of ['wind', 'kite', 'wing']) { Object.assign(T.cfg, { sport, spot: 'gold', wind: 18, light: 'tag', dir: null, start: 'wasser', board: 'twintip', size: 'passt', kite: 'freeride' }); T.play(false); T.inp.ax = T.inp.ay = 0; const x = T.P.x, z = T.P.z; for (let i = 0; i < hz * 10; i++) T.advance(1 / hz); o[sport] = [Math.hypot(T.P.x - x, T.P.z - z), T.P.u * 3.6, T.P.x, T.P.z].map(v => +v.toFixed(2)); }
  Math.random = zahl; let ruck = 0, l = null, d0 = null, rein = true; for (let i = 0; i < 288; i++) { T.advance(1 / 144); const vor = [T.P.x, T.P.y, T.P.z, T.P.yaw]; T.zeichne3d(1 / 144); rein &&= vor.every((v, k) => v === [T.P.x, T.P.y, T.P.z, T.P.yaw][k]); const g = T.water.u.uPl.value.clone(); if (l) { const d = g.distanceTo(l); if (d0 !== null) ruck = Math.max(ruck, Math.abs(d - d0) * 100); d0 = d; } l = g; } T.inp.btn = false; T.R.render = malen; o.ruck = +ruck.toFixed(2); o.rein = rein; return o;
}"""
# Big Air: Sprunghöhe nach Level und Treffer. ab: so weit neben der Mitte losgelassen (Anteil am Balken). Liefert Höhe, Flugzeit, größtes Sinktempo, die angezeigte Höhe und wie viel Fahrt vom Drücken bis zum Loslassen bleibt
BIGAIR = """([spot, wind, lv, ab, art]) => { const draw = T.R.render; T.R.render = () => {}; const o = [], run = n => { for (let i = 0; i < n; i++) T.advance(1 / 60); }; for (const w of [400, 440, 480, 520, 560, 600]) { Object.assign(T.cfg, { sport: 'kite', spot, wind, light: 'tag', dir: null, size: 'passt', kite: 'freeride', board: 'twintip', start: 'wasser' }); (T.best.kite ||= {}).xp = T.schwelle(lv); T.play(); run(w); if (art === 'langsam') { T.P.vx *= 0.4; T.P.vz *= 0.4; T.P.u *= 0.4; } if (art === 'power') { T.keys.KeyE = 1; run(150); T.keys.KeyE = 0; run(20); } const v0 = T.P.u; T.keys.Space = 1; run(T.gruen); T.hud(0.01); const v1 = T.P.u / v0; const zeigt = +document.getElementById('guete').textContent.split('bis ')[1].split(' ')[0]; run(Math.round(ab * 108)); T.keys.Space = 0; for (let i = 0; i < 200 && !T.P.air; i++) run(1); let t = 0, h = 0, v = 0; while (T.P.air && t < 25) { run(1); t += 1 / 60; h = Math.max(h, T.P.maxh); if (T.P.air) v = Math.min(v, T.P.vy); } o.push([h, t, v, zeigt, v1]); } T.R.render = draw; return [0, 1, 2, 3, 4].map(k => +(o.reduce((a, b) => a + b[k], 0) / o.length).toFixed(k > 3 ? 2 : 1)); }"""
# Leinen: Rollen und Loops verdrehen sie, nach der Landung dreht er die Bar zurück, bis sie frei sind
LEINEN = """id => {
  const zeichne = T.R.render; T.R.render = () => {}; const s = () => { T.advance(1 / 60); T.draw(1 / 60); }, L = T.leinen; T.alle = true; Object.assign(T.cfg, { sport: 'kite', spot: 'gold', wind: 25, light: 'tag', dir: null, size: 'passt', kite: 'freeride', board: 'twintip' }); T.play(); for (let i = 0; i < 450; i++) s(); const vorher = L.w; T.keys.Space = 1; for (let i = T.gruen; i > 0; i--) s(); T.keys.Space = 0; for (let i = 0; i < 200 && !T.P.air; i++) s(); for (let i = 0; i < 12; i++) s(); if (id) T.choose(id);
  let n = 0, dreh = 0, hand = 0, t = 0; while (T.P.air) s(); for (let i = 0; i < 420; i++) { s(); if (L.n) n = L.n; if (L.t) { t += 1 / 60; dreh = Math.max(dreh, Math.abs(T.st.dreh)); hand = Math.max(hand, T.rider.p.hL.distanceTo(T.craft.bar.position), T.rider.p.hR.distanceTo(T.craft.bar.position)); } }
  const p = [...T.scene.children].filter(o => o.isLineSegments).every(o => o.geometry.attributes.position.array.every(isFinite)); T.R.render = zeichne; T.alle = false; return { vorher, n, dreh: +(dreh / 6.283).toFixed(2), t: +t.toFixed(1), hand: +hand.toFixed(2), frei: !L.w && !L.t && !T.st.dreh, heil: p, sturz: T.dead > 0 };
}"""


# Level: jeden Kite-Trick im Spiel landen, dabei prüfen, dass der Körper heil bleibt
ALLETRICKS = """([a, b, art = 'kite', wind]) => {
  const run = n => { for (let i = 0; i < n; i++) T.advance(1 / 60); }, bad = []; T.R.render = () => {}; let n = 0;
  T.cfg.board = { direct: 'direct', kfoil: 'foil', kfree: 'freestyle' }[art] || 'twintip';
  for (const t of T.TRICKS[art].slice(a, b)) {
    let ok = false, txt = ''; for (let k = 0; k < 3 && !ok; k++) { /* mal ist der Sprung zu niedrig, dann noch einer */
      Object.assign(T.cfg, { sport: 'kite', spot: 'reschensee', wind: wind || (art === 'kfoil' ? 12 : 25), size: art === 'kfoil' ? 'gross' : T.cfg.size, light: 'tag', dir: null }); T.play(); run(art === 'kfoil' ? 600 : 360); T.keys.Space = 1; run(T.gruen); T.keys.Space = 0; for (let i = 0; i < 200 && !T.P.air; i++) run(1);
      let g = 0, L = 0; for (let i = 0; i < 1000 && T.P.air; i++) { run(1); if (!g && T.P.air > 0.4) { T.choose(t.id); g = 1; } if (g && i % 5 === 0) { T.draw(1 / 60); T.scene.traverse(o => { if (o.isBone) { L = 1; if (!o.matrixWorld.elements.every(isFinite)) bad.push(t.id + ' Knochen'); } }); } }
      txt = T.msg(); ok = L === 1 && txt.startsWith(t.n) && !(T.dead > 0) && !!T.P.tw === !!t.toe; run(40); if (T.dead > 0) ok = false; }
    n++; if (!ok) bad.push(`${t.n}: ${txt}`);
  }
  T.cfg.board = 'twintip'; return { n, bad };
}"""
# Material: Jeder Kite fährt mit jedem Board, springt, loopt und landet. Dazu halber Wind, volle Höhe und wildes Lenken
MATERIAL = """([kite, board, wind]) => {
  const zeichne = T.R.render; T.R.render = () => {}; const run = n => { for (let i = 0; i < n; i++) T.advance(1 / 60); }, lee = () => Math.atan2(Math.sin(T.P.yaw - Math.atan2(T.W.x, T.W.z)), Math.cos(T.P.yaw - Math.atan2(T.W.x, T.W.z))), out = { bad: 0, sturz: 0, loop: 0, landung: 0 };
  const start = () => { Object.assign(T.cfg, { sport: 'kite', spot: 'reschensee', wind, light: 'tag', dir: null, size: 'passt', kite, board }); T.play(); }, heil = () => { T.draw(1 / 60); T.scene.updateMatrixWorld(); const p = T.P, l = T.scene.children.filter(o => o.isLineSegments).every(o => o.geometry.attributes.position.array.every(isFinite)); if (![p.x, p.y, p.z, p.u, p.K.T, p.K.k.x, p.K.k.y].every(isFinite) || !l || T.rider.body.sk.bones.some(b => !b.matrixWorld.elements.every(isFinite)) || !T.craft.kite.g.matrixWorld.elements.every(isFinite)) out.bad++; };
  start(); let v = 0; for (let i = 0; i < 900; i++) { run(1); if (i % 20 === 0) heil(); if (i > 400) v += T.P.u * 3.6 / 499; } out.halb = Math.round(v); let W = 0, G = 0; const M = 12; for (let m = 0; m < M; m++) { start(); run(240 + 97 * m); let x, z; for (let i = 0; i < 660; i++) { T.inp.ax = -Math.sign(lee()); run(1); if (i === 200) { x = T.P.x; z = T.P.z; } } T.inp.ax = 0; const dx = T.P.x - x, dz = T.P.z - z; W += Math.acos(-(dx * T.W.x + dz * T.W.z) / Math.hypot(dx, dz) / Math.hypot(T.W.x, T.W.z)) * 57.3 / M; G += Math.hypot(dx, dz) / (459 / 60) * 3.6 / M; } /* mehrere Läufe, sonst entscheidet eine einzelne Böe */ out.hoch = +W.toFixed(1); out.hkmh = Math.round(G);
  const spr = loop => { run(110); T.keys.Space = 1; run(T.gruen); T.keys.Space = 0; for (let i = 0; i < 250 && !T.P.air; i++) run(1); if (loop) { run(8); T.keys.Space = 1; run(4); T.keys.Space = 0; } let t = 0, h = 0, s = 0; for (let i = 0; i < 1200 && T.P.air; i++) { h = Math.max(h, T.P.maxh); run(1); t += 1 / 60; if (T.P.K.loop && !T.P.loops && T.P.air) s += 1 / 60; if (i % 9 === 0) heil(); } if (!t || T.dead > 0) out.sturz++; else out.landung++; return [h, t, s]; };
  let H = 0, D = 0, L = 0; const ab = [330, 360, 390, 420, 450, 480, 510, 540]; for (const w of ab) { start(); run(w); const [h, t] = spr(false); H += h / ab.length; D += t / ab.length; } for (const w of [360, 440]) { start(); run(w); L += spr(true)[2] / 2; if (T.msg().includes('loop')) out.loop++; } out.sprung = +H.toFixed(1); out.luft = +D.toFixed(1); out.runde = +L.toFixed(2);
  start(); let q = 11; const R = () => (q = q * 16807 % 2147483647) / 2147483647, I = T.inp; for (let i = 0; i < 25; i++) { T.keys.Space = R() < 0.35 ? 1 : 0; I.pb = R() < 0.3; if (R() < 0.3) I.loop = true; I.ax = R() * 2 - 1; I.ay = R() * 2 - 1; for (let j = 0; j < 6; j++) { run(10); heil(); } } T.keys.Space = 0; I.pb = I.loop = false; I.ax = I.ay = 0;
  out.qm = T.P.K.A; Object.assign(T.cfg, { kite: 'freeride', board: 'twintip' }); T.R.render = zeichne; return out;
}"""
# Directional: jede Technik auf beiden Bugen, die Nase bleibt vorn, danach stehen Füße und Zehen richtig. Dazu die einfache Halse am Stick und das Menü
DIREKT = """wind => {
  const zeichne = T.R.render; T.R.render = () => {}; const run = n => { for (let i = 0; i < n; i++) T.advance(1 / 60); }, lee = () => Math.sign(Math.sin(T.P.yaw - Math.atan2(T.W.x, T.W.z))), out = [], I = T.inp;
  const start = (b = 'direct') => { Object.assign(T.cfg, { sport: 'kite', spot: 'reschensee', wind, light: 'tag', dir: null, size: 'passt', kite: 'freeride', board: b }); T.play(); I.ax = I.ay = 0; run(500); }, steht = () => { for (let i = 0; i < 25; i++) T.draw(1 / 60); const p = T.rider.p, s = Math.sign(T.st.side), vL = p.fL.z > p.fR.z; return Math.max(p.fL.z, p.fR.z) > 0.1 && Math.min(p.fL.z, p.fR.z) < -0.35 && vL === (s > 0) !== !!T.P.tw; };
  for (const bug of [0, 1]) for (const [vor, id] of [[0, 'hi'], [0, 'hf'], [0, 'fi'], [0, 'w'], [0, 'wr'], ['fi', 'ho'], ['fi', 'fo'], ['fi', 'wo']]) { start(); if (bug) { T.wende('hf'); run(420); } const ok0 = steht(); if (vor) { T.wende(vor); run(360); } const l = lee(), s0 = T.score, ok = T.wende(id); let t = 0, rück = 0; while (ok && t < 9 && T.P.mv) { run(1); t += 1 / 60; const p = T.P; if (p.vx * Math.sin(p.yaw) + p.vz * Math.cos(p.yaw) < -0.5) rück++; if (T.dead > 0) break; } run(100); out.push({ id, bug, ok: ok && ok0, t: +t.toFixed(1), seite: lee() === l, sw: !!T.P.tw, pts: T.score - s0, sturz: T.dead > 0, rück, steht: steht() }); }
  start(); const l = lee(); I.ax = l; let i = 0; for (; i < 500 && !(T.P.tw && !T.P.mv); i++) run(1); I.ax = 0; const zehen = !!T.P.tw && lee() === -l; run(150); const e = { zehen, danach: !T.P.tw && lee() === -l, steht: steht() }; T.wende('fi'); run(400); T.keys.Space = 1; run(T.gruen); T.keys.Space = 0; for (let i = 0; i < 250 && !T.P.air; i++) run(1); run(20); e.luft = T.P.air > 0 && !!T.P.tw; for (let i = 0; i < 900 && T.P.air; i++) run(1); run(30); e.land = !(T.dead > 0) && !!T.P.tw;
  const wm = document.getElementById('wm'), ids = () => { document.getElementById('wk').onpointerdown({ preventDefault() {} }); return [...wm.children].map(b => b.dataset.id).join(); }; T.turnMenu(9); start(); const a = ids(); T.turnMenu(9); T.wende('fi'); run(400); const b = ids(); T.turnMenu(9); start('twintip'); const c = ids(); T.turnMenu(9); T.R.render = zeichne; return { out, e, listen: [a, b, c] };
}"""
# Eigenes Trickbuch: Auswahl, Trickmenü und Level je Board, die Erfahrung ist gemeinsam
DIREKTBUCH = """() => {
  const B = T.best, alt = JSON.stringify(B.kite || {}), o = {}, ids = () => T.slots().map(t => t.id).join(); B.kite = { xp: 0 }; T.alle = false; Object.assign(T.cfg, { sport: 'kite', board: 'direct' }); T.setup(); o.start = ids(); o.stufen = [0, 1500, 4500, 9500, 17000, 28000, 43000, 63000, 90000, 125000, 170000, 230000].map(x => { B.kite.xp = x; delete B.kite.lv; return T.buch.alle.filter(T.buch.frei).length; });
  T.buch.wahl(['l', 'v', 'tt']); o.wahl = ids(); T.cfg.board = 'twintip'; T.setup(); o.twintip = ids(); o.gleich = B.kite.wahl === undefined; T.cfg.board = 'direct'; T.setup(); o.wieder = ids(); o.n = T.TRICKS.direct.length; o.doppelt = new Set(T.TRICKS.direct.map(t => t.id)).size !== o.n; T.alle = true; B.kite = JSON.parse(alt); T.cfg.board = 'twintip'; T.setup(); return o;
}"""
# Freestyle-Twintip: flacher Sprung mit tiefem Kite, eigenes Trickbuch, in der Brandung und auf dem Freeride-Twintip gilt die alte Liste
FREESTYLE = """wind => {
  const zeichne = T.R.render; T.R.render = () => {}; const run = n => { for (let i = 0; i < n; i++) T.advance(1 / 60); }, o = { spr: [] }, los = (spot, board, w = wind) => { Object.assign(T.cfg, { sport: 'kite', spot, wind: w, light: 'tag', dir: null, size: 'passt', kite: 'freeride', board, start: 'wasser' }); T.keys.Space = 0; T.play(); };
  const B = T.best, alt = JSON.stringify(B.kite || {}); for (const lv of [1, 12]) for (const w of [360, 450, 540]) { B.kite = { xp: T.schwelle(lv) }; los('reschensee', 'freestyle'); run(w); T.keys.Space = 1; let el = 0; const mess = () => { el = Math.max(el, Math.asin(T.P.K.k.y) * 57.3); }; for (let i = 0; i < T.gruen; i++) { run(1); mess(); } T.keys.Space = 0; for (let i = 0; i < 200 && !T.P.air; i++) run(1); let h = 0, t = 0; for (; t < 900 && T.P.air; t++) { h = Math.max(h, T.P.maxh); mess(); run(1); } run(90); o.spr.push([lv, +h.toFixed(1), +(t / 60).toFixed(1), Math.round(el), T.dead > 0, Math.round(T.P.u * 3.6)]); }
  T.alle = false; const n = () => T.buch.alle.filter(T.buch.frei).length, ids = () => T.slots().map(t => t.id).join(); los('reschensee', 'freestyle'); o.stufen = Array.from({ length: 12 }, (_, i) => { B.kite.xp = T.schwelle(i + 1); delete B.kite.lv; return n(); }); o.n = T.TRICKS.kfree.length; T.buch.wahl(['b', 'kr']); o.wahl = ids(); los('reschensee', 'twintip'); o.freeride = ids(); T.alle = true; B.kite = JSON.parse(alt);
  const L = () => Object.keys(T.TRICKS).find(k => T.TRICKS[k] === T.buch.alle); los('brouwersdam', 'freestyle', 25); o.brandung = L(); los('maasvlakte', 'freestyle', 25); const z = T.P.z; o.meer = L(); T.trickMenu(); T.P.z = T.SPOTS.maasvlakte.bucht.z + 30; T.trickMenu(); o.bucht = L(); o.sagt = document.getElementById('tip').textContent;
  T.P.want = 'mb'; T.launch(5); T.P.z = z; o.luft = L(); run(1); T.P.air = 0; T.choose('kg'); o.fremd = T.P.want !== 'kg'; T.cfg.board = 'twintip'; T.setup(); T.R.render = zeichne; return o;
}"""
# Foilboard am Kite: abheben, oben bleiben, Höhe laufen, springen und wieder auf dem Foil landen, mit 45 km/h aushebeln
KFOIL = """kite => {
  const zeichne = T.R.render; T.R.render = () => {}; const run = n => { for (let i = 0; i < n; i++) T.advance(1 / 60); }, I = T.inp, lee = () => Math.atan2(Math.sin(T.P.yaw - Math.atan2(T.W.x, T.W.z)), Math.cos(T.P.yaw - Math.atan2(T.W.x, T.W.z))), o = { bad: 0 };
  const start = () => { Object.assign(T.cfg, { sport: 'kite', spot: 'reschensee', wind: 12, light: 'tag', dir: null, size: 'passt', kite, board: 'foil' }); T.play(); I.ax = I.ay = 0; }; start(); o.qm = T.P.K.A;
  let ab = null, oben = 0, v = 0, h = 0, n = 0; for (let i = 0; i < 1500; i++) { run(1); if (T.P.foil > 0.5) ab ??= [+(i / 60).toFixed(1), Math.round(T.P.u * 3.6)]; if (i >= 900) { n++; oben += T.P.foil > 0.5; v += T.P.u * 3.6; h += T.P.B.y - T.waves.height(T.P.x, T.P.z); } } Object.assign(o, { ab, oben: Math.round(oben / n * 100), kmh: Math.round(v / n), h: +(h / n).toFixed(2), sturz: T.dead > 0 });
  start(); run(700); let x, z; for (let i = 0; i < 900; i++) { I.ax = -Math.sign(lee()); run(1); if (i === 240) { x = T.P.x; z = T.P.z; } } I.ax = 0; const dx = T.P.x - x, dz = T.P.z - z; o.hoch = Math.round(Math.acos(-(dx * T.W.x + dz * T.W.z) / Math.hypot(dx, dz) / Math.hypot(T.W.x, T.W.z)) * 57.3);
  o.sprung = [0, 90, 180].map(w => { start(); run(600 + w); T.keys.Space = 1; run(T.gruen); T.keys.Space = 0; for (let i = 0; i < 250 && !T.P.air; i++) run(1); let m = 0, t = 0; for (; t < 1200 && T.P.air; t++) { m = Math.max(m, T.P.maxh); run(1); } run(90); const p = T.P; if (![p.x, p.y, p.u, p.K.T].every(isFinite)) o.bad++; return [+m.toFixed(1), +(t / 60).toFixed(1), p.foil > 0.5, T.dead > 0]; });
  start(); run(600); let warn = 0, aus = 0; for (let i = 0; i < 600 && !aus; i++) { const p = T.P; p.vx = Math.sin(p.yaw) * 12.6; p.vz = Math.cos(p.yaw) * 12.6; run(1); if (!warn && document.getElementById('tip').textContent.startsWith('Zu schnell')) warn = i; if (T.dead > 0) aus = i; } o.aus = [warn, aus, T.msg()];
  const b = document.getElementById('pump'), ev = t => b.dispatchEvent(new PointerEvent(t, { pointerId: 7, bubbles: true, cancelable: true })); o.kurve = [false, true].map(klug => { start(); run(300); const x = T.P.x, z = T.P.z; let w = 0, los = false; T.hud(1); ev('pointerdown'); for (let i = 0; i < 1800 && !(T.dead > 0); i++) { if (i % 400 === 0) { T.P.x = x; T.P.z = z; } if (!w && document.getElementById('tip').textContent.includes('Power loslassen')) w = +(i / 60).toFixed(1); if (klug && w && !los) { ev('pointerup'); los = true; } run(1); T.hud(1 / 60); } ev('pointerup'); return [w, T.dead > 0 ? T.msg() : '']; }); // Power dauernd halten, dann bei der Warnung loslassen
  T.R.render = zeichne; return o;
}"""
# Techniken mit dem Foilboard. unten: Sekunden, in denen das Foil nicht trägt
KFOILTURN = """bug => {
  const zeichne = T.R.render; T.R.render = () => {}; const run = n => { for (let i = 0; i < n; i++) T.advance(1 / 60); }, lee = () => Math.sign(Math.sin(T.P.yaw - Math.atan2(T.W.x, T.W.z))), out = [], I = T.inp;
  const start = () => { Object.assign(T.cfg, { sport: 'kite', spot: 'reschensee', wind: 12, light: 'tag', dir: null, size: 'passt', kite: 'freeride', board: 'foil' }); T.play(); I.ax = I.ay = 0; run(600); if (bug) { T.wende('hf'); run(500); } };
  for (const [vor, id] of [[0, 'hi'], [0, 'hf'], [0, 'fi'], [0, 'w'], ['fi', 'ho'], ['fi', 'fo'], ['fi', 'wo'], [0, 'stick']]) { start(); if (vor) { T.wende(vor); run(300); } const l = lee(); let t = 0, unten = 0, ok = true; if (id === 'stick') { I.ax = l; for (; t < 9 && !(lee() === -l && !T.P.mv); t += 1 / 60) { run(1); unten += !(T.P.foil > 0.5) / 60; } I.ax = 0; } else { ok = T.wende(id); while (ok && t < 9 && T.P.mv) { run(1); t += 1 / 60; unten += !(T.P.foil > 0.5) / 60; } } for (let i = 0; i < 150; i++) { run(1); unten += !(T.P.foil > 0.5) / 60; } out.push({ id, ok, t: +t.toFixed(1), unten: +unten.toFixed(1), seite: lee() === l, sw: !!T.P.tw, sturz: T.dead > 0 }); }
  T.R.render = zeichne; return out;
}"""
# Strandstart und Flachwasser mit Foil
KFOILUFER = """() => {
  const zeichne = T.R.render; T.R.render = () => {}; const D = T.SPOTS.lauterbourg, o = { strand: [] }; for (const dir of [null, 45, 135, 225, 315]) { Object.assign(T.cfg, { sport: 'kite', spot: 'lauterbourg', wind: 12, dir, light: 'tag', start: 'strand', board: 'foil', kite: 'freeride', size: 'passt' }); T.play(); const L = T.P.ss?.L; if (!L) { o.strand.push([dir]); continue; }
    let i = 0; for (; i < 3600 && T.P.ss; i++) { T.inp.btn = i % 20 < 10 || T.P.ss.ph === 'gehen'; T.advance(1 / 60); if (i % 6 === 0) T.draw(0.1); } T.inp.btn = false; let foil = 0, fall = 0, dry = 0; for (let k = 0; k < 900; k++) { T.advance(1 / 60); foil ||= T.P.foil > 0.5; fall ||= T.dead > 0 && T.msg(); dry = Math.max(dry, T.P.dry || 0); } o.strand.push([dir, +(-D.h(...L.b)).toFixed(2), Math.round(L.d), +(i / 60).toFixed(1), !!foil, fall, +dry.toFixed(2)]); }
  T.cfg.start = 'wasser'; T.cfg.dir = null; T.play(); for (let i = 0; i < 600; i++) T.advance(1 / 60); const s = T.SPOTS.lauterbourg.strand.feld, b = D.start; let hit = 0; for (let i = 0; i < 4000 && !hit; i++) { const p = T.P, c = [(s[0] + s[1]) / 2, (s[2] + s[3]) / 2]; p.yaw = Math.atan2(c[0] - p.x, c[1] - p.z); p.vx = Math.sin(p.yaw) * 7; p.vz = Math.cos(p.yaw) * 7; T.advance(1 / 60); if (T.dead > 0) hit = T.msg(); } o.sand = hit; T.R.render = zeichne; return o;
}"""
# Dasselbe für die anderen Sportarten. Nach einer halben Drehung (um) geht es in die Gegenrichtung weiter
ANDERE = """([sport, a, b]) => {
  const run = n => { for (let i = 0; i < n; i++) T.advance(1 / 60); }, bad = []; T.R.render = () => {}; let n = 0;
  for (const t of T.TRICKS[sport].slice(a, b)) {
    let ok = false, txt = ''; for (let k = 0; k < 2 && !ok; k++) {
      Object.assign(T.cfg, { sport, spot: 'reschensee', wind: 25, light: 'tag', dir: null }); T.play(); run(422); T.inp.btn = false; T.inp.ax = 0;
      const y0 = T.P.yaw, q = { L: 1 }; T.P.load = 0; T.launch({ wing: 8.4, wind: 9 }[sport]); run(4); T.choose(t.id);
      for (let i = 0; i < 700 && T.P.air; i++) { run(1); if (i % 5 === 0) { T.draw(1 / 60); T.scene.traverse(o => { if (o.isBone && !o.matrixWorld.elements.every(isFinite)) q.L = 0; }); } }
      txt = T.msg(); const w = Math.abs(Math.atan2(Math.sin(T.P.yaw - y0), Math.cos(T.P.yaw - y0))); ok = q.L === 1 && txt.startsWith(t.n) && !(T.dead > 0) && (!t.um || w > 2.2) && (!!t.um || w < 1.4);
      if (t.um) { run(150); ok = ok && T.P.u > 3 && !(T.dead > 0) && Math.sin(T.P.yaw) * T.P.vx + Math.cos(T.P.yaw) * T.P.vz > 2; } }
    n++; if (!ok) bad.push(`${sport} ${t.n}: ${txt}`);
  }
  return { n, bad };
}"""
# Tricks meistern: Spielstände, Prüfung, Sterne, Serie, Abnutzung und Tagesfahrt
MEISTERN = """async () => {
  const { fortschritt } = await import('./js/fortschritt.js'), aus = [], gleich = (a, b, t) => { if (JSON.stringify(a) !== JSON.stringify(b)) aus.push(`${t}: ${JSON.stringify(a)} statt ${JSON.stringify(b)}`); }, best = T.best, malen = T.R.render; T.R.render = () => {};
  const lage = { mode: 'play', fahrt: null, P: null }, F = () => fortschritt(lage, { alles: false, flach: () => true, tip() { }, save() { } }); Object.assign(T.cfg, { sport: 'kite', board: 'twintip', wind: 18, spot: 'reschensee', light: 'tag', dir: null });
  best.kite = { xp: 230000 }; gleich([F().stufe(), F().stand().rang], [12, 0], 'altes Level bleibt'); best.kite = { punkte: 5000 }; gleich(F().stufe(), 3, 'alte Rekordpunkte');
  best.kite = {}; let f = F(); f.lernen(17500); gleich([f.stufe(), f.stand().pruefung?.lv, f.offen], [4, 5, true], 'wartet auf die Prüfung'); f.lernen(12000); gleich(f.stufe(), 4, 'Erfahrung allein reicht nicht'); gleich(f.werten(['l'], 'perfekt').length, 1, 'neuer Eintrag'); gleich([f.stufe(), f.neu, f.stand().pruefung?.lv], [5, 5, 6], 'bestanden'); f.werten(['o', 'b'], 'sauber'); gleich(f.stufe(), 6, 'zweite Prüfung'); gleich(F().stufe(), 6, 'gespeichert');
  const x = best.kite.xp; lage.mode = 'menu'; f.lernen(100); f.werten(['g'], 'perfekt'); gleich([best.kite.xp, best.kite.sterne.kite.g], [x, undefined], 'nur auf dem Wasser'); lage.mode = 'play';
  best.kite = { xp: 229990, lv: 11, sterne: { kite: Object.fromEntries(T.TRICKS.kite.map(t => [t.id, 7])) } }; f = F(); f.lernen(20); gleich(f.stufe(), 12, 'Level 12'); f.lernen(60000); gleich([f.neuRang, f.stand().rang, f.stand().titel], [1, 1, 'Könner'], 'Rang 1');
  /* im Spiel: Landungen direkt gewertet */
  T.alle = false; best.kite = { xp: 20000 }; T.abnutzung.letzte = []; T.play(); const land = (seq, art = 'sauber') => { const s = T.score, e = best.kite.xp; T.P.lm = { art, mal: 1 }; const tk = T.P.tk; T.P.tk = { sport: 'kite' }; T.landed(5, 3, seq); T.P.tk = tk; return [T.score - s, best.kite.xp - e, T.msg()]; };
  const a = land(['b']), b = land(['f']), c = land(['f']), d = land(['b', 'g'], 'perfekt'); gleich([a[0], a[1]], [390, 390], 'erste Landung'); gleich([b[0], b[1]], [513, 410], 'Serie gilt nur für Punkte'); gleich(c[1], 287, 'abgenutzt'); gleich(c[2].includes('schon oft'), true, 'Meldung Abnutzung'); gleich(best.kite.sterne.kite, { b: 7, f: 1, g: 7 }, 'Sterne'); gleich(best.kite.kombi, 630, 'beste Kombi');
  for (let i = 0; i < 200 && !document.getElementById('tip').textContent.includes('Stern'); i++) T.hud(0.1); gleich(document.getElementById('tip').textContent, '5 neue Sterne: Backroll, Indy Grab', 'Meldung Sterne'); gleich(document.getElementById('pkt').textContent.includes('Serie ×1,5'), true, 'Anzeige'); const sum = T.serie.summe; T.crash(); gleich([T.msg().includes('Serie vorbei: 3 Landungen'), T.serie.n, best.kite.serie], [true, 0, sum], 'Sturz');
  T.menu(); best.kite.xp = 27999; T.play(); T.lernen(5); const wart = () => { for (let i = 0; i < 200; i++) { T.hud(0.1); if (T.msg().includes('Prüfung für Level 6')) return true; } return false; }; gleich(wart(), true, 'Prüfung gemeldet'); T.play(); gleich(wart(), true, 'beim nächsten Mal erinnert'); gleich(T.buch.stand().pruefung?.lv, 6, 'Prüfung im Trickbuch');
  T.tagesfahrt({ key: 'x', saat: 1, cfg: { sport: 'kite', spot: 'reschensee', wind: 18 }, tricks: ['b', 'l'], aufgaben: [{ art: 'bojen', v: 9, text: 'x' }] }); const r = [1, 2, 3].map(() => land(['b'])[0]); gleich(r, [390, 390, 390], 'Tagesfahrt zählt voll'); gleich(T.serie.n, 0, 'Tagesfahrt ohne Serie'); T.menu();
  T.R.render = malen; T.alle = true; delete best.kite; return aus;
}"""
# Level je Sportart: Sperre, Aufstieg, Plätze, getrennte Erfahrung und Punkte fürs Fahren
ANDERELEVEL = """sport => {
  const run = n => { for (let i = 0; i < n; i++) T.advance(1 / 60); }, o = {}, tip = () => document.getElementById('tip').textContent, L = T.TRICKS[sport], xp = () => T.best[sport].xp; T.R.render = () => {};
  Object.assign(T.cfg, { sport, spot: 'reschensee', wind: 25, light: 'tag', dir: null }); T.best.kite = { xp: 77 }; T.best[sport] = { punkte: 900 }; T.alle = false; T.play();
  const los = () => { T.play(); run(422); T.inp.btn = false; T.inp.ax = 0; }, hoch = () => { T.P.load = 0; T.launch(8.4); run(4); }, runter = () => { for (let i = 0; i < 700 && T.P.air; i++) run(1); return T.msg(); };
  los(); o.alt = T.buch.stand().l; const zu = L.find(t => t.lv === 2) || L.find(t => t.lv > 2), auf = L.find(t => t.lv === 1); hoch(); T.choose(zu.id); o.sperre = tip().includes('Level ' + zu.lv); o.ohne = !runter().startsWith(zu.n); los(); hoch(); const x0 = xp(); T.choose(auf.id); o.mit = runter().startsWith(auf.n) && xp() > x0; o.kite = T.best.kite.xp === 77;
  T.best[sport].xp = 1499.5; los(); T.lernen(3); for (let i = 0; i < 120; i++) { run(6); T.hud(0.1); if (T.msg().includes('Level')) { o.auf = T.msg(); break; } }
  o.stufen = [0, 1500, 4500, 9500, 17000, 28000, 43000, 63000, 90000, 125000, 170000, 230000].map(x => { T.best[sport].xp = x; delete T.best[sport].lv; const F = L.filter(T.buch.frei), S = T.slots(); return [T.buch.stand().l, F.length, S.length, S.every(T.buch.frei) && new Set(S).size === S.length && F.slice(-2).every(t => S.includes(t))]; }); o.alle = L.length;
  o.neu = o.stufen.map((s, i) => L.filter(t => t.lv === i + 1).length); T.best[sport].xp = 0; T.best[sport].wahl = [L.at(-1).id]; o.leer = T.slots().length; delete T.best[sport].wahl;
  T.best[sport] = { xp: 0 }; los(); T.hud(0.1); const x1 = xp(); for (let i = 0; i < 600; i++) { run(1); if (i % 6 === 5) T.hud(0.1); } T.inp.btn = false; T.inp.ax = 0; o.fahren = Math.round(xp() - x1);
  T.alle = true; delete T.best[sport]; delete T.best.kite; return o;
}"""
STUFEN = """() => {
  const run = n => { for (let i = 0; i < n; i++) T.advance(1 / 60); }, o = {}, ids = () => T.slots().map(t => t.id).join(), tip = () => document.getElementById('tip').textContent, seh = () => { for (let i = 0; i < 40; i++) T.hud(0.1); };
  const hoch = () => { run(300); T.keys.Space = 1; run(T.gruen); T.keys.Space = 0; for (let i = 0; i < 200 && !T.P.air; i++) run(1); run(25); }, runter = () => { for (let i = 0; i < 1200 && T.P.air; i++) run(1); return T.msg(); };
  Object.assign(T.cfg, { sport: 'kite', spot: 'reschensee', wind: 25, light: 'tag', dir: null }); T.best.kite = { punkte: 800 }; T.alle = false; T.play();
  o.alt = T.buch.stand().l + ' ' + ids(); /* alte Rekordpunkte zählen als Vorsprung */
  hoch(); T.choose('b'); o.sperre = tip(); T.keys.Space = 1; run(8); T.keys.Space = 0; o.loopSperre = tip(); o.ohne = runter(); hoch(); T.choose('tg'); o.mit = runter();
  T.best.kite.xp = 1499; T.lernen(2); o.nicht = !T.msg().includes('Level'); for (let i = 0; i < 90; i++) { run(6); T.hud(0.1); if (T.msg().includes('Level')) { o.auf = T.msg(); break; } } hoch(); T.choose('b'); o.frei = runter();
  o.stufen = [0, 1500, 4500, 9500, 17000, 28000, 43000, 63000, 90000, 125000, 170000, 230000].map(x => { T.best.kite.xp = x; delete T.best.kite.lv; const F = T.TRICKS.kite.filter(t => T.buch.frei(t) && t.id !== 'l') /* der hat einen eigenen Knopf */, S = T.slots(); return [T.buch.stand().l, F.length, S.length, S.every(T.buch.frei) && new Set(S).size === S.length && F.slice(-2).every(t => S.includes(t))]; });
  /* Ein abgebrochener Double Loop hängt dem nächsten Sprung keine Runde an, gesperrte Tricks lassen das Menü nicht leer */
  T.play(); hoch(); T.best.kite.alles = true; T.choose('ll'); run(20); T.P.K.loop = 0; o.rest = [T.P.ln]; runter(); hoch(); o.rest.push(T.P.ln, T.P.lq, T.P.ld); runter(); T.best.kite = { xp: 0, wahl: ['ha', 'mb'] }; o.leer = ids();
  /* Tempo: eine Minute springen und immer etwas anderes zeigen */
  T.best.kite = {}; let t = 0, j = 0; while (t < 180) { T.play(); hoch(); const S = T.slots(); T.choose(S[j++ % S.length].id); runter(); t += 10; o['nach' + t] = T.buch.stand().l; } o.nach = [60, 120, 180].map(k => o['nach' + k] ?? 0); for (const k in o) if (/^nach\\d/.test(k)) delete o[k];
  /* nur fahren bringt auch etwas, ein Sturz nicht */
  T.best.kite = {}; T.play(); T.hud(0.1); const x = T.best.kite.xp; for (let i = 0; i < 600; i++) { run(1); if (i % 6 === 5) T.hud(0.1); } o.fahren = Math.round(T.best.kite.xp - x);
  return o;
}"""
def trickbuch(page, errors):
    """Trickbuch: gesperrte Tricks lassen sich nicht wählen, höchstens sechs Plätze, die Wahl bleibt gespeichert."""
    def soll(ist, was, name):
        if ist != was: errors.append(f"Trickbuch, {name}: {ist} statt {was}")
    plaetze = lambda: page.evaluate("T.slots().map(t => t.id).join()"); an = lambda: page.locator("#wb .tile[data-t][aria-pressed=true]").count()
    page.evaluate("Object.assign(T.cfg, { sport: 'kite', spot: 'reschensee', wind: 25 }), T.alle = false, T.best.kite = { xp: 18000 }, T.setup(), T.menu(), T.wizard.show('haupt')")
    page.click("[data-go=tricks]"); soll(page.evaluate("T.wizard.step"), "tricks", "Seite"); soll(an(), 6, "vorgewählt"); vor = plaetze()
    soll(page.locator("#wb .tile:disabled").count(), page.evaluate("T.TRICKS.kite.filter(t => t.lv > 5).length"), "gesperrt")
    page.click("[data-t=sf]"); soll("belegt, wähl" in page.inner_text("#wz"), True, "Hinweis voll"); soll(plaetze(), vor, "bei vollen Plätzen")
    page.click(f"[data-t={vor.split(',')[0]}]"); page.click("[data-t=sf]"); wahl = plaetze(); soll(sorted(wahl.split(",")), sorted([*vor.split(",")[1:], "sf"]), "getauscht"); soll(page.evaluate("JSON.parse(localStorage.getItem('luv-best')).kite.wahl.join()"), wahl, "gespeichert")
    page.click("#go"); soll(page.evaluate("T.wizard.step"), "haupt", "zurück"); page.evaluate("T.play(), T.hud(0.3)"); soll(page.evaluate("[...document.querySelectorAll('#tm button')].map(b => b.firstChild.textContent).join()"), page.evaluate("T.slots().map(t => t.n).join()"), "Knöpfe im Sprung")
    page.evaluate("T.menu(), T.wizard.show('tricks')"); page.click(".typ"); soll(plaetze(), vor, "automatisch"); page.click("[data-t=alle]"); soll(page.locator("#wb .tile:disabled").count(), 0, "alles frei"); soll(page.evaluate("T.buch.stand().l"), 5, "Level bleibt"); page.click("[data-t=alle]")
    for sport in ("wind", "wing"): # jede Sportart hat ihr eigenes Buch, ihr Level und ihre Auswahl
        page.evaluate("s => { T.cfg.sport = s; T.best[s] = { xp: 5000 }; T.setup(); T.menu(); T.wizard.show('haupt'); }", sport); soll("Level 3" in page.inner_text(".stand"), True, f"Level {sport}"); page.click("[data-go=tricks]"); soll(page.evaluate("T.wizard.step"), "tricks", f"Seite {sport}")
        soll(page.locator("#wb .tile[data-t]").count() - 1, page.evaluate("s => T.TRICKS[s].length", sport), f"Tricks {sport}"); soll(page.locator("#wb .tile:disabled").count(), page.evaluate("s => T.TRICKS[s].filter(t => t.lv > 3).length", sport), f"gesperrt {sport}")
        eins = plaetze().split(",")[0]; page.click(f"[data-t={eins}]"); soll(eins in plaetze().split(","), False, f"abgewählt {sport}"); soll(page.evaluate("T.best.kite.wahl"), None, f"Kite bleibt {sport}"); page.click(".typ"); page.click("[data-t=alle]"); soll(page.locator("#wb .tile:disabled").count(), 0, f"alles frei {sport}"); page.evaluate("s => delete T.best[s]", sport)
    page.evaluate("T.cfg.sport = 'kite', T.alle = true, delete T.best.kite, T.setup()"); print("Trickbuch durchgeklickt")


def wizard(page, errors):
    """Klickt sich wie ein Mensch durch das Menü."""
    step = lambda: page.evaluate("T.wizard.step")
    def soll(was, name):
        if was != name: errors.append(f"Wizard: {was} statt {name}")
    haupt = lambda: page.wait_for_function("T.wizard.step === 'haupt'", timeout=5000); spielt = lambda: page.wait_for_function("document.getElementById('menu').hidden", timeout=5000); wert = lambda k: page.locator(f"[data-go={k}] b").inner_text()
    page.evaluate("T.R.setPixelRatio(1), document.getElementById('load')?.remove()"); soll(step(), "haupt")
    page.click("#go"); spielt(); page.evaluate("T.play()"); page.click("#bm"); page.click("#blatt >> text=Ins Menü"); soll(step(), "haupt") # ein Tipp bis ins Spiel
    page.click("[data-v=wind]"); page.click("#go"); spielt(); soll(page.evaluate("T.cfg.sport"), "wind"); page.evaluate("T.menu()") # zwei Tipps mit anderer Sportart, auch solange das Revier noch lädt
    page.click("[data-v=kite]"); page.wait_for_function("T.cfg.sport === 'kite'", timeout=5000); soll(step(), "haupt"); soll(page.locator("#wb [data-go]").count(), 8)
    page.click("[data-go=spot]"); soll([page.locator("#go").is_hidden(), page.locator("#wback").is_hidden()], [True, False]); page.click("#wback"); soll(step(), "haupt"); page.click("[data-go=spot]"); page.click("[data-v=lauterbourg]"); haupt(); page.click("[data-go=wind]"); page.click('[data-v="25"]'); soll(step(), "haupt"); soll(wert("wind"), "Stark, 25 Knoten")
    page.click("[data-go=dir]"); soll([page.locator("#go").inner_text(), page.locator("#wback").is_hidden()], ["Fertig", True]); b = page.locator(".dial canvas").bounding_box(); page.mouse.click(b["x"] + b["width"] - 12, b["y"] + b["height"] / 2)
    soll(page.evaluate("T.cfg.dir"), 90); page.keyboard.press("ArrowRight") if page.evaluate("document.querySelector('.dial canvas').focus(), true") else None
    soll(page.evaluate("T.cfg.dir"), 112.5); page.click(".typ"); soll(page.evaluate("T.cfg.dir"), None); page.click("#go"); soll(step(), "haupt")
    page.click("[data-go=light]"); page.click("[data-v=nebel]"); soll(step(), "haupt"); page.click("[data-go=mat]"); page.click("[data-v=matte]"); page.click("[data-v=direct]"); soll(page.locator("[data-step=mat] [aria-pressed=true]").count(), 2); soll(page.evaluate("[T.craft.kite.art, T.craft.direct].join()"), "matte,true"); page.click("#go"); soll(wert("mat"), "Matte, Waveboard")
    page.click("[data-go=kite]"); soll(page.locator("[data-v=passt] b").inner_text(), "8 m²"); page.click("[data-v=gross]"); page.click("[data-v=strand]"); soll(page.evaluate("document.activeElement.dataset.v"), "strand"); page.click("#go"); soll(step(), "haupt"); soll(wert("kite").endswith("m², Strandstart"), True); page.evaluate("T.cfg.start = 'wasser'")
    soll(page.evaluate("[T.cfg.sport, T.cfg.spot, T.cfg.wind, T.cfg.light, T.cfg.size, T.cfg.kite, T.cfg.board].join()"), "kite,lauterbourg,25,nebel,gross,matte,direct")
    soll(page.evaluate("[...document.querySelectorAll('#wb .sport .tile')].map(e => e.dataset.v).join()"), "wind,kite,wing"); page.click("[data-v=wing]"); page.wait_for_function("T.cfg.sport === 'wing'", timeout=5000); soll(step(), "haupt"); soll(page.evaluate("T.cfg.spot"), "lauterbourg") # das Revier bleibt beim Wechsel der Sportart
    page.click("[data-go=spot]"); soll(page.locator("#wb .tile[data-k=spot]").count(), len(NEU)); page.click("[data-v=brouwersdam]"); haupt()
    page.click("#go"); soll(page.evaluate("document.getElementById('menu').hidden"), True); soll(page.evaluate("!!T.fly"), True); page.evaluate("T.menu()"); page.click("#go"); spielt(); soll(page.evaluate("!!T.fly"), False); page.click("#bm"); page.click("#blatt >> text=Ins Menü") # der Anflug kommt je Revier nur einmal
    # Quellen: von der Startseite erreichbar, „Fertig“ führt dorthin zurück. Die vorgeschriebenen Nennungen stehen da
    page.click("#wq"); soll(step(), "quellen"); text = page.inner_text("#wb"); soll([n for n in ("IGN", "LGL-BW", "dl-de/by-2-0", "Beeldmateriaal.nl", "Autonome Provinz Bozen", "Copernicus-Sentinel", "U.S. Geological Survey", "Overture", "OpenStreetMap-Mitwirkende", "ODbL", "MakeHuman") if n not in text], [])
    soll(page.evaluate("[...document.querySelectorAll('.quelle a')].every(a => a.href.startsWith('https://') && a.target === '_blank')"), True); soll(page.locator("#wq").is_hidden(), True); page.click("#go"); soll(step(), "haupt"); soll(page.evaluate("[...document.querySelectorAll('#recht a')].map(a => a.textContent + ' ' + a.href)"), [f"{n} https://nordbriselabs.de/{n.lower()}.html" for n in ("Impressum", "Datenschutz")])
    for w, h in ((320, 568), (390, 664), (667, 331), (844, 390)): # nichts ragt seitlich heraus, alles ist erreichbar
        page.set_viewport_size({"width": w, "height": h})
        for s in ("haupt", "spot", "wind", "dir", "light", "mat", "kite", "tricks", "quellen", "tag", "wind tricks", "wing tricks", "wind haupt", "wing haupt"):
            r = page.evaluate("s => { const [sp, se] = s.includes(' ') ? s.split(' ') : ['kite', s]; s = se; Object.assign(T.cfg, { sport: sp, spot: 'reschensee' }); T.setup(); T.wizard.show(s); const m = document.getElementById('menu'), k = m.getBoundingClientRect(); return [...m.querySelectorAll('button, canvas, .tile b, h1, .quelle, .quelle a, #recht a')].filter(e => e.offsetParent && (q => q.right > k.right + 1 || q.left < -1 || q.top + m.scrollTop < -1 || q.bottom + m.scrollTop > m.scrollHeight + 1)(e.getBoundingClientRect())).map(e => e.textContent || e.tagName); }", s)
            if r: errors.append(f"Wizard {w}x{h} {s}: außerhalb {r}")
            if s.endswith("haupt") and not page.evaluate("(q => q.top >= 0 && q.bottom <= innerHeight)(document.getElementById('go').getBoundingClientRect())"): errors.append(f"Wizard {w}x{h} {s}: Aufs Wasser nicht im Bild")
    page.evaluate("Object.assign(T.cfg, { sport: 'kite', spot: 'brouwersdam', wind: 18, light: 'tag', size: 'passt', dir: null, kite: 'freeride', board: 'twintip' })"); page.set_viewport_size({"width": 390, "height": 780}); print("Wizard durchgeklickt")


# Echter Wind: Der Start liegt bei jeder Windrichtung im Wind. Im Windloch wird der Fahrer langsamer, bekommt einen Hinweis und sieht den Wind am Fahrer
STARTWIND = """spot => {
  const o = []; for (const sport of ['kite', 'wing']) for (let d = 0; d < 360; d += 45) { Object.assign(T.cfg, { sport, spot, wind: 18, dir: d, light: 'tag' }); T.setup(); const w = T.waves.wind(T.P.x, T.P.z, {}), s = T.SPOTS[spot].start; o.push([sport, d, +w.lo.toFixed(2), Math.round(Math.hypot(T.P.x - s[0], T.P.z - s[1])), +T.waves.ground(T.P.x, T.P.z).toFixed(1)]); } return o;
}"""
LOCH = """([sport, spot, dir]) => {
  Object.assign(T.cfg, { sport, spot, wind: 18, dir, light: 'tag' }); T.setup(); T.play(); const L = T.SPOTS[spot].lim, s = [T.P.x, T.P.z], w = {}; let b = null;
  for (let x = L[0] + 150; x < L[1] - 150; x += 20) for (let z = L[2] + 150; z < L[3] - 150; z += 20) { if (T.waves.ground(x, z) > -1.8) continue; const v = T.waves.wind(x, z, w).lo, d = Math.hypot(x - s[0], z - s[1]); if (v < 0.48 && (!b || d < b[2])) b = [x, z, d, v]; }
  const fahrt = ([x, z]) => { T.play(); let v = 0, kn = 0, tip = ''; for (let i = 0; i < 1500; i++) { if (i % 60 === 0) { T.P.x = x; T.P.z = z; } T.inp.pb = sport === 'wing' && T.P.foil < 0.5 && i < 600; T.advance(1 / 60); if (i % 6 === 0) T.hud(0.1); const t = document.getElementById('tip').textContent; if (t.includes('Windloch')) tip = t; if (i >= 1020) { v += T.P.u * 3.6 / 480; kn += parseFloat(document.getElementById('kn').textContent) / 480; } } T.inp.pb = false; return [Math.round(v), +kn.toFixed(1), !!tip]; };
  return { platz: b.map(v => +v.toFixed(2)), frei: fahrt(s), loch: fahrt(b) };
}"""
# Power und Loop beim Kiten während der Fahrt. einmal: antippen statt halten. Die Knöpfe werden wie auf dem Handy gedrückt, l schwächt den Wind ab
SKURVE = """([wind, l, art]) => {
  const malen = T.R.render, D = 1 / 60; T.R.render = () => {}; Object.assign(T.cfg, { sport: 'kite', spot: 'gold', wind, dir: null, light: 'tag' }); T.play(); T.inp.ax = T.inp.ay = 0; const w0 = T.waves.wind.bind(T.waves); T.waves.wind = (x, z, o) => { o = w0(x, z, o); o.lo *= l; o.hi *= l; return o; };
  const x = T.P.x, z = T.P.z, b = document.getElementById(art === 'loop' || art === 'einmal' ? 'lp' : 'pump'), ev = t => b.dispatchEvent(new PointerEvent(t, { pointerId: 7, bubbles: true, cancelable: true })), r = { knopf: 0, v3: 0, v: 0, warn: 0, sturz: 0, zug: 0, weg: 0, runden: 0, msg: '', gut: true, lose: 0, stall: 0, tief: 90, nass: 0 }; let n = 0, lo = 9, hi = -9, l0 = 0, pause = false, an = false; T.hud(1);
  for (let i = 0; i < 1200; i++) { const t = i * D, K = T.P.K; if (i % 200 === 0) { T.P.x = x; T.P.z = z; } if (!b.hidden) r.knopf++; if (art !== 'nie') { if (T.P.ov >= 0.5) pause = true; if (T.P.ov < 0.05) pause = false; const will = art === 'einmal' ? i % 400 < 8 : art === 'tipp' ? i >= 600 && i < 608 : !(art === 'klug' && pause); if (will !== an && !b.hidden) { ev(will ? 'pointerdown' : 'pointerup'); an = will; } }
    T.advance(D); T.hud(D); r.lose = Math.max(r.lose, +(K.s || 0).toFixed(1)); if (K.stall) r.stall++; if (K.down > 0) r.nass++; if (i > 600) r.tief = Math.min(r.tief, Math.round(Math.asin(K.k.y) * 57.3)); /* tiefster Punkt des Kites über dem Wasser in Grad */ if (T.dead > 0) { r.sturz = +t.toFixed(1); r.msg = T.msg(); break; } if (!r.warn && T.P.ov >= 0.5) r.warn = +t.toFixed(1); if (i === 180) r.v3 = Math.round(T.P.u * 3.6); if (K.loop && Math.abs(K.lt) < l0 || K.loop && !l0) r.runden++; l0 = K.loop ? Math.abs(K.lt) + 1e-6 : 0; if (![T.P.x, T.P.y, T.P.u, K.T, K.k.x, K.k.y].every(Number.isFinite)) r.gut = false; if (i > 240) { n++; r.v += T.P.u * 3.6; r.zug = Math.max(r.zug, K.T); lo = Math.min(lo, K.phi * K.ks); hi = Math.max(hi, K.phi * K.ks); } }
  ev('pointerup'); for (let i = 0; i < 480 && !r.sturz; i++) T.advance(D); r.ruhe = !T.P.K.loop && !(T.P.sk > 0.01); delete T.waves.wind; T.R.render = malen; r.v = n ? Math.round(r.v / n) : 0; r.zug = Math.round(r.zug); r.weg = +(hi - lo).toFixed(2); return r;
}"""
# Hochformat: Auch am tiefsten Punkt der S-Kurve bleiben Kite und Fahrer im Bild. kite, fahrer: weitester Abstand von der Bildmitte (1 ist der Rand), kamera: schnellster Schwenk in Grad/s
SKURVEBILD = """([wind, spot, board]) => {
  const malen = T.R.render, D = 1 / 60, V3 = T.cam.position.constructor, v = new V3(), r = { kite: 0, fahrer: 0, kamera: 0, hoch: innerHeight > innerWidth }; T.R.render = () => {}; Object.assign(T.cfg, { sport: 'kite', spot, wind, light: 'tag', dir: null, size: 'passt', board, kite: 'freeride', start: 'wasser' }); T.inp.pb = false; T.play(); T.inp.ax = T.inp.ay = 0; for (let i = 0; i < 600; i++) { T.advance(D); if (i > 420) T.draw(D); }
  let c0 = null, warte = 0; for (let i = 0; i < 420; i++) { if (T.P.ov > 0.5) T.inp.pb = false; else if (T.P.ov < 0.05) T.inp.pb = true; T.advance(D); T.draw(D); T.cam.updateMatrixWorld(); if (T.P.air) warte = 60; if (warte-- > 0) { c0 = null; continue; } /* ein Hüpfer über einen Wellenkamm bewegt die Kamera anders */ T.craft.kite.g.getWorldPosition(v).project(T.cam); r.kite = Math.max(r.kite, Math.abs(v.x), Math.abs(v.y)); v.set(T.P.x, T.P.y + 0.8, T.P.z).project(T.cam); r.fahrer = Math.max(r.fahrer, Math.abs(v.x), Math.abs(v.y)); T.cam.getWorldDirection(v); const c = Math.atan2(v.x, v.z); if (c0 !== null) r.kamera = Math.max(r.kamera, Math.abs(Math.atan2(Math.sin(c - c0), Math.cos(c - c0))) / D * 57.3); c0 = c; }
  T.inp.pb = false; r.sturz = T.dead > 0; T.R.render = malen; for (const k of ['kite', 'fahrer', 'kamera']) r[k] = +r[k].toFixed(2); return r;
}"""
# Zug nach Lee: Kurs auf Halbwind festgehalten, 4 s ruhig, mit „Power“ oder mit einem Loop. Liefert je Art, wie viele Meter er nach Lee versetzt wird, im Mittel über mehrere Böen
NACHLEE = """([wind, board, kite]) => {
  const mal = Math.random, D = 1 / 60, malen = T.R.render, o = {}; T.R.render = () => {};
  for (const art of ['nix', 'power', 'loop']) { let m = 0; for (let j = 0; j < 6; j++) { let seed = 7 + j; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647; Object.assign(T.cfg, { sport: 'kite', spot: 'reschensee', wind, light: 'tag', dir: null, size: 'passt', board, kite, start: 'wasser' }); T.inp.ax = T.inp.ay = 0; T.inp.pb = T.inp.loop = false; T.play(); T.advance(D);
    const P = T.P, wn = Math.hypot(T.W.x, T.W.z), wx = T.W.x / wn, wz = T.W.z / wn, s = Math.sign(Math.sin(P.yaw - Math.atan2(wx, wz))) || 1, kurs = Math.atan2(wx, wz) + s * Math.PI / 2, fahr = n => { for (let i = 0; i < n; i++) { P.yaw = kurs; P.yr = 0; P.ov = 0; T.advance(D); } }; fahr(600 + j * 90); const x = P.x, z = P.z; T.inp.pb = art === 'power'; T.inp.loop = art === 'loop'; fahr(240); T.inp.pb = false; m += (P.x - x) * wx + (P.z - z) * wz; if (T.dead > 0) o.sturz = art; }
    o[art] = +(m / 6).toFixed(1); }
  Math.random = mal; T.R.render = malen; return o; }"""
# Rund geflogen: 10 s „Power“ bei wenig Wind (bei mehr nur 3 s, sonst reißt der Kite ihn um), danach ein Downloop aus ruhiger Fahrt. dreh: schnellste Drehung des Kites in der S-Kurve (rad/s), ruck: größte Änderung der Drehrate (rad/s²),
# vor, schub, nach: Tempo vor dem Loop, das höchste im Loop und das niedrigste in den 3 s danach (km/h), zug: kleinster Zug in den 3 s danach im Verhältnis zu vorher
RUND = """([wind]) => {
  const malen = T.R.render, D = 1 / 60, o = { dreh: 0, ruck: 0 }; T.R.render = () => {}; Object.assign(T.cfg, { sport: 'kite', spot: 'gold', wind, dir: null, light: 'tag', size: 'passt', kite: 'freeride', board: 'twintip', start: 'wasser' }); T.alle = true; T.play(); T.inp.ax = T.inp.ay = 0; for (let i = 0; i < 600; i++) T.advance(D);
  const K = T.P.K; T.inp.pb = true; let w0 = 0; for (let i = 0; i < (wind > 15 ? 180 : 600); i++) { T.advance(D); if (i > 60) { o.dreh = Math.max(o.dreh, Math.abs(K.turn)); o.ruck = Math.max(o.ruck, Math.abs(K.turn - w0) / D); } w0 = K.turn; } T.inp.pb = false; for (let i = 0; i < 600; i++) T.advance(D);
  o.vor = T.P.u * 3.6; o.schub = 0; o.nach = 99; o.zug = 9; const z0 = K.T; T.inp.loop = true; T.advance(D); let n = 0; for (let i = 0; i < 600 && n < 180; i++) { T.advance(D); if (K.loop) o.schub = Math.max(o.schub, T.P.u * 3.6); else { n++; o.nach = Math.min(o.nach, T.P.u * 3.6); o.zug = Math.min(o.zug, K.T / z0); } }
  o.sturz = T.dead > 0; T.R.render = malen; for (const k in o) if (typeof o[k] === 'number') o[k] = +o[k].toFixed(2); return o;
}"""
# Loop in Fahrt: Kite, Nase und Kamera laufen ohne Sprung durch (kamera streut je nach Böe zwischen 3 und 3,7). ruck: größte Änderung des Tempos (m/s) von Bild zu Bild, dreh: der Drehrate des gezeichneten Kites (Grad/s), flink: schnellste Drehung, lahm: langsamste Stelle im Loop
LOOPGLATT = """([wind, kite, board, runden]) => {
  const malen = T.R.render, D = 1 / 60, V = T.cam.position.clone().constructor, Q = T.cam.quaternion.clone().constructor, g = T.craft.kite, o = { ruck: 0, dreh: 0, flink: 0, kamera: 0, lahm: 99, zug: 9e9, tief: 9, t: 0, runden: 0 }; T.R.render = () => {}; Object.assign(T.cfg, { sport: 'kite', spot: 'gold', wind, dir: null, light: 'tag', size: 'passt', kite, board, start: 'wasser' }); T.alle = true; T.play();
  for (let i = 0; i < 560; i++) { T.advance(D); if (i > 480) T.draw(D); } const T0 = T.P.K.T, p = new Q(), q = new Q(), k = T.P.K.k.clone(); let v0 = null, w0 = null, c0 = null, l0 = 0, n = 0; const pc = T.cam.quaternion.clone(); T.craft.kite.g.getWorldQuaternion(p); T.inp.loop = true; T.inp.lb = runden > 1;
  for (let i = 0; i < 240 + 200 * runden; i++) { T.advance(D); T.draw(D); const K = T.P.K, x = T.craft.kite.g; x.updateWorldMatrix(true, false); x.getWorldQuaternion(q); const v = K.k.angleTo(k) * 22 / D, w = q.angleTo(p) * 57.3 / D, c = T.cam.quaternion.angleTo(pc) * 57.3 / D; if (i > 1) { o.ruck = Math.max(o.ruck, Math.abs(v - v0)); o.dreh = Math.max(o.dreh, Math.abs(w - w0)); if (K.loop) o.flink = Math.max(o.flink, w); o.kamera = Math.max(o.kamera, Math.abs(c - c0)); }
    v0 = v; w0 = w; c0 = c; k.copy(K.k); p.copy(q); pc.copy(T.cam.quaternion); if (K.loop) { if (!n || Math.abs(K.lt) < l0) o.runden++; n++; l0 = Math.abs(K.lt); if (o.runden >= runden) T.inp.lb = false; o.t = +(n * D).toFixed(1); o.tief = Math.min(o.tief, K.k.y); if (n > 20) { o.lahm = Math.min(o.lahm, v); o.zug = Math.min(o.zug, K.T / T0); } } if (T.dead > 0) { o.sturz = T.msg(); break; } }
  for (const a of ['ruck', 'dreh', 'flink', 'kamera', 'lahm', 'zug', 'tief']) o[a] = +o[a].toFixed(2); o.aus = !T.P.K.loop; T.inp.lb = false; T.R.render = malen; return o;
}"""
# Loop-Knopf: immer da, auch im Sprung. Vor Level 4 ist er blass, nennt das Level und startet weder in Fahrt noch im Sprung einen Loop. In der Luft startet er den Kiteloop, beim Aufladen merkt er ihn vor, kurz vor der Landung fliegt er den Heliloop, am Strand nicht im Weg
LOOPKNOPF = """([wind, board]) => {
  const malen = T.R.render, D = 1 / 60, b = document.getElementById('lp'), ev = t => b.dispatchEvent(new PointerEvent(t, { pointerId: 7, bubbles: true, cancelable: true })), o = { weg: 0 }; T.R.render = () => {}; const s = n => { for (let i = 0; i < n; i++) { T.advance(D); T.hud(D); if (b.hidden || getComputedStyle(b).visibility === 'hidden' && !document.getElementById('hud').classList.contains('turns')) o.weg++; } };
  const start = xp => { T.alle = false; Object.assign(T.cfg, { sport: 'kite', spot: 'gold', wind, dir: null, light: 'tag', size: 'passt', kite: 'freeride', board, start: 'wasser' }); T.best.kite = { xp: xp ?? T.schwelle(4) }; T.play(); T.hud(1); o.name = document.getElementById('pump').textContent; s(500); T.inp.btn = true; }, land = () => { for (let i = 0; i < 900 && T.P.air; i++) s(1); s(5); return T.msg(); }, ab = () => { for (let i = 0; i < 200 && !T.P.air; i++) s(1); };
  start(T.schwelle(3)); T.inp.btn = false; const lv = document.getElementById('lvl'), tipp = () => { document.getElementById('tip').textContent = ''; ev('pointerdown'); s(8); ev('pointerup'); s(40); return !!T.P.K.loop || T.P.want === 'l' || !document.getElementById('tip').textContent.includes('Kiteloop gibt es ab Level 4'); }; T.P.hz = 0; s(30); o.zu = [b.classList.contains('aus'), lv.hidden, lv.textContent, tipp()]; T.inp.btn = true; s(T.gruen); o.zu.push(tipp()); start(T.schwelle(3)); s(T.gruen); T.inp.btn = false; ab(); s(15); o.zu.push(tipp()); land();
  start(); s(T.gruen); T.inp.btn = false; ab(); s(20); o.auf = lv.hidden; o.leiste = T.slots().map(t => t.id).includes('l'); ev('pointerdown'); ev('pointerup'); s(12); o.luft = !!T.P.K.loop && b.classList.contains('lauf'); o.land = land();
  start(); s(T.gruen - 10); ev('pointerdown'); ev('pointerup'); o.vor = T.P.want; s(10); T.inp.btn = false; ab(); s(20); o.vorLoop = !!T.P.K.loop; o.vorLand = land();
  start(); s(T.gruen); T.inp.btn = false; ab(); for (let i = 0; i < 900 && !(T.P.vy < 0 && T.leftAir() < 0.4); i++) s(1); o.tief = b.classList.contains('aus'); ev('pointerdown'); ev('pointerup'); s(3); o.heli = !!T.P.K.loop && T.P.K.art === 'heli'; land(); s(200); T.inp.btn = true; s(6); ev('pointerdown'); ev('pointerup'); s(1); o.merkt = T.P.want; T.inp.btn = false; s(3); o.vergisst = !!T.P.air || T.P.want === null; T.alle = true; T.R.render = malen; return o;
}"""
# Überflug zum Start: endet hinter dem Fahrer, bleibt über dem Boden, springt nicht, danach lenkt der Spieler. Antippen kürzt ihn ab
FLUG = """([sport, spot]) => {
  Object.assign(T.cfg, { sport, spot, wind: 18, light: 'tag', dir: null }); T.setup(); const malen = T.R.render; T.R.render = () => {}; /* nur die Kamera zählt */ T.play(true); const c = T.cam.position, hud = document.getElementById('hud'), S = T.SPOTS[spot]; let n = 0, tief = 1e9, ruck = 0, steil = 0, l = null, q = null, dreh = 0;
  const zu = hud.classList.contains('fly'); while (T.fly && n < 400) { T.advance(1 / 30); T.draw(1 / 30); n++; tief = Math.min(tief, c.y - Math.max(S.h(c.x, c.z), T.waves.height(c.x, c.z))); if (l) { ruck = Math.max(ruck, c.distanceTo(l)); dreh = Math.max(dreh, T.cam.quaternion.angleTo(q)); } l = c.clone(); q = T.cam.quaternion.clone(); if (![c.x, c.y, c.z].every(Number.isFinite)) return { bad: true }; }
  const nah = Math.hypot(c.x - T.P.x, c.y - T.P.y, c.z - T.P.z), v = T.P.u * 3.6, offen = !hud.classList.contains('fly') ; T.advance(1 / 30); T.draw(1 / 30); const ende = c.distanceTo(l); /* sanfter Übergang ins Spiel */
  T.play(true); T.advance(1 / 30); T.draw(1 / 30); document.getElementById('c').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 5, clientY: 5 })); let m = 0; while (T.fly && m < 400) { T.advance(1 / 30); T.draw(1 / 30); m++; } T.play(); T.R.render = malen; return { t: +(n / 30).toFixed(1), tief: +tief.toFixed(2), ruck: +ruck.toFixed(2), dreh: +(dreh * 57.3).toFixed(1), nah: +nah.toFixed(1), ende: +ende.toFixed(2), v: Math.round(v), zu, offen, kurz: +(m / 30).toFixed(1), direkt: !T.fly };
}"""
NEU = ("brouwersdam", "reschensee", "ellenbogen", "gold", "lauterbourg", "epplesee", "plobsheim", "kapstadt", "maasvlakte")
UFER_FAHRTEN = [(s, p) for p in ("brouwersdam", "reschensee") for s in ("wind", "kite", "wing")]
UFER_NEU = [(s, p) for p in NEU[2:] for s in ("wind", "kite")]
UFER = """async ([sport, spot, wind, schnell]) => {
  Object.assign(T.cfg, { sport, spot, wind, light: 'tag' }); T.play(); const W = T.waves, S = T.SPOTS[spot], out = { stop: false, back: false, sink: 0, up: 0, fall: '', bad: false };
  for (let i = 0; i < 300; i++) T.advance(1 / 60); const c = S.shore; let ang = c[2]; T.P.x = c[0]; T.P.z = c[1]; T.P.yaw = ang; T.P.vx = Math.sin(ang) * 3.5; T.P.vz = Math.cos(ang) * 3.5; if (T.P.B) T.P.B.reset(W.height(c[0], c[1]));
  for (let i = 0; i < 4200 && !out.stop; i++) { const p = T.P; if (!T.dead && !p.air) { p.yaw = ang; let v = Math.hypot(p.vx, p.vz); if ((sport === 'kite' || sport === 'wing' && !schnell) && v > 4) { p.vx *= 4 / v; p.vz *= 4 / v; v = 4; } const dep = W.height(p.x, p.z) - W.ground(p.x, p.z); if (schnell && v < 8) { p.vx = Math.sin(ang) * 8; p.vz = Math.cos(ang) * 8; } else if (v < 3.5 && dep > 0.35) { p.vx = Math.sin(ang) * 3.5; p.vz = Math.cos(ang) * 3.5; } out.sink = Math.min(out.sink, p.y - W.ground(p.x, p.z)); out.up = Math.max(out.up, W.ground(p.x, p.z)); if (p.dry > 0.35) out.stop = true; } if (T.dead && !out.fall) { out.fall = T.msg(); if (schnell) return out; } T.advance(1 / 60); if (!isFinite(p.x + p.y + p.z)) { out.bad = true; break; } }
  T.keys.Space = 1; T.advance(1 / 60); T.keys.Space = 0; await new Promise(r => setTimeout(r, 420)); for (let i = 0; i < 90; i++) T.advance(1 / 60); const p = T.P; out.dep = +(W.height(p.x, p.z) - W.ground(p.x, p.z)).toFixed(2); out.back = !T.dead && out.dep > 0.3; out.sink = +out.sink.toFixed(2); out.up = +out.up.toFixed(2); return out; }"""

# Kapstadt: Profis springen je Wind hoch und landen wieder, Tiere kommen nur in ihrer Zone, vom Hai sieht man nur die Flosse, ein Wal lässt stürzen, die Dünung ist ungleich
# Wo die Wellen brechen: je Stelle am Strand der mittlere Abstand zum Ufer, an dem ihr Kamm zuerst schäumt, und wie viele es in gut zwei Minuten sind
BRECHER = """spot => { const malen = T.R.render; T.R.render = () => {}; Object.assign(T.cfg, { sport: 'kite', spot, wind: 25, dir: null, light: 'tag', start: 'wasser' }); T.play(); T.advance(1 / 60); const W = T.waves, S = W.s, r = [];
  for (const x of [-600, -300, -75, 0, 75, 150, 300, 600]) { let u = 60; while (W.ground(x, u) > -0.05 && u > -400) u--; const erst = {};
    for (let t = 0; t < 140; t += 0.25) for (let k = -3; k < 3; k++) { const z = S.c * t + (Math.round((u - 150 - S.c * t) / S.L) + k) * S.L; if (z > u || z < u - 420) continue; const o = W.swell(x, W.swell(x, z, {}, t).zc, {}, t); if (o.f > 0.3 && o.H > 0.4 && !(o.n in erst)) erst[o.n] = u - o.zc; }
    const v = Object.values(erst).sort((a, b) => a - b); r.push([x, v.length, Math.round(v[v.length >> 1] || 0), Math.round(v[v.length - 1] || 0)]); } T.R.render = malen; return r; }"""
KAPSTADT = """() => { const malen = T.R.render, o = {}, M = T.meer, h = (x, z) => T.waves.height(x, z), run = n => { for (let i = 0; i < n; i++) { T.advance(1 / 60); T.draw(1 / 60); } }, los = wind => { Object.assign(T.cfg, { sport: 'kite', spot: 'kapstadt', wind, dir: null, light: 'tag', start: 'wasser' }); T.play(); T.R.render = () => {}; };
  los(33); o.kiter = T.mates.length; o.profis = T.mates.filter(m => m.profi).length; o.hoch = 0; o.sonst = 0; for (let i = 0; i < 1500; i++) { run(1); for (const m of T.mates) { if (m.profi) o.hoch = Math.max(o.hoch, m.y); else o.sonst = Math.max(o.sonst, m.y); } } o.nan = T.mates.some(m => !isFinite(m.g.position.x + m.g.position.y + m.g.position.z));
  o.ufer = M.alle.filter(a => a.da && -a.z < M.alle.find(b => b.art === a.art).A.zone * 0.8).length; const S = []; for (let t = 0; t < 12; t++) { let mx = 0; for (let z = -230; z < -150; z += 2) mx = Math.max(mx, T.waves.swell(0, z, {}, T.waves.ts + t * 10.5).h); S.push(mx); } o.klein = +Math.min(...S).toFixed(2); o.gross = +Math.max(...S).toFixed(2);
  los(18); const P = T.P, da = new Set(); let r = -9, f = -9; for (let i = 0; i < 1500; i++) { T.P.x = 0; T.P.z = -1200; T.P.vx = 0; T.P.vz = -6; run(1); for (const a of M.alle) { if (a.da && a.zeigt) da.add(a.art); if (a.da && !isFinite(a.x + a.z + (a.hy || 0))) o.nan = true; if (a.art === 'hai' && a.o.visible) { r = Math.max(r, a.hy + 0.52 - h(a.x, a.z)); f = Math.max(f, a.hy + 1.46 - h(a.x, a.z)); } } } o.arten = [...da].sort(); o.ruecken = +r.toFixed(2); o.flosse = +f.toFixed(2);
  los(18); T.P.z = -1200; run(5); const w = M.alle.find(a => a.art === 'suedkaper'); Object.assign(w, { da: true, x: T.P.x, z: T.P.z, yaw: 0, tu: 'zieh', t: 2, zeigt: true, v: 1 }); run(1); o.wal = T.dead > 0 && T.msg().includes('Wal'); o.fern = T.cam.far > 20000;
  Object.assign(T.cfg, { spot: 'reschensee' }); T.R.render = malen; T.play(); o.weg = !M.g.visible && T.cam.far < 10000; return o; }"""

# Rechnet die Windsee im Shader nach und vergleicht mit JavaScript. Weichen beide ab, schwebt der Fahrer oder versinkt.
# Maasvlakte: vom Wellenstrand um die Sandspitze in die Bucht fahren, dort ist das Wasser glatt und stehtief. Windräder drehen sich in den Wind, Seehunde liegen auf der Bank, robben vor dem Fahrer ins Wasser und kommen zurück
MAASVLAKTE = """() => { const malen = T.R.render, o = {}, M = T.meer, W = T.waves, run = n => { for (let i = 0; i < n; i++) { T.advance(1 / 60); T.draw(1 / 60); } }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)); T.R.render = () => {};
  Object.assign(T.cfg, { sport: 'kite', spot: 'maasvlakte', wind: 18, dir: null, light: 'tag', start: 'wasser', kite: 'freeride', board: 'twintip', size: 'passt' }); T.play(); const S = T.SPOTS.maasvlakte, ziele = [[-1120, -130], [-1600, 350], [-1750, 900]]; run(120); let z = 0, t = 0; o.stuerze = 0; let tot = false; const texte = new Set();
  for (; t < 240 * 60 && z < ziele.length; t++) { const [a, b] = ziele[z], w = Math.atan2(a - T.P.x, b - T.P.z); T.inp.ax = Math.max(-1, Math.min(1, -wrap(w - T.P.yaw) * 2.2)); T.advance(1 / 60); if (t % 6 === 0) { T.draw(0.1); T.hud(0.1); texte.add(document.getElementById('hud').innerText); } if (T.dead > 0 && !tot) o.stuerze++; tot = T.dead > 0; if (Math.hypot(T.P.x - a, T.P.z - b) < 90) z++; } T.inp.ax = 0;
  o.ziel = z; o.sek = Math.round(t / 60); o.ort = [Math.round(T.P.x), Math.round(T.P.z)]; o.hinweis = [...texte].some(q => q.includes('Slufterbucht')); const hub = (x0, z0) => { let lo = 9, hi = -9; for (let i = 0; i < 900; i++) { W.tick(1 / 30); const h = W.height(x0 + i % 7, z0); lo = Math.min(lo, h); hi = Math.max(hi, h); } return +(hi - lo).toFixed(2); }; o.draussen = hub(-350, -190); o.drinnen = hub(-1750, 900); o.tief = +(-W.ground(-1750, 900)).toFixed(1); o.kiter = [T.mates.filter(m => m.z < 0).length, T.mates.filter(m => m.z > 130).length];
  const seh = M.alle.filter(a => a.art === 'seehund'); o.seehunde = seh.length; o.trocken = seh.filter(a => a.tu === 'ruht' && W.ground(a.x, a.z) > 0.05).length; const a = seh[0], still = n => { for (let i = 0; i < n; i++) M.step(1 / 60, i / 60, T.P, (x, z) => W.height(x, z)); }; T.P.vx = T.P.vz = 0; T.P.x = a.x + 12; T.P.z = a.z; still(1800); o.flucht = seh.filter(b => b.tu === 'schwimmt' && W.ground(b.x, b.z) < -0.35).length; { const w = seh.filter(b => b.tu === 'schwimmt'); o.nah = +Math.min(99, ...w.flatMap((b, i) => w.slice(i + 1).map(c => Math.hypot(b.x - c.x, b.z - c.z)))).toFixed(1); } T.P.x = -300; T.P.z = -300; still(60 * 150); o.zurueck = seh.filter(b => b.tu === 'ruht').length; o.nan = seh.some(b => !isFinite(b.x + b.z + b.hy));
  const g = []; T.scene.traverse(q => { if (q.userData.gier) g.push(q); }); o.raeder = g.length; const v = g[0].rotation.y; Object.assign(T.cfg, { dir: 330 }); T.play(); run(60 * 5); o.dreht = +Math.abs(wrap(g[0].rotation.y - v)).toFixed(2); Object.assign(T.cfg, { spot: 'kapstadt', dir: null }); T.play(); o.weg = !M.alle.some(q => q.art === 'seehund') && !seh.some(q => q.o.visible); T.R.render = malen; return o; }"""

SHADER = """async ([wind, spot]) => {
  const THREE = await import('three'), { WAVE_GLSL } = await import('./js/waves.js'); Object.assign(T.cfg, { sport: 'kite', spot, wind, light: 'tag' }); T.play(); for (let i = 0; i < 300; i++) T.advance(1 / 60);
  const n = 32, rt = new THREE.WebGLRenderTarget(n, n, { type: THREE.FloatType }), sc = new THREE.Scene(), px = new Float32Array(n * n * 4), o = {}; let err = 0;
  const frag = `${WAVE_GLSL} varying vec2 v; void main(){ vec2 p=v*200.-vec2(100.,200.); vec3 o,G; vec2 D; chop(p,0.,o,D,G); gl_FragColor=vec4(o.x,D,swell(p).x); }`;
  sc.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: T.waves.u, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: frag })));
  T.R.setRenderTarget(rt); T.R.render(sc, new THREE.Camera()); T.R.readRenderTargetPixels(rt, 0, 0, n, n, px); T.R.setRenderTarget(null);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) / n * 200 - 100, z = (j + 0.5) / n * 200 - 200, k = (j * n + i) * 4; T.waves.raw(x, z, o); err = Math.max(err, Math.abs(px[k] - o.h), Math.abs(px[k + 1] - o.X), Math.abs(px[k + 2] - o.Z), Math.abs(px[k + 3] - T.waves.swell(x, z).h)); }
  return +(err * 1000).toFixed(1);
}"""

# Schaum bleibt nach dem Brechen liegen und zerfällt dann. Nach einem Neustart ist die Karte leer.
FOAM = """() => {
  Object.assign(T.cfg, { sport: 'kite', spot: 'brouwersdam', wind: 25, light: 'tag' }); T.play(); const F = T.water.foam, n = F.a.width, px = new Uint16Array(n * n * 4), C = T.water.u.uC.value;
  const half = h => { const e = h >> 10 & 31, m = h & 1023; return e ? 2 ** (e - 15) * (1 + m / 1024) : 2 ** -14 * m / 1024; }, mean = () => { T.R.readRenderTargetPixels(F.a, 0, 0, n, n, px); let s = 0; for (let i = 1; i < px.length; i += 4) s += half(px[i]); return +(s / n / n).toFixed(4); };
  const go = sec => { for (let i = 0; i < sec * 20; i++) { T.waves.tick(0.05); F.step(T.R, 0.05, C.x, C.y); } }, cap = T.waves.u.uCapJ.value; go(6); const full = mean();
  T.waves.u.uCapJ.value = -9; const S2 = T.waves.u.uS2.value, H = S2.w; S2.w = 0; T.water.wake.fill(0); T.water.wt.needsUpdate = true; go(3); const later = mean(); go(40); const gone = mean(); S2.w = H; T.waves.u.uCapJ.value = cap; go(6); F.clear(); T.waves.u.uCapJ.value = -9; S2.w = 0; go(0.05); const reset = mean(); T.play(); return { full, later, gone, reset };
}"""


# Leben am Ufer: Leute stehen auf Land und gehen, Möwen fliegen und fliehen, bei Regen ist weniger los.
# saat legt die Zufallszahlen fest, sonst geht selten nur einer spazieren.
LEBEN = """([spot, saat]) => { const wuerfel = Math.random; Math.random = () => (saat = saat * 16807 % 2147483647) / 2147483647; try { const L = T.life, P = T.P, S = T.SPOTS[spot], run = n => { for (let i = 0; i < n; i++) L.step(1 / 30, P, T.W, i / 30); }, go = light => { Object.assign(T.cfg, { sport: 'wind', spot, wind: 12, light, dir: null }); T.play(); run(20); };
  go('regen'); const rain = L.men.length; go('tag'); const on = L.men.filter(m => L.folk.instanceMatrix.array[m.i * 16 + 5] > 0), walk = on.filter(m => m.md === 1), a = walk.map(m => [m.x, m.z]), g = L.birds.map(b => b.p.clone()); run(90);
  const way = walk.map((m, i) => Math.hypot(m.x - a[i][0], m.z - a[i][1])).sort((x, y) => x - y), fly = L.birds.filter((b, i) => !b.sit && b.p.distanceTo(g[i]) > 0.5).length, low = L.birds.filter(b => b.p.y < S.h(b.p.x, b.p.z)).length, sit = L.birds.find(b => b.sit);
  let up = null; if (sit) { const o = [P.x, P.z]; P.x = sit.p.x; P.z = sit.p.z; run(1); up = !sit.sit; run(200); up = up && sit.p.y > S.h(sit.p.x, sit.p.z) + 3; [P.x, P.z] = o; }
  const wet = on.filter(m => m.y < 0.05 || Math.abs(m.y - S.h(m.x, m.z)) > 0.02).length, nan = [...L.folk.instanceMatrix.array, ...L.gulls.instanceMatrix.array, ...L.dogs.instanceMatrix.array].some(v => !isFinite(v)); return { men: L.men.length, on: on.length, walk: walk.length, way: way.length ? +way[way.length >> 1].toFixed(2) : 0, rain, birds: L.birds.length, fly, low, up, wet, nan, dogs: L.dogs.count, innen: [L.folk, L.dogs].map(m => { const g = m.geometry, a = g.attributes.position.array, n = g.attributes.normal.array, x = g.index.array; let bad = 0; for (let i = 0; i < x.length; i += 3) { const [p, q, r] = [x[i] * 3, x[i + 1] * 3, x[i + 2] * 3], u = [0, 1, 2].map(k => a[q + k] - a[p + k]), v = [0, 1, 2].map(k => a[r + k] - a[p + k]), c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (c[0] * (n[p] + n[q] + n[r]) + c[1] * (n[p + 1] + n[q + 1] + n[r + 1]) + c[2] * (n[p + 2] + n[q + 2] + n[r + 2]) < -1e-7) bad++; } return +(bad / (x.length / 3)).toFixed(3); }) }; } finally { Math.random = wuerfel; } }"""

# Ton: rechnet je Lage acht Sekunden ohne Lautsprecher und misst Lautheit und Spitze.
TON = """async () => { const { Sound } = await import('./js/sound.js'), out = {}, base = { aw: 9, v: 8, fly: false, foil: false, line: 0.3, wave: true, Hs: 0.8, shore: 60, pan: 0.5, trees: false, alp: false, rain: false, gulls: [[20, 0.4], [60, -0.6]] };
  for (const [k, o] of Object.entries({ flaute: { aw: 1.5, v: 0.5, wave: false, Hs: 0.1, shore: 400, gulls: null }, strand: {}, sturm: { aw: 24, v: 14, rain: true, Hs: 1.4 }, berg: { alp: true, trees: true, wave: false } })) { const x = new OfflineAudioContext(2, 22050 * 8, 22050), s = new Sound(); s.start(x); const q = { ...base, ...o }; for (let t = 0.1; t < 8; t += 0.1) x.suspend(t).then(() => { s.tick(0.1, q); if (k === 'strand' && Math.abs(t - 4) < 0.04) { s.splash(1); s.whoosh(); s.gull(0.1, 0); s.bell(0.02, 0); } x.resume(); });
    const b = await x.startRendering(); let e = 0, m = 0, bad = !s.on; for (let c = 0; c < 2; c++) for (const v of b.getChannelData(c)) { e += v * v; m = Math.max(m, Math.abs(v)); if (!isFinite(v)) bad = true; } out[k] = { laut: +Math.sqrt(e / b.length / 2).toFixed(4), spitze: +m.toFixed(3), bad }; } return out; }"""

def browser(p):
    return p.chromium.launch(executable_path=os.environ.get("CHROMIUM"), args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])


FREMD = []
def serve(route):
    url = route.request.url.split("#")[0]
    if url.startswith("http://game.test/"):
        f = ROOT / (url.removeprefix("http://game.test/") or "index.html")
    else: # das Spiel darf nichts von fremden Servern laden
        FREMD.append(url); return route.abort()
    route.fulfill(body=f.read_bytes(), content_type={".js": "text/javascript", ".jpg": "image/jpeg", ".png": "image/png", ".bin": "application/octet-stream", ".woff2": "font/woff2"}.get(f.suffix, "text/html"))


# Strandstart in Lauterbourg: Helfer und Fahrer stehen an Land, der Kite steigt am Fensterrand, am Ende fährt der Fahrer
# Wingfoiler auf dem Epplesee: viele sind da, bei jeder Windrichtung. Sie bleiben auf tiefem Wasser, fahren glatt, halten Abstand zum Spieler und sind nach einem Wechsel weg.
FOILER = """dirs => { const draw = T.R.render; T.R.render = () => {}; const S = T.SPOTS.epplesee, o = [], F = T.foiler;
  for (const dir of dirs) { Object.assign(T.cfg, { sport: 'wing', spot: 'epplesee', wind: 18, dir, light: 'tag' }); T.play(); let land = -99, tabu = 0, ruck = 0, foil = 0, n = 0, nah = 1e3, ms = 0, l = null; const P = { x: F.dabei[0].x, z: F.dabei[0].z };
    for (let i = 0; i < 1800; i++) { const t = performance.now(); F.step(1 / 30, P, (x, z) => T.waves.height(x, z), () => {}); ms += performance.now() - t; const q = F.dabei.map(f => [f.g.position.x, f.g.position.z, f.g.position.y]); F.dabei.forEach((f, k) => { land = Math.max(land, S.h(q[k][0], q[k][1])); if (S.tabu(q[k][0], q[k][1]) && S.tabu(q[k][0] + 9, q[k][1] - 9) && S.tabu(q[k][0] + 9, q[k][1] + 9)) tabu++; foil += f.hoch > 0.6; n++; if (l) ruck = Math.max(ruck, Math.hypot(q[k][0] - l[k][0], q[k][1] - l[k][1]) * 30); if (!isFinite(q[k][0] + q[k][1] + q[k][2])) ruck = 1e9; if (i > 60) nah = Math.min(nah, Math.hypot(q[k][0] - P.x, q[k][1] - P.z)); }); l = q; }
    o.push({ dir, n: F.dabei.length, land: +land.toFixed(1), tabu, v: +(ruck * 3.6).toFixed(0), foil: +(foil / n).toFixed(2), nah: +nah.toFixed(1), ms: +(ms / 1800).toFixed(2) }); }
  T.cfg.dir = null; T.cfg.spot = 'gold'; T.play(); const weg = F.dabei.length; T.R.render = draw; return [o, weg]; }"""
# Fester Zufall von Anfang an, damit ein Teil bei jedem Lauf dasselbe misst. Schon beim Laden wird gewürfelt, deshalb braucht so ein Teil eine eigene Seite
SAAT = "{ let s = 1; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }"
# Zusammenstoß: der Spieler kommt kurz vor einem anderen auf Kollisionskurs ins Bild. Danach stürzen beide, beide fahren weiter, und es kracht nicht gleich wieder
STOSS = """([sport, spot, art]) => { const draw = T.R.render; T.R.render = () => {}; const D = 1 / 60, o = [], alle = () => art === 'kiter' ? T.mates : T.foiler.dabei, lauf = n => { for (let i = 0; i < n; i++) { T.inp.pb = sport === 'wing' && T.P.foil < 0.5; T.advance(D); T.draw(D); } T.inp.pb = false; }, vor = (f, t, y = 0) => { const g = f.g.position; T.P.x = g.x + (f.vx - T.P.vx) * t; T.P.z = g.z + (f.vz - T.P.vz) * t; T.P.y += y; };
  const los = flug => { Object.assign(T.cfg, { sport, spot, wind: 18, dir: null, light: 'tag', board: 'twintip', kite: 'freeride', size: 'passt', start: 'wasser' }); T.play(flug); T.inp.ax = 0; };
  for (let k = 0; k < 4; k++) { los(); lauf(600); const passend = () => alle().filter(f => !f.y && Math.hypot(f.vx - T.P.vx, f.vz - T.P.vz) > 4); for (let i = 0; i < 20 && passend().length < 2; i++) lauf(60); /* warten, bis zwei zur Wahl stehen */ const f = passend()[k % 2], r = { u: +T.P.u.toFixed(1), msg: '', um: 0, kipp: 0, neu: 0, wieder: 0, ab: 0, fahrt: 0 }; vor(f, 0.5); for (let i = 0; i < 90 && !(T.dead > 0); i++) lauf(1); r.msg = T.dead > 0 ? T.msg() : ''; r.um = f.um > 0;
    let war = true; for (let i = 0; i < 840; i++) { lauf(1); const d = T.dead > 0; r.kipp = Math.max(r.kipp, f.kipp); if (war && !d && !r.ab) { r.neu = +(i * D).toFixed(1); r.ab = +Math.hypot(T.P.x - f.g.position.x, T.P.z - f.g.position.z).toFixed(1); } if (d && !war) r.wieder++; war = d; if (![T.P.x, T.P.z, T.P.y, f.g.position.x, f.g.position.y, f.g.position.z].every(Number.isFinite)) r.wieder = 99; if (i > 500) r.fahrt = Math.max(r.fahrt, +Math.hypot(f.vx, f.vz).toFixed(1)); } r.auf = f.kipp < 0.05; o.push(r); }
  const nichts = { drueber: 0, start: 0, flug: 0 }; let doch = 0; los(); lauf(600); for (const h of [3, 0]) for (const f of alle().filter(f => !f.y)) /* wer selbst gerade springt, ist auf derselben Höhe */ for (let t = 0.1; t > -0.1; t -= D) { const y = T.P.y; vor(f, t, h); T.draw(D); T.P.y = y; if (T.P.stoss) h ? nichts.drueber++ : doch++; T.P.stoss = null; } // doch: Gegenprobe ohne Sprung
  los(); lauf(30); for (const f of alle()) for (let t = 0.1; t > -0.1; t -= D) { vor(f, t); T.draw(D); if (T.P.stoss) nichts.start++; T.P.stoss = null; } los(true); for (let i = 0; i < 30; i++) { T.advance(D); T.draw(D); } for (const f of alle()) { vor(f, 0); T.draw(D); if (T.P.stoss) nichts.flug++; T.P.stoss = null; }
  T.R.render = draw; return [o, nichts, doch]; }"""
# Sechs Minuten blind durch das Feld der anderen kreuzen: Das darf nur selten krachen. Wer keine Vorfahrt hat, weicht dem Spieler aus, die anderen reißen im letzten Augenblick herum
BLIND = """() => { const draw = T.R.render; T.R.render = () => {}; const D = 1 / 60, wr = a => Math.atan2(Math.sin(a), Math.cos(a)), cl = (x, a, b) => Math.min(b, Math.max(a, x)); let seed = 4; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; Object.assign(T.cfg, { sport: 'kite', spot: 'epplesee', wind: 18, dir: 1, light: 'tag', board: 'twintip', kite: 'freeride', size: 'passt', start: 'wasser' }); T.play(); for (let i = 0; i < 5; i++) { T.advance(D); T.draw(D); }
  const F = T.foiler.dabei, mx = F.reduce((s, f) => s + f.g.position.x, 0) / F.length, mz = F.reduce((s, f) => s + f.g.position.z, 0) / F.length; T.P.x = mx; T.P.z = mz; let d = 1, del = 0, tw = 0, stoss = 0, war = false, weg = 0, eng = 0; const wo = new Set();
  for (let i = 0; i < 21600; i++) { const P = T.P, wd = Math.atan2(T.W.x, T.W.z), rx = P.x - mx, rz = P.z - mz, q = rx * Math.cos(wd) - rz * Math.sin(wd), l = rx * Math.sin(wd) + rz * Math.cos(wd); if ((tw -= D) < 0) { tw = 3 + rnd() * 5; del = (rnd() * 2 - 1) * 0.4; if (rnd() < 0.18) d = -d; } if (q > 60) d = -1; if (q < -60) d = 1; T.inp.ax = cl(-wr(wd + d * (Math.PI / 2 + cl(l * 0.03, -0.5, 0.45) + del) - P.yaw) * 2.5, -1, 1);
    T.advance(D); T.draw(D); weg += T.P.u * D; const tot = T.dead > 0; if (tot && !war && T.msg() === 'Zusammenstoß') stoss++; war = tot; F.forEach((f, k) => { const e = Math.hypot(f.g.position.x - T.P.x, f.g.position.z - T.P.z); if (e < 8 && !wo.has(k)) { wo.add(k); eng++; } if (e > 20) wo.delete(k); }); }
  T.inp.ax = 0; T.cfg.dir = null; T.R.render = draw; return { anders: F.length, km: +(weg / 1000).toFixed(1), eng, stoss }; }"""
# Vorfahrt: Der Spieler fährt halbwinds auf Kollisionskurs mit jemandem, der gerade seinen Schlag fährt, einmal mit Wind von rechts, einmal von links. weicht: Er lenkt nach der Warnung weg
VORFAHRT = """([sport, spot, art, seite, weicht]) => { const draw = T.R.render; T.R.render = () => {}; const D = 1 / 60, o = [], wr = a => Math.atan2(Math.sin(a), Math.cos(a)), cl = x => Math.max(-1, Math.min(1, x)), alle = () => art === 'Kiter' ? T.mates : T.foiler.dabei.filter(f => (f.art === 'wind') === (art === 'Windsurfer')), text = () => document.getElementById('tip').style.opacity > 0 ? document.getElementById('tip').textContent : '';
  const wd = () => Math.atan2(T.W.x, T.W.z); let n = 0; const schritt = (dyaw, ax) => { if (++n % 10 === 0) T.hud(10 * D); T.inp.pb = sport === 'wing' && T.P.foil < 0.5; T.inp.ax = ax ?? cl(-wr(dyaw - T.P.yaw) * 3); T.advance(D); T.draw(D); };
  for (let k = 0; k < 4; k++) { Object.assign(T.cfg, { sport, spot, wind: 18, dir: null, light: 'tag', board: 'twintip', kite: 'freeride', size: 'passt', start: 'wasser' }); T.play(); for (let i = 0; i < 5; i++) T.advance(D); const s = seite === 'rechts' ? -1 : 1, kurs = wd() + s * Math.PI / 2, [x, z] = T.SPOTS[spot].start, warten = () => { schritt(kurs); T.P.x = x; T.P.z = z; }; T.P.yaw = kurs; for (let i = 0; i < 840; i++) warten();
    const gerade = f => !f.y && !(f.um > 0) && Math.hypot(f.vx, f.vz) > 4 && (art === 'Kiter' ? f.s * f.d < f.A - 55 && f.sg * f.d > 0.95 : f.t % Math.PI > Math.PI - 0.5 && f.t % Math.PI < Math.PI - 0.1) /* mitten auf dem Schlag, dort ist seine Bahn gerade */, gegen = f => (f.vx * Math.sin(T.P.yaw) + f.vz * Math.cos(T.P.yaw)) < 0; let f = null; for (let i = 0; i < 3000 && !f; i++) { warten(); f = alle().filter(f => gerade(f) && gegen(f) && [4.4, 3, 1.5, -2].every(t => T.waves.ground(f.g.position.x + f.vx * 4.4 - T.P.vx * t, f.g.position.z + f.vz * 4.4 - T.P.vz * t) < -1.6))[0]; } if (!f || Math.abs(wr(kurs - T.P.yaw)) > 0.3) { o.push({ fehlt: 1 }); continue; } const M = [...T.mates], A = T.foiler.alle; T.mates.length = 0; T.foiler.alle = []; if (art === 'Kiter') { f.j = 30; T.mates.push(f); } else T.foiler.alle = [f]; T.vf.kennt = {}; /* nur die beiden, und er springt nicht */
    T.P.x = f.g.position.x + (f.vx - T.P.vx) * 4.4; T.P.z = f.g.position.z + (f.vz - T.P.vz) * 4.4; const r = { rolle: '', t: 0, text: '', pfeil: 0, seit: 0, nah: 99, stoss: 0, sagt: '', knapp: '' }; let w = 0, ax = null;
    for (let i = 0; i < 480 && !(T.dead > 0); i++) { const R = f.rolle; if (R && !r.rolle) { r.rolle = (R.ich ? 'ich ' : 'er ') + R.regel; r.t = +R.t.toFixed(1); } if (R) { w += D; if (!R.ich) { const a = T.pfeil.position.clone().project(T.cam), ueber = Math.hypot(T.pfeil.position.x - f.g.position.x, T.pfeil.position.z - f.g.position.z) < 0.1, b = f.g.position.clone().applyMatrix4(T.cam.matrixWorldInverse), seite = Math.sign(b.x); r.pfeil += T.vf.f === f && T.pfeil.visible && Math.abs(a.x) < 1 && Math.abs(a.y) < 1 && a.z < 1 && (ueber || Math.sign(a.x) === seite) ? 1 : 0; r.rand = (r.rand || 0) + !ueber / 60; if (R.t > 0.7) r.seit = Math.max(r.seit, +Math.hypot(f.wx, f.wz).toFixed(2)); } } if (r.rolle && w < 0.6 && /Ausweichen|Vorfahrt/.test(text())) r.text = text();
      if (R && !R.ich && weicht && w > 0.8) { if (ax === null) { const dx = f.g.position.x - T.P.x + (f.vx - T.P.vx) * R.t, dz = f.g.position.z - T.P.z + (f.vz - T.P.vz) * R.t; ax = Math.sin(T.P.yaw) * dz - Math.cos(T.P.yaw) * dx > 0 ? -0.8 : 0.8; } schritt(0, ax); } else schritt(ax === null ? kurs : T.P.yaw); r.nah = Math.min(r.nah, +Math.hypot(f.g.position.x - T.P.x, f.g.position.z - T.P.z).toFixed(1)); if (/knapp/.test(text())) r.knapp = text(); }
    if (T.dead > 0) { r.stoss = T.msg() === 'Zusammenstoß' ? 1 : 0; r.sagt = r.stoss ? text() : T.msg(); } r.pfeil = +(r.pfeil / 60).toFixed(1); if (r.rand) r.rand = +r.rand.toFixed(1); o.push(r); T.mates.length = 0; T.mates.push(...M); T.foiler.alle = A; }
  T.inp.ax = 0; T.inp.pb = false; T.R.render = draw; return o; }"""
# 45-Grad-Regel: Der Spieler fährt neben einem anderen Kiter her, 15 m in Luv und 15 m in Lee. Gemessen wird, wie hoch die beiden Kites stehen (Grad über dem Wasser)
KITE45 = """() => { const draw = T.R.render; T.R.render = () => {}; const D = 1 / 60, o = {}, wr = a => Math.atan2(Math.sin(a), Math.cos(a)), cl = x => Math.max(-1, Math.min(1, x)), grad = y => Math.asin(Math.max(-1, Math.min(1, y))) * 57.3;
  for (const [name, lee] of [['allein', 0], ['luv', 15], ['lee', -15]]) { Object.assign(T.cfg, { sport: 'kite', spot: 'reschensee', wind: 18, dir: null, light: 'tag', board: 'twintip', kite: 'freeride', size: 'passt', start: 'wasser' }); T.play(); for (let i = 0; i < 5; i++) T.advance(D); const m = T.mates[0], ich = [], er = []; const wd = Math.atan2(T.W.x, T.W.z), kurs = wd + Math.PI / 2;
    for (let i = 0; i < 900; i++) { T.inp.ax = cl(-wr(kurs - T.P.yaw) * 3); if (lee) { m.s = 0; m.d = m.sg = 1; m.j = 9; m.ox = m.oz = m.wx = m.wz = 0; m.x = T.P.x + Math.sin(wd) * lee + Math.sin(kurs) * 4; m.z = T.P.z + Math.cos(wd) * lee + Math.cos(kurs) * 4; } T.advance(D); T.draw(D); if (i > 600) { ich.push(grad(T.P.K.k.y)); er.push(grad(m.kk.y)); } }
    const mi = a => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(0); o[name] = [mi(ich), mi(er)]; }
  T.inp.ax = 0; T.R.render = draw; return o; }"""
STRAND = """([dirs, spot = "lauterbourg"]) => { const draw = T.R.render; T.R.render = () => {}; const o = [], D = T.SPOTS[spot];
  for (const dir of dirs) { Object.assign(T.cfg, { sport: 'kite', spot, wind: 18, dir, light: 'tag', start: 'strand' }); T.play(); const L = T.P.ss?.L; if (!L) { o.push({ dir, ok: 0 }); continue; }
    const r = { dir, ok: 1, land: D.h(...L.a), helfer: D.h(...L.k), tief: -D.h(...L.b), lang: Math.hypot(L.k[0] - L.a[0], L.k[1] - L.a[1]), nah: 99, sprung: 0, minKite: 99, steht: 0 }, x = T.P.x, z = T.P.z; let i = 0, ks = 0;
    for (; i < 120; i++) T.advance(1 / 60); r.steht = Math.hypot(T.P.x - x, T.P.z - z) + (T.P.ss.ph === 'warten' ? 0 : 9);
    for (i = 0; i < 2400 && T.P.ss; i++) { const k0 = T.P.K.k.clone(), px = T.P.x, pz = T.P.z; T.inp.btn = i % 20 < 10 || T.P.ss.ph === 'gehen'; T.advance(1 / 60); if (i % 6 === 0) T.draw(0.1); r.sprung = Math.max(r.sprung, T.P.K.k.distanceTo(k0) * 22, Math.hypot(T.P.x - px, T.P.z - pz)); if (T.P.ss) r.minKite = Math.min(r.minKite, T.P.K.k.y); for (const m of T.life.men) if (m.x !== undefined && T.P.ss) r.nah = Math.min(r.nah, Math.hypot(m.x - T.P.x, m.z - T.P.z)); }
    r.t = i / 60; T.inp.btn = false; let v = 0, fall = 0, dry = 0; for (i = 0; i < 600; i++) { T.advance(1 / 60); v = Math.max(v, T.P.u * 3.6); fall = fall || T.dead; dry = Math.max(dry, T.P.dry || 0); } Object.assign(r, { v, fall, dry, weg: Math.hypot(T.P.x - L.b[0], T.P.z - L.b[1]), aus: !T.st.land }); o.push(r); }
  T.R.render = draw; return o; }"""
# Überspringen, Überflug davor, Knöpfe in beiden Bar-Modi, andere Reviere und Sportarten ohne Strandstart
STRAND2 = """() => { const draw = T.R.render; T.R.render = () => {}; const an = i => { const e = document.getElementById(i); return !e.hidden && getComputedStyle(e).display !== 'none'; }, o = { knopf: [] }, set = c => Object.assign(T.cfg, { sport: 'kite', spot: 'lauterbourg', wind: 18, dir: null, light: 'tag', start: 'strand' }, c);
  { set({}); T.play(); T.advance(1 / 60); T.hud(0.3); const vor = [an('act'), an('weg'), an('stick'), an('pump'), an('lp')].map(Number).join(''); document.getElementById('weg').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); T.advance(1 / 60); T.hud(0.3); o.knopf.push([vor, [an('act'), an('weg'), an('stick')].map(Number).join(''), !T.P.ss, !T.helfer.R.g.visible, -T.waves.ground(T.P.x, T.P.z) > 1]); }
  set({}); T.play(true); o.flug = [!!T.fly, T.P.ss?.ph]; for (let i = 0; i < 600; i++) { T.advance(1 / 60); if (i % 6 === 0) T.draw(0.1); } o.flug.push(!!T.fly, T.P.ss?.ph);
  T.menu(); for (let i = 0; i < 30; i++) { T.advance(1 / 60); T.draw(1 / 60); } o.menu = !T.P.ss && !T.helfer.R.g.visible && !T.st.land;
  o.ohne = [{ start: 'wasser' }, { sport: 'wing' }, { spot: 'gold' }].map(c => { set(c); T.play(); return !T.P.ss && !T.helfer.R.g.visible; }); T.cfg.start = 'wasser'; T.R.render = draw; return o; }"""


# Sprung-Skala: Wo der Zeiger beim Loslassen steht, entscheidet über den Sprung. Dazu alles, was das Laden stören kann
SKALA = """([sport, spot, wind, ex]) => { const draw = T.R.render; T.R.render = () => {}; T.cfg.sport = sport; const D = 1 / 60, G = T.gruen, foil = sport === 'wing', o = {}, W = [0, 70, 140, 210];
  const run = n => { for (let i = 0; i < n; i++) { if (foil) T.inp.pb = !T.P.air && T.P.foil < 0.5; T.advance(D); } }, wr = a => Math.atan2(Math.sin(a), Math.cos(a));
  const start = w => { T.keys.Space = 0; T.inp.btn = false; Object.assign(T.cfg, { sport, spot, wind, light: 'tag', dir: null, size: 'passt', kite: 'freeride', board: 'twintip', start: 'wasser' }, ex); T.play(); run(600 + w); };
  const satz = n => W.map(w => { start(w); T.keys.Space = 1; let welle = false; for (let i = 0; i < n; i++) { run(1); welle ||= T.P.air > 0; } /* hebt ihn beim Laden eine Welle ab, bricht die Skala ab, auch wenn er schon wieder gelandet ist */ const K = T.P.K, r = { phi: K ? +(K.phi * K.ks).toFixed(2) : 0, kante: T.P.edge, load: T.P.load, luft0: welle, hz: T.P.hz }; T.keys.Space = 0; for (let i = 0; i < 40 && !T.P.air && !(T.dead > 0); i++) run(1); let h = 0; r.sturz = T.dead > 0 ? T.msg() : ''; for (let i = 0; i < 1500 && T.P.air; i++) { run(1); h = Math.max(h, T.P.maxh); } r.h = h; r.land = T.dead > 0 && !r.sturz; return r; });
  const B = G * 2, m = a => +(a.reduce((x, y) => x + y.h, 0) / a.length).toFixed(2); const frueh = satz(Math.round(B * 0.12)), gelb = satz(Math.round(B * 0.34)), gruen = satz(G), spaet = satz(Math.round(B * 0.88)), zurueck = satz(Math.round(B * 1.5));
  Object.assign(o, { frueh: m(frueh), gelb: m(gelb), gruen: m(gruen), zurueck: m(zurueck), sturz: spaet.filter(r => r.sturz.startsWith('Zu spät')).length, ab: spaet.filter(r => r.luft0).length, falsch: [...frueh, ...gelb, ...gruen, ...zurueck].filter(r => r.sturz || r.land).length, load: Math.min(...gruen.filter(r => !r.luft0).map(r => r.load)), phi: gruen.map(r => r.phi), phiZurueck: zurueck.map(r => r.phi), kante: [frueh, gruen].map(a => +Math.max(...a.map(r => r.kante)).toFixed(2)) });
  let an = 0; for (const w of W) { start(w); T.keys.Space = 1; an = 0; for (let i = 0; i < B * 3 + 60; i++) { run(1); if (T.P.hz) an = i / B; if (T.P.air || T.dead > 0) break; } if (!T.P.air || an > 2.9) break; } /* hebt ihn eine Welle von selbst vom Wasser, zählt der Versuch nicht */ o.ende = +an.toFixed(1); o.ohneStrafe = !T.P.hz && !(T.dead > 0); T.keys.Space = 0; run(20); o.keinSprung = !T.P.air && !(T.dead > 0); // nie losgelassen
  start(0); T.launch(4); if (sport === 'kite') T.P.hop = true; run(5); T.keys.Space = 1; for (let i = 0; i < 600 && T.P.air; i++) run(1); run(8); o.nachLandung = T.P.hz > 0 || T.dead > 0; T.keys.Space = 0; // vor der Landung gedrückt
  T.R.render = draw; return o; }"""
# Leinen und Bar beim Kiten: Nach einem Absprung bei Grün oder Gelb sind die Leinen bis nach der Landung straff und nicht verdrillt. Haken, Bar und Kite liegen auf einer Linie, und der Fahrer liegt beim Laden auf der Kante
STRAFF = """([spot, wind, ex, teil]) => { const draw = T.R.render; T.R.render = () => {}; T.cfg.sport = 'kite'; const D = 1 / 60, V = T.cam.position.constructor, L = T.scene.children.find(o => o.isLineSegments && o.geometry.attributes.position.count === 28 * 12), o = { zug: 9999, lose: 0, knick: 0, bar: 0, hand: 0, lehnt: 0, kippt: 180, nachher: 0, n: 0 }, s = () => { T.advance(D); T.draw(D); }, at = (a, i) => new V(a.getX(i), a.getY(i), a.getZ(i));
  const knick = () => { const a = L.geometry.attributes.position, n = L.geometry.drawRange.count / 56; let m = 0; for (let k = n - 4; k < n; k++) { const A = at(a, k * 56), B = at(a, k * 56 + 55), d = B.clone().sub(A), l = d.length(); d.normalize(); for (let j = 1; j < 55; j += 3) { const p = at(a, k * 56 + j).sub(A); m = Math.max(m, p.addScaledVector(d, -p.dot(d)).length() / l); } } return m; }; /* größter Abstand einer Leine von der Geraden zwischen ihren Enden, als Anteil der Länge */
  for (const w of [600, 670, 740, 810, 880, 950]) { if (o.n > 2) break; /* bei 33 kn wirft die See gut jeden siebten Absprung um, dann zählt der nächste */ Object.assign(T.cfg, { spot, wind, light: 'tag', dir: null, size: 'passt', kite: 'freeride', board: 'twintip', start: 'wasser' }, ex); T.play(); for (let i = 0; i < w; i++) T.advance(D); for (let i = 0; i < 40; i++) s(); T.keys.Space = 1; for (let i = Math.round(T.gruen * teil); i > 0; i--) s(); { const q = T.rider.body.j, m = T.rider.g.matrixWorld, d = q.che.clone().applyMatrix4(m).sub(q.pel.clone().applyMatrix4(m)); const g = Math.atan2(-(d.x * T.W.x + d.z * T.W.z) / Math.hypot(T.W.x, T.W.z), d.y) * 57.3; o.kippt = Math.min(o.kippt, g); o.lehnt += g; o.m = (o.m || 0) + 1; } /* Neigung des Oberkörpers nach Luv in Grad: im Mittel und am wenigsten, im Seegang schwankt sie */ T.keys.Space = 0; s(); if (!T.P.air || T.dead > 0) continue; o.n++;
    for (let i = 0; i < 900 && T.P.air; i++) { s(); if (!T.P.air) break; o.zug = Math.min(o.zug, T.P.K.T); o.lose = Math.max(o.lose, T.P.K.s || 0, T.st.slack); o.knick = Math.max(o.knick, knick()); const H = T.rider.body.hookAt.clone().applyMatrix4(T.rider.g.matrixWorld), b = T.craft.bar.getWorldPosition(new V()).sub(H); o.bar = Math.max(o.bar, b.addScaledVector(T.st.kd, -b.dot(T.st.kd)).length()); if (i > 10) o.hand = Math.max(o.hand, T.rider.body.j.hL.distanceTo(T.craft.bar.position), T.rider.body.j.hR.distanceTo(T.craft.bar.position)); }
    for (let i = 0; i < 90; i++) { s(); o.nachher = Math.max(o.nachher, T.st.slack); } }
  o.lehnt /= o.m; T.R.render = draw; for (const k in o) o[k] = +o[k].toFixed(3); return o; }"""
# Der Balken: Zeiger über der richtigen Farbe, nichts überdeckt, am Handy und am PC. Danach bleibt er kurz stehen und verschwindet
BALKEN = """sport => { const e = document.getElementById('ruhe') || document.head.appendChild(Object.assign(document.createElement('style'), { id: 'ruhe', textContent: '*{transition:none!important}' })), $ = i => document.getElementById(i), sieht = i => { const c = getComputedStyle($(i)); return !$(i).hidden && c.visibility !== 'hidden' && +c.opacity > 0 && c.display !== 'none'; }, r = i => $(i).getBoundingClientRect(), bad = [], D = 1 / 60, draw = T.R.render; T.R.render = () => {};
  Object.assign(T.cfg, { sport, spot: 'reschensee', wind: 18, light: 'tag', dir: null, start: 'wasser' }); T.play(); const knopf = v => $('act').dispatchEvent(new PointerEvent(v, { pointerId: 9, bubbles: true, cancelable: true })), run = n => { for (let i = 0; i < n; i++) { if (sport === 'wing') T.inp.pb = T.P.foil < 0.5; T.advance(D); T.hud(D); } }; mal = n => { for (let i = 0; i < n; i++) { run(1); T.draw(D); } }; run(400); mal(100); /* die Kamera muss angekommen sein, bevor zählt, wer wo im Bild steht */ T.hud(0.1); if (sieht('skala')) bad.push('Balken ohne Druck');
  knopf('pointerdown'); mal(T.gruen); T.hud(0.1); T.draw(D); if (!sieht('skala')) bad.push('kein Balken'); const s = r('skala'), z = r('zeiger').left, x = (z - s.left) / s.width; if (Math.abs(x - 0.5) > 0.06) bad.push('Zeiger bei ' + x.toFixed(2)); if (s.left < 0 || s.right > innerWidth || s.width < 200) bad.push('Balken passt nicht');
  for (const i of ['act', 'pump', 'wk', 'lp', 'stick', 'v', 'rose', 'ics', 'tm', 'tasten', 'map']) { if (!sieht(i)) continue; const q = r(i); if (q.width && q.right > s.left && q.left < s.right && q.bottom > s.top - 12 && q.top < s.bottom + 8) bad.push('verdeckt ' + i); }
  if (!sieht('act')) bad.push('Knopf weg'); const p = T.rider.p, v = p.che.clone().applyMatrix4(T.rider.g.matrixWorld).project(T.cam), fy = (1 - v.y) / 2 * innerHeight, fx = (v.x + 1) / 2 * innerWidth; if (fy > s.top - 20 && fy < s.bottom + 10 && fx > s.left && fx < s.right) bad.push('verdeckt den Fahrer');
  knopf('pointerup'); run(6); if (!sieht('skala')) bad.push('Balken gleich weg'); if (!T.P.air) bad.push('kein Sprung'); T.hud(1); if (sieht('skala')) bad.push('Balken bleibt'); e.remove(); T.R.render = draw; return bad; }"""
TREFFER = """([sport, spot, wind]) => { const draw = T.R.render, D = 1 / 60, o = {}, g = document.getElementById('guete'); T.R.render = () => {}; Object.assign(T.cfg, { sport, spot, wind, light: 'tag', dir: null, start: 'wasser' });
  const run = n => { for (let i = 0; i < n; i++) { if (sport === 'wing') T.inp.pb = !T.P.air && T.P.foil < 0.5; T.advance(D); } }, satz = (lv, n, sagt) => { let sum = 0; for (const w of [0, 70, 140, 210]) { T.keys.Space = 0; T.cfg.sport = sport; (T.best[sport] ||= {}).xp = T.schwelle(lv); T.play(); run(700 + w); for (let i = 0; i < 300 && T.P.air; i++) run(1); T.keys.Space = 1; run(n); T.hud(0.01); o.vorher = g.textContent; T.keys.Space = 0; for (let i = 0; i < 40 && !T.P.air; i++) run(1); T.hud(0.01); o[sagt] = g.textContent; let h = 0; for (let i = 0; i < 900 && T.P.air; i++) { run(1); h = Math.max(h, T.P.maxh); } sum += h; } return +(sum / 4).toFixed(1); };
  o.knapp = satz(1, T.gruen - 7, 'sagtKnapp'); o.eins = satz(1, T.gruen, 'sagt'); o.zwoelf = satz(12, T.gruen, 'sagt'); T.best[sport].xp = 0; T.R.render = draw; return o; }"""
# Landen: Ein Trick beginnt, wenn noch so viele Sekunden bis zum Wasser bleiben (99: gleich nach dem Absprung). Je später, desto schlechter die Landung
LANDEN = """([sport, spot, wind, id, faelle, opt]) => { const draw = T.R.render; T.R.render = () => {}; const D = 1 / 60, out = []; T.alle = true;
  for (const [zeit, heli] of faelle) for (const warte of [540, 660]) { for (const k in T.keys) T.keys[k] = 0; T.inp.btn = T.inp.pb = false; Object.assign(T.cfg, { sport, spot, wind, light: 'tag', dir: null, board: 'twintip', kite: 'freeride', size: 'passt', start: 'wasser', ...opt }); T.play(); const run = n => { for (let i = 0; i < n; i++) { if (sport === 'wing' && !T.P.air) T.inp.pb = T.P.foil < 0.5; T.advance(D); } T.inp.pb = false; };
    run(warte); T.keys.Space = 1; run(T.gruen); T.keys.Space = 0; for (let i = 0; i < 120 && (!T.P.air || T.P.hop); i++) run(1);
    const r = { zeit, h: 0, vy: 0, heli: false, start: false }, p0 = T.score; for (let i = 0; i < 1500 && T.P.air; i++) { const P = T.P; r.h = Math.max(r.h, P.maxh); r.vy = -P.vy; if (id && !r.start && P.air > 0.15 && (zeit > 9 || P.vy < 0 && T.leftAir() < zeit)) { T.choose(id); r.start = true; } if (heli && !r.heli && T.heliGeht) { T.keys.Space = 1; run(1); T.keys.Space = 0; r.heli = P.heli && P.K.art === 'heli'; } else run(1); }
    r.sturz = T.dead > 0; r.sagt = T.msg(); r.pkt = T.score - p0; r.laedt = false; r.down = 0; for (let i = 0; i < 300; i++) { run(1); if (T.P.hz > 0) r.laedt = true; if (T.P.K?.down > 0) r.down++; } r.spaeter = !r.sturz && T.dead > 0; r.nan = !Number.isFinite(T.P.x + T.P.y + T.P.u); r.art = r.sturz ? 'sturz' : (r.sagt.match(/(perfekt|wacklig) gelandet/) || [])[1] || 'sauber'; r.h = +r.h.toFixed(1); r.vy = +r.vy.toFixed(1); out.push(r); }
  T.R.render = draw; T.cfg.board = 'twintip'; return out; }"""
# Der Knopf am Handy: Kurz vor der Landung heißt er Heliloop, passt und zieht ihn, ebenso ein Tipp rechts ins Bild
HELIKNOPF = """wie => { const $ = i => document.getElementById(i), draw = T.R.render, bad = [], D = 1 / 60; T.R.render = () => {}; for (const k in T.keys) T.keys[k] = 0; T.inp.btn = false; const e = document.createElement('style'); e.textContent = '*{transition:none!important}'; document.head.append(e); Object.assign(T.cfg, { sport: 'kite', spot: 'brouwersdam', wind: 18, light: 'tag', dir: null, board: 'twintip', kite: 'freeride', start: 'wasser' }); T.play();
  const run = n => { for (let i = 0; i < n; i++) { T.advance(D); T.hud(D); } }; run(600); T.keys.Space = 1; run(T.gruen); T.keys.Space = 0; for (let i = 0; i < 1200 && !T.heliGeht; i++) run(1); if (!T.heliGeht) bad.push('kein Heliloop'); else { run(4); for (const id of ['lp', 'act']) { const b = $(id), q = b.getBoundingClientRect(); if (getComputedStyle(b).visibility === 'hidden' || b.hidden) { if (id === wie) bad.push(id + ' fehlt'); continue; } if (b.firstChild.data !== 'Heliloop') bad.push(id + ' heißt ' + b.firstChild.data); if (b.scrollWidth > b.clientWidth + 1) bad.push(id + ' zu eng'); if (id === wie && !b.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2))) bad.push(id + ' verdeckt'); }
    const ziel = wie === 'bild' ? $('c') : $(wie), at = v => ziel.dispatchEvent(new PointerEvent(v, { pointerId: 7, pointerType: 'touch', clientX: innerWidth * 0.8, clientY: innerHeight * 0.35, bubbles: true, cancelable: true })); at('pointerdown'); run(1); at('pointerup'); run(1); if (!T.P.heli) bad.push('Tipp zählt nicht'); for (let i = 0; i < 600 && T.P.air; i++) run(1); if (T.dead > 0 || !T.msg().includes('Heliloop')) bad.push('Landung: ' + T.msg()); run(120); if (T.P.hz > 0 || T.P.air) bad.push('springt gleich wieder'); }
  e.remove(); T.alle = true; T.R.render = draw; return bad; }"""
def landen(page, errors):
    ruf = ["sturz", "wacklig", "sauber", "perfekt"]
    for a, faelle, muss in ((["kite", "brouwersdam", 18, "b"], [99, 0.9, 0.45, 0.3], {99: "perfekt", 0.3: "sturz"}), (["kite", "brouwersdam", 18, "o"], [99, 0.7], {99: "perfekt", 0.7: "sturz"}), (["kite", "brouwersdam", 25, "l"], [99], {99: "perfekt"}), (["wing", "reschensee", 18, "b"], [99, 1.2, 0.6, 0.35], {99: "perfekt", 0.35: "sturz"}), (["wind", "reschensee", 25, "t"], [99, 0.45, 0.3], {0.3: "sturz"}), (["wind", "reschensee", 25, "h"], [99, 0.4], {99: "perfekt", 0.4: "wacklig"})):
        rs = page.evaluate(LANDEN, [*a, [[z, 0] for z in faelle], {}]); n = f"Landen {a[0]} {a[2]} {a[3]}"; print(n, [(r["zeit"], r["art"], r["pkt"]) for r in rs])
        for r in rs:
            if r["h"] > 1.5 and r["zeit"] in muss and r["art"] != muss[r["zeit"]] or r["zeit"] > 9 and ruf.index(r["art"]) < 2 or r["spaeter"] or r["nan"] or r["laedt"]: errors.append(f"{n}: {r}")
        for i in range(2):
            q = [ruf.index(r["art"]) for r in rs[i::2] if r["h"] > 1.5]
            if q != sorted(q, reverse=True): errors.append(f"{n}: später angefangen darf nicht besser landen {rs[i::2]}")
    for a in (["kite", "reschensee", 12, None], ["kite", "brouwersdam", 25, None], ["kite", "reschensee", 33, None], ["wing", "reschensee", 18, None], ["wind", "reschensee", 25, None]):
        rs = page.evaluate(LANDEN, [*a, [[0, 0], [0, 1]], {}]); n = f"Landen {a[0]} {a[2]} ohne Trick"; print(n, [(r["art"], r["heli"], r["h"], r["vy"], r["pkt"]) for r in rs])
        for r in rs:
            if r["art"] != "sauber" or r["spaeter"] or r["nan"] or r["laedt"] or r["down"]: errors.append(f"{n}: {r}")
        if a[0] == "kite" and not (all(r["heli"] and "Heliloop" in r["sagt"] and r["vy"] < 3 for r in rs[2:]) and not any(r["heli"] for r in rs[:2])): errors.append(f"{n}: Heliloop fehlt oder landet hart {rs}")
        if a[0] != "kite" and any(r["heli"] for r in rs): errors.append(f"{n}: Heliloop ohne Kite {rs}")
    for r in page.evaluate(LANDEN, ["kite", "reschensee", 25, None, [[0, 1]], {"board": "freestyle"}]):
        if r["heli"] or r["art"] != "sauber": errors.append(f"Landen Freestyle: {r}")
    for w, h in ((390, 780), (320, 568), (844, 390), (667, 375)):
        page.set_viewport_size({"width": w, "height": h})
        for wie in ("lp", "bild"):
            r = page.evaluate(HELIKNOPF, wie)
            if r: errors.append(f"Heliknopf {w}x{h} {wie}: {', '.join(r)}")
    page.set_viewport_size({"width": 390, "height": 780}); print("Landen geprüft")


def skala(page, errors):
    for a in (["wind", "reschensee", 25], ["wing", "reschensee", 18]):
        r = page.evaluate(TREFFER, a); print("Treffer:", a, r)
        if not r["knapp"] < r["eins"] < r["zwoelf"] / 1.25 or not r["sagt"].startswith("Perfekt") or r["sagtKnapp"].startswith("Perfekt") or not r["vorher"].startswith("Level 12") or r["eins"] < 2: errors.append(f"Treffer {a}: {r}")
    for a, nur in ((["kite", "brouwersdam", 18, {}], 1), (["kite", "reschensee", 12, {}], 1), (["kite", "reschensee", 33, {"kite": "c"}], 1), (["kite", "reschensee", 12, {"board": "foil"}], 1), (["wind", "reschensee", 25, {}], 0), (["wing", "reschensee", 18, {}], 0)):
        r = page.evaluate(SKALA, a); n = " ".join(map(str, a[:3])) + (" " + "".join(a[3].values()) if a[3] else "")
        print(f"Skala {n}: zu früh {r['frueh']} m, gelb {r['gelb']} m, grün {r['gruen']} m, auf dem Rückweg {r['zurueck']} m, zu spät {r['sturz']} von {4 - r['ab']} Stürzen" + (f", Kite bei Grün {r['phi']} und zurück {r['phiZurueck']} rad neben 12 Uhr, Kante {r['kante'][0]} und {r['kante'][1]}" if nur else ""))
        if not r["frueh"] < r["gelb"] < r["gruen"] or r["frueh"] > r["gruen"] * 0.6: errors.append(f"Skala {n}: die Zonen unterscheiden sich nicht {r}")
        if r["sturz"] + r["ab"] < 4 or r["falsch"]: errors.append(f"Skala {n}: Sturz an der falschen Stelle {r}")
        if nur and (max(map(abs, r["phi"])) > 0.15 or max(map(abs, r["phiZurueck"])) > 0.25 or r["kante"][1] < 0.9 or r["kante"][0] > 0.75): errors.append(f"Skala {n}: bei Grün steht der Kite nicht oben oder die Kante fehlt {r}")
        if not 2.8 <= r["ende"] <= 3 or not r["ohneStrafe"] or not r["keinSprung"]: errors.append(f"Skala {n}: Nicht loslassen muss ohne Strafe enden {r}")
        if not r["nachLandung"]: errors.append(f"Skala {n}: vor der Landung gedrückt zählt nicht")
    for w, h in ((390, 780), (320, 568), (844, 390), (667, 375), (1280, 720)):
        page.set_viewport_size({"width": w, "height": h})
        for sport in ("kite", "wing", "wind"):
            r = page.evaluate(BALKEN, sport)
            if r: errors.append(f"Balken {w}x{h} {sport}: {', '.join(r)}")
    page.set_viewport_size({"width": 390, "height": 780}); print("Balken geprüft")


# Wellenritt: ohne Knopf. Der Autopilot fährt hinaus, halst mit dem Stick und fährt Richtung Strand, wie ein Spieler. Geprüft werden Einstieg, Kurven, Absprung, Ausstieg über den Kamm und dass die Liste der Wenden zubleibt
WELLE = """([sport, spot, wind, kite, art]) => { const draw = T.R.render; T.R.render = () => {}; const P = () => T.P, $ = i => document.getElementById(i), D = 1 / 60, o = {}; for (const k in T.keys) T.keys[k] = 0; T.inp.ax = 0; T.inp.btn = false;
  Object.assign(T.cfg, { sport, spot, wind, kite, board: 'twintip', dir: null, light: 'tag', start: 'wasser' }); T.play(); for (let i = 0; i < 540; i++) T.advance(D); o.knopf = !!$('wv'); o.liste = false; o.halsen = 0;
  /* hinaus bis weit genug vor der Brandung, dann zum Strand, bis es flach wird, und wieder hinaus */ let rein = false, i = 0, frueh = 0; const lenk = y => { const d = Math.atan2(Math.sin(y - P().yaw), Math.cos(y - P().yaw)); return Math.max(-1, Math.min(1, -d * 2.2)); }, tiefe = () => -T.waves.ground(P().x + P().vx * 2, P().z + P().vz * 2);
  for (; i < 60 * (spot === 'gold' ? 40 : 120) && !P().wv && !(T.dead > 0); i++) { if (!rein && i > 540 && P().z < (T.waves.s.bz || 0) - 40) { rein = true; o.halsen++; } else if (rein && tiefe() < 0.95) rein = false; if (!rein && P().wv) frueh++; T.inp.ax = lenk(rein ? 0.3 : 3.0); T.advance(D); T.turnMenu(0.01); if ($('wm').classList.contains('show')) o.liste = true; }
  T.inp.ax = 0; o.warte = Math.round(i * D); const w = P().wv; o.auf = !!w; if (!w) { o.sturz = T.dead > 0 && T.msg(); T.R.render = draw; return o; }
  o.dy = 0; o.zug = [1e9, 0]; o.abstand = 0; let h = [9, -9], vor = 0, n = 0, da = 0, mit = null; const S = {};
  for (i = 0; P().wv && i < 3600; i++) { const y = P().y; if (art === 'kurven') T.inp.ax = Math.sin(i * D * 2.4) > 0 ? 0.9 : -0.9; if (art === 'raus' && i >= 300) T.inp.ax = lenk(3.0); if (art === 'sprung' && i >= 300) T.inp.btn = i < 300 + T.gruen; T.advance(D); if (P().air) break; if (!P().wv) break; o.dy = Math.max(o.dy, Math.abs(P().y - y));
    if (w.da) mit ??= [P().z, T.waves.ts]; T.waves.swell(P().x, P().z, S); if (w.da && ++da > 180) o.abstand = Math.max(o.abstand, Math.abs(S.d)); if (P().K && sport === 'kite' && i > 90) { const k = P().K; o.zug[0] = Math.min(o.zug[0], k.T); o.zug[1] = Math.max(o.zug[1], k.T); h[0] = Math.min(h[0], k.k.y); h[1] = Math.max(h[1], k.k.y); n++; vor += k.k.x * Math.sin(P().yaw) + k.k.z * Math.cos(P().yaw) > 0; } }
  T.inp.ax = 0; T.inp.btn = false; Object.assign(o, { sek: +(i * D).toFixed(1), gut: +w.gut.toFixed(1), turns: w.turns, da: !!mit, luft: !!P().air, hoch: h.map(v => +v.toFixed(2)), voraus: n ? +(vor / n).toFixed(2) : 1, tempo: mit ? +((P().z - mit[0]) / (T.waves.ts - mit[1])).toFixed(1) : 0, c: T.waves.s.c, dy: +o.dy.toFixed(3), abstand: +o.abstand.toFixed(1), zug: o.zug.map(Math.round) });
  for (i = 0; i < 600 && P().air; i++) { if (art === 'sprung') o.gipfel = Math.max(o.gipfel || 0, P().y); T.advance(D); } o.gelandet = !P().air; if (art !== 'sprung') { o.sturz = false; for (i = 0; i < 480; i++) { T.advance(D); if (T.dead > 0 && !o.sturz) o.sturz = T.msg(); } } o.nan = !Number.isFinite(P().x + P().y + P().yaw + P().u); T.R.render = draw; return o; }"""
# Waveboard: Kurven bis zur Lippe (Snap), auf der Welle abspringen und wieder darauf landen (Aerial), trödeln und oben über das Weißwasser (Floater). Mit dem Twintip gibt es das nicht
WELLENTRICKS = """([spot, wind, board, art]) => { const draw = T.R.render; T.R.render = () => {}; const P = () => T.P, D = 1 / 60, o = { seen: {}, auf: 0, ae: 0, wieder: 0, sturz: 0, h: 0, nan: false }, cl = v => Math.max(-1, Math.min(1, v)), wr = a => Math.atan2(Math.sin(a), Math.cos(a)); for (const k in T.keys) T.keys[k] = 0; T.inp.btn = false; T.alle = true;
  Object.assign(T.cfg, { sport: 'kite', spot, wind, kite: 'wave', size: 'passt', board, dir: null, light: 'tag', start: 'wasser' }); T.play(); for (let i = 0; i < 540; i++) T.advance(D); let rein = false, war = null, t = 0, last = '', S = {}, tot = false, flug = false, btn = 0, ab = 0;
  for (let i = 0; i < 60 * 130; i++) { const p = P(), w = p.wv; if (!w && !p.air) { if (!rein && p.z < (T.waves.s.bz || 0) - 40) rein = true; else if (rein && -T.waves.ground(p.x + p.vx * 2, p.z + p.vz * 2) < 0.95) rein = false; T.inp.ax = cl(-wr((rein ? 0.3 : 3) - p.yaw) * 2.2); T.inp.btn = false; btn = 0; }
    if (w) { if (w !== war) { o.auf++; war = w; t = 0; btn = ab = 0; } t += D; T.waves.swell(p.x, p.z, S); if (art === 'snap') { if (S.d < 0.12 * S.wf) ab = t + 1.2; T.inp.ax = cl(-wr(w.dir * (t < ab ? -0.3 : 1.42) - p.yaw) * 2.2); } else if (art === 'floater') { const q = t % 8; T.inp.ax = cl(-wr(w.dir * (q < 3 ? 0.7 : q < 6 ? 1.42 : 0.93) - p.yaw) * 2.2); } else { T.inp.ax = 0; if (t > 4) { btn++; T.inp.btn = btn <= T.gruen; if (btn > T.gruen + 240) btn = 0; } } }
    if (p.air) { T.inp.ax = 0; if (p.ae && !flug) { o.ae++; if (art === 'trick') T.choose('b'); } if (p.ae) o.h = Math.max(o.h, p.maxh); flug = !!p.ae; } else if (flug) { flug = false; if (w) o.wieder++; btn = 0; }
    T.advance(D); if (T.msg() !== last) { last = T.msg(); const k = last.split(' (')[0]; o.seen[k] = (o.seen[k] || 0) + 1; } if (T.dead > 0 && !tot) { o.sturz++; } tot = T.dead > 0; o.nan ||= !Number.isFinite(p.x + p.y + p.z + p.yaw + p.u); }
  o.h = +o.h.toFixed(1); T.inp.ax = 0; T.inp.btn = false; T.cfg.board = 'twintip'; T.R.render = draw; return o; }"""
WELLENFAELLE = {"wellentricks": (("kapstadt", 25, "direct", "snap", "Snap"), ("brouwersdam", 25, "direct", "snap", "Snap"), ("kapstadt", 25, "direct", "floater", "Floater"), ("brouwersdam", 18, "direct", "floater", "Floater")),
    "wellentricks2": (("kapstadt", 25, "direct", "aerial", "Aerial"), ("brouwersdam", 18, "direct", "aerial", "Aerial"), ("kapstadt", 25, "direct", "trick", "Aerial mit Backroll")),
    "wellentricks3": (("kapstadt", 25, "twintip", "snap", ""), ("kapstadt", 25, "twintip", "floater", ""), ("kapstadt", 25, "twintip", "aerial", ""))}
# Leinen auf der Welle: Durchhang in cm, wie draw ihn zeichnet (Lose und Bauch). lenkt: größter Wert, solange der Stick ausgelenkt ist, danach: in der ersten Sekunde nach dem Loslassen, gerade: nach langer Geradeausfahrt. stick: so weit ist er ausgelenkt
WELLENLEINEN = """([spot, wind, kite, stick]) => { const draw = T.R.render; T.R.render = () => {}; const P = () => T.P, D = 1 / 60, cl = v => Math.max(-1, Math.min(1, v)), wr = a => Math.atan2(Math.sin(a), Math.cos(a)), bauch = () => 100 * (0.05 + T.st.slack * 2.6 + 0.8 * Math.sqrt(0.375 * 22 * (T.st.sl || 0))); for (const k in T.keys) T.keys[k] = 0; T.inp.btn = false; T.inp.ax = 0;
  Object.assign(T.cfg, { sport: 'kite', spot, wind, kite, size: 'passt', board: 'direct', dir: null, light: 'tag', start: 'wasser' }); T.play(); for (let i = 0; i < 540; i++) T.advance(D);
  let rein = false; for (let i = 0; i < 60 * 120 && !P().wv && !(T.dead > 0); i++) { const p = P(); if (!rein && p.z < (T.waves.s.bz || 0) - 40) rein = true; else if (rein && -T.waves.ground(p.x + p.vx * 2, p.z + p.vz * 2) < 0.95) rein = false; T.inp.ax = cl(-wr((rein ? 0.3 : 3) - p.yaw) * 2.2); T.advance(D); }
  const w = P().wv, o = { auf: !!w, lenkt: 0, danach: 0, gerade: 0, weg: 0, zug: 999, turns: 0 }; if (!w) { T.R.render = draw; return o; } let auf = true, los = 0;
  /* 6 s Kurven mit kurzen Pausen, 7 s geradeaus, dann wieder Kurven */ for (let t = 0; P().wv && !P().air && t < 19; t += D) { const p = P(), y = p.yaw * w.dir; if (y > 1.35) { if (auf) los = 0.5; auf = false; } else if (y < 0.3) { if (!auf) los = 0.5; auf = true; } los -= D; const pause = los > 0 && los < 0.5, frei = t > 6 && t < 13; T.inp.ax = frei || pause ? 0 : cl(-(auf ? 1 : -1) * w.dir * stick); T.advance(D); if (!P().wv) break; const b = bauch(); if (t < 1) continue;
    if (t > 11 && frei) o.gerade = Math.max(o.gerade, b); else if (t > 6 && t < 7) o.danach = Math.max(o.danach, b); else if (!frei && (t < 6 || t > 13.3)) { o.lenkt = Math.max(o.lenkt, b); o.zug = Math.min(o.zug, p.K.T); } }
  /* über den Kamm hinaus: weg ist der größte Durchhang in den 3 s danach */ for (let t = 0; t < 12 && P().wv; t += D) { T.inp.ax = cl(-wr(3 - P().yaw) * 2.2); T.advance(D); } for (let t = 0; t < 3; t += D) { T.inp.ax = cl(-wr(3 - P().yaw) * 2.2); T.advance(D); if (!P().air && !P().wv) o.weg = Math.max(o.weg, bauch()); }
  T.inp.ax = 0; T.R.render = draw; T.cfg.board = 'twintip'; for (const k of ['lenkt', 'danach', 'gerade', 'weg', 'zug']) o[k] = Math.round(o[k]); o.turns = w.turns; return o; }"""
def wellenleinen(page, errors):
    for z in [("kapstadt", 18, "wave", 1), ("kapstadt", 25, "wave", 0.4), ("kapstadt", 25, "freeride", 1), ("kapstadt", 25, "matte", 0.4), ("brouwersdam", 25, "c", 1)]:
        r = page.evaluate(WELLENLEINEN, list(z)); n = " ".join(map(str, z)); print(f"Leinen auf der Welle {n}: {r}")
        if not r["auf"] or r["lenkt"] > 12 or r["danach"] > 12 or r["weg"] > 15 or r["zug"] < 140 or r["gerade"] > (15 if z[2] == "wave" else 90): errors.append(f"Leinen auf der Welle {n}: hängen durch: {r}")


# Turns mit dem Waveboard: Der Fahrer lenkt hoch bis an die Lippe, dann hinunter bis ins Tal. wand: tiefster und höchster Punkt auf der Welle (m), kante in Grad, rate in Grad je Sekunde, hinauf: so weit dreht das Board zum Kamm (90 ist parallel), sek: so lange dauern die Ritte, strand: so oft liegt er acht Sekunden danach auf dem Sand, obwohl ihn das Spiel wieder hinausdreht
WELLENTURNS = """([spot, wind]) => { const draw = T.R.render; T.R.render = () => {}; const P = () => T.P, D = 1 / 60, cl = v => Math.max(-1, Math.min(1, v)), wr = a => Math.atan2(Math.sin(a), Math.cos(a)); for (const k in T.keys) T.keys[k] = 0; T.inp.btn = false; T.inp.ax = 0;
  Object.assign(T.cfg, { sport: 'kite', spot, wind, kite: 'wave', size: 'passt', board: 'direct', dir: null, light: 'tag', start: 'wasser' });
  const o = { ritte: 0, strand: 0, sek: 0, turns: 0, snaps: 0, hinauf: 0, wand: [99, -99], kante: 0, rate: 0, nass: 0, nan: false };
  for (let n = 0; n < 4; n++) { T.inp.ax = 0; T.play(); for (let i = 0; i < 540 + n * 150; i++) T.advance(D); let rein = false; for (let i = 0; i < 60 * 120 && !P().wv && !(T.dead > 0); i++) { const p = P(); if (!rein && p.z < (T.waves.s.bz || 0) - 40) rein = true; else if (rein && -T.waves.ground(p.x + p.vx * 2, p.z + p.vz * 2) < 0.95) rein = false; T.inp.ax = cl(-wr((rein ? 0.3 : 3) - p.yaw) * 2.2); T.advance(D); }
    const w = P().wv; if (!w) continue; o.ritte++; let auf = true, seit = 0, t = 0; const h = [];
    for (; P().wv && !P().air && t < 30; t += D) { const p = P(), q = T.waves.swell(p.x, p.z, {}); if (q.d < 1.3 ? auf : q.d > 1.5 * q.wf ? !auf : t - seit > 2.2) { auf = !auf; seit = t; } h.push(auf); T.inp.ax = cl(-(h[Math.max(0, h.length - 9)] ? 1 : -1) * w.dir); T.advance(D); if (!P().wv) break;
      o.nan ||= !Number.isFinite(p.x + p.yaw + p.bank + p.y); if (t > 2.5) { o.hinauf = Math.max(o.hinauf, p.yaw * w.dir * 57.3); o.wand[0] = Math.min(o.wand[0], q.h); o.wand[1] = Math.max(o.wand[1], q.h); o.kante = Math.max(o.kante, Math.abs(p.bank) * 57.3); o.rate = Math.max(o.rate, Math.abs(p.yr) * 57.3); if (q.f > 0.35) o.nass += D; } }
    T.inp.ax = 0; for (let i = 0; i < 480; i++) T.advance(D); if (P().dry > 0.35 || T.dead > 0) o.strand++;
    o.sek += t; o.turns += w.turns; o.snaps += (w.tricks || []).filter(k => k === 'Snap').length; }
  T.inp.ax = 0; T.R.render = draw; T.cfg.board = 'twintip'; for (const k of ['sek', 'kante', 'rate', 'nass', 'hinauf']) o[k] = Math.round(o[k]); o.wand = o.wand.map(v => +v.toFixed(1)); return o; }"""
def wellenturns(page, errors):
    for z, hoch in ((("kapstadt", 25), 2.5), (("kapstadt", 12), 2), (("brouwersdam", 18), 1.4)):
        r = page.evaluate(WELLENTURNS, list(z)); print(f"Turns mit dem Waveboard {z[0]} {z[1]}: {r}")
        if r["nan"] or r["ritte"] < 3 or r["strand"] or r["wand"][1] - r["wand"][0] < hoch or r["kante"] < 53 or r["rate"] < 150 or r["hinauf"] < 105 or r["turns"] < 6 or r["snaps"] < 1 or r["nass"] > 0.25 * r["sek"]: errors.append(f"Turns mit dem Waveboard {z[0]} {z[1]}: zu zaghaft oder im Weißwasser: {r}")


# Kite auf der Welle: Derselbe Ritt mit Kurven und geradeaus. rauf/runter: Mittel, solange der Stick zum Kamm oder zum Strand zeigt. hoch, tief: höchster und tiefster Kite in Grad, folgt: mittleres Tempo des Kites im Bottom Turn (m/s)
WELLENKITE = """([spot, wind, kite, lenken]) => { const draw = T.R.render; T.R.render = () => {}; const P = () => T.P, D = 1 / 60, cl = v => Math.max(-1, Math.min(1, v)), wr = a => Math.atan2(Math.sin(a), Math.cos(a)); for (const k in T.keys) T.keys[k] = 0; T.inp.btn = false; T.inp.ax = 0;
  Object.assign(T.cfg, { sport: 'kite', spot, wind, kite, size: 'passt', board: 'direct', dir: null, light: 'tag', start: 'wasser' }); T.play(); for (let i = 0; i < 540; i++) T.advance(D);
  let rein = false; for (let i = 0; i < 60 * 120 && !P().wv && !(T.dead > 0); i++) { const p = P(); if (!rein && p.z < (T.waves.s.bz || 0) - 40) rein = true; else if (rein && -T.waves.ground(p.x + p.vx * 2, p.z + p.vz * 2) < 0.95) rein = false; T.inp.ax = cl(-wr((rein ? 0.3 : 3) - p.yaw) * 2.2); T.advance(D); }
  const w = P().wv, o = { auf: !!w, hoch: 0, tief: 90, zmin: 999, t: 0, u: 0, sprung: 0, breit: 0, nan: false }, Q = [999, -999], M = { rauf: [0, 0, 0, 0], runter: [0, 0, 0, 0] }; if (!w) { T.R.render = draw; return o; } let auf = true, n = 0, alt = null, seit = 0;
  for (; P().wv && !P().air && o.t < 40; o.t += D) { const p = P(), K = p.K, q = T.waves.swell(p.x, p.z, {}); /* von der Lippe bis ins Tal */ if (q.d < 1.3 ? auf : q.d > 1.5 * q.wf ? !auf : o.t - seit > 2.2) { auf = !auf; seit = o.t; } T.inp.ax = lenken ? cl(-(auf ? 1 : -1) * w.dir) : 0; T.advance(D); if (!P().wv) break; const e = Math.asin(K.k.y) * 57.3; if (o.t > 3) { o.hoch = Math.max(o.hoch, e); o.tief = Math.min(o.tief, e); o.zmin = Math.min(o.zmin, Math.round(K.T)); o.u += p.u; n++; const m = M[auf ? 'rauf' : 'runter']; m[0]++; m[1] += K.sheet; m[2] += K.T; m[3] += K.v.length(); const az = wr(Math.atan2(K.k.x, K.k.z) - Math.atan2(T.W.x, T.W.z)) * 57.3; Q[0] = Math.min(Q[0], az); Q[1] = Math.max(Q[1], az); o.breit = Math.round(Q[1] - Q[0]); if (alt) o.sprung = Math.max(o.sprung, K.k.angleTo(alt) * 57.3); alt = K.k.clone(); } o.nan ||= !Number.isFinite(p.x + p.yaw + p.u + K.T + K.k.y); }
  T.inp.ax = 0; T.R.render = draw; T.cfg.board = 'twintip'; const f = x => +x.toFixed(2), g = m => m[0] ? { bar: f(m[1] / m[0]), zug: Math.round(m[2] / m[0]), kite: f(m[3] / m[0]) } : null; return { ...o, t: f(o.t), hoch: Math.round(o.hoch), tief: Math.round(o.tief), u: f(o.u / Math.max(1, n)), sprung: f(o.sprung), turns: w.turns, rauf: g(M.rauf), runter: g(M.runter) }; }"""
def wellenkite(page, errors):
    R = {}
    for z in [("kapstadt", 12, "wave", True), ("kapstadt", 25, "wave", True), ("kapstadt", 25, "wave", False), ("kapstadt", 25, "freeride", False), ("kapstadt", 25, "matte", True), ("brouwersdam", 18, "wave", True), ("kapstadt", 33, "c", True)]:
        r = R[z] = page.evaluate(WELLENKITE, list(z)); n = " ".join(map(str, z)); print(f"Wellenkite {n}: {r}")
        if not r["auf"] or r["nan"]: errors.append(f"Wellenkite {n}: kein Ritt oder ungültige Werte: {r}"); continue
        if r["tief"] < 20 or r["zmin"] < 5 or r["sprung"] > 3: errors.append(f"Wellenkite {n}: Kite zu tief oder springt: {r}")
        if z[3] and not (r["turns"] >= 3 and r["rauf"]["bar"] > r["runter"]["bar"] + 0.2 and r["rauf"]["zug"] > r["runter"]["zug"] + 80): errors.append(f"Wellenkite {n}: Bar oder Zug folgen den Kurven nicht: {r}")
    weg = lambda *z: R[z]["hoch"] - R[z]["tief"]
    if any("rauf" not in r for r in R.values()): return
    if not weg("kapstadt", 12, "wave", True) > 1.25 * weg("kapstadt", 25, "wave", True) or weg("brouwersdam", 18, "wave", True) < 30 or weg("kapstadt", 25, "wave", True) < 20: errors.append("Wellenkite: bei wenig Wind arbeitet der Kite nicht mehr als bei viel")
    if not R[("kapstadt", 25, "wave", True)]["rauf"]["kite"] > R[("kapstadt", 25, "matte", True)]["rauf"]["kite"]: errors.append("Wellenkite: Matte folgt so schnell wie der Wave-Kite")
    if not R[("kapstadt", 25, "wave", True)]["u"] > 11.5: errors.append("Wellenkite: Der Kite bringt in den Kurven kein Tempo")  # ohne seinen Zug sind es 11,27 m/s


def welle(page, errors):
    T = {"welle": [("kite", "brouwersdam", 25, "wave", ""), ("kite", "kapstadt", 25, "wave", "kurven"), ("kite", "kapstadt", 25, "freeride", "")], "welle2": [("wind", "brouwersdam", 25, "wave", ""), ("wind", "kapstadt", 25, "wave", "kurven"), ("wind", "kapstadt", 25, "wave", "sprung")],
        "welle3": [("wing", "brouwersdam", 25, "wave", ""), ("wing", "kapstadt", 25, "wave", "kurven"), ("wing", "kapstadt", 25, "wave", "sprung")], "welle4": [("kite", "kapstadt", 25, "wave", "sprung"), ("wing", "kapstadt", 25, "wave", "raus"), ("kite", "gold", 18, "wave", ""), ("wind", "lauterbourg", 18, "wave", "")]}
    ruhig = {}
    for z in [z for k, v in T.items() if ARGS.teil in (None, k) for z in v]:
        r = page.evaluate(WELLE, list(z)); n = " ".join(map(str, z)); print(f"Welle {n}: {r}"); sport, spot, _, kite, art = z
        if spot in ("gold", "lauterbourg"):
            if r["knopf"] or r["auf"]: errors.append(f"Welle {n}: Welle ohne Brandung")
            continue
        if r["knopf"] or r["liste"]: errors.append(f"Welle {n}: Knopf da oder Liste der Wenden offen: {r}")
        if not r["auf"]: errors.append(f"Welle {n}: kommt nicht auf die Welle: {r}"); continue
        if r["nan"] or r["dy"] > 0.12 or not r["da"] or r["abstand"] > 9 or (r["sek"] > 15 and abs(r["tempo"] / r["c"] - 1) > 0.12): errors.append(f"Welle {n}: läuft nicht mit der Welle: {r}")
        if art in ("", "kurven") and (r["sek"] < 8 or r["gut"] < 5 or r["sturz"]): errors.append(f"Welle {n}: zu kurz oder Sturz: {r}")
        if art == "kurven" and r["turns"] < 3: errors.append(f"Welle {n}: Kurven zählen nicht: {r}")
        if art == "sprung" and not (r["luft"] and r["gelandet"]): errors.append(f"Welle {n}: springt nicht ab: {r}")
        if art == "raus" and not (5 < r["sek"] < 8 and not r["luft"] and not r["sturz"]): errors.append(f"Welle {n}: steigt nicht aus: {r}")
        if sport == "kite" and art == "":
            ruhig[kite] = r
            if r["hoch"][0] < 0.3: errors.append(f"Welle {n}: Kite fällt fast ins Wasser: {r}")
            if kite == "wave" and (r["voraus"] < 0.9 or r["zug"][1] > 260 or r["hoch"][1] - r["hoch"][0] > 0.15): errors.append(f"Welle {n}: Wave-Kite schwebt nicht ruhig voraus: {r}")
    if len(ruhig) == 2 and not ruhig["freeride"]["zug"][1] > ruhig["wave"]["zug"][1] * 1.8: errors.append(f"Welle: Freeride-Kite schwebt so ruhig wie der Wave-Kite: {ruhig}")


# Steuerung am PC: Tasten bedeuten in jeder Sportart dasselbe, die Leiste zeigt sie, am Handy fehlt sie
TASTEN = """() => { const draw = T.R.render; T.R.render = () => {}; const o = {}, $ = i => document.getElementById(i), ev = (t, code, x) => dispatchEvent(new KeyboardEvent(t, { code, ...x })), an = (c, x) => ev('keydown', c, x), ab = c => ev('keyup', c), sieht = i => !$(i).hidden && getComputedStyle($(i)).display !== 'none';
  const start = c => { for (const k in T.keys) T.keys[k] = 0; Object.assign(T.cfg, { spot: 'brouwersdam', wind: 18, dir: null, light: 'tag', start: 'wasser' }, c); T.play(); run(30); T.hud(0.3); }, run = n => { for (let i = 0; i < n; i++) T.advance(1 / 60); }, zeile = () => [...$('tasten').children].map(e => [...e.querySelectorAll('kbd')].map(k => k.textContent).join('') + ':' + e.lastChild.textContent + (e.className ? '-' : '')).join(' | ');
  T.alle = true; o.leisten = {}; o.knopf = {};
  for (const [n, c] of Object.entries({ kite: { sport: 'kite' }, wing: { sport: 'wing' }, wind: { sport: 'wind' }, strand: { sport: 'kite', spot: 'lauterbourg', start: 'strand' } })) { start(c); o.leisten[n] = zeile(); o.knopf[n] = $('act').textContent + ':' + $('act').dataset.k; }
  o.stick = sieht('stick');
  start({ sport: 'wind' }); run(240); an('Space'); run(T.gruen); o.laedt = !T.P.air && T.P.hz > 0; ab('Space'); run(20); /* auf See wartet er kurz auf die Welle */ o.springt = !!T.P.air; an('Space'); ab('Space'); for (let i = 0; i < 300 && T.P.air; i++) run(1); run(10); o.einmal = !T.P.air;
  start({ sport: 'wing' }); an('KeyE'); run(20); o.pumpt = T.P.dk > 0; ab('KeyE'); start({ sport: 'kite' }); run(120); an('KeyE'); run(30); o.skurve = T.P.sk > 0.2; ab('KeyE');
  start({ sport: 'kite', wind: 12 }); run(180); an('KeyF'); run(5); o.loop = !!T.P.K.loop; ab('KeyF');
  start({ sport: 'wind' }); T.launch(6); run(5); an('KeyF'); run(3); ab('KeyF'); o.fremd = T.P.air > 0 && !T.inp.loop; start({ sport: 'wind' }); an('KeyW'); run(1); o.zug = T.inp.y === 1 && !T.inp.a; ab('KeyW'); an('KeyF', { ctrlKey: true }); o.strg = !T.keys.KeyF; an('Space'); run(1); o.laden = T.inp.a; ab('Space');
  an('KeyH'); o.weg = !sieht('tasten') && JSON.parse(localStorage.getItem('luv-cfg')).leiste === false; ab('KeyH'); an('KeyH'); o.da = sieht('tasten'); ab('KeyH'); T.R.render = draw; return o; }"""
def tasten(b, page, errors):
    page.evaluate("T.cfg.sport = 'kite', T.play(), T.hud(0.3)")
    if page.locator("#tasten").is_visible() or page.evaluate("getComputedStyle(document.getElementById('act'), '::after').content") != "none": errors.append("Tasten am Handy sichtbar")
    if not page.locator("#stick").is_visible(): errors.append("Stick fehlt am Handy")
    pc = b.new_context(viewport={"width": 1280, "height": 720}).new_page(); pc.on("pageerror", lambda e: errors.append(str(e))); pc.route("**/*", serve); pc.goto("http://game.test/#test"); pc.wait_for_function("window.T", timeout=120_000)
    r = pc.evaluate(TASTEN); L = r.pop("leisten"); K = r.pop("knopf"); immer = " | C:Kamera | Esc:Menü | H:Leiste aus"
    for n, z in L.items(): print(f"Tasten {n}: {z.removesuffix(immer)}  [{K[n]}]")
    if r.pop("stick"): errors.append("Stick am PC sichtbar")
    errors += [f"Tasten: {k}" for k, v in r.items() if v is not True] + [f"Tasten {n}: {z}" for n, z in L.items() if not z.endswith(immer)]
    if K != {"kite": "Sprung:Leertaste", "wing": "Sprung:Leertaste", "wind": "Sprung:Leertaste", "strand": "Daumen hoch:Leertaste"}: errors.append(f"Tasten auf dem Knopf: {K}")
    for w, h in ((1280, 720), (1024, 600), (1920, 1080)): # nichts überdeckt sich
        pc.set_viewport_size({"width": w, "height": h})
        for c in ("sport:'kite'", "sport:'wing'", "sport:'wind'"):
            q = pc.evaluate("() => { Object.assign(T.cfg, {" + c + ", spot: 'brouwersdam', start: 'wasser'}); T.play(); T.hud(0.3); const R = i => document.getElementById(i).getBoundingClientRect(), t = R('tasten'); return [t.top > innerHeight * 0.6 && t.bottom <= innerHeight, ...['act', 'pump', 'wk', 'lp'].filter(i => { const r = R(i); return r.width && [...document.querySelectorAll('#tasten span')].some(e => { const s = e.getBoundingClientRect(); return s.right > r.left && s.left < r.right && s.bottom > r.top && s.top < r.bottom; }); })]; }")
            if q != [True]: errors.append(f"Tastenleiste {w}x{h} {c}: {q}")
    if OUT:
        OUT.mkdir(parents=True, exist_ok=True); pc.set_viewport_size({"width": 1280, "height": 720})
        for n, c in {"kite": "sport:'kite'", "wing": "sport:'wing'", "laden": "sport:'wind'"}.items():
            pc.evaluate("([n]) => { Object.assign(T.cfg, {" + c + ", spot: 'brouwersdam', start: 'wasser'}); T.play(); if (n === 'laden') T.inp.btn = true; for (let i = 0; i < 40; i++) T.advance(1 / 60); T.draw(1 / 60); T.hud(0.3); }", [n]); pc.wait_for_timeout(500); pc.screenshot(path=str(OUT / f"tasten-{n}.png")); pc.evaluate("T.inp.btn = false")
    pc.context.close()


# Intro: läuft vor dem Spiel und liegt darüber. Geprüft wird, was danach bedienbar ist, und dass kein Tipp durchrutscht.
def intro(b, errors):
    import time
    LAGE = """() => { const i = document.getElementById('intro'), m = document.getElementById('menu'), t = document.querySelector('#wb [aria-pressed=true]'); return { intro: !!i, lade: !!document.getElementById('load'), menue: !m.hidden && !m.inert && getComputedStyle(m).visibility === 'visible', schritt: document.getElementById('wt').textContent, wahl: t && t.dataset.v, kopf: getComputedStyle(document.querySelector('#wtop b')).opacity, fokus: document.activeElement.id }; }"""
    # Der Loop: Die Leinenenden drehen sich einmal ganz umeinander (drehung in Grad), dabei zeigt die Kappe immer vom Fahrer weg (kappe: wie viel weiter weg als die Leinenenden ihre Mitte mindestens ist, 1 heißt gleich weit), und immer ist genau ein Bild des Kites zu sehen (luecken)
    LOOP = """() => { const A = e => document.getAnimations().filter(a => a.effect.target === e), L = [...document.querySelectorAll('#intro .leine')], F = [...document.querySelectorAll('#intro .flug')], alle = [...L, ...F].flatMap(A), zeit = alle.map(a => [a, a.currentTime, a.playState]); if (L.length !== 2 || !F.length) return { drehung: 0, kappe: 0, luecken: 0 };
      const t0 = Math.min(...F.flatMap(A).map(a => a.effect.getTiming().delay)), t1 = Math.max(...F.flatMap(A).map(a => a.effect.getComputedTiming().endTime)) - 260, r = { drehung: 0, kappe: 9, luecken: 0 }; let w0 = null; for (const a of alle) a.pause();
      const ende = e => { const m = new DOMMatrix(getComputedStyle(e).transform), b = parseFloat(e.style.width); return [m.e, m.f, m.e + m.a * b, m.f + m.b * b]; };
      for (let t = t0 + 1; t < t1; t += 1000 / 60) { for (const a of alle) a.currentTime = t; const [p, q] = L.map(ende), w = Math.atan2(q[3] - p[3], q[2] - p[2]); if (w0 !== null) r.drehung += Math.atan2(Math.sin(w - w0), Math.cos(w - w0)) * 57.3; w0 = w; const S = F.filter(e => +getComputedStyle(e).opacity > 0.5); if (S.length !== 1) { r.luecken++; continue; }
        const o = L[0].parentNode.getBoundingClientRect(), k = S[0].getBoundingClientRect(), x = k.x + k.width / 2 - o.x - p[0], y = k.y + k.height / 2 - o.y - p[1], sx = (p[2] + q[2]) / 2 - p[0], sy = (p[3] + q[3]) / 2 - p[1]; r.kappe = Math.min(r.kappe, (x * sx + y * sy) / (sx * sx + sy * sy)); }
      for (const [a, z, s] of zeit) { a.currentTime = z; if (s === 'running') a.play(); } r.drehung = Math.round(Math.abs(r.drehung)); r.kappe = +r.kappe.toFixed(2); return r; }"""
    def loop(name, page):
        r = page.evaluate(LOOP); print(f"Intro, {name}, Loop: {r}"); pruef(name, r["drehung"] > 330 and r["kappe"] > 1 and not r["luecken"], f"kein richtiger Loop: {r}")

    def seite(hash="", w=390, h=664, vorher=None, ohne=None, **k):
        ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=0.5, has_touch=True, is_mobile=True, **k); page = ctx.new_page(); page.set_default_timeout(60_000)
        page.on("pageerror", lambda e: None if ohne else errors.append(f"Intro: {e}")); page.on("console", lambda m: errors.append(f"Intro, Konsole: {m.text}") if m.type == "error" and "ERR_FAILED" not in m.text and not ohne else None)
        page.route("**/*", lambda r: r.fulfill(status=404, body="") if ohne and ohne in r.request.url else serve(r))
        if vorher: page.add_init_script(vorher)
        page.goto("http://game.test/" + hash, wait_until="commit"); page.wait_for_function("window.Intro" if hash != "#test" else "window.T"); return page

    def fertig(name, page, t0, **soll):
        page.wait_for_function("!document.getElementById('intro')"); page.wait_for_timeout(500); r = page.evaluate(LAGE); gut = {"intro": False, "menue": True, "schritt": "Was fährst du?", "wahl": "kite", "kopf": "1", "fokus": "wt", **soll}
        print(f"Intro, {name}: nach {time.time() - t0:.1f} s im Menü"); falsch = {k: r[k] for k, v in gut.items() if r[k] != v}
        if falsch: errors.append(f"Intro, {name}: {falsch}")

    def knopf(page): # Mitte des Knopfs „Aufs Wasser“, auch wenn das Intro noch darüber liegt
        return page.evaluate("() => { const r = document.getElementById('go').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }")

    def pruef(name, gut, was):
        if not gut: errors.append(f"Intro, {name}: {was}")

    page = seite("#test"); pruef("Testmodus", page.evaluate("!document.getElementById('intro') && !window.Intro && !document.getElementById('menu').inert"), "läuft trotz #test"); page.context.close()
    t0 = time.time(); page = seite(); page.wait_for_timeout(400); r = page.evaluate("() => { const e = document.getElementById('intro'), m = document.getElementById('menu'); return { ...Intro.stand, deckt: document.elementFromPoint(200, 600)?.id, inert: m.inert, logos: e.querySelectorAll('svg').length, laut: e.getAttribute('aria-label') }; }")
    pruef("erster Start", r["deckt"] == "intro" and r["inert"] and r["logos"] > 30 and "Kitefun e.V." in r["laut"], r); fertig("ganz", page, t0)
    page.add_init_script("addEventListener('pointerdown', () => { window.getroffen ??= !!document.getElementById('intro'); }, true)") # vor dem Intro angemeldet, sonst schluckt es den Tipp vorher
    t0 = time.time(); page.reload(wait_until="commit"); page.wait_for_function("window.Intro"); pruef("zweiter Start", page.evaluate("document.querySelectorAll('#intro .flug').length > 20"), "nicht das ganze Intro")
    # Zwei Animationen auf derselben Eigenschaft laufen im Hauptthread: Das Element fehlt, solange setup() rechnet. Ohne game.js bleibt der Plan stehen und lässt sich zählen
    for name, w, h in (("hoch", 390, 664), ("quer", 844, 390)):
        c = b.new_context(viewport={"width": w, "height": h}); p = c.new_page(); p.route("**/*", lambda r: r.fulfill(body="", content_type="text/javascript") if "game.js" in r.request.url else serve(r)); p.goto("http://game.test/", wait_until="commit"); p.wait_for_function("window.Intro")
        r = p.evaluate("""() => { const m = new Map(); let n = 0; for (const a of document.getAnimations()) { const e = a.effect.target; if (!e.closest('#intro')) continue; n++; for (const k of ['opacity', 'transform']) if (a.effect.getKeyframes().some(b => k in b)) { const s = m.get(e) || {}; s[k] = (s[k] || 0) + 1; m.set(e, s); } }
          return { n, doppelt: [...m].filter(([, s]) => Object.values(s).some(x => x > 1)).map(([e]) => `${e.tagName} ${e.getAttribute('class') || ''} ${e.style.cssText.slice(0, 40)}`) }; }"""); pruef(f"Compositor, {name}", r["n"] > 15 and not r["doppelt"], f"{r['n']} Animationen, doppelt belegt: {r['doppelt']}"); loop(name, p); c.close()
    # Auf einem ausgelasteten Rechner kommt der Tipp vielleicht zu spät und trifft zu Recht den Knopf darunter: neu laden und noch einmal
    for _ in range(6):
        page.wait_for_function("window.Intro?.stand.frei || !document.getElementById('intro')"); page.touchscreen.tap(*knopf(page)); page.wait_for_function("window.getroffen !== undefined")
        if page.evaluate("window.getroffen"): break
        t0 = time.time(); page.reload(wait_until="commit"); page.wait_for_function("window.Intro")
    else: errors.append("Intro, zweiter Start: der Tipp kam sechsmal erst nach dem Intro an")
    fertig("zweiter Start, mit Tipp auf „Aufs Wasser“ übersprungen", page, t0); page.touchscreen.tap(*knopf(page))
    try: page.wait_for_function("document.getElementById('menu').hidden && !document.getElementById('hud').hidden", timeout=30_000)
    except Exception: errors.append(f"Intro, danach: „Aufs Wasser“ startet das Spiel nicht: {page.evaluate(LAGE)}")
    page.context.close()
    t0 = time.time(); page = seite("#intro"); page.wait_for_timeout(150); page.keyboard.press("Enter"); r = page.evaluate("Intro.stand"); pruef("früh übersprungen", r["phase"] == "ruhe" and not r["frei"], r); x, y = knopf(page); page.mouse.move(x, y); page.mouse.down(); page.wait_for_function("window.Intro?.stand.frei || !window.Intro"); page.wait_for_timeout(900); da = page.evaluate("!!document.getElementById('intro')"); page.mouse.up(); fertig("mit Enter vor dem Laden übersprungen, dann Taste lange gehalten", page, t0); pruef("lang gehalten", da, "räumt ab, während der Finger noch liegt"); page.context.close()
    t0 = time.time(); page = seite("", 667, 331, "Object.defineProperty(window, 'localStorage', { get() { throw new Error('gesperrt'); } })", reduced_motion="reduce"); page.wait_for_timeout(300); r = page.evaluate("() => document.getAnimations().filter(a => a.effect.target.closest?.('#intro') && a.effect.getKeyframes().some(k => k.transform && k.transform !== 'none' && k.transform !== 'translateY(0px)')).length"); pruef("ruhig", r == 0, f"{r} Bewegungen trotz weniger Bewegung"); fertig("quer, ruhig und ohne Speicher", page, t0); page.context.close()
    page = seite("", ohne="three.module"); page.wait_for_function("!document.getElementById('intro')"); page.wait_for_timeout(1700); r = page.evaluate("() => { const l = document.getElementById('lt'); return [l.textContent, getComputedStyle(l).opacity, document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('#load')?.id]; }"); print("Intro, Spiel lädt nicht:", r[0]); pruef("Fehlermeldung", "konnte nicht starten" in r[0] and r[1:] == ["1", "load"], r); page.context.close()


def seite(b, errors, vorab=None): # vorab: Skript, das vor dem Spiel läuft
    page = b.new_page(viewport={"width": 390, "height": 780}, has_touch=True, is_mobile=True)
    if vorab: page.add_init_script(vorab)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/*", serve)
    page.goto("http://game.test/#test")
    page.wait_for_function("window.T", timeout=120_000)
    return page


def main():
    import base64

    errors = []
    with sync_playwright() as p:
        b = browser(p)
        if ARGS.teil in (None, "intro"): intro(b, errors)
        if ARGS.teil == "intro": b.close(); errors += [f"Lädt von fremdem Server: {u}" for u in sorted(set(FREMD))]; print("Fehler:", *errors, sep="\n  ") if errors else print("Alles in Ordnung"); return bool(errors)
        page = seite(b, errors)
        if ARGS.teil not in ("menue", "reviere", "reviere2", "ufer", "ufer2", "leben", "flug"): page.evaluate("T.SPOTS.reschensee.wind = 0.12") # Messfahrten längs über den See, quer kommt nach 30 s das Ufer
        for sport in ("wind", "kite", "wing") if ARGS.teil in (None, "fahrten", "reviere", "reviere2") else ():
            for spot in {"fahrten": NEU[:1], "reviere": NEU[1:3], "reviere2": NEU[3:]}.get(ARGS.teil, NEU):
                r = page.evaluate(RIDE, [sport, spot, 18, 20])
                print(f"{sport:5} {spot:5} max. {r['vmax']:3} km/h  {' | '.join(r['log'])}")
                if r["bad"] or r["vmax"] < 3:
                    errors.append(f"{sport}/{spot}: ungültige Position oder kein Vortrieb")
                k = page.evaluate(KARTE)
                if k["hidden"] or k["n"] < 100 or k["ok"] < 0.99 or not 0.01 < k["land"] < 0.98 or not (k["in"] and k["dir"] and k["white"]):
                    errors.append(f"{sport}/{spot}: Karte stimmt nicht {k}")
                if OUT:
                    OUT.mkdir(parents=True, exist_ok=True)
                    (OUT / f"{sport}-{spot}.jpg").write_bytes(base64.b64decode(r["img"].split(",")[1]))
        if ARGS.teil in (None, "menue"):
            page.on("console", lambda m: errors.append(m.text[:300]) if m.type == "error" and "ERR_FAILED" not in m.text else None)
            wizard(page, errors)
            for w in ("500 20px 'Space Grotesk'", "600 20px 'Space Grotesk'", "500 20px 'JetBrains Mono'"):
                if not page.evaluate("async w => (await document.fonts.load(w, 'Größe')).length === 1", w): errors.append(f"Schrift {w} lädt nicht")
            for n in ("three.module.min.js", "three.core.min.js"):
                if (ROOT / "js/lib" / n).read_bytes() != (THREE / n).read_bytes(): errors.append(f"js/lib/{n} passt nicht zu node_modules/three")
            page.evaluate("T.R.setPixelRatio(1), T.R.setSize(64, 36, false)")
            for spot in NEU:
                for sport in ("kite", "wind", "wing"):
                    for d in (0, 90, 180, 270):
                        r = page.evaluate(RICHTUNG, [sport, spot, d])
                        if r["bad"] or r["crash"] or r["v"] < 15 or r["gerade"] < 0.98:
                            errors.append(f"Wind aus {d} Grad, {sport}/{spot}: {r}")
            print("Windrichtungen gefahren")
            for light in ("tag", "abend", "grau", "regen", "nebel"):
                page.evaluate("l => { T.cfg.light = l; T.play(); for (let i = 0; i < 5; i++) { T.advance(1 / 60); T.draw(1 / 60); } T.cfg.light = 'tag'; }", light)
        if ARGS.teil in (None, "tasten"): tasten(b, page, errors)
        if ARGS.teil in (None, "welle", "welle2", "welle3", "welle4"): welle(page, errors)
        if ARGS.teil in (None, "wellenkite"): wellenkite(page, errors)
        if ARGS.teil in (None, "wellenleinen"): wellenleinen(page, errors)
        if ARGS.teil in (None, "wellenturns"): wellenturns(page, errors)
        if ARGS.teil in (None, "pause"): ablauf.pause(b, serve, errors)
        if ARGS.teil in (None, "tagesfahrt"): ablauf.tagesfahrt(b, serve, errors)
        if ARGS.teil in (None, "offline"): ablauf.offline(b, errors, ROOT)
        if ARGS.teil in (None, "installieren"): ablauf.installieren(b, serve, errors)
        for teil, arten in (("tagesfahrt2", ["kite"]), ("tagesfahrt3", ["wing", "wind"])):
            if ARGS.teil in (None, teil): ablauf.tagesfahrt2(b, serve, errors, arten)
        if ARGS.teil in (None, "kurzhalse"):
            for wind, board in ((12, "twintip"), (18, "twintip"), (25, "twintip"), (33, "twintip"), (18, "direct"), (12, "foil")):
                rs, ab, zu = page.evaluate(KURZHALSE, [wind, board]); sw = [r["t"] for r in rs if r["sw"]]; print(f"Halse am Stick {board} {wind} kn: aus dem Switch {min(sw)} bis {max(sw)} s, sonst bis {max(r['t'] for r in rs if not r['sw'])} s, mindestens {min(r['v'] for r in rs)} km/h")
                errors += [f"Halse am Stick {board} {wind} kn: {r}" for r in rs if r["t"] > 4 or r["sturz"] or not (r["normal"] and r["seite"] and r["kite"]) or r["nach"] is not None and not r["sw"]]
                if sum(sw) / len(sw) > (3.7 if board == "foil" else 3.3): errors.append(f"Halse am Stick {board} {wind} kn dauert aus dem Switch im Mittel {sum(sw) / len(sw):.1f} s")
                if not ab or not zu: errors.append(f"Halse am Stick {board} {wind} kn: Abfallen ohne Halse {ab}, Abbrechen {zu}")
        if ARGS.teil in (None, "stoss"):
            fest = seite(b, errors, SAAT)
            for art in (("kite", "lauterbourg", "kiter"), ("wing", "epplesee", "foiler"), ("kite", "epplesee", "foiler"), ("kite", "plobsheim", "foiler")):
                rs, nichts, doch = fest.evaluate(STOSS, art); print("Zusammenstoß", *art, rs, nichts, doch)
                errors += [f"Zusammenstoß {art}: {r}" for r in rs if r["msg"] != "Zusammenstoß" or not r["um"] or r["kipp"] < 0.9 or not r["auf"] or r["fahrt"] < 2 or r["ab"] < 3 or r["neu"] > 4]
                if sum(r["wieder"] for r in rs) > 1: errors.append(f"Nach dem Zusammenstoß gleich der nächste Sturz {art}: {rs}")
                if any(nichts.values()) or not doch: errors.append(f"Zusammenstoß, wo keiner sein darf {art}: {nichts}, Gegenprobe {doch}")
            r = fest.evaluate(BLIND); print("Blind durchs Feld:", r)
            if r["eng"] < 5 or r["stoss"] > 3: errors.append(f"Blind durchs Feld: {r}")
            fest.close()
        if ARGS.teil in (None, "vorfahrt"):
            for art in (("kite", "plobsheim", "Kiter"), ("kite", "epplesee", "Wingfoiler"), ("wing", "epplesee", "Wingfoiler"), ("wing", "plobsheim", "Windsurfer")):
                hat = page.evaluate(VORFAHRT, [*art, "rechts", False]); print("Vorfahrt mit Wind von rechts", *art, hat); brav = page.evaluate(VORFAHRT, [*art, "links", True]); print("Vorfahrt mit Wind von links, weicht aus", *art, brav); stur = page.evaluate(VORFAHRT, [*art, "links", False]); print("Vorfahrt mit Wind von links, hält drauf", *art, stur)
                errors += [f"Vorfahrt {art}, Wind von rechts: {r}" for r in hat if r.get("fehlt") or r["rolle"] != "ich bug" or r["stoss"] or r["pfeil"]]
                if not hat[0].get("text", "").startswith("Du hast Vorfahrt"): errors.append(f"Vorfahrt {art}: Hinweis fehlt {hat[0]}")
                errors += [f"Vorfahrt {art}, Wind von links: {r}" for r in brav + stur if r.get("fehlt") or r["rolle"] != "er bug" or r["t"] < 2.5 or r["text"] not in [f"Ausweichen! {art[2]} {wo} hat den Wind von rechts" for wo in ("links", "voraus", "rechts")] or r["pfeil"] < 1 or r["seit"] > 0.3]
                errors += [f"Vorfahrt {art}, trotz Ausweichen: {r}" for r in brav if not r.get("fehlt") and (r["stoss"] or r["nah"] < 4 or r["knapp"])]
                if not any(r.get("stoss") and "hatte Vorfahrt: Wind von rechts geht vor" in r["sagt"] or "hatte Vorfahrt" in r.get("knapp", "") for r in stur): errors.append(f"Vorfahrt {art}: Draufhalten bleibt ohne Folgen {stur}")
            r = page.evaluate(KITE45); print("Kitehöhe beim Passieren (ich, er):", r)
            if not r["luv"][0] > 45 > r["luv"][1] or not r["lee"][1] > 45 > r["lee"][0]: errors.append(f"45-Grad-Regel: {r}")
        if ARGS.teil in (None, "skala"): skala(page, errors)
        if ARGS.teil in (None, "landen"): landen(page, errors)
        if ARGS.teil in (None, "kicker"): # Eine steile Welle ist eine Rampe: Bei Sturm geht es in Brouwersdam rund 20 m hoch, ohne Welle bleibt der Sprung, wie er war
            for spot, wind, art, board, (tief, hoch), spitze in (("brouwersdam", 33, "mit", "twintip", (13, 21), 20), ("brouwersdam", 33, "mit", "direct", (9, 18), 14), ("brouwersdam", 25, "mit", "twintip", (9.5, 14.5), 12), ("brouwersdam", 33, "ohne", "twintip", (4, 9.5), 0), ("brouwersdam", 33, "frueh", "twintip", (0, 3), 0), ("brouwersdam", 33, "gelb", "twintip", (1, 6), 0)):
                r = page.evaluate(KICKER, [spot, wind, art, board]); da = [x for x in r if x["warte"] is not None]; hm = [x["h"] for x in da if art != "ohne" or not x["sagt"]] or [0]; schnitt = sum(hm) / len(hm); print(f"Kicker {spot} {wind} kn {board}, {art}{' (nur Sprünge, die auch zufällig keine Welle erwischen)' if art == 'ohne' else ''}: im Mittel {schnitt:.1f} m, höchstens {max(hm)} m, {r}")
                if len(da) < (12 if wind == 33 else 7) or sum(bool(x["sturz"]) for x in da) > 0 or not tief <= schnitt <= hoch or not spitze <= max(hm) <= 25: errors.append(f"Kicker {spot} {wind} kn {board}, {art}: {schnitt:.1f} m im Mittel, höchstens {max(hm)} m: {r}")
                if art != "ohne" and sum(x["sagt"] for x in da) < (len(da) - 1 if art == "mit" else 0) or art in ("frueh", "gelb") and any(x["sagt"] or x["los"] > 0.1 for x in da): errors.append(f"Kicker {spot} {wind} kn {board}, {art}: Meldung nach der Landung oder Wartezeit stimmt nicht {[(x['sagt'], x['los']) for x in da]}")
                if art == "mit" and (sum(x["rampe"] for x in da) / max(1, len(da)) < (0.25 if wind == 33 else 0.2) or any(x["los"] > 1.6 or x["luft"] > 12 for x in da)): errors.append(f"Kicker {spot} {wind} kn {board}: hebt nicht an der Welle ab {r}")
            for lv, art, (tief, hoch) in ((6, "mit", (17, 24)), (12, "mit", (19, 25.5)), (12, "knapp", (10, 18))): # Können und Treffer zählen auch am Kicker, zusammen bleibt es unter 27 m
                r = page.evaluate(KICKER, ["brouwersdam", 33, art, "twintip", lv]); hm = [x["h"] for x in r if x["warte"] is not None] or [0]; schnitt = sum(hm) / len(hm); print(f"Kicker brouwersdam 33 kn Level {lv}, {art}: im Mittel {schnitt:.1f} m, höchstens {max(hm)} m, {r}")
                if len(hm) < 7 or not tief <= schnitt <= hoch or max(hm) > 27 or any(x.get("sturz") for x in r): errors.append(f"Kicker Level {lv}, {art}: {schnitt:.1f} m im Mittel, höchstens {max(hm)} m: {r}")
                if any((x["guete"].startswith("Perfekt")) != (art == "mit") for x in r if x["warte"] is not None): errors.append(f"Kicker Level {lv}, {art}: Güte des Absprungs falsch {[x.get('guete') for x in r]}")
                if any(not x["steht"] for x in r if x["warte"] is not None): errors.append(f"Kicker Level {lv}, {art}: Die Güte verschwindet beim Abheben {[x.get('steht') for x in r]}")
            for spot, wind, board in (("brouwersdam", 12, "twintip"), ("lauterbourg", 33, "twintip")): # zu kleine Wellen
                r = page.evaluate(KICKER, [spot, wind, "mit", board]); print(f"Kein Kicker {spot} {wind} kn {board}: {r}")
                if any(x["warte"] is not None for x in r): errors.append(f"Kicker gemeldet, wo keiner ist: {spot} {wind} kn {board} {r}")
            r = page.evaluate("""() => { const malen = T.R.render, k = document.getElementById('act'), o = {}; T.R.render = () => {}; for (const sport of ['wind', 'wing']) { Object.assign(T.cfg, { sport, spot: 'brouwersdam', wind: 33, dir: null, start: 'wasser' }); T.play(); o[sport] = 0; for (let i = 0; i < 20; i++) { T.advance(1 / 60); T.hud(0.1); o[sport] += k.classList.contains('kicker') || k.textContent === 'Kicker'; } } T.R.render = malen; return o; }""")
            if any(r.values()): errors.append(f"Kicker ohne Kite gemeldet: {r}")
        if ARGS.teil in (None, "absprung"): # Beim Laden kostet die Kante Tempo, und bei Sturm ist auf dem Twintip bei gut 60 km/h Schluss
            weg = []
            for wind, grad, power in ((12, 90, 0), (12, 110, 0), (18, 90, 0), (18, 110, 0), (25, 90, 0), (25, 110, 0), (25, 110, 1), (33, 90, 0), (33, 110, 0), (33, 110, 1), (33, 125, 1)):
                r = page.evaluate(ABSPRUNG, [wind, grad, power, "twintip"]); print(f"Absprung {wind} kn, {grad}° zum Wind{' mit Power' if power else ''}: {r['vor']} → {r['ab']} km/h ({r['weg']} % weniger), {r['h']} m hoch, höchstens {r['max']} km/h, {r['rasend']} % der Fahrt über 65"); weg.append(r["weg"])
                tief, hoch, sprung = {12: (24, 32, 3.4), 18: (32, 43, 5), 25: (38, 52, 6), 33: (43, 55, 5.5)}[wind]
                if r["n"] < 4 or r["sturz"] or not tief <= r["ab"] <= hoch or not 10 <= r["weg"] <= 25 or r["h"] < sprung or r["vor"] > 64 or r["rasend"] > 3: errors.append(f"Absprung {wind} kn, {grad}°: {r}")
            for wind, power in ((25, 0), (33, 1)): # auch der beste Fahrer kommt über die Grenze nicht hinaus
                r = page.evaluate(ABSPRUNG, [wind, 110, power, "twintip", 12]); print(f"Absprung {wind} kn auf Level 12: {r['vor']} → {r['ab']} km/h, {r['h']} m hoch, höchstens {r['max']} km/h")
                if r["n"] < 4 or r["sturz"] or not 45 <= r["ab"] <= 56 or r["vor"] > 66 or r["rasend"] > 3 or not 15 <= r["h"] <= 24: errors.append(f"Absprung {wind} kn auf Level 12: {r}")
            if not 15 <= sum(weg) / len(weg) <= 20: errors.append(f"Absprung: Laden kostet im Mittel {sum(weg) / len(weg):.0f} % Tempo statt 15 bis 20")
        if ARGS.teil in (None, "foiler"):
            liste, rest = page.evaluate(FOILER, [None, *range(0, 360, 45)])
            for r in liste:
                print("Wingfoiler:", r)
                if r["n"] < 18 or r["land"] > -0.6 or r["tabu"] or r["v"] > 60 or r["foil"] < 0.6 or r["nah"] < 2.5: errors.append(f"Wingfoiler: {r}")
            if rest: errors.append(f"Wingfoiler nach dem Wechsel noch da: {rest}")
        for teil, von, bis in (("stufen", 0, 18), ("stufen2", 18, 99)):
            if ARGS.teil not in (None, teil): continue
            page.evaluate("T.R.setPixelRatio(1), T.R.setSize(64, 36, false)"); n, bad = 0, []
            for a in range(von, min(bis, page.evaluate("T.TRICKS.kite.length")), 6): # in kleinen Stücken, damit kein Aufruf zu lange dauert
                r = page.evaluate(ALLETRICKS, [a, min(a + 6, bis)]); n += r["n"]; bad += r["bad"]
            print(f"Tricks {von + 1} bis {von + n} im Spiel gelandet" if not bad else f"Tricks: {bad}"); errors += [f"Trick {b}" for b in bad]
        if ARGS.teil in (None, "meistern"):
            r = page.evaluate(MEISTERN); errors += [f"Meistern, {x}" for x in r]; print("Meistern:", r or "in Ordnung")
        if ARGS.teil in (None, "stufen2"):
            r = page.evaluate(STUFEN); print("Level:", r); S = r["stufen"]
            gut = {"alt": r["alt"] == "1 tg,g", "sperre": "Level 2" in r["sperre"], "loopSperre": "Level 4" in r["loopSperre"], "ohne": "Backroll" not in r["ohne"] and "Kiteloop" not in r["ohne"], "mit": "Tail Grab" in r["mit"], "nicht": r["nicht"], "auf": "Backroll" in r.get("auf", "") and "Level 2" in r["auf"], "frei": "Backroll" in r["frei"],
                   "stufen": [s[0] for s in S] == list(range(1, 13)) and all(b[1] > a[1] for a, b in zip(S, S[1:])) and S[-1][1] == 35 and all(s[2] == min(6, s[1]) and s[3] for s in S), "rest": r["rest"] == [2, 0, False, None], "leer": r["leer"] == "tg,g", "nach": 2 <= r["nach"][0] <= 4 and 3 <= r["nach"][2] <= 6, "fahren": 20 < r["fahren"] < 120}
            errors += [f"Level, {k}: {r[k]}" for k, v in gut.items() if not v]; trickbuch(page, errors)
        for teil, sports in (("stufen3", (("wind", 0, 13), ("wing", 0, 13))), ("stufen4", (("wind", 13, 99), ("wing", 13, 99)))):
            if ARGS.teil not in (None, teil): continue
            page.evaluate("T.R.setPixelRatio(1), T.R.setSize(64, 36, false)")
            for sport, von, bis in sports:
                n, bad = 0, []
                for a in range(von, min(bis, page.evaluate("s => T.TRICKS[s].length", sport)), 5): r = page.evaluate(ANDERE, [sport, a, min(a + 5, bis)]); n += r["n"]; bad += r["bad"]
                print(f"{sport}: Tricks {von + 1} bis {von + n} im Spiel gelandet" if not bad else f"Tricks: {bad}"); errors += [f"Trick {b}" for b in bad]
        if ARGS.teil in (None, "stufen5"):
            page.evaluate("T.R.setPixelRatio(1), T.R.setSize(64, 36, false)")
            for sport in ("wind", "wing"):
                r = page.evaluate(ANDERELEVEL, sport); print(f"Level {sport}:", r); S = r["stufen"]
                gut = {"alt": r["alt"] == 1, "sperre": r["sperre"], "ohne": r["ohne"], "mit": r["mit"], "kite": r["kite"], "auf": "Level 2" in r.get("auf", ""), "stufen": [s[0] for s in S] == list(range(1, 13)) and S[-1][1] == r["alle"] and all(s[2] == min(6, s[1]) and s[3] for s in S), "neu": min(r["neu"]) >= 1, "leer": r["leer"] >= 1, "fahren": r["fahren"] > 8}
                errors += [f"Level {sport}, {k}: {r[k]}" for k, v in gut.items() if not v]
        if ARGS.teil in (None, "strand"):
            page.evaluate("T.R.setPixelRatio(1), T.R.setSize(64, 36, false)")
            for r in (page.evaluate(STRAND, [[d]])[0] for d in (None, *(i * 22.5 for i in range(16)))):
                if not r["ok"]: errors.append(f"Strandstart: kein Platz bei Wind aus {r['dir']} Grad"); continue
                print(f"Strandstart, Wind aus {r['dir'] if r['dir'] is not None else 'typischer Richtung'}: Helfer {r['lang']:.1f} m weg, los nach {r['t']:.1f} s, dann {r['v']:.0f} km/h und {r['weg']:.0f} m weit, nächster Spaziergänger {r['nah']:.1f} m")
                if r["land"] < 0.3 or r["helfer"] < 0.1 or r["tief"] < 0.7 or not 20 < r["lang"] < 24 or r["steht"] > 0.05 or not 10 < r["t"] < 25 or r["sprung"] > 1 or r["minKite"] < 0.05 or r["nah"] < 0.8 or r["v"] < 20 or r["weg"] < 30 or r["fall"] or r["dry"] > 0.35 or not r["aus"]: errors.append(f"Strandstart: {r}")
            page.evaluate("import('./js/spots.js').then(m => m.loadSpot('plobsheim'))") # Plobsheim: Fahrer oben auf dem Damm, Helfer mit dem Kite unten auf der Wiese. Bei West geht es nur im Wasser los
            for d in (None, 0, 22.5, 45, 180):
                r = page.evaluate(STRAND, [[d], "plobsheim"])[0]
                if not r["ok"]: errors.append(f"Dammstart: kein Platz bei Wind aus {d} Grad"); continue
                print(f"Dammstart, Wind aus {d if d is not None else 'typischer Richtung'}: Fahrer {r['land']:.1f} m hoch, Helfer {r['helfer']:.1f} m, los nach {r['t']:.1f} s, dann {r['v']:.0f} km/h und {r['weg']:.0f} m weit")
                if r["land"] < 3 or not 0.5 <= r["helfer"] <= 1.7 or r["tief"] < 0.7 or not 20 < r["lang"] < 24 or r["steht"] > 0.05 or not 10 < r["t"] < 25 or r["sprung"] > 1 or r["minKite"] < 0 or r["nah"] < 0.8 or r["v"] < 20 or r["weg"] < 30 or r["fall"] or r["dry"] > 0.35 or not r["aus"]: errors.append(f"Dammstart: {r}")
            if page.evaluate(STRAND, [[270], "plobsheim"])[0]["ok"]: errors.append("Dammstart bei Westwind")
            r = page.evaluate(STRAND2); print("Strandstart, Knöpfe und Abbruch:", r)
            if r != {"knopf": [["11000", "101", True, True, True]], "flug": [True, "warten", False, "warten"], "menu": True, "ohne": [True, True, True]}: errors.append(f"Strandstart, Knöpfe und Abbruch: {r}")
        if ARGS.teil in (None, "skurve"):
            page.evaluate("T.R.setPixelRatio(1), T.R.setSize(64, 36, false)")
            for wind, l in ((12, 1), (12, 0.5), (18, 1), (18, 0.5), (25, 1), (33, 1)):
                nie, dauer, klug, tipp = (page.evaluate(SKURVE, [wind, l, a]) for a in ("nie", "s", "klug", "tipp")); viel = wind * l > 15; flau = wind * l < 10 # in der Flaute fliegt der Kite langsamer und kommt in derselben Zeit nicht so weit
                print(f"Power {wind * l:g} kn: nach 3 s {dauer['v3']} statt {nie['v3']} km/h, im Schnitt {klug['v']} statt {nie['v']} km/h, Kite schwingt {klug['weg']} rad, tiefster Punkt {klug['tief']}° über dem Wasser, angetippt {tipp['tief']}°. Dauernd: Warnung nach {dauer['warn']} s, Sturz nach {dauer['sturz']} s {dauer['msg']}")
                if nie["sturz"] or klug["sturz"] or not klug["gut"] or not nie["knopf"] or dauer["v3"] * 10 < nie["v3"] * 11 or klug["v"] < nie["v"] * 0.97 or klug["weg"] < (0.4 if flau else 0.6) or not 7 <= klug["tief"] <= (17 if flau else 12) or not 7 <= tipp["tief"] <= (26 if flau else 19) or klug["nass"] or dauer["nass"] or tipp["nass"] or tipp["sturz"] or bool(dauer["sturz"]) != viel or viel and (dauer["msg"][:18] != "Vom Kite umgerisse" or dauer["sturz"] - dauer["warn"] < 0.6): errors.append(f"Power {wind} kn x {l}: {nie} {dauer} {klug} {tipp}")
            for wind, spot, board in ((12, "reschensee", "twintip"), (18, "gold", "twintip"), (33, "gold", "twintip"), (18, "reschensee", "direct")):
                r = page.evaluate(SKURVEBILD, [wind, spot, board]); print(f"Power im Hochformat {wind} kn {board}: {r}")
                if not r["hoch"] or r["sturz"] or r["kite"] > 0.85 or r["fahrer"] > 0.75 or r["kamera"] > 60: errors.append(f"Power im Hochformat {wind} kn {board}: {r}")
            for wind, l in ((12, 1), (12, 0.5), (18, 0.5), (25, 1)):
                nie, r = (page.evaluate(SKURVE, [wind, l, a]) for a in ("nie", "loop")); wenig = wind * l < 13
                print(f"Loop gehalten {wind * l:g} kn: {r['runden']} Runden, nach 3 s {r['v3']} statt {nie['v3']} km/h, im Schnitt {r['v']} statt {nie['v']} km/h, höchstens {r['zug']} N, Warnung nach {r['warn']} s, Sturz nach {r['sturz']} s {r['msg']}")
                if not r["gut"] or r["runden"] < 2 or (r["sturz"] or not r["ruhe"] or r["runden"] < 3 or r["v3"] <= nie["v3"] or r["v"] > 45 or r["zug"] > 2000 if wenig else r["msg"][:18] != "Vom Kite umgerisse" or r["sturz"] - r["warn"] < 0.6): errors.append(f"Loop {wind} kn x {l}: {nie} {r}")
            for wind in (12, 18, 25, 33): # ein einzelner Loop geht bei jedem Wind, danach bleiben die Leinen straff und das Tempo
                nie, r = (page.evaluate(SKURVE, [wind, 1, a]) for a in ("nie", "einmal")); print(f"Loop getippt {wind} kn: {r['runden']} Runden, im Schnitt {r['v']} statt {nie['v']} km/h, Leinen höchstens {r['lose']} m lose, höchstens {r['zug']} N")
                if r["sturz"] or r["warn"] or r["stall"] or not r["gut"] or not r["ruhe"] or r["runden"] != 3 or r["lose"] > 0.6 or r["v"] < nie["v"] * 0.8 or r["knopf"] < 1200: errors.append(f"Loop getippt {wind} kn: {nie} {r}")
            for wind, board, kite in ((12, "twintip", "freeride"), (18, "twintip", "freeride"), (25, "twintip", "freeride"), (33, "twintip", "freeride"), (18, "direct", "wave"), (18, "foil", "matte")):
                r = page.evaluate(NACHLEE, [wind, board, kite]); print(f"Zug nach Lee {wind} kn {board} {kite}, in 4 s: ruhig {r['nix']} m, Power {r['power']} m, ein Loop {r['loop']} m")
                if r.get("sturz") or not (2.8 if wind < 25 else 3.8) <= r["power"] - r["nix"] <= 9 or not 1 <= r["loop"] - r["nix"] <= 5: errors.append(f"Zug nach Lee {wind} kn {board}: {r}")
            for wind in (12, 18):
                r = page.evaluate(RUND, [wind]); print(f"Rund geflogen {wind} kn: {r}")
                if r["sturz"] or r["dreh"] > (3.8 if wind == 12 else 4.5) or r["ruck"] > (20 if wind == 12 else 32) or r["schub"] < r["vor"] + 1.5 or r["nach"] < r["vor"] * 0.85 or r["zug"] < 0.6: errors.append(f"Power oder Loop unrund, {wind} kn: {r}")
            for wind, kite, board, runden in ((12, "freeride", "twintip", 1), (12, "matte", "foil", 1), (12, "freeride", "twintip", 3), (18, "freeride", "twintip", 1), (18, "wave", "direct", 2), (25, "c", "twintip", 1), (33, "freeride", "twintip", 1)):
                r = page.evaluate(LOOPGLATT, [wind, kite, board, runden]); print(f"Loop glatt {wind} kn {kite} {board}: {r}")
                if r["ruck"] > 2.5 or r["dreh"] > 45 or r["flink"] > 350 or r["kamera"] > 3.8 or r["lahm"] < 7 or r["zug"] < 0.4 or r["tief"] < 0.15 or r["runden"] != runden or not r["aus"] or r.get("sturz"): errors.append(f"Loop ruckelt, {wind} kn {kite} {board}: {r}")
            for wind, board in ((18, "twintip"), (25, "direct")):
                r = page.evaluate(LOOPKNOPF, [wind, board]); print(f"Loop-Knopf {wind} kn {board}: {r}")
                if r != {"weg": 0, "name": "Power", "zu": [True, False, "ab Level 4", False, False, False], "auf": True, "leiste": False, "luft": True, "land": r["land"], "vor": "l", "vorLoop": True, "vorLand": r["vorLand"], "tief": False, "heli": True, "merkt": "l", "vergisst": True} or "Kiteloop" not in r["land"] or "Kiteloop" not in r["vorLand"]: errors.append(f"Loop-Knopf {wind} kn {board}: {r}")
        if ARGS.teil in (None, "wind"):
            page.evaluate("T.R.setPixelRatio(1), T.R.setSize(64, 36, false)")
            for spot in NEU:
                r = page.evaluate(STARTWIND, spot); print(f"Start im Wind {spot}: schwächster {min(a[2] for a in r)}, weitester Weg vom üblichen Start {max(a[3] for a in r)} m")
                errors += [f"Start {spot} {a}" for a in r if a[2] < 0.7 or a[4] > -0.6]
            for sport, spot, d in [("kite", "lauterbourg", 230), ("wind", "lauterbourg", 90), ("wing", "reschensee", 270), ("kite", "reschensee", 270)]:
                r = page.evaluate(LOCH, [sport, spot, d]); print(f"Windloch {sport} {spot}: {r}")
                if r["loch"][0] > r["frei"][0] * 0.75 or r["loch"][1] > r["frei"][1] * 0.7 or not r["loch"][2] or r["frei"][2]: errors.append(f"Windloch {sport} {spot}: {r}")
        if ARGS.teil in (None, "flug"):
            page.evaluate("T.R.setPixelRatio(1), T.R.setSize(64, 36, false)")
            for sport, spot in [("kite", p) for p in NEU] + [("wing", "gold"), ("wing", "ellenbogen"), ("wind", "reschensee")]:
                r = page.evaluate(FLUG, [sport, spot]); print(f"Überflug {sport} {spot}: {r}")
                if r.get("bad") or not (r["zu"] and r["offen"] and r["direkt"]) or not 7 < r["t"] < 8 or r["kurz"] > 1.2 or r["tief"] < 0.3 or r["nah"] > 16 or r["ruck"] > 6 or r["dreh"] > 8 or r["ende"] > 1 or r["v"] < 15: errors.append(f"Überflug {sport}/{spot}: {r}")
        if ARGS.teil in (None, "haltung"):
            page.evaluate("T.R.setPixelRatio(1), T.R.setSize(64, 36, false)")
            for wind, spot in ((12, "gold"), (18, "gold"), (25, "gold"), (33, "gold"), (33, "brouwersdam")):
                r = page.evaluate(HAENDE, [wind, spot]); print(f"Hintere Hand {wind} kn {spot}:", r)
                if wind >= 25 and r["frei"] > 0 or wind == 12 and not r["frei"] or r["kurz"] or r["arm"] > 0.1: errors.append(f"Hintere Hand schlackert bei {wind} kn {spot}: {r}")
            for a in (("gold", 25, None, 0), ("gold", 33, "b", 0), ("brouwersdam", 18, None, 0), ("gold", 25, None, 1), ("brouwersdam", 25, "l", 1)):
                r = page.evaluate(FUESSE, list(a)); print("Füße nach dem Sprung:", a, r)
                if r["n"] < 2 or r["switch"] or r["kurs"]: errors.append(f"Landet switch {a}: {r}")
        if ARGS.teil in (None, "leben"):
            page.evaluate("T.R.setPixelRatio(1), T.R.setSize(64, 36, false)")
            for spot in NEU:
                rs = [page.evaluate(LEBEN, [spot, saat]) for saat in (7, 11, 23)]; r = {**max(rs, key=lambda r: r["on"]), "walk": sum(x["walk"] for x in rs), "way": max(x["way"] for x in rs)} # wie viele gerade am sichtbaren Ufer stehen, ist gewürfelt: Plobsheim kommt je nach Wurf auf 4 bis 14 von 16
                good = all(x["on"] > 2 and not x["low"] and x["up"] is not False and not x["wet"] and not x["nan"] for x in rs) and r["on"] > 8 and r["walk"] > 1 and r["way"] > 2 and r["rain"] < r["men"] * 0.6 and r["fly"] > 1 and not r["low"] and r["up"] is not False and not r["wet"] and not r["nan"] and max(r["innen"]) < 0.02
                print(f"Ufer {spot:12} {'ok' if good else 'FEHLER'}  {r['on']} von {r['men']} Leuten in Sicht, {r['walk']} gehen in drei Würfen ({r['way']} m in 3 s), bei Regen {r['rain']}, {r['birds']} Möwen, {r['fly']} fliegen, aufgescheucht {r['up']}, {r['dogs']} Hunde")
                if not good: errors.append(f"Leben am Ufer {spot}: {r}")
            r = page.evaluate(TON); print("Ton:", ", ".join(f"{k} {v['laut']} (Spitze {v['spitze']})" for k, v in r.items()))
            if any(v["bad"] or v["laut"] < 0.001 or v["spitze"] > 1 for v in r.values()) or not r["flaute"]["laut"] < r["strand"]["laut"] < r["sturm"]["laut"]:
                errors.append(f"Ton stimmt nicht: {r}")
        if ARGS.teil in (None, "bretter"):
            page.evaluate("T.R.setPixelRatio(1), T.R.setSize(64, 36, false)")
            for sport, spot, wind, h, lo, hi, vmax in (("wind", "gold", 18, .052, -8, 2, 52), ("wing", "gold", 18, .055, 20, 70, 42), ("wind", "reschensee", 18, .052, -8, 0, 52), ("wind", "brouwersdam", 25, .052, -8, 2, 65), ("wing", "reschensee", 18, .055, 35, 65, 42), ("wing", "brouwersdam", 33, .055, 20, 70, 62), ("wing", "epplesee", 25, .055, 20, 70, 55)):
                r = page.evaluate(LAGE, [sport, spot, wind, h])
                print(f"{sport} {spot} {wind} kn: Brettmitte {r['cm']} cm über dem Wasser, {r['v']} km/h, höchstens {r['max']}")
                if r["n"] < 40 or not lo <= r["cm"] <= hi or r["max"] > vmax:
                    errors.append(f"{sport} {spot} {wind} kn: Lage oder Tempo passt nicht {r}")
            for sport, spot, wind in (("wind", "reschensee", 18), ("wind", "reschensee", 25), ("wind", "brouwersdam", 25), ("wing", "reschensee", 25), ("wing", "brouwersdam", 25)):
                r = page.evaluate(SPRUNG, [sport, spot, wind])
                print(f"Sprung {sport} {spot} {wind} kn: {r['h']} m hoch, {r['t']} s, Bug bis {r['nose']}°, bei der Landung {r['end']}°, Absprung nach {r['wait']} s")
                if r["fall"] or not 0.4 <= r["h"] < 6 or r["nose"] < 15 or r["end"] > r["nose"] * 0.8 or r["wait"] > 0.32 or r["swing"] < 0.1:
                    errors.append(f"Sprung {sport} {spot} {wind} kn: {r}")
            for spot, wind in (("reschensee", 12), ("reschensee", 18), ("brouwersdam", 18), ("brouwersdam", 25)):
                ohne, mit = (page.evaluate(PUMPEN, [spot, wind, k, ""]) for k in (False, True))
                print(f"Wing {spot} {wind} kn: beim Start Foil {mit['start']} cm unter Wasser, mit Pumpen nach {mit['fly']} s bei {mit['vfly']} km/h auf dem Foil, ohne Knopf {'nach ' + str(ohne['fly']) + ' s' if ohne['fly'] else 'gar nicht'}, Wing schwingt {mit['hub']} cm")
                if mit["start"] < 60 or mit["board"] > 6 or mit["v0"] > 12 or not 1.5 < mit["fly"] < 12 or not 13 < mit["vfly"] < 26 or mit["hub"] < 12 or mit["sturz"] or ohne["sturz"] or wind == 12 and 0 < ohne["fly"] < mit["fly"] + 2:
                    errors.append(f"Wing {spot} {wind} kn: Start passt nicht {mit} {ohne}")
            for spot, wind in (("reschensee", 25), ("brouwersdam", 25), ("reschensee", 33), ("brouwersdam", 33)):
                voll, klug = (page.evaluate(PUMPEN, [spot, wind, False, k]) for k in ("voll", "klug"))
                for _ in range(2):  # in der Brandung kann ihn eine Welle rausheben, bevor er zu schnell ist. Hier geht es um das Tempo, also noch einmal
                    frueh = voll["sturz"] and not 0 < voll["warn"] < voll["t"] - 1
                    if spot == "brouwersdam" and (frueh or klug["sturz"]): klug = page.evaluate(PUMPEN, [spot, wind, False, "klug"])
                    if spot == "brouwersdam" and frueh: print(f"  {spot} {wind} kn: Welle hebt ihn nach {voll['t']} s raus, neuer Versuch"); voll = page.evaluate(PUMPEN, [spot, wind, False, "voll"])
                print(f"Wing {spot} {wind} kn mit Gewicht ganz hinten: {voll['max']} km/h, Warnung nach {voll['warn']} s, nach {voll['t']} s {voll['sturz'] or 'kein Sturz'}, Foil {-voll['luft']} cm in der Luft. Mit Gewicht nach vorn bei der Warnung: {klug['sturz'] or 'kein Sturz'}")
                if voll["sturz"] != "Foil aus dem Wasser" or voll["luft"] > (8 if spot == "brouwersdam" and wind == 33 else 5) or not 0 < voll["warn"] < voll["t"] - 1 or klug["sturz"]:  # im Sturm in der Brandung liegt der Flügel beim Aushebeln je nach Wellenphase bis gut 6 cm tief, gemessen über viele Phasen
                    errors.append(f"Wing {spot} {wind} kn: Aushebeln passt nicht {voll} {klug}")
            page.evaluate("dispatchEvent(new Event('resize'))")
        if ARGS.teil in (None, "stall"):
            page.evaluate("T.R.setPixelRatio(1), T.R.setSize(64, 36, false)"); L = lambda *a: page.evaluate(STALL, list(a))
            for wind in (12, 18, 25, 33):
                r = L("normal", wind, "freeride"); print("Fahrt mit straffen Leinen:", wind, r)
                if r["n"] or r["lose"] > 0.6 or r.get("nan"): errors.append(f"Stall ohne Grund {wind} kn: {r}")
            r = L("vorwind", 12, "freeride"); print("Bei wenig Wind auf den Kite zu:", r)
            if not 1 <= r["n"] <= 6 or r["lose"] < 1 or r.get("nan"): errors.append(f"Vorwind bei 12 kn: {r}")
            t = {k: L("zeit", 18, k)["t"] for k in ("freeride", "wave", "c", "matte")}; print("Stall nach Sekunden mit losen Leinen:", t)
            if not t["wave"] > t["freeride"] > t["c"] > t["matte"] > 0.5: errors.append(f"Stallzeiten: {t}")
            for wind, kite in ((12, "freeride"), (18, "matte"), (25, "c"), (18, "wave"), (25, "freeride")):
                for art in ("front", "back"):
                    rr = [L(art, wind, kite, n) for n in (180, 260, 340)]; print("Gerettet:", art, wind, kite, rr) # bei wenig Wind reicht es nicht in jeder Böe, in den meisten schon
                    if any(r.get("nan") or not r["wieder"] for r in rr): errors.append(f"Rettung {art} {wind} {kite}: {rr}")
                    rr.sort(key=lambda r: r["ende"] != "gefangen"); r = rr[1]
                    if r["ende"] != "gefangen" or not 0.6 <= r["sek"] < 5 or r["sag"] < 1 or not r["tiefer"] or not r["wieder"] or r["ruck"] < 200 or r.get("nan"): errors.append(f"Rettung {art} {wind} {kite}: {r}")
        if ARGS.teil in (None, "kitestart"): # Lehrbuch: auf den Rücken, zum Rand krabbeln, dort hochfliegen. Beim Höhelaufen steht der Kite 35 bis 40° hoch
            page.evaluate("T.SPOTS.reschensee.wind = 0.12"); zeit = {}
            for wind, art, lenk, kite, board in ((18, "front", 0, "freeride", "twintip"), (18, "front", 1, "freeride", "twintip"), (12, "front", 0, "freeride", "twintip"), (12, "back", 1, "matte", "twintip"), (12, "back", 0, "freeride", "foil"), (25, "back", 0, "c", "direct"), (33, "front", 0, "wave", "twintip")):
                L = page.evaluate(KITESTART, [wind, art, lenk, kite, board]); print(f"Kitestart {wind} kn {art} {kite} {board}{' mit Lenken' if lenk else ''}: {L}"); zeit[wind, lenk, kite] = max(r["sek"] for r in L)
                for r in L:
                    if r["ruck"] > 6 or r["wieder"] or r["taucht"] < (-0.75 if wind >= 25 else -0.5) or r["sturz"] or r["nan"] or not 2 < r["sek"] < (9.5 if wind == 12 else 6.5): errors.append(f"Kitestart {wind} kn {art} {kite} {board}: {r}")
            if not zeit[18, 1, "freeride"] < zeit[18, 0, "freeride"] < zeit[12, 0, "freeride"]: errors.append(f"Kitestart: Dauer {zeit}")
            for fall in (["reschensee", 18, "twintip", "freeride"], ["brouwersdam", 25, "direct", "c"], ["lauterbourg", 12, "foil", "matte"]):
                r = page.evaluate(STARTRAND, fall); print(f"Kitestart mitten im Manöver {fall}: {r}")
                for k, x in r.items():
                    if not (x["v"] or 0) > 18 or not (60 <= x["kurs"] <= 100 or x["welle"] and 130 <= x["kurs"] <= 165) or x["seite"] != -1 or not 25 < x["hoch"] < 60 or x["fall"] or x["haengt"]: errors.append(f"Kitestart {fall} {k}: {x}")
            for wind, kite in ((12, "freeride"), (18, "freeride"), (18, "matte"), (25, "c"), (33, "freeride")):
                r = page.evaluate(KITEHOCH, [wind, kite]); print(f"Kitehöhe {wind} kn {kite}: Halbwind {r['halb']}°, gegen den Wind {r['luv']}°, losgelassen {r['los']}°, Höhe {r['hoehe']} km/h, lose {r['lose']}")
                if not 33 <= r["luv"] <= 42 or r["hoehe"] < (3 if wind == 12 else 6) or r["lose"]: errors.append(f"Kitehöhe {wind} kn {kite}: {r}")
        if ARGS.teil in (None, "wasserstart"):
            page.evaluate("T.SPOTS.reschensee.wind = 0.12")
            for wind, kite, board, spot in ((18, "freeride", "twintip", "reschensee"), (12, "freeride", "twintip", "reschensee"), (12, "freeride", "foil", "reschensee"), (25, "matte", "direct", "brouwersdam"), (33, "c", "twintip", "brouwersdam"), (18, "wave", "direct", "lauterbourg")):
                L = page.evaluate(WASSERSTART, [wind, kite, board, spot]); print(f"Wasserstart {wind} kn {kite} {board} {spot}: {L}")
                for r in L:
                    if not 0.8 < r["sitzt"] < (3 if wind == 12 else 2.4) or r["vsitz"] > 11 or r["unten"] < -0.5 or r["hoch0"] < 65 or r["gegen"] > -0.05 or not 100 <= r["kurs"] <= 125 or r["v4"] < (12 if board == "foil" else 15 if wind == 12 else 20) or not 78 <= r["ende"] <= 100 or r["wieder"]: errors.append(f"Wasserstart {wind} kn {kite} {board} {spot}: {r}")
        if ARGS.teil in (None, "groesse"): # Lehrbuch S. 11 und 31: Zu groß zieht nach Lee und reißt in Böen um, zu klein braucht mehr „Power“
            page.evaluate("T.R.setPixelRatio(1), T.R.setSize(64, 36, false)"); mittel = lambda l: {**l[0], **{n: round(sum(y[n] for y in l) / len(l), 2) for n in ("v", "luv", "zug", "sek")}, "sturz": next((y["sturz"] for y in l if y["sturz"]), ""), "ring": max(y["ring"] for y in l), "warnt": max(y["warnt"] for y in l)} # eine einzelne Fahrt streut mit den Böen
            for wind, kite, board in ((12, "freeride", "twintip"), (12, "freeride", "foil"), (18, "freeride", "twintip"), (25, "matte", "direct"), (25, "freeride", "twintip"), (33, "freeride", "twintip"), (33, "c", "twintip")):
                L = lambda size, art: mittel([page.evaluate(GROESSE, [wind, size, art, kite, board, spot]) for spot in {"halb": ["brouwersdam"] * (5 if wind == 33 else 3 if size == "gross" and wind > 18 else 1), "lenkt": ["brouwersdam"], "luv": ["reschensee"] * 5, "power": ["reschensee"] * 3}[art]]); r = {s: {a: L(s, a) for a in ("halb", "luv", "power") + (("lenkt",) if s == "gross" else ())} for s in ("klein", "passt", "gross")}; k, p, g = r["klein"], r["passt"], r["gross"]; F = []
                for s, x in r.items(): print(f"Kitegröße {wind} kn {kite} {board} {x['halb']['qm']} m²: " + ", ".join(f"{a} {y['v']} km/h, Luv {y['luv']}, {y['zug']} N, Ring {y['ring']}" + (f", {y['sturz']} nach {y['sek']} s" if y["sturz"] else "") for a, y in x.items()))
                if any(y.get("nan") for x in r.values() for y in x.values()): F.append("keine Zahl")
                if not k["halb"]["zug"] < 0.93 * p["halb"]["zug"] or not g["halb"]["zug"] > 1.05 * p["halb"]["zug"]: F.append("Zug wächst nicht mit der Größe")
                if k["halb"]["sturz"] or k["luv"]["sturz"] or p["halb"]["sturz"] or p["halb"]["ring"] or k["halb"]["ring"]: F.append("klein oder passend stürzt ohne Power")
                if not k["halb"]["v"] < p["halb"]["v"] or k["halb"]["v"] < 0.75 * p["halb"]["v"] or k["power"]["v"] < k["halb"]["v"] + 3: F.append("klein: Tempo")
                hoehe = lambda s, a="luv": r[s][a]["luv"] / p["luv"]["luv"]; grenzen = {12: ((0.45, 0.93), (0.9, 1.4)), 18: ((0.6, 0.95), (0.7, 0.97)), 25: ((0.8, 1.15), (0.4, 0.85)), 33: ((0.8, 1.15), (0.3, 0.75))}[wind]
                for s, (lo, hi) in zip(("klein", "gross"), grenzen):
                    if not lo <= hoehe(s) <= hi: F.append(f"{s}: Höhe {hoehe(s):.2f} statt {lo} bis {hi}")
                if wind > 12 and not k["power"]["sek"] > p["power"]["sek"] > g["power"]["sek"]: F.append("Power hält nicht umso länger, je kleiner der Kite ist")
                if wind <= 18 and g["halb"]["sturz"] or wind == 12 and g["halb"]["ring"] > 0.1 or wind == 33 and g["halb"]["sturz"] != "Vom Kite umgerissen" or wind == 25 and not g["halb"]["warnt"]: F.append("groß: Böen")
                if g["lenkt"]["sturz"] or g["luv"]["sturz"]: F.append("groß: Gegenlenken hilft nicht")
                errors += [f"Kitegröße {wind} kn {kite} {board}: {f}" for f in F]
        if ARGS.teil in (None, "landung"):
            page.evaluate("T.R.setPixelRatio(1), T.R.setSize(64, 36, false)"); L = lambda *a: page.evaluate(LANDUNG, list(a)); ges = stalls = 0
            for a in [(s, w, k, l, None) for s, w, k in (("gold", 12, "matte"), ("gold", 18, "matte"), ("gold", 25, "freeride"), ("gold", 25, "matte"), ("lauterbourg", 18, "matte"), ("lauterbourg", 25, "wave"), ("lauterbourg", 33, "c"), ("brouwersdam", 18, "freeride")) for l in ("0", "luv")] + [("gold", 18, "freeride", "0", "b"), ("gold", 25, "freeride", "0", "l")]:
                r = L(*a); ges += r["n"]; stalls += r["stall"]; print("Nach dem Sprung:", a, r)
                if r["n"] < 4 or r["stall"] > 1 or r["wasser"] or r.get("nan"): errors.append(f"Stall nach dem Sprung {a}: {r}")
            print(f"{stalls} Stalls nach {ges} normalen Sprüngen")
            if stalls > ges * 0.03: errors.append(f"Zu viele Stalls nach dem Sprung: {stalls} von {ges}")
        if ARGS.teil in (None, "druck"):
            for spot, wind in (("reschensee", 18), ("reschensee", 25), ("brouwersdam", 25), ("gold", 33)):
                nie, zug, dauer, bremse = (page.evaluate(DRUCK, [spot, wind, k]) for k in ("nie", "zug", "dauer", "bremse"))
                if spot == "brouwersdam": # in den steilen Wellen entscheidet beim einzelnen Versuch der Zufall: fünf Paare, es zählt der Median, und höchstens zwei dürfen stürzen
                    paare = [(nie, zug)] + [tuple(page.evaluate(DRUCK, [spot, wind, k]) for k in ("nie", "zug")) for _ in range(4)]; print(f"Pumpen {spot} {wind} kn, fünf Paare: Hub {[z['hub'] - n['hub'] for n, z in paare]} cm, Stürze {sum(z['sturz'] > 0 for _, z in paare)}")
                    if sum(z["sturz"] > 0 for _, z in paare) > 2 or sum(n["sturz"] > 0 for n, _ in paare) > 1: errors.append(f"Pumpen {spot} {wind} kn: zu viele Stürze {paare}")
                    ganz = sorted((a for a in paare if not a[0]["sturz"] and not a[1]["sturz"]), key=lambda a: a[1]["hub"] - a[0]["hub"]) or paare; nie, zug = ganz[len(ganz) // 2]
                print(f"Pumpen {spot} {wind} kn: Foil nach {zug['fly']} s. Kurze Züge {zug['kmh']} statt {nie['kmh']} km/h, Foil {zug['hub'] - nie['hub']} cm höher. Dauerpumpen: Warnung nach {dauer['warn']} s, Foil raus und {dauer.get('hang')} s später Sturz nach {dauer['sturz']} s, Board bremst um {dauer.get('brems')} km/h, Kopf {dauer['vor']} cm vor der Hüfte. Mit Gewicht nach vorn {'Sturz' if bremse['sturz'] else 'kein Sturz'}")
                if not zug["sichtbar"] or nie["sturz"] or zug["sturz"] or bremse["sturz"] or zug["kmh"] <= nie["kmh"] or zug["hub"] < nie["hub"] + 8 or dauer["msg"] != "Foil aus dem Wasser" or "gepumpt" not in dauer["tip"] or not 1.2 < dauer["sturz"] - dauer["warn"] < 8 or dauer["vor"] < 30 or not dauer["hang"] <= 0.3 or dauer["brems"] < 10 or dauer["ring"] < 0.9 or not dauer["wieder"] or any(r["gehalten"] for r in (nie, zug, dauer, bremse)):
                    errors.append(f"Pumpen {spot} {wind} kn: {nie} {zug} {dauer} {bremse}")
            for spot, wind, hoch in (("reschensee", 18, 0), ("gold", 25, 0), ("brouwersdam", 25, 3), ("brouwersdam", 33, 3)):
                r = page.evaluate(RAUS, [spot, wind])
                print(f"Foil in Wellen {spot} {wind} kn, 90 s ohne Pumpen: {r['n']} mal ganz draußen, höchstens {r['lang']} s am Stück, {r['sturz']} Stürze")
                if r["lang"] > 0.25 or r["sturz"] > hoch:
                    errors.append(f"Foil in Wellen {spot} {wind} kn: {r}")
        if ARGS.teil in (None, "neu"): # „Das ist neu“: nur wer das Spiel kennt und einen Eintrag noch nicht gelesen hat, bekommt ihn gezeigt, und nur einmal
            r = page.evaluate("""async () => { const alt = { ...localStorage }, o = {}, b = document.getElementById('blatt'), warte = () => new Promise(r => setTimeout(r, 900)); localStorage.clear(); o.erstesMal = !T.zeigeNeu() && localStorage.getItem('luv-neu') > 0; await warte(); o.nichtsDa = b.hidden;
              localStorage.clear(); localStorage.setItem('luv-cfg', '{}'); o.kenntEs = T.zeigeNeu(); await warte(); o.blatt = !b.hidden && b.querySelector('h1').textContent === 'Das ist neu'; o.zeilen = b.querySelectorAll('ol li').length; o.text = b.querySelector('ol li')?.textContent.slice(0, 60); b.querySelector('button').click(); o.zu = b.hidden;
              o.nurEinmal = !T.zeigeNeu(); localStorage.setItem('luv-neu', '0'); o.nachUpdate = T.zeigeNeu(); await warte(); b.querySelector('button').click(); localStorage.clear(); for (const k in alt) localStorage.setItem(k, alt[k]); return o; }"""); print("Das ist neu:", r)
            if not (r["erstesMal"] and r["nichtsDa"] and r["kenntEs"] and r["blatt"] and r["zeilen"] >= 1 and r["zu"] and r["nurEinmal"] and r["nachUpdate"]): errors.append(f"Das ist neu: {r}")
        if ARGS.teil in (None, "grafik"):
            page.evaluate("T.R.setPixelRatio(1), T.R.setSize(64, 36, false)"); r = page.evaluate(GRAFIK); print("Grafik:", r); soll = {"niedrig": (240, 256, 500, 0, False), "mittel": (240, 256, 1000, 0, False), "hoch": (480, 512, 1500, 1, True), "ultra": (640, 1024, 2600, 1, True)}
            for n, x in r["stufen"].items():
                if (x["netz"], x["schaum"], x["gischt"], x["spiegel"], x["glanz"]) != soll[n] or x["gl"] or not x["endlich"] or x["welle"] > 0.36 or (x["welle"] == 0) != (n == "niedrig") or any(not 40 < h < 235 for h in x["hell"].values()): errors.append(f"Grafik {n}: {x}")
            if r["tief"][0] != "niedrig" or r["tief"][1] > 0.7 or r["hoch"][0] != "niedrig" or r["handy"] != ["mittel", 1] or r["rechner"] != "hoch": errors.append(f"Automatik: {r}")
        if ARGS.teil in (None, "tageslauf"):
            page.evaluate("T.R.setPixelRatio(1), T.R.setSize(64, 36, false)"); r = page.evaluate(TAGESLAUF); print("Tageslauf:", r)
            if r["nan"] or r["sprung"] > 0.05 or max(r["el"]) < 45 or min(r["el"]) > 0 or not r["amb"][0] > 0.4 or not r["amb"][1] > 1.4 or not r["neu"] or not r["fest"]: errors.append(f"Tageslauf: {r}")
        if ARGS.teil in (None, "wetter"):
            page.evaluate("T.R.setPixelRatio(1), T.R.setSize(64, 36, false)"); r = page.evaluate(WETTER); print("Wetter:", r)
            if r["nan"] or r["sprung"] > 0.05 or r["si"][0] != 3.6 or r["si"][1] > 1.2 or r["regen"] != [0, 1] or r["sicht"] != [False, True] or r["dunst"] < 3 or not 1.07 < r["front"] < 1.3 or r["sturm"] > r["sonne"] + 2 or not r["fest"] or not r["dauer"]: errors.append(f"Wetter: {r}")
        if ARGS.teil in (None, "bildrate"):
            page.evaluate("T.R.setPixelRatio(1), T.R.setSize(64, 36, false)")
            M = {}
            for hz in (30, 60, 144):
                page.reload(); page.wait_for_function("window.T", timeout=60000); page.evaluate("T.R.setPixelRatio(1), T.R.setSize(64, 36, false)"); r = M[hz] = page.evaluate(BILDRATE, hz); print(f"Bildrate {hz}:", r)
                if not r["rein"] or r["ruck"] > 3: errors.append(f"Bildrate {hz}: {r}")
            for sport in ("wind", "kite", "wing"):
                w = [M[hz][sport][2:] for hz in M]; weit = max(abs(a - b) for u in w for v in w for a, b in zip(u, v))
                if weit > 0.6: errors.append(f"Bildrate {sport}: {weit:.1f} m auseinander {w}") # höchstens ein Rechenschritt Unterschied je Fahrt
        if ARGS.teil in (None, "gewicht"):
            for spot, wind in (("reschensee", 18), ("reschensee", 25), ("gold", 25)):
                r = page.evaluate(GEWICHT, [spot, wind]); m, vo, gv, hi, gh = (r[k] for k in ("mitte", "vorn", "ganzvorn", "hinten", "ganzhinten"))
                print(f"Gewicht {spot} {wind} kn: Mitte {m['h']} cm hoch mit {m['v']} km/h, halb vorn {vo['h']} cm, ganz vorn {gv['h']} cm und {gv['v']} statt {gv['v0']} km/h, halb hinten {hi['h']} cm mit {hi['v']} km/h, ganz hinten Warnung nach {gh['warn']} s und Sturz nach {gh['sturz']} s. Nach 1 s hebt das Gewicht das Foil um {round(hi['go1'] * 100)} cm (halb) und {round(gh['go1'] * 100)} cm (ganz). Abheben bei {r['ab']['v']} km/h, mit Gewicht hinten bei {r['abHinten']['v']} km/h, mit Gewicht vorn {'gar nicht' if not r['abVorn']['t'] else 'doch'}")
                if (m["sturz"] or vo["sturz"] or gv["sturz"] or hi["sturz"] or not 35 <= m["h"] <= 65 or vo["h"] > m["h"] - 10 or not gv["auf"] or gv["v"] > gv["v0"] - 4 or hi["h"] < m["h"] + 10 or hi["v"] < m["v"] - 1 or vo["v"] > hi["v"] or not gh["sturz"] or not 1 < gh["sturz"] < 9 or not 0 < gh["warn"] < gh["sturz"] - 0.4 or "Gewicht hinten" not in gh["tip"] or gh["go1"] < hi["go1"] * 1.6 or hi["go1"] < 0.1 or gh["ring"] < 0.75 or m["ring"] > 0.7
                        or not r["ab"]["t"] or not r["abHinten"]["t"] or r["abHinten"]["v"] > r["ab"]["v"] - 1 or r["abVorn"]["t"] or vo["hueft"] < m["hueft"] + 0.05 or hi["hueft"] > m["hueft"] - 0.05 or vo["marke"] < 0.4 or hi["marke"] > -0.4):
                    errors.append(f"Gewicht {spot} {wind} kn: {r}")
        if ARGS.teil in (None, "foilluft"):
            for a in (["wing", 18, {}], ["kite", 12, {"board": "foil"}]):
                r = page.evaluate(FOILLUFT, a); print("Foil an der Luft:", a, r)
                if not r["oben"] or r["nase"] < r["eben"] + 0.02 or not 0.35 < r["h"] < 0.65 or r["raus"][0] != "Foil aus dem Wasser" or r["raus"][1] > 0.5 or r["kurz"][0] or not r["kurz"][2]: errors.append(f"Foil an der Luft {a}: {r}")
                if "kurve" in r and (r["kurveSturz"] or r["tief"] < 0.05 or r["kurve"] > r["h"] + 0.08 or r["lage"] > 0.5 and r["kurve"] > r["h"] - 0.1): errors.append(f"Foil in der Kurve {a}: {r}")
        if ARGS.teil in (None, "antritt"):
            for sport, spot, wind, t in (("wind", "reschensee", 25, 4.5), ("wind", "brouwersdam", 33, 4.5), ("wing", "reschensee", 25, 5), ("wing", "brouwersdam", 33, 5)):
                r = page.evaluate(ANTRITT, [sport, spot, wind])
                print(f"Antritt {sport} {spot} {wind} kn: 35 km/h nach {r['t35']} s, dreht {r['dreh']}°/s, Kamera {r['nah']} m dahinter bei {r['fov']}° Bildwinkel, {r['n']} Sprünge bis {r['hoch']} m, höchstens {r['top']} km/h")
                if not 0 < r["t35"] < t or r["dreh"] < 50 or r["n"] < 10 or not 1.5 < r["hoch"] < 9 or r["top"] > 78 or r["nah"] > 7: errors.append(f"Antritt {sport} {spot} {wind} kn: {r}")
        for teil in ("halsen", "halsen2"):
            if ARGS.teil not in (None, teil): continue
            for sport, spot, wind in ((("wind", "reschensee", 18), ("wind", "reschensee", 25), ("wind", "gold", 25)) if teil == "halsen" else (("wing", "reschensee", 12), ("wing", "reschensee", 18), ("wing", "gold", 25))):
                r = page.evaluate(HALSE, [sport, spot, wind])
                for h in r["out"]:
                    print(f"Halse {sport} {spot} {wind} kn: {h['v0']} → {h['min']} km/h, neue Seite nach {h['schift']} s, Füße nach {h['fuss']} s, fertig nach {h['end']} s, {'Wing' if sport == 'wing' else 'Segel'} dreht höchstens {h['dreh']} rad/s, Hand höchstens {round(h['arm'] * 100)} cm daneben" + (f", Foil {h['foil']}" if sport == "wing" else ""))
                    if not h["ok"] or not h["end"] or h["dreh"] > 14 or h["arm"] > 0.2 or (h["fuss"] < h["schift"] + 0.7 if sport == "wing" else h["fuss"] > h["schift"] + 0.1) or wind == 25 and h["min"] < 20: errors.append(f"Halse {sport} {spot} {wind} kn: {h}")
                if not r["ab"]["ok"] or r["ab"]["q"] < 0.05: errors.append(f"Halse {sport} {spot} {wind} kn abgebrochen: {r['ab']}")
        if ARGS.teil in (None, "wingwende"):
            for spot, wind in (("reschensee", 12), ("reschensee", 18), ("gold", 25), ("reschensee", 33)):
                hs = [h for _ in range(3 if wind == 33 else 1) for h in page.evaluate(WINGWENDE, [spot, wind])]; ganz = [h for h in hs if h["ok"] and not h["luft"] and h["foil"] > 0]
                if len(ganz) < (9 if wind == 33 else 4): errors.append(f"Wende Wing {spot} {wind} kn: nur {len(ganz)} von {len(hs)} gelingen {hs}") # im Sturm wirft ihn ab und zu eine Welle aus der Wende
                if wind == 33 and sum(h["foil"] < 0.4 for h in ganz) > len(ganz) / 2: errors.append(f"Wende Wing {spot} {wind} kn: setzt zu oft auf {ganz}") # einzelne Wellen treffen das Board, meist bleibt er oben
                for h in ganz:
                    print(f"Wende Wing {spot} {wind} kn:", h)
                    if not h["ok"] or not h["wind"] or h["lee"] or not 1.5 < h["end"] < 5 or h["fuss"] < h["end"] + 0.5 or h["dreh"] > 14 or h["arm"] > 0.25 or h["pts"] <= 0 or h["luft"] or 12 < wind < 30 and h["foil"] < 0.5: errors.append(f"Wende Wing {spot} {wind} kn: {h}")
            SOLL = {"w": (True, False, True, False, 150), "dj": (True, True, False, False, 180), "k": (False, True, True, False, 250), "hi": (True, True, False, True, 100), "ho": (True, True, False, False, 100), "fi": (False, False, False, True, 40), "fo": (False, False, False, False, 40), "wo": (True, False, True, False, 180)} # neue Seite, vor dem Wind, im Wind, danach Toeside, Punkte
            for wind in (18, 25):
                for h in page.evaluate(WINGTECH, [wind]):
                    neu, lee, luv, toe, pts = SOLL[h["id"]]; print(f"Wing {h['id']} {wind} kn: {h}")
                    if (not h["ok"] or h["falsch"] or h["sturz"] or h["neu"] != neu or h["lee"] != lee or h["luv"] != luv or h["tw"] != toe or h["toeside"] != toe or h["pts"] not in (pts, 80 if h["id"] == "k" else round(pts * 0.4), 60) or h["pts"] != pts and h["foil"] > 0.5
                            or not h["end"] or h["end"] > 7 or h["arm"] > 0.25 or h["id"] == "k" and not 5.6 < h["dreh"] < 7 or h["id"][0] == "f" and (h["end"] > 1 or h["min"] < h["v0"] - 3)):
                        errors.append(f"Wing {h['id']} {wind} kn: {h}")
            r = page.evaluate(WINGKNOPF); print("Wende-Knopf beim Wingen:", r)
            if not all(r.values()): errors.append(f"Wende-Knopf beim Wingen: {r}")
        if ARGS.teil in (None, "windwende"):
            SOLL = {"w": (True, False, True, 120), "ht": (True, False, True, 220), "hp": (True, True, False, 100), "dj": (True, True, False, 180), "k": (False, True, True, 250)} # neue Seite, vor dem Wind, im Wind, Punkte
            for wind, spot in ((18, "reschensee"), (25, "gold")):
                r = page.evaluate(WINDTECH, [wind, spot])
                if r["lahm"]: errors.append(f"Windsurfen {wind} kn: Duck Jibe geht ohne Fahrt")
                for h in r["out"]:
                    neu, lee, luv, pts = SOLL[h["id"]]; print(f"Windsurfen {h['id']} {wind} kn: {h}")
                    if not h["ok"] or h["sturz"] or h["neu"] != neu or h["lee"] != lee or h["luv"] != luv or h["pts"] != pts or not h["fuss"] or not 1.5 < h["end"] < 7 or h["min"] < 8 or h["rigg"] > 14 or h["arm"] > 0.25 or h["id"] == "k" and not 5.6 < h["dreh"] < 7: errors.append(f"Windsurfen {h['id']} {wind} kn: {h}")
        if ARGS.teil in (None, "schlaufen"):
            for board in ("twintip", "direct"):
                r = page.evaluate(SCHLAUFEN, board); print(f"Füße auf dem {board}:", r)
                if len(r) < 4 or any(not t["ok"] or t["weg"] > 0.05 for t in r): errors.append(f"Füße lösen sich vom {board}: {r}")
        if ARGS.teil in (None, "kurse"):
            page.evaluate("T.R.setPixelRatio(1), T.R.setSize(64, 36, false)")
            for sport, wind in (("wind", 18), ("wind", 25), ("wing", 18), ("wing", 25)):
                hoch, halb, raum = page.evaluate(KURSE, [sport, wind, [50, 90, 112]]); print(f"Kurse {sport} {wind} kn: hart am Wind {hoch}, Halbwind {halb}, Raumwind {raum} km/h")
                if not hoch < halb * 0.8 or raum < halb * (1.03 if sport == "wind" else 0.97): errors.append(f"Kurse {sport} {wind} kn: {hoch} {halb} {raum}")
        if ARGS.teil in (None, "wenden", "wenden2"):
            new = {"hi": True, "ho": True, "w": True, "wr": True, "fi": False, "fo": False}
            for wind, spot in {"wenden": WENDE_FAHRTEN[:2], "wenden2": WENDE_FAHRTEN[2:]}.get(ARGS.teil, WENDE_FAHRTEN):
                rs = page.evaluate(WENDEN, [wind, spot])
                print(f"Seitenwechsel {wind} kn: " + ", ".join(f"{r['id']} {r['t']} s danach {r['kmh']} km/h" for r in rs))
                for r in rs:
                    if not r["ok"] or r["seite"] == new[r["id"]] or r["sw"] != (r["id"] in ("hi", "wr", "fi")) or r["t"] > 5 or r["pts"] <= 0 or r["sturz"] or r["luft"] or r["bad"] or not r["halt"] or r["kmh"] < 12:
                        errors.append(f"Seitenwechsel {wind} kn: {r}")
        if ARGS.teil in (None, "gleitwende"):
            for wind, spot in ((12, "reschensee"), (18, "reschensee"), (25, "gold")): # aus der angefangenen Halse heraus gewählt: erst an den Wind, dann bremsen
                r = page.evaluate(GLEITWENDE, [wind, spot, 0, True]); print(f"Wende aus der Halse {wind} kn: {r}")
                if not r["ok"] or r.get("sturz") or r["lee"] > 70 or not 112 <= r["hoch"] <= 145 or r["still"] > 5 or not r["ende"] or r["ende"] > 6.5 or r["ruck"] > 16 or not r["seite"] or r["sw"] or not r["haltung"] or r["v8"] < 15: errors.append(f"Wende aus der Halse {wind} kn: {r}")
            for wind, spot, bug in ((12, "reschensee", 0), (12, "reschensee", 1), (18, "reschensee", 0), (18, "reschensee", 1), (25, "reschensee", 0), (33, "reschensee", 1), (18, "brouwersdam", 0), (25, "gold", 0)):
                r = page.evaluate(GLEITWENDE, [wind, spot, bug]); flach = spot == "reschensee"; print(f"Wende {wind} kn {spot} Bug {bug}: {r}")
                if not r["ok"] or r.get("sturz") or not 112 <= r["hoch"] <= 145 or r["still"] > (7 if wind == 33 else 5) or not 1 < r["tStill"] < 3.5 or abs(r["uhr"]) > 25 or not 2 < r["ende"] < 5.5 or r["achse"] > 120 or r["kamera"] > 130 or r["ruck"] > (9 if flach else 14) or flach and r["luft"] > 0.35 or r["lose"] > 0.6 or r["luv"] < -1 or r["v3"] < 16 or r["v8"] < 0.6 * r["v0"] or not r["seite"] or r["sw"] or not r["haltung"] or r["pts"] < 120: errors.append(f"Wende {wind} kn {spot} Bug {bug}: {r}")
        for teil, wind in (("material", 18), ("material2", 25)):
            if ARGS.teil not in (None, teil): continue
            M = {}
            for board in ("twintip", "direct"):
                for kite in ("freeride", "wave", "c", "matte"):
                    m = M[kite, board] = page.evaluate(MATERIAL, [kite, board, wind])
                    print(f"{wind} kn {kite} {board}, {m['qm']} m²: halber Wind {m['halb']} km/h, am Wind {m['hoch']}° mit {m['hkmh']} km/h, Sprung {m['sprung']} m und {m['luft']} s, Loop {m['runde']} s")
                    if m["bad"] or m["sturz"] or m["loop"] < 2 or m["landung"] != 10 or not 25 <= m["halb"] <= 75 or not 50 <= m["hoch"] <= 80 or not 2 <= m["sprung"] <= 22: errors.append(f"Material {wind} kn {kite} {board}: {m}")
            for board in ("twintip", "direct"): # Unterschiede müssen spürbar sein
                f, w, c, k = (M[q, board] for q in ("freeride", "wave", "c", "matte"))
                if not (w["runde"] < c["runde"] < f["runde"] < k["runde"] and k["hoch"] <= f["hoch"] - 2 and w["luft"] < f["luft"] < k["luft"]): errors.append(f"Material {wind} kn {board}: Kites unterscheiden sich nicht wie erwartet")
        if ARGS.teil in (None, "material"): # alte Einstellungen ohne Kite und Board, aber noch mit „bar“ laden, Unbekanntes fällt auf den Standard zurück, die Wahl bleibt gespeichert. Erst ins Menü, denn in der Fahrt speichert das Spiel beim Verlassen der Seite
            laden = lambda c: page.evaluate("c => T.menu() || c && localStorage.setItem('luv-cfg', JSON.stringify(c))", c) or page.reload() and None or page.wait_for_function("window.T", timeout=60000) and page.evaluate("[T.cfg.kite, T.cfg.board, T.cfg.size, T.cfg.wind, T.craft.kite.art, !!T.craft.direct].join()")
            alt = {"sport": "kite", "spot": "reschensee", "wind": 25, "dir": None, "light": "tag", "bar": "profi", "size": "gross", "start": "wasser"}
            for c, soll in ((alt, "freeride,twintip,gross,25,freeride,false"), ({**alt, "kite": "drachen", "board": 7}, "freeride,twintip,gross,25,freeride,false"), ({**alt, "kite": "matte", "board": "direct"}, "matte,direct,gross,25,matte,true")):
                ist = laden(c); print("Gespeichert:", ist)
                if ist != soll: errors.append(f"Einstellungen laden: {ist} statt {soll}")
            for c, soll in (({**alt, "sport": "surf", "spot": "fluss"}, "kite,lauterbourg"), ({**alt, "sport": "sup", "sup": "foil"}, "kite,reschensee")): # Surfen, SUP und die Flusswelle gibt es nicht mehr
                laden(c); ist = page.evaluate("[T.cfg.sport, T.cfg.spot].join()")
                if ist != soll: errors.append(f"Einstellungen mit {c['sport']} laden: {ist} statt {soll}")
            laden(alt)
            page.evaluate("document.getElementById('load')?.remove(), T.menu(), T.wizard.show('mat')"); page.click("[data-v=wave]"); page.click("[data-v=twintip]"); ist = laden(None)
            if not ist.startswith("wave,twintip"): errors.append(f"Wahl im Menü nicht gespeichert: {ist}")
            page.evaluate("Object.assign(T.cfg, { kite: 'freeride', size: 'passt', wind: 18 }), T.setup()")
        for teil, von, bis in (("direkt", 0, 14), ("direkt2", 14, 99)):
            if ARGS.teil not in (None, teil): continue
            n, bad, ende = 0, [], min(bis, page.evaluate("T.TRICKS.direct.length"))
            for a in range(von, ende, 5):
                r = page.evaluate(ALLETRICKS, [a, min(a + 5, ende), "direct"]); n += r["n"]; bad += r["bad"]
            print(f"Directional: {n} Tricks gelandet" + (f", Fehler: {bad}" if bad else "")); errors += [f"Directional {b}" for b in bad]
        if ARGS.teil in (None, "direkt3"):
            soll = {"hi": (0, 1), "hf": (0, 0), "fi": (1, 1), "w": (0, 1), "wr": (0, 1), "ho": (0, 0), "fo": (1, 0), "wo": (0, 0)} # gleiche Seite, danach Toeside. Bei der Wende steht das Board kurz im Wind und treibt zurück, sonst fährt es immer mit der Nase voran
            for wind in (18, 25):
                r = page.evaluate(DIREKT, wind); print(f"Directional {wind} kn: " + ", ".join(f"{t['id']} {t['t']} s" for t in r["out"]), r["e"])
                errors += [f"Directional {wind} kn: {t}" for t in r["out"] if not t["ok"] or (t["seite"], t["sw"]) != tuple(map(bool, soll[t["id"]])) or t["pts"] <= 0 or t["sturz"] or t["rück"] > (45 if t["id"][0] == "w" else 0) or not t["steht"] or t["t"] > 5]
                if not all(r["e"].values()) or r["listen"] != ["hi,hf,fi,w,wr", "ho,fo,wo", "hi,fi,w,wr"]: errors.append(f"Directional {wind} kn: {r['e']} {r['listen']}")
            r = page.evaluate(DIREKTBUCH); print("Directional-Trickbuch:", r); S = r["stufen"]
            if r["start"] != "g,me" or S[0] < 2 or S[-1] != r["n"] or any(b <= a for a, b in zip(S, S[1:])) or r["wahl"] != "l,v,tt" or r["wieder"] != "l,v,tt" or r["twintip"] == "l,v,tt" or not r["gleich"] or r["doppelt"]: errors.append(f"Directional-Trickbuch: {r}")
        if ARGS.teil in (None, "freestyle"):
            for wind in (12, 18, 25, 33):
                r = page.evaluate(FREESTYLE, wind); print(f"Freestyle {wind} kn:", r); S = r["stufen"]
                if any(not 1 <= h <= 4 or not 1.5 <= t <= 2.8 or el > 62 or fall for _, h, t, el, fall, _ in r["spr"]): errors.append(f"Freestyle {wind} kn, Sprung: {r['spr']}")
                if S[0] < 2 or S[-1] != r["n"] or any(b <= a for a, b in zip(S, S[1:])) or r["wahl"] != "b,kr" or r["freeride"] == "b,kr": errors.append(f"Freestyle, Trickbuch: {r}")
                if (r["brandung"], r["meer"], r["bucht"], r["luft"]) != ("kite", "kite", "kfree", "kfree") or not r["sagt"].startswith("Flachwasser") or not r["fremd"]: errors.append(f"Freestyle, Brandung und Bucht: {r}")
        if ARGS.teil in (None, "freestyle2"):
            for wind in (12, 25, 33):
                r = page.evaluate(ALLETRICKS, [0, 99, "kfree", wind]); print(f"Freestyle {wind} kn: {r['n']} Tricks", r["bad"]); errors += [f"Freestyle {wind} kn {b}" for b in r["bad"]]
        for teil, faelle in WELLENFAELLE.items():
            for spot, wind, board, art, name in faelle if ARGS.teil in (None, teil) else ():
                r = page.evaluate(WELLENTRICKS, [spot, wind, board, art]); print(f"Wellentricks {spot} {wind} {board} {art}: {r}"); da = any(k.startswith(name or ("Snap", "Floater", "Aerial")) for k in r["seen"])
                if r["nan"] or not r["auf"] or da != bool(name) or name.startswith("Aerial") and (r["wieder"] < 0.7 * r["ae"] or not 0.8 < r["h"] < 4.5): errors.append(f"Wellentricks {spot} {wind} {board} {art}: {r}")
        if ARGS.teil in (None, "kfoil"):
            for kite in ("freeride", "wave", "c", "matte"):
                r = page.evaluate(KFOIL, kite); print(f"Foilboard {kite}:", r)
                if not 8 <= r["qm"] <= 12 or r["bad"] or r["sturz"] or not r["ab"] or not 13 <= r["ab"][1] <= 19 or r["oben"] < 97 or not 24 <= r["kmh"] <= 38 or not 0.35 < r["h"] < 0.65 or r["hoch"] > 67: errors.append(f"Foilboard {kite}: {r}")
                if any(not 0.6 <= h <= 5 or fall or not foil for h, t, foil, fall in r["sprung"]) or not r["aus"][0] or r["aus"][1] - r["aus"][0] < 20 or r["aus"][2] != "Foil aus dem Wasser": errors.append(f"Foilboard {kite}, Sprung und Aushebeln: {r}")
                if r["kurve"][1][1] or r["kurve"][0][1] and not r["kurve"][0][0]: errors.append(f"Foilboard {kite}, Power loslassen rettet nicht: {r['kurve']}")
        if ARGS.teil in (None, "kfoil2"):
            soll = {"hi": (0, 1), "hf": (0, 0), "fi": (1, 1), "w": (0, 1), "ho": (0, 0), "fo": (1, 0), "wo": (0, 0), "stick": (0, None)}
            for bug in (0, 1):
                r = page.evaluate(KFOILTURN, bug); print("Foilboard, Techniken:", ", ".join(f"{t['id']} {t['t']} s (unten {t['unten']} s)" for t in r))
                errors += [f"Foilboard Technik: {t}" for t in r if not t["ok"] or t["seite"] != bool(soll[t["id"]][0]) or soll[t["id"]][1] is not None and t["sw"] != bool(soll[t["id"]][1]) or t["sturz"] or t["t"] > 6 or t["unten"] > 0.1]
            r = page.evaluate(ALLETRICKS, [0, 99, "kfoil"]); print(f"Foilboard: {r['n']} Tricks", r["bad"]); errors += [f"Foilboard {b}" for b in r["bad"]]; page.evaluate("T.cfg.size = 'passt'")
        if ARGS.teil in (None, "kfoil3"):
            r = page.evaluate(KFOILUFER); print("Foilboard, Ufer:", r)
            if r["sand"] != "Foil im Sand" or any(len(s) < 7 or s[1] < 1.2 or not s[4] or s[5] or s[6] > 0.35 for s in r["strand"]): errors.append(f"Foilboard, Ufer: {r}")
            menu = lambda: page.evaluate("[[...document.querySelectorAll('[data-k=board]')].map(b => b.dataset.v).join(), document.getElementById('hint').textContent, T.cfg.board, T.craft.foil === true, T.P.K.A].join('|')")
            page.evaluate("document.getElementById('load')?.remove(), Object.assign(T.cfg, { sport: 'kite', spot: 'reschensee', wind: 12, board: 'twintip', kite: 'freeride', size: 'passt' }), T.setup(), T.menu(), T.wizard.show('mat')"); page.click("[data-v=foil]"); a = menu()
            page.evaluate("T.wizard.show('wind')"); page.click("[data-v='18']"); b2 = menu(); page.evaluate("T.wizard.show('mat')"); c = menu(); print("Foilboard im Menü:", a, b2, c, sep="\n  ")
            if a != "twintip,freestyle,direct,foil||foil|true|10" or "nur bei 12 Knoten" not in b2 or not b2.endswith("|twintip|false|12") or c != "twintip,freestyle,direct||twintip|false|12": errors.append(f"Foilboard im Menü: {a} / {b2} / {c}")
            for wind, soll in ((18, "twintip"), (12, "foil")): # gespeichertes Foilboard
                page.evaluate("w => localStorage.setItem('luv-cfg', JSON.stringify({ ...T.cfg, wind: w, board: 'foil' }))", wind); page.reload(); page.wait_for_function("window.T", timeout=60000); ist = page.evaluate("T.cfg.board")
                if ist != soll: errors.append(f"Foilboard gespeichert mit {wind} Knoten: {ist}")
            page.evaluate("Object.assign(T.cfg, { wind: 18, board: 'twintip' }), T.setup(), T.SPOTS.reschensee.wind = 0.12")
        if ARGS.teil in (None, "wenden3"):
            page.evaluate("document.getElementById('load')?.remove()")
            for size in ((390, 844), (844, 390), (1280, 720)):
                page.set_viewport_size({"width": size[0], "height": size[1]})
                r = page.evaluate(WENDEKNOPF)
                print(f"Wenden-Knopf {size[0]}x{size[1]}: " + ", ".join(k for k, v in r.items() if v))
                errors += [f"Wenden-Knopf {size}: {k}" for k, v in r.items() if not v]
            for sport, spot in (("kite", "reschensee"), ("wind", "reschensee"), ("wing", "reschensee")):
                r = page.evaluate(VERDREHT, [sport, spot])
                print(f"Körperhaltung {sport}: {r}")
                if r["fuss"] <= 0.02 or r["hand"] <= 0.02 or r["knie"] <= 0:
                    errors.append(f"Körper verdreht: {sport} {r}")
        if ARGS.teil in (None, "quer"):
            page.evaluate("T.R.setPixelRatio(1), document.getElementById('load')?.remove()")
            page.set_viewport_size({"width": 750, "height": 342})
            page.wait_for_function("T.cam.aspect > 2")
            for wind in (12, 18, 25, 33):
                r = page.evaluate(QUER, wind)
                print(f"Quer {wind} kn: Kite im Bild {r['fahrt']} % der Fahrt und {r['luft']} % der Sprünge, Fahrer {r['mann']} %, {r['px']} Pixel groß, {r['loops']} Loops")
                if r["fahrt"] < 90 or r["luft"] < 85 or r["mann"] < 99 or r["px"] < 45:
                    errors.append(f"Quer {wind} kn: Fahrer oder Kite nicht im Bild {r}")
            for w, h in ((568, 320), (667, 331), (750, 342), (844, 390), (390, 664), (375, 553), (320, 568)):
                page.set_viewport_size({"width": w, "height": h}); page.wait_for_function("a => Math.abs(T.cam.aspect - a) < 0.01", arg=w / h)
                for sport in ("kite", "wind", "wing"):
                    page.evaluate("sport => { Object.assign(T.cfg, { sport, spot: 'lauterbourg' }); if (sport !== 'kite') (T.best[sport] ||= {}).wahl = [...T.TRICKS[sport]].sort((a, b) => b.n.length - a.n.length).slice(0, 6).map(t => t.id); /* die längsten Namen */ T.play(); }", sport)
                    for tricks in (False, True) + (('wenden',) if sport == 'kite' else ()):
                        o = page.evaluate(FREI, tricks)
                        if o: errors.append(f"Anzeige {w}x{h} {sport}{' mit ' + ('Tricks' if tricks is True else 'Wenden') if tricks else ''}: {', '.join(o)}")
            page.set_viewport_size({"width": 390, "height": 780})
        if ARGS.teil in (None, "luft"):
            page.evaluate("T.R.setPixelRatio(1), document.getElementById('load')?.remove()")
            for w, h in ((390, 664), (844, 390)):
                page.set_viewport_size({"width": w, "height": h}); page.wait_for_function("a => Math.abs(T.cam.aspect - a) < 0.01", arg=w / h)
                for sport in ("kite", "wind", "wing"):
                    r = page.evaluate(LUFT, sport); print(f"Luft {w}x{h} {sport}: Fahrer frei {r['frei']} %, mittig {r['mitte']} %, {r['px']} Pixel groß, Anzeige aufgeräumt {r['luft']} %")
                    if r["n"] < 10 or r["frei"] < 97 or r["luft"] < 100 or r["mitte"] < 85 or r["px"] < (55 if h > w else 34): errors.append(f"Luft {w}x{h} {sport}: Fahrer nicht frei im Bild {r}")
            page.set_viewport_size({"width": 390, "height": 780})
        if ARGS.teil in (None, "weite"):
            page.evaluate("T.R.setPixelRatio(1), T.R.setSize(64, 36, false)")
            for wind in (18, 25, 33):
                see = {k: page.evaluate(WEITE, [k, wind]) for k in ("lauterbourg", "epplesee", "reschensee", "gold")}
                print(f"Sprung mit voller Power bei {wind} kn: " + ", ".join(f"{k} {h} m hoch, {t} s, {d} m weit" for k, (h, t, z, d) in see.items()))
                for k, (h, t, z, d) in see.items():
                    if z > 0.75: errors.append(f"Zeitlupe {k} {wind} kn: {z} s")
                    if k in ("lauterbourg", "epplesee") and (not 2.2 < h < 6.5 or t > 4.8 or h > see["gold"][0] * 0.75): errors.append(f"Sprung {k} {wind} kn zu hoch, zu lang oder zu klein: {h} m, {t} s, an der Küste {see['gold'][0]} m")
        if ARGS.teil in (None, "bigair"):
            page.evaluate("T.R.setPixelRatio(1), T.R.setSize(64, 36, false)")
            for spot, wind, dach in (("gold", 25, 24), ("gold", 12, 13), ("plobsheim", 25, 18), ("lauterbourg", 33, 15)):
                r = {(l, o): page.evaluate(BIGAIR, [spot, wind, l, o]) for l, o in ((1, 0), (6, 0), (12, 0), (12, 0.05), (12, 0.09))}; print(f"Big Air {spot} {wind} kn: " + ", ".join(f"Level {l}{' daneben' if o else ''} {v[0]} m, {v[1]} s" for (l, o), v in r.items()) + f", angezeigt {r[(12, 0)][3]}")
                h = {k: v[0] for k, v in r.items()}
                if not h[(1, 0)] * 1.4 < h[(6, 0)] < h[(12, 0)] / 1.15 or not h[(12, 0.09)] < h[(12, 0.05)] < h[(12, 0)] < dach or any(v[2] < -8 for v in r.values()): errors.append(f"Big Air {spot} {wind} kn: Höhen passen nicht {r}")
                if any(abs(v[0] - v[3]) > 0.15 * v[0] + 0.6 for (l, o), v in r.items() if not o): errors.append(f"Big Air {spot} {wind} kn: angezeigte Höhe stimmt nicht {r}")
            for spot, wind in (("gold", 25), ("plobsheim", 18)): # Tempo: langsam, ruhig, mit Power angefahren
                r = {l: [page.evaluate(BIGAIR, [spot, wind, l, 0, a]) for a in ("langsam", "ruhig", "power")] for l in (1, 12)}; print(f"Tempo {spot} {wind} kn: " + ", ".join(f"Level {l} langsam {a[0]} m, ruhig {b[0]} m, mit Power {c[0]} m" for l, (a, b, c) in r.items()))
                if any(not a[0] < b[0] * 0.8 or not c[0] > b[0] or c[2] < -8 for a, b, c in r.values()): errors.append(f"Tempo {spot} {wind} kn: wirkt nicht wie gedacht {r}")
                if any(not 0.75 < q[4] < 0.93 for a in r.values() for q in a[1:]): errors.append(f"Tempo {spot} {wind} kn: Laden soll 15 bis 20 % Fahrt kosten {r}")
            page.evaluate("T.best.kite = {}")
        if ARGS.teil in (None, "leinen"):
            page.evaluate("T.R.setPixelRatio(1), T.R.setSize(64, 36, false)")
            for trick, soll in ((None, 0), ("g", 0), ("b", 1), ("f", 1), ("l", 1), ("bb", 2)):
                r = page.evaluate(LEINEN, trick); print(f"Leinen nach {trick or 'Sprung'}: {r}")
                if r["vorher"] or abs(r["n"]) != soll or not r["frei"] or not r["heil"] or r["sturz"] or abs(r["dreh"] - soll) > 0.1 or r["t"] > 0.4 + 0.75 * soll or r["hand"] > 0.4: errors.append(f"Leinen nach {trick}: {r}")
            for a in (["brouwersdam", 18, {}, 1], ["brouwersdam", 33, {}, 1], ["reschensee", 12, {}, 1], ["reschensee", 12, {"board": "foil"}, 1], ["lauterbourg", 25, {"kite": "c"}, 1], ["brouwersdam", 18, {"kite": "matte", "board": "direct"}, 1], ["brouwersdam", 25, {"kite": "wave"}, 0.68]):
                r = page.evaluate(STRAFF, a); n = f"{a[0]} {a[1]} {' '.join(a[2].values())}".strip() + (" gelb" if a[3] < 1 else "")
                print(f"Leinen {n}: Zug mindestens {r['zug']:.0f} N, Knick {r['knick'] * 100:.1f} %, Bar {r['bar'] * 100:.0f} cm neben der Linie zum Kite, Oberkörper {r['lehnt']:.0f}° nach Luv (mindestens {r['kippt']:.0f}°), Durchhang nach der Landung {r['nachher']:.2f}")
                if r["n"] < 3 or r["zug"] < 250 or r["lose"] > 0.02 or r["knick"] > 0.012 or r["bar"] > 0.12 or r["hand"] > 0.3 or r["nachher"] > 0.1 or r["lehnt"] < 25 or r["kippt"] < 0: errors.append(f"Leinen {n}: im sauberen Sprung nicht straff {r}")
        if ARGS.teil in (None, "sturz"):
            for sport in ("wind", "kite", "wing"):
                r = page.evaluate(FALL, sport)
                print(f"Sturz {sport}: Kopf am Ende {r['head']} m über Wasser, danach {'wieder auf dem Board' if r['back'] else 'nicht zurück'}")
                if r["bad"] or not r["ok"] or not r["back"] or not -0.2 < r["head"] < 0.7:
                    errors.append(f"Sturz {sport}: ungültige Haltung, kein Auftauchen oder kein Neustart")
        if ARGS.teil in (None, "maasvlakte"):
            r = page.evaluate(MAASVLAKTE); print(f"Maasvlakte: {r}")
            if not (r["ziel"] == 3 and r["stuerze"] == 0 and r["hinweis"] and r["draussen"] > 1 and r["drinnen"] < 0.45 * r["draussen"] and 1 < r["tief"] < 2.6 and min(r["kiter"]) >= 4): errors.append(f"Maasvlakte: Fahrt in die Bucht oder Wasser stimmt nicht: {r}")
            if not (r["seehunde"] == r["trocken"] == 17 and r["flucht"] >= 3 and r["nah"] > 0.8 and r["zurueck"] == 17 and r["raeder"] == 27 and r["weg"] and not r["nan"]): errors.append(f"Maasvlakte: Seehunde oder Windräder stimmen nicht: {r}")
        if ARGS.teil in (None, "kapstadt"):
            r = page.evaluate(KAPSTADT); print(f"Kapstadt: {r}")
            wo = page.evaluate(BRECHER, "kapstadt"); print(f"Brecher (x, Zahl, Mitte, weiteste in m vor dem Ufer): {wo}")
            if any(n < 5 or m < 45 or w < 110 for _, n, m, w in wo): errors.append(f"Kapstadt: Die Wellen brechen nicht überall oder zu nah am Strand: {wo}")
            if not (r["kiter"] >= 10 and r["profis"] >= 4 and 18 < r["hoch"] <= 30.5 and r["sonst"] < 12 and not r["nan"]): errors.append(f"Kapstadt: Kiter oder Profis stimmen nicht: {r}")
            if r["ufer"] or r["arten"] != ["buckelwal", "delfin", "hai", "robbe", "suedkaper"] or not r["ruecken"] < 0.1 or not 0.2 < r["flosse"] < 1.1: errors.append(f"Kapstadt: Tiere stimmen nicht: {r}")
            if not (r["wal"] and r["fern"] and r["weg"] and r["gross"] > r["klein"] * 2): errors.append(f"Kapstadt: Wal, Fernsicht oder Dünung stimmt nicht: {r}")
        if ARGS.teil in (None, "wasser"):
            for wind, spot in ((18, "brouwersdam"), (33, "brouwersdam"), (18, "kapstadt"), (33, "kapstadt"), (25, "maasvlakte")):
                r = page.evaluate(SHADER, [wind, spot])
                print(f"Wellen {spot} {wind} kn: Shader und JavaScript weichen höchstens {r} mm ab")
                if not r < 15:
                    errors.append(f"Wellen {spot} {wind} kn: Shader und JavaScript rechnen verschieden")
            r = page.evaluate(FOAM)
            print(f"Schaum: {r['full']} beim Brechen, {r['later']} nach 3 s, {r['gone']} nach 43 s, {r['reset']} nach Neustart")
            if not (r["later"] > r["full"] * 0.3 and r["gone"] < r["full"] * 0.02 and r["reset"] < r["full"] * 0.05 and r["full"] > 0.001):
                errors.append("Schaum entsteht, bleibt oder zerfällt nicht wie gedacht")
        if ARGS.teil in (None, "ufer", "ufer2"):
            page.evaluate("T.R.setPixelRatio(1), T.R.setSize(64, 36, false)")
            for sport in ("wind", "kite") if ARGS.teil in (None, "ufer2") else ():
                r = page.evaluate(TURM, sport)
                print(f"Kirchturm {sport}: {r}")
                if not r["hit"] or r["again"] or not r["back"]:
                    errors.append(f"Kirchturm {sport}: {r}")
            for sport, spot in {"ufer": UFER_FAHRTEN, "ufer2": UFER_NEU}.get(ARGS.teil, UFER_FAHRTEN + UFER_NEU):
                r = page.evaluate(UFER, [sport, spot, 18]); good = r["stop"] and r["back"] and r["sink"] > -0.25 and not r["bad"]
                print(f"Ufer {sport:5} {spot:12} {'ok' if good else 'FEHLER'}  tiefste Lage {r['sink']} m über Grund, Sand bis {r['up']} m, danach {r['dep']} m Wasser {r['fall']}")
                if not good: errors.append(f"Ufer {sport}/{spot}: {r}")
            if ARGS.teil in (None, "ufer"):
                r = page.evaluate(UFER, ["wing", "brouwersdam", 18, True])
                print(f"Ufer wing  mit voller Fahrt: {r['fall'] or 'kein Sturz'}")
                if r["fall"] != "Foil im Sand": errors.append(f"Ufer wing: Foil bleibt mit voller Fahrt nicht stecken {r}")
        if ARGS.teil in (None, "tricks", "tricks2"):
            for sport in {"tricks": ("wind",), "tricks2": ("kite", "wing")}.get(ARGS.teil, ("wind", "kite", "wing")):
                r = page.evaluate(MENU, sport)
                print(f"Trick-Menü {sport}: " + ", ".join(f"{k} {'ja' if v else 'nein'}" for k, v in r["out"].items()) + f", vorgewählt {'ja' if r['pre'] else 'nein'}")
                errors += [f"Trick-Menü {sport}: {k} nicht gewertet" for k, v in r["out"].items() if not v]
                if r["bad"] or not (r["shown"] and r["late"] and r["none"] and r["pre"]):
                    errors.append(f"Trick-Menü {sport}: {r}")
        if ARGS.teil in (None, "tricks2"):
            r = page.evaluate(TRICKS)
            print("Tricks:", ", ".join(f"{k} {'ja' if v else 'nein'}" for k, v in r.items()))
            errors += [f"Trick {k} nicht gewertet" for k, v in r.items() if not v]
        for wind in [w for w in (12, 18, 25, 33) if ARGS.teil in (None, str(w))]:
            for sec in (10, 13, 16):
                r = page.evaluate(JUMP, [wind, sec])
                print(f"Kite {wind} kn: {r['v']} km/h, {r['pull']} N, Sprung nach {sec} s: {r['h']} m hoch, {r['t']} s Luft, Kite beim Absprung {r['at']:.2f} rad vor 12 Uhr")
                if abs(r["at"]) > 0.15:
                    errors.append(f"Kite {wind} kn: bei Grün steht der Kite nicht im Zenit")
            r = page.evaluate(POWER, wind)
            print(f"Kite {wind} kn: zu früh {r['tap']} m, bei Grün {r['full']} m, höchstens {r['max']} m, härteste Landung {r['vy']} m/s, Stürze {r['falls']}")
            if r["falls"] or r["full"] < r["tap"] * 2:
                errors.append(f"Kite {wind} kn: Sturz bei der Landung oder Grün ohne Wirkung")
            if wind > 12:
                r = page.evaluate(LOOPS, wind)
                print(f"Kite {wind} kn: {r['n'] - len(r['fail'])} von {r['n']} Loops sauber, kleinste Drehung {r['turn']}°, Bahn mindestens {r['wide']} m weit, im Mittel {r['pull']} N Zug und {r['gain']} km/h Schub")
                print(f"Kite {wind} kn: Loop dauert höchstens {r['time']} s, Zeitablauf dabei mindestens {r['slow']:.2f}")
                if r["time"] > {18: 2.3, 25: 1.8, 33: 1.4}[wind] or r["slow"] < 0.85:
                    errors.append(f"Kite {wind} kn: Loop zu langsam, {r['time']} s, Zeitablauf {r['slow']:.2f}")
                if r["wide"] < 12:
                    errors.append(f"Kite {wind} kn: Loop zu eng, der Kite dreht fast auf der Stelle")
                if r["fail"]:
                    errors.append(f"Kite {wind} kn: Loop misslingt bei Druck {r['fail']} Bilder nach dem Absprung")
            r = page.evaluate(POLAR, wind); soll = {12: (24, 17, 26), 18: (36, 24, 43), 25: (44, 32, 53), 33: (52, 38, 55)}[wind]
            print(f"Kite {wind} kn: " + ", ".join(f"{n} {r[k][0]} km/h bei {r[k][1]}°" for k, n in (("halb", "halber Wind"), ("hoch", "am Wind"), ("voll", "voll angeluvt"), ("raum", "Raumwind"))) + f", 25 km/h nach {r['halb'][2]} s")
            if r["halb"][0] < soll[0] or r["hoch"][0] < soll[1] or r["raum"][0] < soll[2] or r["raum"][0] < r["halb"][0] * 0.95:
                errors.append(f"Kite {wind} kn: zu langsam {r}")
            if not 60 <= r["voll"][1] <= 81 or r["hoch"][1] > {12: 83, 33: 80}.get(wind, 76) or r["halb"][1] > 94 or r["voll"][0] < soll[1] * 0.75:
                errors.append(f"Kite {wind} kn: läuft keine Höhe oder verhungert am Wind {r}")
            r = page.evaluate(TURNS, wind)
            print(f"Kite {wind} kn: Anluven hält die Seite: {r['up']}, Halse in {r['jibe']} s, davon {r['slack']} s ohne Zug")
            if not r["up"] or r["jibe"] > 7:
                errors.append(f"Kite {wind} kn: folgt dem Kurs nicht")
            r = page.evaluate(FUZZ, wind)
            print(f"Kite {wind} kn, zufällig gesteuert: weiteste Lage nach Luv {r['lee']}, höchster Zug {r['tmax']} N, {r['air']} s in der Luft")
            if r["bad"] or r["lee"] < -0.15:
                errors.append(f"Kite {wind} kn: verlässt das Windfenster oder ungültige Werte")
        b.close()
    errors += [f"Lädt von fremdem Server: {u}" for u in sorted(set(FREMD))]
    print("Fehler:", *errors, sep="\n  ") if errors else print("Alles in Ordnung")
    return bool(errors)


if __name__ == "__main__":
    sys.exit(main())
