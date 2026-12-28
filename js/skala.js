// Sprung-Skala: Solange der Sprungknopf gehalten wird, läuft ein Zeiger hin und her (0 links bis 1 rechts). Losgelassen zählt, wo er steht
export const ZONEN = [['frueh', 0.28], ['gelb', 0.4], ['gruen', 0.6], ['gelb', 0.72], ['spaet', 1]]; // Name und rechtes Ende
export const WERT = { frueh: 0, gelb: 0.5, gruen: 1, spaet: -1 }; // Güte des Absprungs, -1: Sturz
export const BAHN = 1.5, BAHN_KITE = 1.8, LAEUFE = 3; // Sekunden von einem Ende zum anderen. Beim Kiten so lange, wie der Kite in den Zenit und darüber hinaus braucht. Sonst so langsam, dass der helle Streifen (0,09 s) zu treffen ist
export const zeiger = (t, bahn) => { const q = t / bahn % 2; return q > 1 ? 2 - q : q; };
export const zone = x => ZONEN.find(z => x < z[1])?.[0] ?? 'spaet';
// Wie stark der Fahrer Beine und Kante spannt: Bis Grün wächst es, dahinter lässt er nach
const weich = q => { q = Math.min(1, Math.max(0, q)); return q * q * (3 - 2 * q); };
export const spannung = x => x < 0.5 ? weich(x / 0.5) : 1 - 0.75 * weich((x - 0.55) / 0.45);
// Je näher an der Mitte losgelassen, desto höher. treffer: 1 im hellen Streifen, 0 am Rand von Grün. In Gelb steigt der Wert stetig zu Grün hin
export const MITTE = 0.03, treffer = x => Math.min(1, Math.max(0, (0.1 - Math.abs(x - 0.5)) / (0.1 - MITTE)));
export const gelbWert = x => 0.35 + 0.3 * Math.min(1, Math.max(0, (0.22 - Math.abs(x - 0.5)) / 0.12));
// Wie viel höher als ein sauberer Sprung auf Level 1 es geht (l: Level 1 bis 12, t: treffer). Knapp in Grün bringt das Level wenig, genau getroffen macht es daraus Big Air
export const koennen = l => Math.min(1, Math.max(0, (l - 1) / 11)) ** 0.7; // 0 auf Level 1, 1 auf Level 12. Die ersten Level bringen am meisten
export const hoeher = (l, t) => (0.8 + 0.2 * t) * (1 + koennen(l) * (0.25 + 1.05 * t * t));
// Tempo beim Absprung. r: Fahrt im Verhältnis zu dem, was bei dem Wind üblich ist. Langsam fehlt der Druck auf Kante, Finne oder Foil. Schneller bringt mehr, aber nur so weit,
// wie der Fahrer die Kante bei dem Tempo noch halten kann (haelt, wächst mit dem Level), und nur mit gutem Timing (t)
export const haelt = l => 1.1 + 0.38 * koennen(l);
export const schwung = (r, l, t) => r < 1 ? 0.5 + 0.5 * weich((r - 0.25) / 0.75) : 1 + (Math.min(r, haelt(l)) - 1) * t;
const FARBE = { frueh: '#ff5a36', gelb: '#f0b429', gruen: '#4cc38a', spaet: '#ff5a36' };
export const VERLAUF = `linear-gradient(90deg,${FARBE.frueh} 28%,${FARBE.gelb} 28% 39.5%,#2c8f63 40.5%,${FARBE.gruen} 46.5%,#fff 47% 53%,${FARBE.gruen} 53.5%,#2c8f63 59.5%,${FARBE.gelb} 60.5% 72%,${FARBE.spaet} 72%)`;
// Landering: Im Sinkflug zieht sich ein Ring über dem Fahrer zusammen (0 außen bis 1 in der Mitte) und ist beim Aufsetzen zu. Einmal tippen, es gelten dieselben Zonen. Beim Kiten fliegt der Tipp einen Heliloop
export const LANDEAB = 1.2, LANDEHOCH = 4; // Den Ring gibt es nur, wenn der Sprung so hoch war (LANDEHOCH, m): Darunter reicht die Luftzeit nicht für Trick und Ring. LANDEAB: so hoch muss er dann noch sein
// So viele Sekunden braucht der Ring. Tempo v (m/s) und Höhe h (m) zählen je zur Hälfte: bis 20 km/h und 4 m am langsamsten, ab 60 km/h und 12 m am schnellsten. kurz: Sprünge ohne viel Luftzeit, sonst bliebe keine Zeit für Tricks
const teil = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));
export const ringzeit = (v, h, kurz) => { const f = 0.5 * teil(v * 3.6, 20, 60) + 0.5 * teil(h, 4, 12); return kurz ? 1.15 - 0.45 * f : 1.55 - 0.75 * f; };
export const landung = (x, tipp, hoehe) => { // tipp: ob er überhaupt getippt hat. Kam ihm vorher eine Welle entgegen, ist das nicht seine Schuld. mal: Punkte, fahrt: so viel Tempo bleibt
  const z = zone(x), art = !tipp ? x < 0.6 ? 'wackelt' : 'sturz' : z === 'gruen' ? treffer(x) === 1 ? 'perfekt' : 'sauber' : z === 'gelb' ? 'wackelt' : 'sturz';
  return { perfekt: { art, mal: 1.25, fahrt: 1 }, sauber: { art, mal: 1, fahrt: 1 } }[art] || { art: hoehe < LANDEHOCH ? 'wackelt' : art, mal: 0.5, fahrt: 0.6 };
};
export const sinkzeit = (h, vy, g, max) => { let t = 0; const d = 0.02; for (; h > 0 && t < 9; t += d) { vy = Math.max(-max, vy - g * d); h += vy * d; } return t; }; // max: schneller sinkt er nicht
export const ruecke = (x, rest, dt) => x + (1 - x) * Math.min(1, dt / Math.max(dt, rest));
