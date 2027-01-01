// Intro: nordbriselabs, Kitefun e.V., Titel. Läuft über dem Ladeschirm, das Spiel lädt dahinter.
// Alles bewegt sich nur über transform und opacity und ist von Anfang an fertig geplant. So läuft es im Compositor weiter, wenn setup() den Hauptthread blockiert.
// Das gilt nur, solange jede Eigenschaft eines Elements höchstens eine Animation hat, auch eine wartende zählt. Sonst rechnet Chromium sie im Hauptthread und das Element bleibt unsichtbar. Auftritt und Abgang liegen deshalb auf zwei Elementen (huelle).
import { gewechselt, txt } from './sprache.js';
import { NORD, KITEFUN, TITEL, TEXT } from './intro-bilder.js';
const $ = i => document.getElementById(i), HELL = '#E8F4F3', TEAL = '#5FD3C9', NACHT = '#0E2A47', TIEF = '#0A2038', BLAU = '#1F4A72', KANTE = '#1B4768', INNEN = [207, 226, 230], { sin, cos, PI, min, max, hypot, sqrt, atan2, ceil, floor, random } = Math;
const test = location.hash === '#test', ruhig = matchMedia('(prefers-reduced-motion:reduce)').matches;
const CSS = `#intro{position:fixed;inset:0;z-index:50;overflow:hidden;contain:strict;touch-action:none;cursor:pointer;color:${HELL};font-family:"Space Grotesk",sans-serif}
#intro *{position:absolute;pointer-events:none}#intro .voll{inset:0}#intro svg{display:block;overflow:visible}#intro .zu{overflow:hidden}
#intro .grund{background:radial-gradient(120% 70% at 50% 46%,${BLAU} 0,${NACHT} 46%,${TIEF} 100%)}#intro .tr{border-radius:50%}
#intro .dunst{background:linear-gradient(to top,rgba(7,26,46,.9) 0,rgba(7,26,46,.62) 55%,rgba(7,26,46,.1) 100%)}
#intro .hin{left:0;right:0;bottom:calc(env(safe-area-inset-bottom) + 18px);text-align:center;font-size:13px;font-weight:500;color:rgba(232,244,243,.72);text-shadow:0 1px 6px rgba(7,26,46,.6)}
@media(max-height:520px){#intro .hint{text-align:right;right:calc(env(safe-area-inset-right) + 18px);bottom:calc(env(safe-area-inset-bottom) + 12px)}}`;

const pfad = (d, f, r = '') => `<path d="${d}" fill="${f}" ${r}/>`, spur = (d, f) => pfad(d, f, 'fill-rule="evenodd"'), strich = (l, f) => `<path d="M${l[0]} ${l[1]}L${l[2]} ${l[3]}" stroke="${f}" stroke-width="${l[4]}" stroke-linecap="square" fill="none"/>`;
const WINKEL = `<path d="M24 28 L54 56 L24 84" fill="none" stroke="${HELL}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>`, WELLE = `<path d="M60 88 C68 76 78 76 86 86 C94 96 104 96 110 84" fill="none" stroke="${TEAL}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>`;
const mix = (a, b, t) => a + (b - a) * t, bez = (a, b, c, d, t) => { const u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d; }, weich = t => t * t * (3 - 2 * t), stufe = (a, b, x) => weich(min(1, max(0, (x - a) / (b - a))));
const herm = (a, ta, b, tb, t) => { const q = t * t, c = q * t; return a * (2 * c - 3 * q + 1) + ta * (c - 2 * q + t) + b * (3 * q - 2 * c) + tb * (c - q); };
const AUS = 'cubic-bezier(.16,1,.3,1)', FEDER = 'cubic-bezier(.2,1.32,.36,1)', REIN = 'cubic-bezier(.6,0,.9,.4)', BEIDE = 'cubic-bezier(.65,0,.25,1)';
/* Wellenlinie als Pfad: Sinus aus Viertelbögen, Nullstelle bei x0 */
const sinus = (x0, x1, p, a) => { let d = `M${x0} 0`, k = p / 12, y = i => -a * [0, 1, 0, -1][i & 3], m = i => -a * PI / 6 * [1, 0, -1, 0][i & 3]; for (let i = 0, x = x0; x < x1; i++, x += p / 4) d += `C${(x + k).toFixed(1)} ${(y(i) + m(i)).toFixed(1)} ${(x + p / 4 - k).toFixed(1)} ${(y(i + 1) - m(i + 1)).toFixed(1)} ${(x + p / 4).toFixed(1)} ${y(i + 1).toFixed(1)}`; return d; };

/* Der Kite aus dem Vereinslogo, räumlich. Ein flaches Bild zu drehen sähe im Loop falsch aus: Die Kappe zeigt immer vom Fahrer weg, gedreht wird um die Leinen.
   15 Rippen von der nahen zur fernen Spitze, je Hinterkante, Mitte, Nase. LOGO ist die Stellung im Logo, dort abgelesen. Das glatte Modell dazu ist daran angepasst (mittlerer Abstand 5 bis 10 von 1280 Einheiten): Bogen a (Spannweite), r (vom Fahrer weg), h (Flugrichtung), z zeigt ins Bild */
const RIPPEN = 15, LOGO = [[924, 335, 960, 302, 1000, 267, 1043, 228, 1085, 188, 1120, 148, 1146, 103, 1162, 62, 1158, 30, 1134, 12, 1105, 8, 1070, 18, 1035, 37, 1000, 66, 968, 100], [946, 355, 992, 336, 1042, 306, 1092, 275, 1140, 236, 1180, 196, 1207, 150, 1229, 100, 1226, 62, 1192, 26, 1140, 30, 1097, 45, 1060, 62, 1022, 88, 984, 114], [972, 373, 1025, 366, 1080, 351, 1135, 331, 1188, 302, 1235, 261, 1266, 214, 1279, 172, 1270, 140, 1246, 122, 1200, 120, 1150, 123, 1100, 125, 1050, 126.5, 1003, 127]];
/* Latten als drei Punkte (Rippe, Lage von der Hinterkante -1 bis zur Nase 1): erst gleichmäßig verteilt, dann wie im Logo. Dazu die Mittellinie in zwei Stücken */
const quer3 = i => [[i, -0.7], [i, 0], [i, 0.7]], LATTEN = [[quer3(1.2), [[1.62, -0.82], [1.54, 0], [1.49, 0.8]]], [quer3(3.1), [[3.25, -0.84], [3.21, 0], [3.45, 0.86]]], [quer3(5.05), [[4.79, -0.86], [4.78, 0], [4.69, 0.87]]], [quer3(7), [[6, -0.82], [5.95, 0], [5.66, 0.86]]], [quer3(8.95), [[7.15, -0.83], [6.99, 0], [6.59, 0.92]]], [quer3(10.9), [[11, -0.63], [11.09, 0.06], [11.28, 0.57]]], [quer3(12.8), [[12.4, 0], [12.4, 0], [12.4, 0]]], [[[11.8, 0.67], [11.8, 0.67], [11.8, 0.67]], [[10.85, 0.72], [11.76, 0.67], [12.71, 0.66]]]], MITTE = [[0.7, 7, 0.54, 7.45], [7, 13.3, 9.86, 12.76]];
const ENDE = { x: 1131.8, y: 149.5, a: [0.08, -0.756, 0.65], r: [0.825, -0.316, -0.468], h: [0.559, 0.573, 0.599] }, FERN = 2600, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], eins = a => { const l = hypot(...a); return a.map(x => x / l); };
const FORM = [-1, 0, 1].map((c, j) => Array.from({ length: RIPPEN }, (_, i) => { const t = i / 7 - 1, w = 33.7 + 65 * (1 - Math.abs(t) ** 2.48), bogen = 163 * sin(1.937 * t), tiefe = 243.8 * (cos(1.937 * t) - 0.6), glatt = [bogen, tiefe, c * w - 26 * t * t];
  /* Tiefe aus dem Modell, Lage im Bild aus dem Logo, zurückgerechnet in die Achsen des Kites */ const q = [bogen, tiefe, c * w + 24.8 * t * t], z = dot(q, [ENDE.a[2], ENDE.r[2], ENDE.h[2]]), k = (FERN + z) / FERN, p = [(LOGO[j][i * 2] - ENDE.x) * k, (LOGO[j][i * 2 + 1] - ENDE.y) * k, z]; return { glatt, logo: [dot(p, ENDE.a), dot(p, ENDE.r), dot(p, ENDE.h)] }; }));
/* Punkte des Kites im Bild: m Mitte, k Maßstab, a r h Achsen, g 0 glattes Modell bis 1 Logo */
const kiteNetz = ({ m, k, a, r, h }, g) => FORM.map(z => z.map(({ glatt, logo }) => { const q = glatt.map((x, i) => mix(x, logo[i], g)), p = [0, 1, 2].map(i => a[i] * q[0] + r[i] * q[1] + h[i] * q[2]), f = k * FERN / (FERN + p[2]); return [m[0] + p[0] * f, m[1] + p[1] * f, p[2]]; }));
/* Zeichnen wie im Logo: helle Fläche, dunkle Latten. Wo der Bogen umklappt, trennt eine dunkle Kante die nahe Hälfte von der fernen */
const kiteBild = (N, g, k) => {
  const [H, M, V] = N, an = (z, x) => { const i = min(RIPPEN - 2, max(0, floor(x))), t = x - i; return z[i].map((v, j) => mix(v, z[i + 1][j], t)); }, F = p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  const seite = M.map((_, i) => { const u = M[max(0, i - 1)], v = M[min(RIPPEN - 1, i + 1)]; return (v[0] - u[0]) * (V[i][1] - H[i][1]) - (v[1] - u[1]) * (V[i][0] - H[i][0]); }), teile = []; let von = 0; for (let i = 1; i < RIPPEN; i++) if (seite[i] * seite[i - 1] < 0) { const x = i - 1 + seite[i - 1] / (seite[i - 1] - seite[i]); teile.push([von, x, seite[i - 1]]); von = x; } teile.push([von, RIPPEN - 1, seite[RIPPEN - 1]]);
  const kurve = (z, a, b) => { const P = [an(z, a)]; for (let i = floor(a) + 1; i < b; i++) P.push(z[i]); P.push(an(z, b)); let d = ''; for (let i = 0; i < P.length - 1; i++) { const o = P[max(0, i - 1)], p = P[i], q = P[i + 1], n = P[min(P.length - 1, i + 2)]; d += `C${F([p[0] + (q[0] - o[0]) / 6, p[1] + (q[1] - o[1]) / 6])} ${F([q[0] - (n[0] - p[0]) / 6, q[1] - (n[1] - p[1]) / 6])} ${F(q)}`; } return { d, von: F(P[0]), bis: F(P[P.length - 1]), um: () => kurve(z.slice().reverse(), RIPPEN - 1 - b, RIPPEN - 1 - a) }; };
  const auf = (i, c) => { const h = an(H, i), m = an(M, i), v = an(V, i), q = (c * c - c) / 2, w = 1 - c * c, u = (c * c + c) / 2; return h.map((x, j) => x * q + m[j] * w + v[j] * u); }, linie = P => `M${P.map(F).join('L')}`, dunkel = `fill="none" stroke="${KANTE}" stroke-linecap="round" stroke-linejoin="round"`;
  return teile.filter(t => t[1] - t[0] > 0.05).sort((a, b) => an(M, (b[0] + b[1]) / 2)[2] - an(M, (a[0] + a[1]) / 2)[2]).map(([a, b, vorn], nr) => {
    const farbe = vorn > 0 ? HELL : `rgb(${INNEN.map((x, i) => Math.round(mix(x, [232, 244, 243][i], g)))})`, /* innen etwas dunkler, im Logo gleich hell */ h = kurve(H, a, b), v = kurve(V, a, b).um(), rund = (i, z) => { const o = an(H, i), m = an(M, i), u = an(V, i); return `Q${F(m.map((x, n) => 2 * x - (o[n] + u[n]) / 2))} ${z}`; }, flaeche = `M${h.von}${h.d}${rund(b, v.von)}${v.d}${rund(a, h.von)}Z`, L = [];
    for (const [x, y] of LATTEN) { const P = x.map((q, n) => [mix(q[0], y[n][0], g), mix(q[1], y[n][1], g)]), i = P[1][0]; if (i < a + 0.1 || i > b - 0.1 || hypot(P[2][0] - P[0][0], P[2][1] - P[0][1]) < 0.1) continue; const [p, m, q] = P.map(w => auf(...w)); L.push(`M${F(p)}Q${F(m.map((w, n) => 2 * w - (p[n] + q[n]) / 2))} ${F(q)}`); }
    for (const [x0, x1, y0, y1] of MITTE) { const i0 = max(a + 0.25, mix(x0, y0, g)), i1 = min(b - 0.25, mix(x1, y1, g)); if (i1 > i0 + 0.3) L.push(linie(Array.from({ length: 9 }, (_, n) => an(M, mix(i0, i1, n / 8))))); }
    return (nr ? `<path d="M${h.von}${h.d}M${v.von}${v.d}" ${dunkel} stroke-width="${9 * k}"/>` : '') + `<path d="${flaeche}" fill="${farbe}" stroke="${farbe}" stroke-width="${2 * k}" stroke-linejoin="round"/><path d="${L.join('')}" ${dunkel} stroke-width="${9 * k}"/>`;
  }).join('');
};

function bau() {
  const vw = innerWidth, vh = innerHeight, flach = vh <= 520, dran = []; let dritte = false;
  const el = (wo, c, stil = '', html = '') => { const e = document.createElement('div'); e.className = c; e.style.cssText = stil; e.innerHTML = html; wo.append(e); return e; };
  /* svg-Ausschnitt x, y, b, h in Zeichnungseinheiten, k Pixel je Einheit, liegt im Elternteil an derselben Stelle. Der Kasten sitzt auf ganzen Pixeln, sonst rücken einzeln bewegte Teile gegeneinander */
  const raster = (x, y, b, h, k) => { const l = floor(x * k), o = floor(y * k); return [l, o, ceil((x + b) * k) - l, ceil((y + h) * k) - o]; };
  const svg = (wo, x, y, b, h, k, html) => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), [l, o, w, v] = raster(x, y, b, h, k); e.setAttribute('viewBox', `${l / k} ${o / k} ${w / k} ${v / k}`); e.style.cssText = `left:${l}px;top:${o}px;width:${w}px;height:${v}px`; e.innerHTML = html; wo.append(e); return e; };
  const dreh = (e, x, y, k) => { e.style.transformOrigin = `${x * k - parseFloat(e.style.left)}px ${y * k - parseFloat(e.style.top)}px`; return e; };
  const huelle = e => { const h = el(e.parentNode, '', e.style.cssText); e.style.left = e.style.top = 0; h.append(e); return h; }; /* gleich großer Kasten um e, für eine zweite Bewegung */
  const an = (e, bilder, dauer, ab = 0, x) => { const a = e.animate(bilder, { duration: dauer, delay: ab, fill: 'both', easing: 'linear', ...x }); if (dritte) { a.id = 'titel'; a.pause(); } dran.push(a); return a; };
  const auf = (e, ab, d = 400, o = 1) => an(e, { opacity: [0, o] }, d, ab, { easing: 'ease-out' }), zu = (e, ab, d = 300) => e.animate({ opacity: [0] }, { duration: d, delay: ab, fill: 'forwards', easing: 'ease-in' });
  /* Aufdecken ohne clip-path: der Rahmen schiebt sich auf, der Inhalt hält dagegen. Rückgabe ist der Inhalt */
  const decke = (wo, x, y, b, h, k, ab, d, dir = 1, ease = 'linear') => { const [l, o, w, v] = raster(x, y, b, h, k), r = el(wo, 'zu', `left:${l}px;top:${o}px;width:${w}px;height:${v}px`), i = el(r, 'voll'), n = el(i, '', `left:${-l}px;top:${-o}px`); an(r, { transform: [`translateX(${-101 * dir}%)`, 'none'] }, d, ab, { easing: ease }); an(i, { transform: [`translateX(${101 * dir}%)`, 'none'] }, d, ab, { easing: ease }); return n; };
  const O = document.createElement('div'); O.id = 'intro'; O.setAttribute('role', 'img'); O.setAttribute('aria-label', txt('nordbriselabs und Kitefun e.V. präsentieren: Luv und Lee')); const st = document.createElement('style'); st.textContent = CSS; O.append(st);
  const grund = el(O, 'voll grund'), dunst = el(O, 'voll dunst', 'opacity:0'), film = el(O, 'voll'), TI = el(O, 'voll'), hin = el(O, 'voll'), hinText = el(hin, 'hin hint', 'opacity:0', matchMedia('(pointer:coarse)').matches ? txt('Tippen zum Überspringen') : txt('Klick oder Taste überspringt'));
  auf(hinText, ruhig ? 600 : 1000, 500);

  // ---------- Logos in Ruhe ----------
  const mitte = (wo, x, y) => el(wo, '', `left:${Math.round(x)}px;top:${Math.round(y)}px`);
  const nord = (wo, k) => [...NORD.nordbrise.map(b => svg(wo, b[0], -80, b[1] - b[0], 100, k, pfad(b[2], HELL))), ...NORD.labs.map(b => svg(wo, b[0], -80, b[1] - b[0], 100, k, pfad(b[2], TEAL)))];
  const wort = (wo, t, x, y, gr, f = HELL) => svg(mitte(wo, x - TEXT[t][0] * gr / 200, y), 0, -80, TEXT[t][0], 105, gr / 100, pfad(TEXT[t][1], f));
  const kf = { rot: () => KITEFUN.buchstaben.map(b => spur(b[2], KITEFUN.rot)).join(''), zeile: () => spur(KITEFUN.international, HELL), kite: () => spur(KITEFUN.kite, HELL), kiter: () => spur(KITEFUN.kiter, HELL), hand: () => KITEFUN.hand.slice(0, 3).map(l => strich(l, HELL)).join('') + KITEFUN.leinen.map(l => strich(l, HELL)).join('') };
  const lang2 = KITEFUN.hand[3], lang3 = KITEFUN.hand[4], LEINE = [lang2[0], lang2[1], lang3[2], lang3[3], lang2[4]];

  // ---------- Szene 1: Cursor, Winkel, Welle, Schriftzug ----------
  const NB = min(vw * 0.78, vh * 0.95, 600), kN = NB / NORD.breit, u = NB * (flach ? 0.3 : 0.36) / 120, my = vh * (flach ? 0.36 : 0.4), mx = Math.round(vw / 2 - 66 * u), mt = Math.round(my - 58 * u); // Zeichen: Mitte der sichtbaren Form bei 66, 58
  function szene1(weg) {
    const S = el(film, 'voll'), Z = mitte(S, mx, mt), schrift = mitte(S, vw / 2 - NB / 2, my + 58 * u + 74 * kN + (flach ? 14 : 24)); an(S, { transform: ['scale(1)', 'scale(1.035)'] }, weg + 600);
    const schein = el(Z, 'tr', `left:${-100 * u}px;top:${-104 * u}px;width:${332 * u}px;height:${332 * u}px;background:radial-gradient(closest-side,rgba(95,211,201,.2),rgba(95,211,201,0))`); an(schein, [{ opacity: 0 }, { opacity: 1, offset: 0.45 }, { opacity: 0.7, offset: 0.85 }, { opacity: 0 }], weg + 300, 300);
    /* Cursor: blinkt einmal, wird zum Stift und zieht die Welle */
    const cur = el(Z, '', `left:${53.5 * u}px;top:${81 * u}px;width:${50 * u}px;height:${11 * u}px;border-radius:${5.5 * u}px;background:${TEAL};transform-origin:0 50%`); an(cur, [{ opacity: 1, easing: 'steps(1,end)' }, { opacity: 0, offset: 0.42, easing: 'steps(1,end)' }, { opacity: 1, offset: 0.74, easing: 'steps(1,end)' }, { opacity: 1, offset: 0.98, easing: 'steps(1,end)' }, { opacity: 0 }], 860); an(cur, [{ transform: 'none', easing: BEIDE }, { transform: 'scaleX(.24)' }], 150, 700);
    svg(decke(Z, 10, 14, 58, 42, u, 380, 190), 0, 0, 120, 120, u, WINKEL); svg(decke(Z, 10, 56, 58, 42, u, 570, 190, -1), 0, 0, 120, 120, u, WINKEL);
    const T1 = 850, T2 = 460, stift = el(Z, 'tr', `left:${-6.5 * u}px;top:${-6.5 * u}px;width:${13 * u}px;height:${13 * u}px;background:${TEAL}`), spur1 = []; for (let i = 0; i <= 24; i++) { const x = 53.5 + 63 * i / 24, h = x < 86 ? 0 : 1; let t = 0.5, w = 0.25; for (let j = 0; j < 12; j++, w /= 2) t += (h ? bez(86, 94, 104, 110, t) : bez(60, 68, 78, 86, t)) < x ? w : -w; spur1.push({ transform: `translate(${min(110, max(60, x)) * u}px,${(h ? bez(86, 96, 96, 84, t) : bez(88, 76, 76, 86, t)) * u}px)`, offset: i / 24 }); }
    an(stift, spur1, T2, T1); an(stift, [{ opacity: 0 }, { opacity: 1, offset: 0.001 }, { opacity: 1, offset: 0.98 }, { opacity: 0 }], T2 + 20, T1); svg(decke(Z, 53.5, 66, 63, 40, u, T1, T2), 0, 0, 120, 120, u, WELLE);
    /* Das Zeichen am Stück liegt danach darüber, so bleibt keine Naht */
    const w1 = svg(Z, 0, 0, 120, 120, u, WINKEL), w2 = svg(Z, 0, 0, 120, 120, u, WELLE); for (const e of Z.querySelectorAll('.zu')) an(e.firstChild, { opacity: [1, 1, 0] }, 20, 1310); for (const e of [w1, w2]) an(e, { opacity: [0, 1] }, 1, 1312);
    const bu = nord(schrift, kN); bu.forEach((e, i) => { an(e, [{ transform: `translateY(${46 * kN}px) rotate(5deg)`, opacity: 0 }, { opacity: 1, offset: 0.35 }, { transform: 'none', opacity: 1 }], 620, 960 + i * 34, { easing: FEDER }); });
    wind(S, 8, weg - 120, 420);
    /* Die Brise trägt Schrift und Winkel nach Lee fort, die Welle bleibt */
    [w1, ...bu].map(huelle).forEach((e, i) => { an(e, [{ transform: 'none', opacity: 1 }, { opacity: 1, offset: 0.25 }, { transform: `translate(${vw * 0.55}px,${(i % 3 - 1.6) * 34 - 20}px) rotate(${10 + i * 7 % 26}deg)`, opacity: 0 }], 520, weg + (bu.length - i) * 16, { easing: REIN, fill: 'forwards' }); }); an(huelle(w2), { opacity: [1, 0] }, 60, weg + 330, { fill: 'forwards' });
  }

  // ---------- Szene 2: aus der Welle wird Wasser, der Kite zieht den Schriftzug ----------
  const s = min(vw * 0.88 / 1280, vh * 0.49 / 683), see = vh * (flach ? 0.63 : vh > vw ? 0.6 : 0.65), bx = Math.round((vw - 1280 * s) / 2), by = Math.round(see - 688 * s);
  const worte = (wo, y, ab, nurUnd) => { const gr = flach ? 32 : min(58, vw * 0.128), kl = gr * 0.44, S = el(wo, 'voll'), k = kl * 0.92 / 100, b = (nurUnd ? 0 : NORD.breit * k + kl * 0.3) + TEXT.und[0] * kl / 100, l = mitte(S, (vw - b) / 2, y + kl * 0.8); if (!nurUnd) nord(l, k); wort(l, 'und', b - TEXT.und[0] * kl / 200, 0, kl); const a = wort(S, 'verein', vw / 2, y + kl * 0.8 + gr * 1.05, gr), z = wort(S, 'zeigen', vw / 2, y + kl * 0.8 + gr * 1.05 + kl * 1.6, kl); [l, a, z].forEach((e, i) => an(e, { opacity: [0, 1], transform: [`translateY(${ruhig ? 0 : 16}px)`, 'none'] }, 560, ab + i * 150, { easing: AUS })); return S; };
  function wasser(ab) {
    const S = el(film, 'voll'), u2 = max(u * 2.1, 1.7), p = 50 * u2, a = 3.6 * u2, k0 = u / u2, L = -ceil(vw / k0 / p) * p, R = vw / k0 + p * 1.5, tiefe = vh - see + 40;
    /* Mond hinter dem Kite, sein Licht liegt in Streifen auf dem Wasser */
    const md = min(vw * 0.86, vh * 0.62), mo = el(S, 'tr', `left:${vw / 2 - md / 2 + (vw > vh ? vw * 0.1 : 0)}px;top:${see - md * 0.86}px;width:${md}px;height:${md}px;background:linear-gradient(#347A9E,#225577 55%,#1A4465)`); an(mo, { opacity: [0, 1, 1, 0.5], offset: [0, 0.28, 0.66, 1] }, 2500, ab + 250); an(mo, { transform: [`translateY(${md * 0.34}px)`, 'none'] }, 1500, ab + 250, { easing: AUS });
    /* Wellen laufen als Schleife um genau eine Wellenlänge, so bleiben die Ebenen klein und das Wasser steht auch beim Warten nie still */
    const lauf = (e, pp, v, t) => an(e, { transform: ['none', `translateX(${-pp}px)`] }, pp / v * 1000, t, { iterations: Infinity });
    const hinten = (pp, aa, f, y, v, t) => { const e = el(S, '', `left:0;top:${y}px`), w = vw + pp; svg(e, 0, -aa - 2, w, tiefe + 60, 1, pfad(`${sinus(-pp / 4, w + pp, pp, aa)}V${tiefe + 60}H${-pp}Z`, f)); an(e, { transform: [`translate(0,${tiefe + 40}px)`, `translate(0,0)`] }, 700, ab + t, { easing: AUS }); lauf(e.firstChild, pp, v, ab); };
    hinten(p * 2.3, a * 1.9, '#1A4565', see - a * 2.2, vw * 0.12, 260);
    /* Die Linie wächst aus der Logowelle nach beiden Seiten, sinkt auf Seehöhe, wird dünn und nimmt das Wasser mit */
    const H = el(S, '', `left:${mx + 86 * u}px;top:${see}px;transform-origin:0 0`), hoch = mt + 86 * u - see; an(H, [{ transform: `translateY(${hoch}px) scale(${k0})` }, { transform: `translateY(${hoch}px) scale(${k0})`, offset: 0.36, easing: BEIDE }, { transform: 'none' }], 900, ab);
    const bogen = sinus(L - p / 2, R, p, a), linie = (y, w, f = TEAL) => `<path d="${y ? sinus(L - p / 2, R, p, y) : bogen}" fill="none" stroke="${f}" stroke-width="${w}"/>`;
    const zug = (wo, html, h) => { const e = svg(wo, L, -9 * u2, R - L, h, 1, html); lauf(e, p, vw * 0.46, ab + 300); return e; }, dick = linie(7.5 * u2, 13 * u2); auf(zug(H, pfad(`${bogen}V${tiefe / k0 + 80}H${L - p}Z`, '#113654') + linie(0, max(2.5, 1.6 * u2)), tiefe / k0 + 60), ab + 420, 300);
    for (let i = 0; i < 9; i++) { const y = 26 + i * (tiefe - 70) / 13, b = md * (0.62 - i * 0.045) * (i % 2 ? 0.55 : 1), e = el(S, '', `left:${vw / 2 - b / 2 + (vw > vh ? vw * 0.1 : 0) + (i % 3 - 1) * md * 0.07}px;top:${see + y}px;width:${b}px;height:${2 + i * 0.35}px;border-radius:3px;background:#2F7396`); { const o = 0.42 - i * 0.04; an(e, [{ opacity: 0 }, { opacity: o, offset: 0.3 }, { opacity: o, offset: 0.72 }, { opacity: o * 0.3 }], 2100, ab + 700 + i * 50); } an(e, [{ transform: 'scaleX(.8)' }, { transform: 'scaleX(1.06)' }], 1100 + i * 90, ab, { iterations: 9, direction: 'alternate', easing: 'ease-in-out' }); }
    for (const d of [1, -1]) { const x = d > 0 ? 0 : -vw / k0, halb = el(H, 'zu', `left:${x}px;top:${-15 * u2}px;width:${vw / k0}px;height:${30 * u2}px`), h = decke(el(halb, '', `left:${-x}px;top:${15 * u2}px`), x, -15 * u2, vw / k0, 30 * u2, 1, ab, 340, d, 'cubic-bezier(.3,0,.6,1)'), e = svg(h, L, -15 * u2, R - L, 30 * u2, 1, dick); lauf(e, p, vw * 0.46, ab + 300); an(halb, { opacity: [1, 0] }, 260, ab + 500, { fill: 'forwards' }); }
    hinten(p * 1.7, a * 1.3, TIEF, vh - (flach ? 14 : 44), vw * 0.75, 420); return S;
  }
  /* Windstriche, die durchs Bild ziehen */
  const wind = (wo, n, ab, d) => { for (let i = 0; i < n; i++) { const b = vw * (0.18 + random() * 0.3), e = el(wo, '', `left:${-b}px;top:${vh * (0.08 + 0.84 * (i + random()) / n)}px;width:${b}px;height:${1.5 + random()}px;border-radius:2px;background:linear-gradient(to right,rgba(232,244,243,0),rgba(232,244,243,.5))`); an(e, { transform: ['none', `translateX(${vw + b * 1.1}px)`] }, 420 + random() * 380, ab + random() * d, { easing: 'cubic-bezier(.3,.1,.6,1)' }); } };
  function szene2(ab) {
    wasser(ab); const B = el(film, 'voll'), F = mitte(B, bx, by), T0 = ab + 380, DE = 680, DL = 1150, DS = 720, D = DE + DL + DS, H = min(by / s, 760), hand = [152, 499], HX = ENDE.x - hand[0], HY = ENDE.y - hand[1], LANG = hypot(HX, HY) / hypot(ENDE.r[0], ENDE.r[1]);
    /* Der Kite fliegt auf einer Kugel um den Fahrer. (u, v) misst Bogenmaß um die Mitte des Loops: herein, einmal ganz herum, auf seinen Platz im Logo */
    const kE = eins([HX / LANG, HY / LANG, ENDE.r[2]]), mass = z => FERN / (FERN + LANG * (z - kE[2])), ziel = [vw > vh ? 600 : 640, 336 - 0.7 * H], ro = (98 + 0.27 * H) / LANG; /* ist über dem Logo wenig Platz, wird der Loop tiefer und enger */ let c0 = kE; for (let i = 0; i < 9; i++) { const k = LANG * mass(c0[2]), x = (ziel[0] - hand[0]) / k, y = (ziel[1] - hand[1]) / k; c0 = [x, y, -sqrt(max(0.04, 1 - x * x - y * y))]; }
    c0 = eins(c0); const e1 = eins([1 - c0[0] * c0[0], -c0[0] * c0[1], -c0[0] * c0[2]]), e2 = kreuz(c0, e1).map((x, i, a) => a[1] < 0 ? -x : x), kugel = (u, v) => { const w = hypot(u, v), q = w > 1e-6 ? sin(w) / w : 1; return [0, 1, 2].map(i => c0[i] * cos(w) + (e1[i] * u + e2[i] * v) * q); };
    const wE = Math.acos(min(1, dot(kE, c0))), qE = wE / sin(wE), uE = dot(kE, e1) * qE, vE = dot(kE, e2) * qE, v0 = 2 * PI * ro / DL;
    const bahn = t => { if (t < DE) { const q = t / DE; return [herm(-0.62, v0 * DE * 0.8, 0, v0 * DE, q), herm(0.12, -1.4 * (0.12 + ro), -ro, 0, q)]; } if (t < DE + DL) { const w = (t - DE) / DL * 2 * PI; return [ro * sin(w), -ro * cos(w)]; } const q = min(1, (t - DE - DL) / DS); return [herm(0, v0 * DS, uE, 0.05, q), herm(-ro, 0, vE, 0.06, q)]; };
    const fahrt = t => { const q = stufe(0, 1050, t), ruhe = 1 - stufe(D - 350, D + 100, t); return [-(1 - q) * (bx / s + 420), ruhe * 9 * sin(t / 130), ruhe * (2.5 * sin(t / 130 + 1) - 7 * stufe(DE, DE + 300, t) * (1 - stufe(DE + DL, D, t)))]; };
    /* Lage zur Zeit t: Nase in Flugrichtung, Kappe vom Fahrer weg. Auf dem letzten Stück dreht er in die Haltung aus dem Logo */
    const lage = t => { t = min(t, D); const g = stufe(D - 420, D, t), r = eins(kugel(...bahn(t)).map((x, i) => mix(x, ENDE.r[i], g))), p = kugel(...bahn(min(t, D - 12) - 4)), q = kugel(...bahn(min(t, D - 12) + 4)); let h = eins(q.map((x, i) => x - p[i])); h = h.map((x, i) => mix(x, ENDE.h[i], g)); const n = dot(h, r); h = eins(h.map((x, i) => x - r[i] * n)); const o = kugel(...bahn(t)), k = mass(o[2]), [fx, fy] = fahrt(t); return { m: [hand[0] + o[0] * LANG * k + fx, hand[1] + o[1] * LANG * k + fy], k, a: kreuz(r, h), r, h, g }; };
    const spitzen = t => { const l = lage(t), N = kiteNetz(l, l.g)[1]; return [N[0], N[RIPPEN - 1]]; };
    const n = 96, KR = [], L1 = [], L2 = [], la = hypot(LEINE[2] - LEINE[0], LEINE[3] - LEINE[1]), sE = spitzen(D), rest = [[LEINE[2] - sE[0][0], LEINE[3] - sE[0][1]], [962 - sE[1][0], 109 - sE[1][1]]];
    for (let i = 0; i <= n; i++) { const t = i / n * (D + 100), [fx, fy, fw] = fahrt(t), e = stufe(D - 200, D, t), sp = spitzen(t); KR.push({ transform: `translate(${fx * s}px,${fy * s}px) rotate(${fw}deg)` });
      const hx = mix(hand[0], LEINE[0], e) + fx + 175 * sin(fw * PI / 180), hy = mix(hand[1], LEINE[1], e) + fy; [L1, L2].forEach((L, j) => { const tx = sp[j][0] + rest[j][0] * e, ty = sp[j][1] + rest[j][1] * e; L.push([hx, hy, atan2(ty - hy, tx - hx), hypot(tx - hx, ty - hy) / la]); }); }
    for (const L of [L1, L2]) { for (let i = 1; i < L.length; i++) { while (L[i][2] - L[i - 1][2] > PI) L[i][2] -= 2 * PI; while (L[i][2] - L[i - 1][2] < -PI) L[i][2] += 2 * PI; }
      const e = svg(F, 0, -LEINE[4] / 2, la, LEINE[4], s, `<path d="M0 0H${la}" stroke="${HELL}" stroke-width="${LEINE[4]}"/>`); dreh(e, 0, 0, s); e.setAttribute('class', 'leine'); an(e, L.map(q => ({ transform: `translate(${q[0] * s}px,${q[1] * s}px) rotate(${q[2]}rad) scaleX(${q[3]})` })), D + 100, T0); an(e, { opacity: [0.75, L === L1 ? 1 : 0] }, 260, T0 + D - 200); }
    auf(svg(F, 0, 0, 1280, 683, s, kf.hand()), T0 + D - 160, 300); /* Leinenstücke wie im Logo */
    /* Schriftzug: hängt am Kite und fährt ihm hinterher, N vorn */
    const TB = T0 + DE + DL + 130; KITEFUN.buchstaben.forEach((b, i) => { const e = svg(F, b[0], 48, b[1] - b[0], 170, s, spur(b[2], KITEFUN.rot)); an(e, [{ transform: `translateX(${-(bx / s + 1050) * s}px) skewX(16deg)` }, { transform: 'none' }], 620, TB + (6 - i) * 42, { easing: 'cubic-bezier(.22,1.18,.36,1)' }); });
    svg(decke(F, 0, 240, 890, 102, s, TB + 400, 380, 1, BEIDE), 0, 0, 1280, 683, s, kf.zeile()); const q = svg(F, 5, 346, 878, 11, s, strich(KITEFUN.strich, HELL)); dreh(q, 5, 351.5, s); an(q, { transform: ['scaleX(0)', 'none'] }, 420, TB + 440, { easing: BEIDE });
    /* Daumenkino: je gut 11 Grad Drehung ein Bild, am langsamen Ende feiner. Solange es zu sehen ist, wird es passend zum Flug verschoben, gedreht und verzerrt, so ruckelt nichts. Am Ende liegt der Kite aus dem Logo darüber */
    const folge = (P, m, Z) => { let xx = 0, xy = 0, yy = 0; const q = [0, 0, 0, 0], mz = [0, 1].map(i => Z.reduce((w, p) => w + p[i], 0) / Z.length), mp = [0, 1].map(i => P.reduce((w, p) => w + p[i], 0) / P.length); P.forEach((p, i) => { const x = p[0] - mp[0], y = p[1] - mp[1], u = Z[i][0] - mz[0], v = Z[i][1] - mz[1]; xx += x * x; xy += x * y; yy += y * y; q[0] += u * x; q[1] += v * x; q[2] += u * y; q[3] += v * y; }); const d = xx * yy - xy * xy, a = (q[0] * yy - q[2] * xy) / d, b = (q[1] * yy - q[3] * xy) / d, c = (q[2] * xx - q[0] * xy) / d, e = (q[3] * xx - q[1] * xy) / d, x = m[0] - mp[0], y = m[1] - mp[1];
      return `matrix(${a},${b},${c},${e},${(mz[0] + a * x + c * y - m[0]) * s},${(mz[1] + b * x + e * y - m[1]) * s})`; }; /* beste affine Abbildung der Punkte P auf Z */
    const wann = [0]; for (let t = 0, o = lage(0); t < D; t += 4) { const l = lage(t), w = max(...['a', 'r', 'h'].map(x => hypot(...l[x].map((v, i) => v - o[x][i])))); if (w > (l.g ? 0.1 : 0.2) || Math.abs(l.k / o.k - 1) > 0.08 || l.g - o.g > 0.07) { wann.push(t); o = l; } } wann.push(D); const ZU = D + 260;
    wann.forEach((t, i) => { const von = i ? (wann[i - 1] + t) / 2 : 0, bis = i < wann.length - 1 ? (t + wann[i + 1]) / 2 : ZU, l = lage(t), N = kiteNetz(l, l.g), P = N.flat(), x0 = min(...P.map(p => p[0])) - 14, y0 = min(...P.map(p => p[1])) - 14, x1 = max(...P.map(p => p[0])) + 14, y1 = max(...P.map(p => p[1])) + 14, e = svg(F, x0, y0, x1 - x0, y1 - y0, s, kiteBild(N, l.g, l.k)); e.setAttribute('class', 'flug'); dreh(e, l.m[0], l.m[1], s);
      an(e, [0, 0.5, 1].map(q => { const z = lage(mix(von, bis, q)); return { transform: folge(P, l.m, kiteNetz(z, z.g).flat()) }; }), bis - von, T0 + von);
      an(e, [{ opacity: 0, easing: 'steps(1,end)' }, { opacity: 1, offset: von / ZU, easing: 'steps(1,end)' }, { opacity: 0, offset: bis / ZU, easing: 'steps(1,end)' }, { opacity: 0 }], ZU, T0); });
    auf(svg(F, 923, 0, 358, 376, s, kf.kite()), T0 + D - 20, 200);
    const K = svg(F, 0, 452, 208, 231, s, kf.kiter()); dreh(K, 100, 683, s); an(K, KR, D + 100, T0);
    /* Gischt am Brett, am stärksten, wenn der Kite durch den Loop zieht */
    for (let i = 0; i < 16; i++) { const g = max(2.5, 11 * s) * (0.7 + random()), e = el(F, 'tr', `left:${(30 + random() * 40) * s}px;top:${676 * s}px;width:${g}px;height:${g}px;background:${i % 3 ? HELL : TEAL}`), x = -(24 + random() * 60), y = -(10 + random() * 34); an(e, [{ transform: 'none', opacity: 0 }, { opacity: 0.95, offset: 0.08, easing: 'ease-out' }, { transform: `translate(${x * 0.6}px,${y}px)`, opacity: 0.9, offset: 0.5, easing: 'ease-in' }, { transform: `translate(${x}px,6px)`, opacity: 0 }], 420 + random() * 200, T0 + 780 + i * 58); }
    wind(B, 7, T0 + DE + DL - 60, 500); worte(B, see + (flach ? 24 : vh * 0.055), T0 + D - 80); return T0 + D;
  }

  // ---------- Ruhige Fassung: beide Logos zusammen, nur eingeblendet ----------
  function logos() {
    const S = el(film, 'voll'), F = mitte(S, bx, by); auf(svg(F, 0, 0, 1280, 683, s, kf.rot() + kf.zeile() + strich(KITEFUN.strich, HELL) + kf.hand() + strich(LEINE, HELL) + kf.kite() + kf.kiter()), 160, 520);
    /* nordbriselabs darüber, wenn Platz ist links daneben */
    const neben = bx > 150, b0 = NB * 0.62 + 116 * u * 0.5, m = neben ? min(1.3, bx * 0.8 / b0) : 1, uz = u * 0.5 * m, k = kN * 0.62 * m, Z = neben ? mitte(S, bx * 0.54 - b0 * m / 2, by + 330 * s - 56 * uz) : mitte(S, (vw - b0) / 2, max(36, by - 150 * s - 100 * uz)); svg(Z, 0, 0, 120, 120, uz, WINKEL + WELLE); nord(mitte(Z, 128 * uz, 56 * uz + 26 * k), k); auf(Z, 0, 480);
    worte(S, see + (flach ? 24 : vh * 0.055), 260, true);
  }

  // ---------- Szene 3: eine Welle wischt durchs Bild, dahinter liegt der Titel ----------
  const TW = min(vw * 0.84, vh * 1.25, 660), kT = TW / TITEL.breit, tx = (vw - TW) / 2, ty = vh * (flach ? 0.6 : 0.56), tit = mitte(TI, tx, ty); tit.style.cssText += ';transform-origin:0 0;filter:drop-shadow(0 2px 10px rgba(7,26,46,.45))';
  const worteT = TITEL.woerter.map(w => { const e = svg(tit, w[0], -80, w[1] - w[0], 100, kT, pfad(w[2], w[3] ? TEAL : HELL)); e.style.opacity = 0; return e; }), unter = el(TI, '', `left:${tx}px;top:${ty + 24 * kT}px`), warte = el(TI, 'hin', 'opacity:0;bottom:auto', txt('Wind und Wellen werden geladen')); Object.assign(warte.style, { top: `${ty + 44 * kT}px`, fontSize: '15px' });
  const WISCH = 1050; // zur Halbzeit ist das Bild ganz bedeckt
  function wischer(ab) {
    const G = min(vw, vh), r0 = G * 0.085, B = vw * 1.72 + vh * 0.3, E = el(O, '', `left:0;top:0;width:${B}px;height:${vh}px`); O.insertBefore(E, TI); const rnd = (i => () => (i = (i * 16807) % 2147483647) / 2147483647)(77);
    const kante = (x, f, dir) => { let c = ''; for (let y = -r0; y < vh + r0 * 2;) { const r = r0 * (0.55 + rnd() * 0.95), X = x - vh * 0.3 * weich(min(1, max(0, y / vh))) + dir * r0 * 0.5 * sin(y / vh * 9 + x); c += `<circle cx="${X.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}"/>`; y += r * 0.95; } return `<g fill="${f}">${c}</g>`; };
    const band = (x0, x1, f) => { let l = '', rr = ''; for (let i = 0; i <= 10; i++) { const y = vh * i / 10, o = -vh * 0.3 * weich(i / 10); l = `L${(x0 + o).toFixed(1)} ${y}` + l; rr += `L${(x1 + o).toFixed(1)} ${y}`; } return pfad(`M${x1} 0${rr}${l}Z`, f); }, d = G * 0.13, x0 = vh * 0.3 + r0 * 1.6, x1 = B - r0 * 1.6; let html = '';
    for (let i = 0; i < 26; i++) { const y = rnd() * vh, v = i % 4 ? 1 : 0, o = -vh * 0.3 * weich(y / vh); html += `<circle cx="${(v ? x1 + o + r0 * (0.9 + rnd() * 2.2) : x0 + o - r0 * (0.9 + rnd() * 2)).toFixed(1)}" cy="${y.toFixed(1)}" r="${(G * (0.006 + rnd() * 0.016)).toFixed(1)}" fill="${i % 3 ? HELL : TEAL}"/>`; }
    [[0, HELL], [d, TEAL], [d * 2, '#2F8C9A'], [d * 3.1, BLAU], [d * 4.3, NACHT]].forEach(([o, f], i) => { const a = x0 + o * 0.8, b = x1 - o; if (b > a) html += band(a, b, f) + kante(b, f, 1) + kante(a, f, -1); });
    svg(E, 0, 0, B, vh, 1, html); an(E, { transform: [`translateX(${-B - r0 * 4}px)`, `translateX(${vw + r0 * 4}px)`] }, WISCH, ab, { easing: 'cubic-bezier(.35,.1,.6,.9)' });
  }
  function titel(ab) {
    if (ruhig) { worteT.forEach(e => auf(e, ab, 500)); return ab + 500; }
    worteT.forEach((e, i) => { e.style.transformOrigin = '50% 70%'; an(e, [{ transform: `translate(${-vw * 0.12}px,0) scale(1.9) rotate(-5deg)`, opacity: 0, easing: 'cubic-bezier(.5,0,.9,.6)' }, { opacity: 1, offset: 0.4 }, { transform: 'scale(.95,.93)', opacity: 1, offset: 0.62, easing: 'ease-out' }, { transform: 'scale(1.02)', opacity: 1, offset: 0.8, easing: 'ease-in-out' }, { transform: 'none', opacity: 1 }], 480, ab + i * 105); });
    const auftritt = ab + 300; an(TI, [0, 5, -4, 2.5, -1.5, 0].map((q, i) => ({ transform: `translate(${q * (i % 2 ? 0.6 : 1)}px,${q}px)` })), 420, auftritt + 90);
    for (let i = 0; i < 27; i++) { const w = i % 3, W0 = TITEL.woerter[w], g = (3 + random() * 7) * max(1, min(vw, vh) / 520), e = el(TI, 'tr', `left:${tx + mix(W0[0], W0[1], random()) * kT}px;top:${ty - random() * 14 * kT}px;width:${g}px;height:${g}px;background:${i % 4 ? HELL : TEAL}`); TI.insertBefore(e, tit); const x = (random() - 0.32) * vw * 0.5, y = -(0.35 + random()) * min(vh * 0.2, 130); an(e, [{ transform: 'scale(.4)', opacity: 0 }, { transform: `translate(${x * 0.1}px,${y * 0.25}px)`, opacity: 1, offset: 0.06, easing: 'cubic-bezier(.1,.6,.4,1)' }, { transform: `translate(${x * 0.62}px,${y}px)`, opacity: 0.95, offset: 0.45, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: `translate(${x}px,${40 + random() * 50}px) scale(.6)`, opacity: 0 }], 640 + random() * 320, auftritt + w * 105); }
    const p = (TW - 8) / 9; svg(decke(unter, 0, -14, TW, 28, 1, auftritt + 210, 420, 1, BEIDE), 0, -12, TW, 24, 1, `<path d="${sinus(4, 4 + p * 8.9, p, 5)}" fill="none" stroke="${TEAL}" stroke-width="4.5" stroke-linecap="round"/>`); return ab + 700;
  }
  return { O, grund, dunst, film, TI, tit, worteT, unter, warte, hin, vw, vh, tx: Math.round(tx), ty: Math.round(ty), kT, dran, an, auf, zu, szene1, szene2, logos, wischer, titel, WISCH, drei(f) { dritte = true; const v = f(); dritte = false; return v; } };
}

// ---------- Ablauf ----------
function los() {
  const B = bau(), { O, an, zu, auf } = B, menu = $('menu'), HALT = ruhig ? 500 : 620; document.body.append(O); menu.inert = true; menu.style.visibility = 'hidden';
  /* Zeiten in ms ab dem ersten Bild. Ab LADEN läuft setup(), das kostet nur den Hauptthread. Das erste gezeichnete Bild übersetzt alle Shader und kann auch den Compositor anhalten: Es wartet, bis die Logos stehen (ruhe).
     Der Wischer kommt frühestens bei wischAb und erst, wenn das Spiel gezeichnet hat, spätestens aber GEDULD später. Dann wartet der Titel */
  const LADEN = 300, GEDULD = 1600; let ruhe, wischAb; if (ruhig) { B.logos(); ruhe = 900; wischAb = 1600; } else { B.szene1(2230); ruhe = B.szene2(2410) + 420; wischAb = ruhe + 750; }
  /* Szene 3 liegt fertig, aber angehalten bereit. Zeiten ab ihrem Start */
  const zuAb = ruhig ? 350 : B.WISCH / 2; let wartet; const titelBis = B.drei(() => { if (!ruhig) B.wischer(0); an(B.film, { opacity: [1, 0] }, ruhig ? 350 : 1, ruhig ? 0 : zuAb); auf(B.dunst, ruhig ? 300 : zuAb - 60, ruhig ? 400 : 60); const t = B.titel(zuAb + (ruhig ? -50 : 30)); wartet = auf(B.warte, t + 700, 400); an(B.hin, { opacity: [1, 0] }, 300, t + 700, { fill: 'forwards' }); return t; });
  let t0 = 0, t3 = 0, phase = 'film', bilder = 0, auftrag = null, frei = false, wach = false, offen = false, unten = 0, zuletzt = 0, kopf = null; const jetzt = () => t0 ? performance.now() - t0 : 0, seit = () => performance.now() - t3;
  const hor = [], horch = (n, f) => { addEventListener(n, f, true); hor.push([n, f]); }, ab = () => { phase = 'weg'; O.remove(); menu.inert = false; menu.style.visibility = ''; for (const [n, f] of hor) removeEventListener(n, f, true); };
  const lade = () => { const f = auftrag; auftrag = null; if (f) f(); };
  window.Intro = {
    laden(f) { auftrag = f; const w = () => { if (t0 && jetzt() >= LADEN || phase !== 'film') lade(); else setTimeout(w, 40); }; w(); }, /* das Spiel übergibt hier seinen Start */
    ruht() { if (wach) return false; if (!frei && phase === 'film' && jetzt() < ruhe) return true; if (++bilder < 3) return false; if (!frei) { frei = true; wartet.cancel(); weiter(); } return true; }, /* fragt die Schleife je Bild: zwei Bilder zum Aufwärmen, dann ruht sie, bis der Titel kommt */
    get stand() { return { phase, frei, zeit: Math.round(jetzt()), wischAb, zuAb, titelBis }; },
  };
  const zeig = d => { offen = wach = true; if (d) zu(B.grund, 0, d); else B.grund.style.opacity = 0; };
  function wisch() { if (phase !== 'film' || t3) return; if (!frei && jetzt() < wischAb + GEDULD) return void setTimeout(wisch, 40); for (const a of B.dran) if (a.id) a.play(); if (frei && !ruhig) zu(B.grund, zuAb, 1); t3 = performance.now(); setTimeout(bedeckt, zuAb); }
  function bedeckt() { if (phase !== 'film') return; phase = 'titel'; B.film.remove(); if (frei) zeig(ruhig ? 500 : 0); setTimeout(weiter, titelBis + HALT - seit()); }
  /* Weiter ins Menü, sobald beides stimmt: Titel lang genug zu sehen, Spiel geladen. Sonst steht der Titel ruhig */
  function weiter() { if (phase !== 'titel' || !frei) return; let warten = 0; if (!offen) { zeig(500); warten = 700; } if (seit() < titelBis + HALT - 30) return; phase = 'reif'; setTimeout(insMenue, warten); }
  /* Der Titel schrumpft auf seinen Platz oben im Menü, das Menü blendet darunter auf */
  function insMenue() {
    if (phase !== 'reif') return; const b = $('wtop')?.querySelector('b'); if (!b || ruhig) return ende(450); phase = 'menue'; const m = document.createElement('i'); m.style.cssText = 'display:inline-block;width:0;height:0'; const x = b.getBoundingClientRect().left; b.append(m); const y = m.getBoundingClientRect().bottom; m.remove();
    const k = parseFloat(getComputedStyle(b).fontSize) / (100 * B.kT); kopf = b; b.style.opacity = 0; B.tit.animate({ transform: ['none', `translate(${x - B.tx}px,${y - B.ty}px) scale(${k})`] }, { duration: 560, fill: 'forwards', easing: BEIDE }); for (const e of [B.unter, B.hin]) zu(e, 0, 160); zu(B.dunst, 160, 420);
    menu.style.visibility = ''; menu.animate({ opacity: [0, 0.15, 1] }, { duration: 560 }); menu.querySelectorAll('#wt,#wb,#hint,#wn').forEach((e, i) => e.animate({ transform: [`translateY(${22 + i * 8}px)`, 'none'] }, { duration: 620, easing: AUS, delay: 120, fill: 'backwards' })); setTimeout(weg, 590);
  }
  function ende(d) { phase = 'menue'; wach = true; O.animate({ opacity: [1, 0] }, { duration: d, fill: 'forwards', easing: 'ease-out' }); menu.style.visibility = ''; setTimeout(weg, d + 10); }
  /* Erst abräumen, wenn kein Finger mehr liegt und der Klick dazu verpufft ist. Sonst träfe er einen Knopf im Menü */
  function weg() { if (phase === 'weg') return; if (kopf) kopf.style.opacity = ''; O.style.opacity = 0; if (unten || performance.now() - zuletzt < 350) return setTimeout(weg, 40); ab(); window.Intro = null; $('wt')?.focus({ preventScroll: true }); }
  function ueber() {
    if (phase !== 'film' && phase !== 'titel' && phase !== 'reif') return; if (frei) return ende(240);
    /* Noch nicht geladen: der Titel steht still, bis das Spiel da ist */
    phase = 'ruhe'; for (const a of B.dran) a.cancel(); for (const e of [...O.querySelectorAll('.tr'), ...O.children]) if (e.tagName === 'DIV' && ![B.grund, B.dunst, B.TI, B.hin].includes(e)) e.remove(); for (const e of B.worteT) e.style.opacity = 1; auf(B.TI, 0, 200); auf(B.warte, 300, 300); const w = () => frei ? ende(300) : phase === 'ruhe' && setTimeout(w, 50); w(); requestAnimationFrame(() => setTimeout(lade, 0));
  }
  const schlucke = e => { e.preventDefault(); e.stopImmediatePropagation(); zuletzt = performance.now(); };
  horch('pointerdown', e => { schlucke(e); unten++; ueber(); }); for (const n of ['pointerup', 'pointercancel']) horch(n, () => { unten = 0; zuletzt = performance.now(); }); horch('click', schlucke);
  horch('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey || /^(Shift|Control|Alt|Meta|CapsLock|F\d+)/.test(e.key)) return; schlucke(e); if (!e.repeat) ueber(); });
  /* Fehler beim Laden: Intro weg, darunter steht die Meldung im Ladeschirm. Fehlt nur die Schriftdatei, läuft es weiter */
  horch('error', e => { if (!frei && (!e.target?.tagName || e.target.tagName === 'SCRIPT')) ab(); });
  horch('resize', () => { if ((innerWidth > innerHeight) !== (B.vw > B.vh)) ueber(); });
  B.dran[0].ready.then(() => { t0 = performance.now(); setTimeout(wisch, wischAb); }, () => { });
}
if (!test && !gewechselt() && document.body.animate) try { los(); } catch (e) { console.warn('Intro', e); $('intro')?.remove(); $('menu').inert = false; $('menu').style.visibility = ''; window.Intro = null; }
