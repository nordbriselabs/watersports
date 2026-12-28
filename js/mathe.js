// Rechenhelfer für alle Module. Kennt weder Spiel noch Three.js
export const G = 9.81, TAU = Math.PI * 2;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt)); // nähert a an b an, unabhängig von der Bildrate
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)); // Winkel auf -π bis π
export const sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const rr = a => (Math.random() * 2 - 1) * a; // Zufall zwischen -a und a
