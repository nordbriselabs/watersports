// Spielen ohne Netz: meldet sw.js, dass das Spiel läuft und welche Dateien es dafür geladen hat. Als installierte App kommen alle Reviere dazu (rund 9 MB), im Browser nur die besuchten.
import { REAL, teile } from './spots.js';

export async function sichern() {
  if (!navigator.serviceWorker) return; const app = navigator.standalone || matchMedia('(display-mode: standalone)').matches, r = await navigator.serviceWorker.ready;
  r.active.postMessage({ stand: Date.parse(document.lastModified), seite: location.pathname, dateien: [location.pathname, ...performance.getEntriesByType('resource').filter(e => e.name.startsWith(location.origin) && !(e.responseStatus >= 400)).map(e => e.name)],
    dazu: [new URL('../assets/spots/karten.png', import.meta.url).href, ...(app ? Object.keys(REAL).flatMap(teile) : [])] });
}
