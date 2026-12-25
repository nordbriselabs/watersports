// GitHub Pages lässt Dateien rund zehn Minuten im Browser-Cache. Deshalb wird jede Datei beim Server nachgefragt:
// Unverändertes antwortet er mit 304 ohne Inhalt, Neues kommt sofort an. Gespeichert wird hier nichts.
addEventListener('install', () => skipWaiting());
addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r, { cache: 'no-cache' }).catch(() => fetch(r))); // ohne Netz bleibt, was der Browser noch hat
});
