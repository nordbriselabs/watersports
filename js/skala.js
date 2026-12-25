// Sprung-Skala: Solange der Sprungknopf gehalten wird, läuft ein Zeiger hin und her (0 links bis 1 rechts). Losgelassen zählt, wo er steht
export const ZONEN = [['frueh', 0.28], ['gelb', 0.4], ['gruen', 0.6], ['gelb', 0.72], ['spaet', 1]]; // Name und rechtes Ende
export const WERT = { frueh: 0, gelb: 0.5, gruen: 1, spaet: -1 }; // Güte des Absprungs, -1: Sturz
export const BAHN = 1.1, BAHN_KITE = 1.8, LAEUFE = 3; // Sekunden von einem Ende zum anderen. Beim Kiten so lange, wie der Kite in den Zenit und darüber hinaus braucht
export const zeiger = (t, bahn) => { const q = t / bahn % 2; return q > 1 ? 2 - q : q; };
export const zone = x => ZONEN.find(z => x < z[1])?.[0] ?? 'spaet';
// Wie stark der Fahrer Beine und Kante spannt: Bis Grün wächst es, dahinter lässt er nach
const weich = q => { q = Math.min(1, Math.max(0, q)); return q * q * (3 - 2 * q); };
export const spannung = x => x < 0.5 ? weich(x / 0.5) : 1 - 0.75 * weich((x - 0.55) / 0.45);
const FARBE = { frueh: '#ff5a36', gelb: '#f0b429', gruen: '#4cc38a', spaet: '#ff5a36' };
export const verlauf = () => `linear-gradient(90deg,${ZONEN.map(([n, bis], i) => `${FARBE[n]} ${(i ? ZONEN[i - 1][1] : 0) * 100}% ${bis * 100}%`).join()})`;
