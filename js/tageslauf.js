// Tageslauf: Die Sonne zieht vom Morgen bis zum Abend über den Himmel. Aus ihrer Höhe folgen Farben, Licht und Dunst. Die Nacht wird übersprungen.
// Ohne Grafik, damit es sich ohne Browser prüfen lässt.
const sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export const TAG = 780, NACHT = 24, BEGINN = 110; // Sekunden von Sonnenaufgang bis Sonnenuntergang und für die übersprungene Nacht, dazu der Stand der Uhr bei der ersten Fahrt
const HOCH = 0.86, TIEF = -0.075; // Höhe der Sonne am Mittag und in der Dämmerung (rad)
// Farben je Sonnenhöhe in rad. Bei 0,14 und 0,72 sind es die Werte von „Abendsonne“ und „Sonnig“ aus world.js
const STUETZ = [
  { h: -0.075, zen: [0.045, 0.075, 0.18], hor: [0.42, 0.27, 0.30], sun: [1, 0.42, 0.22], si: 0, glow: 0.9, exp: 1.0, env: 0.95, amb: 0.5, cu: 0.4 },
  { h: 0.0, zen: [0.065, 0.11, 0.26], hor: [0.78, 0.41, 0.28], sun: [1, 0.46, 0.22], si: 1.5, glow: 1.25, exp: 0.95, env: 0.92, amb: 0.65, cu: 0.4 },
  { h: 0.14, zen: [0.10, 0.17, 0.36], hor: [0.95, 0.55, 0.32], sun: [1, 0.6, 0.32], si: 3.4, glow: 1.1, exp: 0.9, env: 0.9, amb: 0.85, cu: 0.4 },
  { h: 0.32, zen: [0.075, 0.185, 0.42], hor: [0.72, 0.68, 0.62], sun: [1, 0.82, 0.62], si: 3.5, glow: 0.65, exp: 0.86, env: 0.82, amb: 1.15, cu: 0.415 },
  { h: 0.72, zen: [0.045, 0.19, 0.47], hor: [0.50, 0.71, 0.86], sun: [1, 0.95, 0.86], si: 3.6, glow: 0.35, exp: 0.82, env: 0.75, amb: 1.45, cu: 0.43 },
];
// u: Uhr in Sekunden seit Sonnenaufgang, o: Ziel. Liefert el, az und alle Werte, die world.js für den Himmel braucht
export function tageslicht(u, o = {}) {
  u = ((u % (TAG + NACHT)) + TAG + NACHT) % (TAG + NACHT); let el, p;
  if (u < TAG) { p = u / TAG; el = TIEF + (HOCH - TIEF) * Math.sin(Math.PI * p) ** 0.9; } else { p = 1 + (u - TAG) / NACHT; el = TIEF; } o.el = el; o.tag = p;
  const az0 = 1.1, az1 = -2.2; o.az = p <= 1 ? az0 + (az1 - az0) * p : az1 + (az0 - 2 * Math.PI - az1) * sm(1, 2, p); /* nachts wandert das Dämmerlicht im Norden herum */
  let i = 0; while (i < STUETZ.length - 2 && el > STUETZ[i + 1].h) i++; const a = STUETZ[i], b = STUETZ[i + 1], t = sm(a.h, b.h, el);
  for (const k of ['zen', 'hor', 'sun']) { const z = o[k] ||= [0, 0, 0]; for (let j = 0; j < 3; j++) z[j] = a[k][j] + (b[k][j] - a[k][j]) * t; } for (const k of ['si', 'glow', 'exp', 'env', 'amb', 'cu']) o[k] = a[k] + (b[k] - a[k]) * t; o.cover = 0.5; return o;
}
