// Netz zuerst: GitHub Pages lässt Dateien rund zehn Minuten im Browser-Cache, deshalb wird jede Datei beim Server nachgefragt.
// Unverändertes antwortet er mit 304 ohne Inhalt, Neues kommt sofort an. Jede Antwort bleibt zusätzlich hier liegen, damit das Spiel am Strand auch ohne Netz startet.
const lager = () => caches.open('luv'), name = u => { u = new URL(u, location.origin); return u.origin + u.pathname; }; // ohne ?… und #…, geteilte Links tragen manchmal Anhängsel
const alt = new Set(); // Fenster, deren Seite schon von hier kam: Auch der Rest kommt dann von hier, sonst träfen alte und neue Dateien aufeinander
const hole = u => lager().then(c => c.match(u, { ignoreVary: true })).catch(() => {}); // im privaten Fenster gibt es den Speicher teils nicht
addEventListener('install', () => skipWaiting());
addEventListener('activate', e => e.waitUntil(clients.claim()));
addEventListener('fetch', e => {
  const r = e.request, u = name(r.url), seite = r.mode === 'navigate'; if (r.method !== 'GET' || new URL(u).origin !== location.origin) return;
  e.respondWith((async () => {
    const da = await hole(u); if (da && !seite && alt.has(e.clientId)) return da;
    const netz = fetch(r, { cache: 'no-cache' }).then(a => { if (a.ok && !a.redirected) { const b = a.clone(); e.waitUntil(lager().then(c => c.put(u, b)).catch(() => {})); } return a; });
    if (!da) return netz;
    const a = await Promise.race([netz.catch(() => null), ...(seite ? [new Promise(f => setTimeout(f, 4000))] : [])]); // ein Balken Empfang: nach vier Sekunden geht es ohne Netz los
    if (a && a.status < 500) return a; if (seite) alt.add(e.resultingClientId); return da;
  })());
});
// Beim ersten Besuch lädt die Seite, bevor es diesen Helfer gibt. Sie meldet danach ihre Dateien, was fehlt, kommt dazu
addEventListener('message', e => e.waitUntil((async () => { const c = await lager(); for (const u of new Set(e.data.map(name))) if (u.startsWith(location.origin) && !await c.match(u, { ignoreVary: true })) await c.add(u).catch(() => {}); })().catch(() => {})));
