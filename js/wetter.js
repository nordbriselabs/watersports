// Wechselhaftes Wetter: Sonne, aufziehende Wolken, ein Schauer mit Böenfront, danach klart es auf. Ein Durchgang dauert gut fünf Minuten.
// Aus dem Stand der Uhr folgen Himmel, Regen und Wind zugleich: Was man kommen sieht, spürt man auch. Ohne Grafik, damit es sich ohne Browser prüfen lässt.
const sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export const RUNDE = 330, ANFANG = 40; // Sekunden für einen Durchgang, Stand der Uhr bei der ersten Fahrt: Nach einer halben Minute ziehen die ersten Wolken auf
// Ablauf in Sekunden: bis ZU scheint die Sonne, bis DUNKEL schließt sich die Decke, dann kommt die Front, ab REGEN regnet es voll, ab NACH lässt es nach, ab AUF reißt es auf
export const ZU = 70, DUNKEL = 130, REGEN = 165, NACH = 235, AUF = 270;
// u: Uhr in Sekunden. Liefert die Anteile der drei Himmel (sonne, grau, dunkel, zusammen 1), regen 0 bis 1,
// front 0 bis 1 (Böenwalze vor dem Schauer), wind: Faktor aufs Windtempo, dreh: Winddreher in rad, boe: so viel böiger als sonst
export function wetter(u, o = {}) {
  u = ((u % RUNDE) + RUNDE) % RUNDE;
  const zu = sm(ZU, DUNKEL, u) * (1 - sm(AUF, RUNDE - 8, u)), dk = sm(DUNKEL - 12, REGEN - 8, u) * (1 - sm(NACH - 5, AUF + 12, u));
  o.dunkel = dk * zu; o.grau = zu - o.dunkel; o.sonne = 1 - zu;
  o.regen = sm(DUNKEL + 14, REGEN, u) * (1 - sm(NACH - 12, AUF - 8, u));
  // Die Front läuft dem Regen voraus: Erst frischt es kräftig auf und dreht nach rechts, im Schauer bleibt es böig, dahinter kommt ein Loch
  o.front = sm(DUNKEL - 8, DUNKEL + 14, u) * (1 - sm(REGEN - 8, REGEN + 28, u));
  const loch = sm(NACH - 8, NACH + 18, u) * (1 - sm(AUF, AUF + 40, u));
  o.wind = 1 + 0.16 * o.front + 0.05 * o.regen * (1 - o.front) - 0.13 * loch;
  o.dreh = 0.21 * o.front + 0.09 * o.regen * (1 - o.front) - 0.07 * loch;
  o.boe = 0.6 * o.front + 0.3 * o.regen;
  return o;
}
// Himmel aus den drei festen Wettern mischen. S: { tag, grau, regen } aus world.js, o: Ziel. Die Sonne bleibt am Ort von „Sonnig“, sonst wandern die Schatten
export function wetterlicht(u, S, o = {}) {
  const w = wetter(u, o.w ||= {}), a = S.tag, b = S.grau, c = S.regen, mix = (x, y, z) => x * w.sonne + y * w.grau + z * w.dunkel;
  for (const k of ['zen', 'hor', 'sun']) { const z = o[k] ||= [0, 0, 0]; for (let j = 0; j < 3; j++) z[j] = mix(a[k][j], b[k][j], c[k][j]); }
  for (const k of ['si', 'glow', 'exp', 'env', 'cu']) o[k] = mix(a[k], b[k], c[k]);
  o.amb = mix(a.amb || 1, b.amb || 1, c.amb || 1); o.hell = mix(a.hell || 1, b.hell || 1, c.hell || 1); o.fog = mix(a.fog || 0.00028, b.fog || 0.00028, c.fog || 0.00028);
  o.az = a.az; o.el = a.el; o.cover = a.cover; o.regen = w.regen; return o;
}
