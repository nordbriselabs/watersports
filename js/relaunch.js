// Kitestart aus dem Wasser, wie es das Lehrbuch „Kitesurfen für Anfänger“ (WWS-WWC, S. 27) beschreibt: auf den Rücken drehen, zum Fensterrand krabbeln lassen,
// dort aufstellen und in Stufen am Rand hochfliegen. Das Modul kennt nur Geometrie und Zeit. Gerechnet wird im Windfenster: x nach Lee, y hoch, z zur Fahrtseite
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const RAND = 0.32, OBEN = 0.62; // so weit nach Lee steht der Kite am Fensterrand (rad), Uhrposition am Ende (rad vom Zenit)
const ZEIT = [0.8, 16, 1.3]; // Sekunden auf den Rücken, Tempo beim Krabbeln in m/s, Sekunden am Rand hinauf. Gilt für 12 m² bei 18 Knoten

// Wie viel länger oder kürzer es dauert: Wenig Wind und viel Tuch brauchen länger. wind: am Kite in m/s
export const zaeh = (A, wind) => clamp(Math.sqrt(A / 12) * 9.3 / Math.max(wind, 1), 0.75, 1.9);
// Bis er im Wasser liegt: Aus der Höhe k.y fällt er mit etwa 9 m/s
export const fallzeit = (y, L) => 0.3 + Math.max(0, y) * L / 9;

const M = new THREE.Matrix4(), X = V(), Z = V(), lage = (c, n) => { const y = c.clone().normalize(), z = Z.copy(n).addScaledVector(y, -n.dot(y)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(M.makeBasis(X.crossVectors(y, z), y, z)); };
// Wo der Kite beim Absturz war: k Richtung zum Kite, h Nase, L Leinenlänge. T: Sekunden bis er wieder fliegt, je weiter der Weg zum Rand, desto länger. an, auf: Anteile daran, nach denen
// er auf dem Rücken liegt und nach denen er am Rand auf der Flügelspitze steht
export function beginn(k, h, L) {
  const p0 = clamp(Math.atan2(k.z, k.x), -1.4, 1.75), r = V(Math.cos(p0), 0, Math.sin(p0)), p1 = Math.PI / 2 - RAND, a = V(Math.cos(p1), -0.12, Math.sin(p1)), T1 = clamp((p1 - p0) * L / ZEIT[1], 0.6, 2.2), T = ZEIT[0] + T1 + ZEIT[2], b = { k0: k.clone(), p0, T, an: ZEIT[0] / T, auf: (ZEIT[0] + T1) / T }, e = ort(b, 1);
  return Object.assign(b, { q: [lage(k, h), lage(r, V(0, -1, 0)) /* Vorderkante unten */, lage(V(-0.2, -1, 0), V(-1, 0, 0)) /* auf dem Rücken, Vorderkante zum Wind */, lage(a, V(-Math.sin(p1), 0.15, Math.cos(p1))) /* auf der Flügelspitze */, lage(e, V(-1, 0, 0)) /* fliegt am Rand */] });
}
const ruhig = x => { x = clamp(x, 0, 1); return x < 0.2 ? x * x * 3.125 : x > 0.8 ? 1 - (1 - x) * (1 - x) * 3.125 : (x - 0.1) * 1.25; }; // fährt weich an und hält dann ein gleichmäßiges Tempo
// Richtung zum Kite nach dem Anteil u. Am Wasser hebt ihn erst das Spiel auf die richtige Höhe
function ort(b, u) {
  const d = Math.PI / 2 - lerp(b.p0, Math.PI / 2 - RAND, ruhig((u - b.an * 0.6) / (b.auf - b.an * 0.6))), v = clamp((u - b.auf) / (1 - b.auf), 0, 1), w = v * v * (2 - v), phi = lerp(Math.PI / 2, OBEN, w - Math.sin(w * 4 * Math.PI) / (4 * Math.PI) * 0.25); /* zwei Stufen */
  return V(Math.sin(d), Math.cos(d) * Math.cos(phi), Math.cos(d) * Math.sin(phi));
}
// f: Anteil des Falls (0 bis 1), u: Anteil danach (0 bis 1). k: Richtung zum Kite, c: wohin die Kappe zeigt (weg vom Tuch), n: Nase, nass: wie sehr er noch am Wasser liegt
export function bahn(b, f, u) {
  const q = f < 1 ? b.q[0].clone().slerp(b.q[1], ss(0, 1, f)) : u < b.an ? b.q[1].clone().slerp(b.q[2], ss(0, b.an, u)) : u < b.auf ? b.q[2].clone().slerp(b.q[3], ss(b.an, b.auf, u)) : b.q[3].clone().slerp(b.q[4], ss(b.auf, 0.9, u)), k = ort(b, u);
  if (f < 1) { const y = b.k0.y * (1 - f * f); k.lerpVectors(b.k0, k, ss(0, 1, f)); k.y = y; } return { k, c: V(0, 1, 0).applyQuaternion(q), n: V(0, 0, 1).applyQuaternion(q), nass: f < 1 ? ss(0.6, 1, f) : ss(b.auf + 0.24, b.auf + 0.04, u) };
}
// Wie hoch die Mitte des Kites über dem Wasser liegt, wenn sein tiefster Punkt gerade eintaucht. rand: Punkte am Umriss des Modells, m: Maßstab
export function tiefgang(rand, c, n, m) { const x = c.z * n.x - c.x * n.z; /* Höhe der Spannweite: Kappe mal Nase */ let t = 0; for (const p of rand) t = Math.min(t, p[0] * x + p[1] * c.y + p[2] * n.y); return -t * m - 0.07; }
