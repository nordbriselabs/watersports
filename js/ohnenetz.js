// Spielen ohne Netz: meldet sw.js nach dem Start, welche Dateien das Spiel braucht. Als installierte App kommen alle Reviere dazu (rund 9 MB), im Browser nur die besuchten.
import { REAL, teile } from './spots.js';

export async function sichern() {
  if (!navigator.serviceWorker) return; const app = navigator.standalone || matchMedia('(display-mode: standalone)').matches, r = await navigator.serviceWorker.ready;
  r.active.postMessage([location.pathname, new URL('../assets/spots/karten.png', import.meta.url).href, ...performance.getEntriesByType('resource').map(e => e.name), ...(app ? Object.keys(REAL).flatMap(teile) : [])].filter(u => !u.startsWith('blob:')));
}
