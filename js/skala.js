// Sprung-Skala: Solange der Sprungknopf gehalten wird, läuft ein Zeiger hin und her (0 links bis 1 rechts). Losgelassen zählt, wo er steht
export const ZONEN = [['frueh', 0.28], ['gelb', 0.4], ['gruen', 0.6], ['gelb', 0.72], ['spaet', 1]]; // Name und rechtes Ende
export const WERT = { frueh: 0, gelb: 0.5, gruen: 1, spaet: -1 }; // Güte des Absprungs, -1: Sturz
export const BAHN = 1.1, BAHN_KITE = 1.8, LAEUFE = 3; // Sekunden von einem Ende zum anderen. Beim Kiten so lange, wie der Kite in den Zenit und darüber hinaus braucht
export const zeiger = (t, bahn) => { const q = t / bahn % 2; return q > 1 ? 2 - q : q; };
export const zone = x => ZONEN.find(z => x < z[1])?.[0] ?? 'spaet';
// Wie stark der Fahrer Beine und Kante spannt: Bis Grün wächst es, dahinter lässt er nach
const weich = q => { q = Math.min(1, Math.max(0, q)); return q * q * (3 - 2 * q); };
export const spannung = x => x < 0.5 ? weich(x / 0.5) : 1 - 0.75 * weich((x - 0.55) / 0.45);
// Kiten: Je näher an der Mitte losgelassen, desto höher. treffer: 1 im hellen Streifen, 0 am Rand von Grün. In Gelb steigt der Wert stetig zu Grün hin
export const MITTE = 0.03, treffer = x => Math.min(1, Math.max(0, (0.1 - Math.abs(x - 0.5)) / (0.1 - MITTE)));
export const gelbWert = x => 0.35 + 0.3 * Math.min(1, Math.max(0, (0.22 - Math.abs(x - 0.5)) / 0.12));
// Wie viel höher als ein sauberer Sprung auf Level 1 es geht (l: Level 1 bis 12, t: treffer). Knapp in Grün bringt das Level wenig, genau getroffen macht es daraus Big Air
export const hoeher = (l, t) => { const k = Math.min(1, Math.max(0, (l - 1) / 11)); return (0.8 + 0.2 * t) * (1 + k * (0.25 + 1.35 * t * t)); };
const FARBE = { frueh: '#ff5a36', gelb: '#f0b429', gruen: '#4cc38a', spaet: '#ff5a36' };
export const verlauf = mitte => mitte ? `linear-gradient(90deg,${FARBE.frueh} 28%,${FARBE.gelb} 28% 39.5%,#2c8f63 40.5%,${FARBE.gruen} 46.5%,#fff 47% 53%,${FARBE.gruen} 53.5%,#2c8f63 59.5%,${FARBE.gelb} 60.5% 72%,${FARBE.spaet} 72%)` : `linear-gradient(90deg,${ZONEN.map(([n, bis], i) => `${FARBE[n]} ${(i ? ZONEN[i - 1][1] : 0) * 100}% ${bis * 100}%`).join()})`;
