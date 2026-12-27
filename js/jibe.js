// Halse beim Windsurfen und Wingfoilen als Bewegungsablauf. st.jq läuft von 0 (alte Seite) bis 1 (neue Seite), st.js ist die alte Seite.
//   0 bis 0,4    abfallen und Kurve belasten, bis das Board genau vor dem Wind fährt
//   0,4 bis 0,55 weiter in die Kurve: Das Segel steht mit dem Schothorn voraus, der Wing schwebt über dem Kopf
//   0,55 bis 1   Segel über den Bug schiften oder Wing umgreifen, auf der neuen Seite dichtholen
// Wende beim Wingfoilen (st.jw): derselbe Ablauf durch den Wind. Der Wing zeigt dabei immer mit der Vorderkante in den Wind, bei 0,4 steht das Board genau im Wind.
// Windsurfen: Bei der Wende (st.jw) geht der Fahrer vorn um den Mast herum, beim Helitack (dazu st.jh) dreht das Segel nach dem Wind über den Bug, bei der Duck Jibe (st.jd) taucht er unter dem Baum durch.
// Namen sind hier schon richtig: L ist die linke Hand des Fahrers. Am Anfang und Ende gleicht die Haltung der normalen in rider.js.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, E = new THREE.Euler(), M = new THREE.Matrix4(), Q = new THREE.Quaternion();
// Füße: fs ist die Seite, zu der sie gerade gehören, fp der Weg zur anderen. Erst kommt der hintere Fuß nach vorn, dann geht der vordere zurück
const FEET = { wind: [0.16, -0.36, -0.78], wing: [0.03, 0.28, -0.46] };
export function feet(T, sport, d, fs, fp = 0) {
  const [x, zf, zb] = FEET[sport]; for (const n of ['L', 'R']) { const front = (n === 'L') === fs > 0, w = front ? ss(0.42, 1, fp) : ss(0, 0.58, fp); T['f' + n] = V(lerp(fs, -fs, w) * x + (front ? -1 : 1) * fs * 0.1 * Math.sin(Math.PI * w), d + 0.1 * Math.sin(Math.PI * w), lerp(front ? zf : zb, front ? zb : zf, w)); }
}
// Blickrichtung der Brust als Winkel zur Fahrtrichtung
export const facing = (T, a) => { T.ax = V(Math.cos(a), 0, -Math.sin(a)); T.kn = V(Math.sin(a), 0, Math.cos(a)); };
export function jibePose(o, st, d, dt) {
  const { sport, hike: h, crouch: c, lean = 0 } = st, q = st.jq, s0 = st.js, s1 = -s0, w = ss(0.42, 0.88, q), sx = lerp(s0, s1, w), T = {}, grip = {}, A = s0 > 0 ? 'L' : 'R', B = s0 > 0 ? 'R' : 'L' /* A: bisher vordere Hand, B: bisher hintere */;
  const wind = sport === 'wind', tack = wind && st.jw && !st.jh, tauch = wind && st.jd ? ss(0.15, 0.4, q) * (1 - ss(0.58, 0.86, q)) : 0, vorn = tack ? ss(0.38, 0.54, q) * (1 - ss(0.62, 0.8, q)) : 0;
  const yaw = wind && st.jh ? lerp(st.boom, 2 * Math.PI - st.boom, ss(0.48, 0.95, q)) : tauch || wind && st.jd ? st.boom * (1 - 2 * ss(0.3, 0.75, q)) : st.jw ? st.boom * (1 - 2 * ss(0.3, 0.8, q)) : q < 0.55 ? lerp(st.boom, Math.max(st.boom, 1.95), ss(0.38, 0.55, q)) : lerp(Math.max(st.boom, 1.95), 2 * Math.PI - st.boom, ss(0.55, 0.93, q)), in0 = wind && st.jd ? ss(0.14, 0.36, q) : ss(0.36, 0.56, q), out = ss(0.8, 1, q), deep = ss(0, 0.35, q) * (1 - ss(0.75, 1, q));
  feet(T, sport, d, st.fs ?? s0, st.fp || 0); T.look = V(st.jw && !tack ? s0 * 0.55 * ss(0, 0.3, q) : lerp(-s0, -s1, w) * 0.55, -0.02, lerp(0.9, -0.6, vorn)); T.el = V(sx * 0.2, -0.9, 0);
  if (sport === 'wind') {
    const S = o.sail.g, k = c * 0.15 + 0.03 * deep + 0.4 * tauch, side = s => -s * (0.08 + 0.2 * h), roll = lerp(lerp(side(s0), tack || st.jd ? 0 : s0 * 0.24, ss(0.05, 0.42, q)), side(s1), out), rake = lerp(-0.1 - 0.06 * h, 0.06, tack ? 0 : ss(0.4, 0.62, q) * (1 - out)) + 0.75 * tauch /* beim Ducken kippt das Rigg nach vorn, der Baum hebt sich über den Kopf */;
    S.quaternion.setFromEuler(E.set(rake, s0 * yaw, roll, 'ZXY')); S.position.set(0, 0.07, 0.12); st._c = lerp(s0, s1, tack || st.jd ? ss(0.46, 0.62, q) : ss(0.62, 0.82, q)); o.sail.set(st._c); S.updateMatrix();
    const g = (s, z) => V(s * 0.2, o.sail.by, z).applyMatrix4(S.matrix), F0 = g(s0, -0.44), B0 = g(s0, -0.92), F1 = g(s1, -0.44), B1 = g(s1, -0.92), mast = V(0, o.sail.by - 0.1, 0.03).applyMatrix4(S.matrix);
    const body = (s, a, b) => { const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, C = V(x + s * (0.41 + 0.17 * h), d + 1.41 - 0.34 * h - k * 0.9, z - 0.02); return [C, V(lerp(s * 0.16, C.x, 0.74 + 0.08 * h), d + 0.94 - 0.27 * h - k, z + 0.02 - 0.07 * h)]; }, [c0, p0] = body(s0, F0, B0), [c1, p1] = body(s1, F1, B1);
    const qx = tack ? lerp(s0, s1, ss(0.48, 0.68, q)) : sx, cm = V(mast.x * 0.4 + qx * 0.2, d + 1.37 - k * 0.8, lerp(mast.z, 0.15, tauch) /* das Rigg kippt nach vorn, der Fahrer bleibt stehen */ + lerp(-0.46, 0.44, vorn) - 0.2 * tauch), pm = V(qx * 0.17, d + 0.93 - k * 0.7, lerp(-0.56, 0.5, vorn) - 0.2 * tauch);
    T.che = c0.lerp(cm, in0).lerp(c1, out); T.pel = p0.lerp(pm, in0).lerp(p1, out);
    T['h' + A] = F0.clone().lerp(mast, ss(0.46, 0.58, q)).lerp(B1, ss(0.86, 0.98, q)); const free = T.che.clone().add(V(-s1 * 0.08, -0.16, 0.2)); T['h' + B] = B0.clone().lerp(free, ss(0.4, 0.5, q)).lerp(F1, ss(0.76, 0.88, q));
    if (tack) { // erst der vordere Fuß um den Mast, dann der hintere, auf der neuen Seite in derselben Folge nach hinten
      const [x, zf, zb] = FEET.wind, geh = (a, m, e, t0, t1, t2, t3, um) => { const u = ss(t0, t1, q), v = ss(t2, t3, q), p = Math.min(1, 1.5 * u), r = Math.max(0, 1.6 * u - 0.6), F = V(lerp(a[0], m[0], um ? r : u), 0, lerp(a[1], m[1], um ? p : u)); F.x = lerp(F.x, e[0], um ? v : Math.min(1, 1.8 * v)); F.z = lerp(F.z, e[1], um ? v : Math.max(0, 1.8 * v - 0.8)); F.y = d + 0.1 * (Math.sin(Math.PI * u) + Math.sin(Math.PI * v)); return F; };
      T['f' + A] = geh([s0 * x, zf], [s1 * 0.15, 0.5], [s1 * x, zb], 0.3, 0.46, 0.56, 0.74, true); T['f' + B] = geh([s0 * x, zb], [s0 * 0.15, 0.5], [s1 * x, zf], 0.4, 0.55, 0.66, 0.84, false);
      const m2 = V(0, o.sail.by - 0.3, 0.03).applyMatrix4(S.matrix); T['h' + A] = F0.clone().lerp(mast, ss(0.28, 0.4, q)).lerp(B1, ss(0.84, 0.97, q)); T['h' + B] = B0.clone().lerp(m2, ss(0.36, 0.48, q)).lerp(F1, ss(0.72, 0.86, q));
    } else if (st.jd) { // die vordere Hand greift ans Ende des Baums und zieht ihn über den Kopf, die andere fasst zuerst auf der neuen Seite zu
      const E0 = g(s0, -1.2).lerp(T.che.clone().add(V(0, 0.42, -0.12)), ss(0.34, 0.46, q)); T['h' + A] = F0.clone().lerp(E0, ss(0.14, 0.3, q)).lerp(B1, ss(0.76, 0.93, q)); T['h' + B] = B0.clone().lerp(free, ss(0.36, 0.46, q)).lerp(F1, ss(0.7, 0.86, q)); grip[A] = q < 0.16 || q > 0.9 ? grip[A] : null; }
    const boom = V(0, 0, 1).applyQuaternion(S.quaternion), up = V(0, 1, 0).applyQuaternion(S.quaternion); grip[A] = q < 0.5 || q > 0.92 ? boom : up; grip[B] = q < 0.41 || q > 0.84 ? boom.clone() : null; facing(T, tack ? -s0 * lerp(1.33, 2 * Math.PI - 1.33, ss(0.4, 0.78, q)) : lerp(-s0, -s1, w) * 1.33);
  } else {
    const W = o.wing, duck = st.jd ? ss(0.1, 0.4, q) * (1 - ss(0.6, 0.9, q)) : 0 /* Duck Jibe: Der Wing taucht vorn tief durch, der Fahrer duckt sich darunter */, k = c * 0.18 + 0.05 * deep + 0.14 * duck, over = ss(0.3, 0.56, q) * (1 - ss(0.76, 1, q)), u = 0.72 * Math.cos(Math.PI * ss(0.28, 1, q)), a = s0 * yaw, C = V(-Math.sin(a), 0, -Math.cos(a)), lat = V(s0 * Math.cos(yaw), 0, -Math.sin(yaw));
    const yy = V(0, u, 0).addScaledVector(lat, 0.69).normalize(), zz = C.negate(), N = lat.clone().multiplyScalar(u).add(V(0, -0.69, 0)).normalize(), xx = V().crossVectors(yy, zz); const sc = xx.dot(N) > 0 ? 1 : -1, near = sc === W.scale.x ? 1 - Math.exp(-dt * 20) : 1; W.scale.x = sc; W.quaternion.slerp(Q.setFromRotationMatrix(M.makeBasis(xx, yy, zz)), near); st.wj = q > 0.9 ? 1 : 0; // Unterseite zeigt erst zum Fahrer, dann nach unten, dann wieder zum Fahrer
    const body = s => [V(s * (0.11 + 0.5 * h) + lean * 0.22, d + 1.35 - 0.11 * h - k * 1.05, 0.02), V(s * (0.05 + 0.33 * h) + lean * 0.1, d + 0.87 - 0.05 * h - k, -0.13)], [c0, p0] = body(s0), [c1, p1] = body(s1), cen = (s, C) => V(C.x - s * 0.5, d + 1.64 - 0.05 * h - k * 0.6, 0.2), W0 = cen(s0, c0), W1 = cen(s1, c1);
    T.che = c0.lerp(V(sx * 0.05 + lean * 0.22, d + 1.36 - k, 0), in0).lerp(c1, out); T.pel = p0.lerp(V(sx * 0.03 + lean * 0.1, d + 0.88 - k, -0.12), in0).lerp(p1, out); W.position.lerp((q < 0.6 ? W0 : W1).lerp(V(T.che.x, d + 2.02 - k, 0.12), over).lerp(V(T.che.x * 0.4, d + 1.3 - k, 0.62), duck), near); W.updateMatrix();
    const g = z => V(0.16, 0, z).applyMatrix4(W.matrix), H1 = g(0.22), H2 = g(-0.28), up = ss(0.62, 0.74, q), dn = ss(0.76, 0.88, q), arc = x => V(0, -0.16 * Math.sin(Math.PI * x), 0);
    T['h' + B] = H2.clone().lerp(H1, up).add(arc(up)); T['h' + A] = H1.clone().lerp(H2, dn).add(arc(dn)); // erst greift die hintere Hand nach vorn, dann die vordere nach hinten
    const bar = V(0, 0, 1).applyQuaternion(W.quaternion); grip[A] = dn > 0.05 && dn < 0.95 ? null : bar; grip[B] = up > 0.05 && up < 0.95 ? null : bar.clone(); facing(T, lerp(-s0 * 1.04, -s1 * 0.5, w));
    T.kn = V(Math.sin(-s0 * 0.9), 0, Math.cos(0.9)).lerp(V(0, 0, 1), w * 0.6).normalize();
  }
  return { T, grip };
}
