// Eingabe: Tasten, Daumenstick und Knöpfe zum Halten. Was sie im Spiel auslösen, steht in game.js
import { clamp } from './mathe.js';

export const inp = { x: 0, y: 0, a: false, ax: 0, ay: 0, bx: 0, by: 0, tx: 0, ty: 0 }; // ax, ay: Daumenstick, x, y: Stick und Tasten zusammen, a: Sprung, btn, pb, lb: gehaltene Knöpfe
export const keys = {};
export const kraftTaste = () => !!(keys.KeyE || keys.KeyX), loopTaste = () => !!(inp.lb || keys.KeyF || keys.KeyL);
export const loslassen = () => { for (const k in keys) keys[k] = 0; inp.btn = inp.pb = inp.lb = false; };
addEventListener('keyup', e => { keys[e.code] = 0; }); addEventListener('blur', loslassen);

// Fasst Tasten und Stick zusammen. nurSeitlich: vor und zurück zählen nicht
const gedrueckt = (...codes) => (codes.some(c => keys[c]) ? 1 : 0);
export function leseEingabe(nurSeitlich) {
  const x = gedrueckt('ArrowRight', 'KeyD') - gedrueckt('ArrowLeft', 'KeyA'), y = gedrueckt('ArrowUp', 'KeyW') - gedrueckt('ArrowDown', 'KeyS');
  inp.x = clamp(inp.ax + x, -1, 1); inp.y = nurSeitlich ? 0 : clamp(inp.ay + y, -1, 1); inp.a = !!(inp.btn || keys.Space);
}

// Daumenstick: Er sitzt am gezeichneten Platz, oder dort, wo der Daumen weiter weg aufsetzt
const WEG = 54; // Pixel bis zum vollen Ausschlag
export class Stick {
  constructor(feld, knopf) { this.feld = feld; this.knopf = knopf; this.id = null; this.x0 = this.y0 = 0; }
  get frei() { return this.id === null; }
  haelt(e) { return e.pointerId === this.id; }
  greife(e) {
    const r = this.feld.getBoundingClientRect(), cx = r.left + 66, cy = r.top + 66, daneben = Math.hypot(e.clientX - cx, e.clientY - cy) > 90;
    this.id = e.pointerId; [this.x0, this.y0] = daneben ? [e.clientX, e.clientY] : [cx, cy]; this.bewege(e);
  }
  bewege(e) {
    let x = (e.clientX - this.x0) / WEG, y = (e.clientY - this.y0) / WEG; const l = Math.hypot(x, y);
    if (this.feld.classList.contains('flat')) { x = clamp(x, -1, 1); y = 0; } else if (l > 1) { x /= l; y /= l; }
    inp.ax = Math.abs(x) < 0.12 ? 0 : x; inp.ay = Math.abs(y) < 0.2 ? 0 : -y; this.knopf.style.transform = `translate(${x * 40}px,${y * 40}px)`;
  }
  lasse() { this.id = null; inp.ax = inp.ay = 0; this.knopf.style.transform = ''; }
}

// Knopf, den man halten kann. Er lässt auch dann los, wenn der andere Finger liegen bleibt
export function taste(el, set) {
  let id = null; const press = v => { set(v); el.classList.toggle('on', v); if (!v) id = null; }, weg = e => { if (e.pointerId === id) press(false); };
  el.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; press(true); try { el.setPointerCapture(e.pointerId); } catch { } });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, weg); el.addEventListener('lostpointercapture', weg);
  for (const n of ['touchend', 'touchcancel']) addEventListener(n, e => { if (id !== null && ![...e.touches].some(t => t.target === el)) press(false); });
}
