// Netz zuerst: GitHub Pages lässt Dateien rund zehn Minuten im Browser-Cache, deshalb wird jede Datei beim Server nachgefragt.
// Unverändertes antwortet er mit 304 ohne Inhalt, Neues kommt sofort an. Damit das Spiel am Strand auch ohne Netz startet, gibt es zwei Speicher:
// „neu“ sammelt, was seit dem letzten Laden vom Server kam. „luv“ ist die Fassung für ohne Netz, dorthin kommt nur, womit das Spiel vollständig gestartet ist.
// Die Namen tragen eine Fassung. Beim Aktivieren fallen ältere Speicher weg, damit eine frühere Auslieferung keine alte Seite mehr ausliefert.
const LUV = 'luv-2', NEU = 'neu-2';
const kern = u => { u = new URL(u, location.origin); return u.origin + u.pathname.replace(/\/index\.html$/, '/'); }; // ohne ?… und #…, geteilte Links tragen manchmal Anhängsel
const auf = k => caches.open(k), hol = async (k, u) => (await auf(k)).match(u, { ignoreVary: true }), leg = async (k, u, a) => (await auf(k)).put(u, a), frisch = u => new Request(u, { cache: 'no-cache' });
const alt = new Set(); // Fenster, deren Seite aus dem Speicher kam: Auch der Rest kommt dann von dort, sonst träfen alte und neue Dateien aufeinander
// Safari bricht ab, wenn respondWith eine Antwort mit Status 0 bekommt. Das sind undurchsichtige Umleitungen, etwa die Anmeldung vor der privaten App
const brauchbar = a => !!a && a.status >= 200 && a.status <= 599 && a.type !== 'opaque' && a.type !== 'opaqueredirect' && a.type !== 'error';
// GitHub Pages erlaubt dem Browser, Dateien zehn Minuten ohne Nachfrage wiederzuverwenden. Dann nähme er sie beim Neuladen aus dem Arbeitsspeicher, an diesem Helfer vorbei, und eine neue Seite träfe auf alte Skripte
const nachfragen = a => { if (!brauchbar(a) || !a.body || a.redirected) return a; const h = new Headers(a.headers); h.set('cache-control', 'no-cache'); return new Response(a.body, { status: a.status, statusText: a.statusText, headers: h }); };
const holenNetz = r => fetch(r, { cache: 'no-cache' });
addEventListener('install', () => skipWaiting()); // neue Fassung übernimmt sofort, auch wenn noch ein Fenster mit dem alten Helfer offen ist
addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== LUV && k !== NEU) await caches.delete(k); await clients.claim(); })()));
addEventListener('fetch', e => {
  const r = e.request, u = kern(r.url), seite = r.mode === 'navigate'; if (r.method !== 'GET' || new URL(u).origin !== location.origin) return;
  const antwort = async () => {
    const da = await hol(LUV, u).catch(() => {}); if (da && brauchbar(da) && !seite && alt.has(e.clientId)) return da; // im privaten Fenster gibt es den Speicher teils nicht
    const netz = holenNetz(r);
    const a = await Promise.race([netz.catch(() => null), ...(da && seite ? [new Promise(f => setTimeout(f, 4000))] : [])]); // ein Balken Empfang: nach vier Sekunden geht es ohne Netz los
    if (a && !brauchbar(a)) return a; // Umleitung mit Status 0 unverändert zurückgeben, der Browser folgt ihr selbst
    if (da && brauchbar(da) && !(a && a.status < 500)) { if (seite) alt.add(e.resultingClientId); return da; }
    if (!brauchbar(a)) { const b = await netz.catch(() => null); if (b && !brauchbar(b)) return b; if (brauchbar(b)) return b; if (da && brauchbar(da)) return da; return new Response('Nicht erreichbar', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } }); }
    if (seite) await caches.delete(NEU).catch(() => {}); // Reste eines abgerissenen Ladens
    if (a.ok && !a.redirected) { const b = a.clone(); e.waitUntil(leg(NEU, u, b).catch(() => {})); } return a;
  };
  e.respondWith(antwort().then(a => brauchbar(a) ? nachfragen(a) : a).catch(() => new Response('Nicht erreichbar', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } })));
});
// Das Spiel meldet sich, wenn es läuft (js/ohnenetz.js): stand = Datum der laufenden Seite, dateien = alles, was sie geladen hat, dazu = was es sonst noch gern hätte.
// Was in „neu“ fehlt, etwa beim allerersten Besuch ohne diesen Helfer, kommt nach. Klappt das nicht vollständig, bleibt „luv“, wie es war
async function merken({ stand, seite, dateien, dazu }) {
  seite = kern(seite); dateien = [...new Set(dateien.map(kern))]; const passt = async k => Date.parse((await hol(k, seite))?.headers.get('last-modified')) === stand, schon = await passt(LUV), neu = await auf(NEU);
  if (!schon && !await passt(NEU)) await neu.add(frisch(seite));
  if (await passt(NEU)) {
    for (const u of dateien) if (!await hol(NEU, u) && !(schon && await hol(LUV, u))) await neu.add(frisch(u));
    for (const u of dateien) { const a = await hol(NEU, u); if (a) { await leg(LUV, u, a); if (u !== seite) await neu.delete(u); } }
  }
  for (const u of dazu.map(kern)) if (!await hol(LUV, u)) await (await auf(LUV)).add(frisch(u)).catch(() => {});
}
// Vorrat an Revieren (Knopf bei der Revierwahl): holt die Dateien, die noch fehlen, und antwortet, wenn es fertig ist. Ob alles da ist, prüft die Seite selbst
async function holen(dateien) { const c = await auf(LUV); await Promise.all(dateien.map(kern).map(async u => { if (!await hol(LUV, u)) await c.add(frisch(u)); })); }
addEventListener('message', e => e.waitUntil(e.data.hole ? holen(e.data.hole).catch(() => {}).then(() => e.ports[0]?.postMessage('fertig')) : merken(e.data).catch(() => {})));
