// Spielen ohne Netz: meldet sw.js, dass das Spiel läuft und welche Dateien es dafür geladen hat. Reviere sind nur die besuchten dabei, alle übrigen holt der Knopf „Alle Reviere offline laden“ bei der Revierwahl.
import { txt } from './sprache.js';
import { REAL, teile } from './spots.js';

export const alsApp = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches; // vom Home-Bildschirm oder aus dem Startmenü geöffnet
export async function sichern() {
  if (!navigator.serviceWorker) return; const r = await navigator.serviceWorker.ready;
  r.active.postMessage({ stand: Date.parse(document.lastModified), seite: location.pathname, dateien: [location.pathname, ...performance.getEntriesByType('resource').filter(e => e.name.startsWith(location.origin) && !(e.responseStatus >= 400)).map(e => e.name)],
    dazu: [new URL('../assets/spots/karten.png', import.meta.url).href] });
}

// Alle Reviere auf Vorrat. Jedes Revier geht als eigener Auftrag an sw.js, denn Browser beenden den Helfer, wenn ein Auftrag zu lange dauert. Was schon da ist, wird übersprungen, ein Abbruch kostet deshalb höchstens ein Revier
const MB = 1.7, frist = (p, ms) => Promise.race([p, new Promise((_, f) => setTimeout(f, ms, new Error('keine Antwort')))]); // Größe eines Reviers im Schnitt
const fehlend = async () => { const c = await caches.open('luv-2'), da = new Set((await c.keys()).map(r => r.url)); return Object.keys(REAL).filter(k => teile(k).some(u => !da.has(u))); };
let laeuft = null, melden = () => {}; // läuft weiter, wenn man die Seite im Menü wechselt
async function alleLaden() {
  const alle = Object.keys(REAL).length; sichern().catch(() => {}); navigator.storage?.persist?.().catch(() => {}); // das Spiel selbst gehört dazu, und der Browser soll den Vorrat nicht wegräumen
  const r = await frist(navigator.serviceWorker.ready, 8000); let offen = await fehlend();
  while (offen.length) { laeuft = txt`${alle - offen.length} von ${alle} Revieren geladen`; melden(); const k = offen[0], m = new MessageChannel(), fertig = new Promise(f => { m.port1.onmessage = f; }); r.active.postMessage({ hole: teile(k) }, [m.port2]); await frist(fertig, 120_000).catch(() => {}); offen = await fehlend(); if (offen.includes(k)) throw new Error(k); }
}
export function vorrat() { // Knopf für die Revierwahl
  const b = document.createElement('button'), t = document.createElement('span'), n = document.createElement('b'), s = document.createElement('small'); b.className = 'tile'; b.id = 'offline'; b.hidden = true; s.setAttribute('role', 'status'); t.append(n, s); b.append(t); if (!navigator.serviceWorker || !window.caches) return b;
  const zeig = async fehler => {
    const offen = await fehlend().catch(() => null); b.hidden = !offen; if (!offen) return; const voll = !offen.length && !laeuft; b.setAttribute('aria-disabled', voll || !!laeuft); n.textContent = voll ? txt('Alle Reviere sind offline dabei') : laeuft ? txt('Lädt für offline') : txt('Alle Reviere offline laden');
    s.textContent = voll ? txt('Du kannst überall ohne Netz fahren.') : laeuft || txt`${fehler ? txt('Das hat nicht geklappt. Prüf die Verbindung und tipp noch einmal. ') : ''}Es ${offen.length === 1 ? txt('fehlt 1 Revier') : txt`fehlen ${offen.length} Reviere`}, rund ${Math.round(offen.length * MB)} MB.`;
  };
  melden = zeig; b.onclick = async () => { if (b.getAttribute('aria-disabled') === 'true') return; laeuft = txt('Einen Moment'); melden(); let fehler = false; try { await alleLaden(); } catch { fehler = true; } laeuft = null; melden(fehler); };
  zeig(); return b;
}
