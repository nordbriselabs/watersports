// Menü: eine Startseite mit Sportart, allen Einstellungen und dem Knopf zum Losfahren. Jede Einstellung öffnet eine eigene Seite und führt nach der Wahl hierher zurück
import { umriss } from './kites.js';
import { QUELLEN } from './quellen.js';
import { aufgabenListe } from './blatt.js';
import { BONUS } from './tagesfahrt.js';
import { STERNE } from './meister.js';
import './installieren.js';
import { vorrat } from './ohnenetz.js';
import { STUFE } from './qualitaet.js';
const $ = i => document.getElementById(i), POINTS = ['Nord', 'Nordnordost', 'Nordost', 'Ostnordost', 'Ost', 'Ostsüdost', 'Südost', 'Südsüdost', 'Süd', 'Südsüdwest', 'Südwest', 'Westsüdwest', 'West', 'Westnordwest', 'Nordwest', 'Nordnordwest'];
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

// Himmelsrichtung, aus der der Wind kommt (Grad), und Winkel in der Welt (x Osten, z Süden, wohin er weht)
export const toDeg = w => (Math.atan2(-Math.cos(w), Math.sin(w)) * 180 / Math.PI + 360) % 360;
export const toAng = deg => Math.atan2(Math.cos(deg * Math.PI / 180), -Math.sin(deg * Math.PI / 180));
export const compass = deg => POINTS[Math.round(deg / 22.5) % 16];

const SPORTARTEN = ['wind', 'kite', 'wing'];
const PLACE = { maasvlakte: 'Wellen und Flachwasserbucht', kapstadt: 'Big Air, Wale und Haie', brouwersdam: 'Kleine Wellen', reschensee: 'Kirchturm im See', ellenbogen: 'Glatt und stehtief', gold: 'Flach und stehtief', lauterbourg: 'Landzunge am Baggersee', epplesee: 'Voller Wingfoiler', plobsheim: 'Start vom Damm' };
const WIND = { 12: 'Leicht', 18: 'Frisch', 25: 'Stark', 33: 'Sturm' }, BFT = { 12: 4, 18: 5, 25: 6, 33: 7 };
export const WEATHER = { tag: ['Sonnig', 'Blauer Himmel, gute Sicht'], abend: ['Abendsonne', 'Tiefe Sonne, warmes Licht'], lauf: ['Tageslauf', 'Die Sonne zieht vom Morgen bis zum Abend'], wechsel: ['Wechselhaft', 'Erst Sonne, dann ein Schauer mit Böen'], grau: ['Bedeckt', 'Graue Wolkendecke'], regen: ['Regen', 'Dunkle Wolken, mäßige Sicht'], nebel: ['Nebel', 'Das Ufer verschwindet'] };
const SIZE = { klein: ['Kleiner', w => w > 18 ? 'dreht schneller, ruhig in Böen' : 'zieht schwächer, oft „Power“ nötig'], passt: ['Passend', () => 'die übliche Größe für den Wind'], gross: ['Größer', w => w > 18 ? 'zieht nach Lee, Böen reißen dich um' : w > 12 ? 'mehr Zug, läuft weniger Höhe' : 'mehr Zug, dreht langsamer'] };
const BRETT = { twintip: ['Freeride-Twintip', 'hohe Sprünge, Grabs und Kiteloops'], freestyle: ['Freestyle-Twintip', 'Flachwasser: tiefer Kite, Raleys und Handlepass'], direct: ['Waveboard', 'ohne Schlaufen, eigene Tricks auf der Welle'], foil: ['Foilboard', 'schwebt bei wenig Wind'] };
// Kleine Bilder zu Kite und Brett
const BRETTER = { twintip: '<rect x="3" y="11" width="58" height="13" rx="5" fill="#0e2a47" stroke="#e8f4f3" stroke-width="1.2"/><path d="M3 21L22 11H9Q3 11 3 16Z" fill="#e2572b"/><path d="M22 9.5v16M42 9.5v16" stroke="#e8f4f3" stroke-width="2.6" stroke-linecap="round"/>', freestyle: '<rect x="3" y="11" width="58" height="13" rx="5" fill="#f0b429" stroke="#e8f4f3" stroke-width="1.2"/><path d="M3 21L22 11H9Q3 11 3 16Z" fill="#0e2a47"/><path d="M22 9.5v16M42 9.5v16" stroke="#e8f4f3" stroke-width="2.6" stroke-linecap="round"/>', direct: '<path d="M62 17.5C52 7 24 7.5 5 11Q2 17.5 5 24C24 27.5 52 28 62 17.5Z" fill="#e8f4f3"/><path d="M5 11Q2 17.5 5 24L17 25.7L13 9.8Z" fill="#138a86"/><path d="M4 17.5H61" stroke="#8b949a" stroke-width=".8"/><path d="M9 17.5h7M14 13h5M14 22h5" stroke="#0e2a47" stroke-width="1.8"/>', foil: '<path d="M4 6Q5 3 12 3H54Q60 3 62 5Q58 9 50 9H10Q5 9 4 6Z" fill="#e8f4f3"/><path d="M4 6Q5 3 12 3H20V9H10Q5 9 4 6Z" fill="#138a86"/><path d="M30 9V28" stroke="#8b949a" stroke-width="3"/><path d="M16 28.5H44" stroke="#8b949a" stroke-width="2.4" stroke-linecap="round"/><path d="M34 28.5H50M12 28.5H19" stroke="#f0b429" stroke-width="3.6" stroke-linecap="round"/>' };
const bild = (k, v) => { const e = el('i', 'bild'), z = (d, x) => `<path d="${d}" ${x}/>`; if (k === 'board') e.innerHTML = `<svg viewBox="0 0 64 34">${BRETTER[v]}</svg>`; else { const u = umriss(v); e.innerHTML = `<svg viewBox="0 0 64 34">${z(u.tuch, `fill="${u.farbe.tuch}"`)}${u.felder.map(([d, f]) => z(d, `fill="${f}"`)).join('')}${z(u.latten, `stroke="#0e2a47" stroke-width="${u.rohr ? 1.8 : 0.7}" fill="none"`)}${z(u.vorn, `stroke="${u.rohr ? '#e8f4f3' : u.farbe.kante}" stroke-width="${u.rohr ? 2.6 : 1.4}" stroke-linecap="round" fill="none"`)}</svg>`; } return e; };
const START = { strand: ['Strandstart', 'Ein Helfer hält den Kite, dann ins Wasser'], wasser: ['Wasserstart', 'Sofort losfahren'] };
const THUMBS = ['lauterbourg', 'plobsheim', 'epplesee', 'brouwersdam', 'reschensee', 'ellenbogen', 'gold', 'kapstadt', 'maasvlakte'];

/* g: { cfg, SPORTS, SPOTS, KITE, records(), loadSpot, apply(), play(), chart(), buch } */
export function createMenu(g) {
  const { cfg } = g, kiteSize = v => g.groessen()[['klein', 'passt', 'gross'].indexOf(v)], bretter = () => Object.entries(BRETT).filter(([v]) => v !== 'foil' || cfg.wind === g.FOILWIND);
  const felder = () => ['spot', 'wind', 'dir', 'light', ...(cfg.sport === 'kite' ? ['mat', 'kite'] : [])];
  const OFFEN = ['dir', 'mat', 'kite', 'tricks', 'quellen']; // hier lässt sich mehreres einstellen, „Fertig“ schließt die Seite. Überall sonst genügt ein Tipp auf die Wahl
  let hinweis = '', step = 'haupt', want = '', busy = null;

  const dreh = () => g.SPOTS[cfg.spot].dreh || 0, typical = () => toDeg(g.SPOTS[cfg.spot].wind + dreh()), degree = () => cfg.dir ?? typical();
  function shoreText(deg) { // Wind gegen die Richtung zum Strand am Startplatz
    const a = toAng(deg) - dreh(), s = g.SPOTS[cfg.spot].shore[2], d = Math.cos(a) * Math.sin(s) + Math.sin(a) * Math.cos(s);
    return d > 0.9 ? 'Auflandig: Der Wind drückt dich zum Strand.' : d > 0.35 ? 'Schräg auflandig: gut zum Üben, du treibst zurück zum Strand.' : d > -0.35 ? 'Seitlich: Du fährst raus und wieder rein.' : d > -0.9 ? 'Schräg ablandig: Du treibst langsam vom Strand weg.' : 'Ablandig: Der Wind trägt dich hinaus. In echt gefährlich.';
  }
  const value = { spot: () => g.SPOTS[cfg.spot].name, wind: () => `${WIND[cfg.wind]}, ${cfg.wind} Knoten`, dir: () => compass(degree()) + (cfg.dir == null ? ' (typisch)' : ''), light: () => WEATHER[cfg.light][0], mat: () => `${g.KITE[cfg.kite].n}, ${BRETT[cfg.board][0]}`, kite: () => `${kiteSize(cfg.size)} m²${g.SPOTS[cfg.spot].strand ? `, ${START[cfg.start][0]}` : ''}` };
  const LABEL = { spot: 'Revier', wind: 'Wind', dir: 'Windrichtung', light: 'Wetter', mat: 'Kite und Board', kite: 'Kitegröße' };

  function set(k, v) { if (k === 'grafik') { cfg.grafik = v; g.stufe(); return; }  if (k === 'spot' && cfg.spot !== v) cfg.dir = null; cfg[k] = v; if (cfg.board === 'foil' && cfg.wind !== g.FOILWIND) { cfg.board = 'twintip'; if (cfg.sport === 'kite') hinweis = `Das Foilboard gibt es nur bei ${g.FOILWIND} Knoten. Du fährst jetzt Twintip.`; } g.apply(); }
  async function pick(k, v, b) { // Sportart oder Revier wählen, das Gelände dazu vorher laden. false: ließ sich nicht laden
    want = v; b.classList.add('lädt'); $('hint').textContent = '';
    try { await g.loadSpot(k === 'spot' ? v : cfg.spot); } catch { if (want === v) $('hint').textContent = 'Das Revier ließ sich nicht laden. Prüf die Verbindung und tipp noch einmal.'; return want !== v; } finally { b.classList.remove('lädt'); }
    if (want === v) { set(k, v); show(k === 'spot' ? 'haupt' : step); } return true; // sonst ist inzwischen etwas anderes gewählt
  }

  function tile(k, v, name, sub, pick) {
    const b = el('button', 'tile'); b.dataset.k = k; b.dataset.v = v; b.setAttribute('aria-pressed', String(cfg[k]) === String(v)); const t = el('span'); t.append(el('b', '', name)); if (sub) t.append(el('small', '', sub)); b.append(t); b.onclick = () => pick(b); return b;
  }
  const grid = (cls, items) => { const d = el('div', 'tiles ' + cls); d.append(...items); return d; };
  const list = (k, items) => items.map(([v, name, sub]) => tile(k, v, name, sub, () => { set(k, v); show('haupt'); }));

  const BODY = {
    haupt: () => ['Was fährst du?', heute(), grid('sport', SPORTARTEN.map(v => tile('sport', v, g.SPORTS[v].n, '', b => { busy = pick('sport', v, b); }))), grid('two sum', felder().map(k => { const b = el('button', 'tile'); b.dataset.go = k; const t = el('span'); t.append(el('small', '', LABEL[k]), el('b', '', value[k]())); b.append(t); b.onclick = () => show(k); return b; })), stand(true)],
    spot: () => ['Wohin geht es?', grid('two', THUMBS.map(v => { const b = tile('spot', v, g.SPOTS[v].name, PLACE[v], b => { busy = pick('spot', v, b); }); const i = el('i', 'thumb'); i.style.backgroundPosition = `${THUMBS.indexOf(v) / (THUMBS.length - 1) * 100}% 0`; b.prepend(i); return b; })), vorrat()],
    wind: () => ['Wie viel Wind?', grid('', list('wind', Object.keys(WIND).map(v => [+v, `${WIND[v]}, ${v} Knoten`, `${BFT[v]} Beaufort, ${Math.round(v * 1.852)} km/h${cfg.sport === 'kite' ? `, Kite ${(cfg.board === 'foil' && +v === g.FOILWIND ? g.KITE[cfg.kite].foil : g.KITE[cfg.kite].m[v])[1]} m²` : ''}`])))],
    dir: () => ['Woher weht er?', dial()],
    light: () => ['Wie ist das Wetter?', grid('', list('light', Object.entries(WEATHER).map(([v, [n, s]]) => [v, n, s])))],
    grafik: () => ['Wie fein soll das Bild sein?', grid('', list('grafik', [['auto', 'Automatisch', `Passt sich an, wenn es ruckelt. Jetzt: ${STUFE[g.grafik()].n}`], ...Object.entries(STUFE).map(([v, o]) => [v, o.n, o.d])]))],
    mat: () => { const zeig = (k, v, n, s) => { const b = tile(k, v, n, s, () => { set(k, v); show('mat'); }); b.prepend(bild(k, v)); return b; }; return ['Welches Material?', grid('two', Object.entries(g.KITE).map(([v, o]) => zeig('kite', v, o.n, o.d))), grid('two', bretter().map(([v, [n, s]]) => zeig('board', v, n, s)))]; },
    kite: () => { const again = (k, v) => () => { set(k, v); show('kite'); }; return [g.SPOTS[cfg.spot].strand ? 'Kitegröße und Start' : 'Welche Kitegröße?', grid('three', Object.entries(SIZE).map(([v, [n, s]]) => tile('size', v, `${kiteSize(v)} m²`, `${n}: ${s(cfg.wind)}`, again('size', v)))), ...(g.SPOTS[cfg.spot].strand ? [grid('two', Object.entries(START).map(([v, [n, s]]) => tile('start', v, n, s, again('start', v))))] : [])]; },
    tag: () => { const t = g.tages.tag(), r = g.tages.rekord(t.key), zahl = v => v.toLocaleString('de-DE'); return ['Tagesfahrt', el('p', 'datum', t.name), el('p', 'wahl', `${ort(t.cfg)}, ${t.cfg.wind} Knoten, ${WEATHER[t.cfg.light][0]}`), el('h2', '', 'Drei Aufgaben, zwei Minuten'), aufgabenListe(t.aufgaben.map(a => [false, a.text])), el('p', 'regel', `Jede Aufgabe bringt ${BONUS} Punkte, dazu zählen Bojen, Sprünge und Tricks. Aufgaben, Revier und Bojen sind heute für alle gleich.`), ...(r ? [el('p', 'regel', `Dein Rekord heute: ${zahl(r.punkte)} Punkte, ${r.geschafft} von 3 Aufgaben`)] : [])]; },
    quellen: () => ['Quellen', ...QUELLEN.flatMap(([titel, teile]) => [el('h2', '', titel), ...teile.map(t => { const p = el('p', 'quelle'); p.append(...t.map(x => { if (typeof x === 'string') return x; const a = el('a', '', x[0]); a.href = x[1]; a.target = '_blank'; a.rel = 'noopener'; return a; })); return p; })])],
    tricks: () => {
      const B = g.buch, zahl = $('wz'), auf = el('button', 'tile'), auto = el('button', 'typ', 'Auswahl dem Spiel überlassen'), T = [];
      const neu = () => { const S = B.slots().map(t => t.id); for (const [t, b] of T) b.setAttribute('aria-pressed', S.includes(t.id)); auto.disabled = !B.eigen; zahl.textContent = `${S.length} von 6 Plätzen im Trickmenü belegt`; };
      const tipp = t => { const S = B.slots().map(x => x.id), drin = S.includes(t.id); if (drin && S.length < 2) zahl.textContent = 'Ein Trick muss im Menü bleiben'; else if (!drin && S.length > 5) zahl.textContent = 'Alle 6 Plätze belegt, wähl erst einen ab'; else { B.wahl(drin ? S.filter(i => i !== t.id) : [...S, t.id]); neu(); } };
      const teile = [...new Set(B.alle.map(t => t.cat))].flatMap(c => [el('h2', '', c), grid('two', B.alle.filter(t => t.cat === c).map(t => { const b = el('button', 'tile'), s = el('span'), f = B.frei(t); s.append(el('b', '', t.n), el('small', '', f ? t.t : `Ab Level ${t.lv}`)); if (f) s.append(sterne(B.stern(t.id))); b.append(s); b.dataset.t = t.id; b.disabled = !f; if (f) { b.onclick = () => tipp(t); T.push([t, b]); } return b; }))]);
      const s = el('span'); s.append(el('b', '', 'Alle Tricks freischalten'), el('small', '', 'Zum Ausprobieren. Dein Level zählt weiter.')); auf.append(s); auf.dataset.t = 'alle'; auf.setAttribute('aria-pressed', B.offen); auf.onclick = () => { B.oeffnen(!B.offen); show('tricks'); };
      auto.onclick = () => { B.wahl(null); neu(); }; neu(); const fuss = el('div', 'fuss'); fuss.append(auto, auf); return [cfg.sport === 'kite' ? { twintip: 'Deine Tricks', freestyle: g.brandet() ? 'Tricks in der Brandung' : 'Freestyle-Tricks' }[cfg.board] || 'Tricks ohne Schlaufen' : 'Deine Tricks', stand(), el('p', 'wahl', 'Markierte Tricks stehen beim Springen im Menü. Antippen wählt aus oder ab.'), el('p', 'wahl leise', 'Drei Sterne je Trick: gelandet, perfekt gelandet, in einer Kombi.'), ...teile, fuss];
    },
  };

  const ort = c => `${g.SPORTS[c.sport].n}, ${g.SPOTS[c.spot].name}`;
  function heute() { const t = g.tages.tag(), r = g.tages.rekord(t.key), e = el('button', 'heute'), s = el('span'); s.append(el('b', '', 'Tagesfahrt'), el('small', '', `Heute ${ort(t.cfg)}${r ? `. Dein Rekord: ${r.punkte.toLocaleString('de-DE')}` : ''}`)); e.append(s, el('i', '', '›')); e.dataset.go = 'tag'; e.onclick = () => show('tag'); return e; }

  function sterne(b) { const e = el('span', 'sterne'); e.setAttribute('role', 'img'); e.setAttribute('aria-label', `Sterne: ${STERNE.filter(([s]) => b & s).map(x => x[1]).join(', ') || 'noch keine'}`); e.append(...STERNE.map(([s]) => el('i', b & s ? 'an' : '', '★'))); return e; }

  function stand(knopf) { // Level und Weg bis zum nächsten, auf der Startseite als Knopf zum Trickbuch
    const p = g.buch.stand(), e = el(knopf ? 'button' : 'div', 'stand'), t = el('span'), i = el('i'), n = g.buch.alle.filter(g.buch.frei).length; i.style.setProperty('--x', `${p.teil * 100}%`);
    const zahl = v => v.toLocaleString('de-DE'), sn = `${p.sterne} ${p.sterne === 1 ? 'Stern' : 'Sterne'}`, weg = [p.rest && `${zahl(p.rest)} Erfahrung`, p.fehlt && `${p.fehlt} ${p.fehlt === 1 ? 'Stern' : 'Sterne'}`].filter(Boolean).join(' und ');
    t.append(el('b', '', p.rang ? `${p.titel}, Rang ${p.rang}` : `Level ${p.l}`), el('small', '', knopf ? `${n} von ${g.buch.alle.length} Tricks frei, ${sn}. Ansehen und auswählen` : p.l > 11 ? `${sn}. Noch ${weg} bis Rang ${p.rang + 1}.` : `${sn}. ${p.rest ? `Noch ${zahl(p.rest)} Erfahrung bis Level ${p.l + 1}.` : `Erfahrung reicht für Level ${p.l + 1}.`}`)); if (p.pruefung && (!knopf || !p.rest)) t.append(el('small', 'pruef', `Prüfung für Level ${p.pruefung.lv}: ${p.pruefung.text}`)); e.append(t, i);
    if (knopf) { e.dataset.go = 'tricks'; e.onclick = () => show('tricks'); } return e;
  }

  function dial() { // Windrose auf der Karte des Reviers, ziehen oder Pfeiltasten
    const wrap = el('div', 'dial'), cv = el('canvas'), info = el('div'), name = el('b'), sub = el('p'), typ = el('button', 'typ', 'Typische Richtung'), c = cv.getContext('2d'), M = g.chart(), C = 260, RR = 206; cv.width = cv.height = C * 2; cv.tabIndex = 0; cv.setAttribute('role', 'slider'); cv.setAttribute('aria-label', 'Windrichtung'); cv.setAttribute('aria-valuemin', 0); cv.setAttribute('aria-valuemax', 359);
    const draw = () => {
      const d = degree(), a = d * Math.PI / 180, [sx, sz] = M.zu(...g.SPOTS[cfg.spot].start), s = RR * 2 / M.side, mid = (p, a, b) => Math.max(a + M.side / 2, Math.min(p, b - M.side / 2)), cx = mid(sx, M.x0, M.x1), cz = mid(sz, M.z0, M.z1);
      c.clearRect(0, 0, C * 2, C * 2); c.fillStyle = '#0b2239'; c.beginPath(); c.arc(C, C, C - 2, 0, 7); c.fill(); c.save(); c.beginPath(); c.arc(C, C, RR, 0, 7); c.clip(); c.drawImage(M.cv, C + (M.x0 - cx) * s, C + (M.z0 - cz) * s, (M.x1 - M.x0) * s, (M.z1 - M.z0) * s);
      c.translate(C, C); c.rotate(a); c.strokeStyle = 'rgba(232,244,243,.5)'; c.lineWidth = 5; c.lineCap = 'round'; for (let i = -2; i <= 2; i++) if (i) { c.beginPath(); c.moveTo(i * 62, -62); c.lineTo(i * 62, 62); c.moveTo(i * 62 - 13, 44); c.lineTo(i * 62, 62); c.lineTo(i * 62 + 13, 44); c.stroke(); } c.restore();
      c.fillStyle = '#5fd3c9'; c.strokeStyle = '#0e2a47'; c.lineWidth = 5; c.beginPath(); c.arc(C + (sx - cx) * s, C + (sz - cz) * s, 10, 0, 7); c.fill(); c.stroke();
      c.font = '600 27px "Space Grotesk",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; for (let i = 0; i < 16; i++) { const q = i * Math.PI / 8, r = C - 27; if (i % 4) { c.fillStyle = 'rgba(232,244,243,.55)'; c.beginPath(); c.arc(C + Math.sin(q) * r, C - Math.cos(q) * r, i % 2 ? 3 : 5, 0, 7); c.fill(); } else { c.fillStyle = '#e8f4f3'; c.fillText('NOSW'[i / 4], C + Math.sin(q) * r, C - Math.cos(q) * r + 2); } }
      c.save(); c.translate(C, C); c.rotate(a); c.beginPath(); c.moveTo(0, -RR + 104); c.lineTo(38, -RR + 40); c.lineTo(15, -RR + 48); c.lineTo(15, -C + 6); c.lineTo(-15, -C + 6); c.lineTo(-15, -RR + 48); c.lineTo(-38, -RR + 40); c.closePath(); c.fillStyle = '#5fd3c9'; c.strokeStyle = '#0e2a47'; c.lineWidth = 5; c.lineJoin = 'round'; c.fill(); c.stroke(); c.restore();
      name.textContent = `Wind aus ${compass(d)}`; sub.textContent = shoreText(d); typ.disabled = cfg.dir == null; cv.setAttribute('aria-valuenow', Math.round(d)); cv.setAttribute('aria-valuetext', name.textContent);
    };
    const turn = d => { d = (Math.round(d / 22.5) * 22.5 + 360) % 360; cfg.dir = d === (Math.round(typical() / 22.5) * 22.5) % 360 ? null : d; draw(); };
    const at = e => { const r = cv.getBoundingClientRect(); turn(Math.atan2(e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY) * 180 / Math.PI); };
    cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); at(e); }; cv.onpointermove = e => { if (cv.hasPointerCapture(e.pointerId)) at(e); }; cv.onpointerup = cv.onpointercancel = () => g.apply();
    cv.onkeydown = e => { const k = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (k) { e.preventDefault(); turn(Math.round(degree() / 22.5) * 22.5 + k * 22.5); g.apply(); } }; typ.onclick = () => { cfg.dir = null; draw(); g.apply(); };
    draw(); info.append(name, sub, typ); wrap.append(cv, info); return wrap;
  }

  function show(s) {
    if (!felder().includes(s) && !['tricks', 'quellen', 'tag', 'grafik'].includes(s)) s = 'haupt'; const a = document.activeElement, bleibt = s === step && $('wb').contains(a) && a.dataset.v ? `[data-k="${a.dataset.k}"][data-v="${a.dataset.v}"]` : '', neu = s !== step; step = s; const [title, ...body] = BODY[s](), haupt = s === 'haupt', h = $('wt');
    $('menu').dataset.step = s; h.textContent = title; $('wb').replaceChildren(...body); $('wz').hidden = s !== 'tricks'; $('recht').hidden = !haupt;
    $('hint').textContent = hinweis || (haupt ? ((cfg.sport === 'kite' && cfg.board === 'foil' && 'Bis etwa 15 km/h schwimmt das Board, dann hebt es ab. Oben brauchst du wenig Zug und läufst viel Höhe. Im Flachen hakt das Foil ein.') || (cfg.sport === 'kite' && cfg.board === 'freestyle' && (g.brandet() ? 'Hier brechen Wellen, deshalb springst du wie mit dem Freeride-Twintip. Freestyle geht auf flachem Wasser.' : 'Freestyle: Der Kite bleibt tief, der Sprung ist flach und schnell. „Sprung“ halten, bei Grün loslassen, dann den Trick wählen.')) || g.SPORTS[cfg.sport].hint[cfg.spot] || g.SPOTS[cfg.spot].hint) + g.records() + (matchMedia('(pointer:coarse) and (orientation:portrait)').matches ? ' Quer gehalten siehst du mehr vom Revier.' : '') : ''); hinweis = '';
    $('wback').hidden = haupt || OFFEN.includes(s); $('go').hidden = !haupt && s !== 'tag' && !OFFEN.includes(s); $('go').textContent = haupt ? 'Aufs Wasser' : s === 'tag' ? 'Losfahren' : 'Fertig'; (bleibt && $('wb').querySelector(bleibt) || h).focus({ preventScroll: true }); if (neu) $('menu').scrollTop = 0;
  }
  let start = 0; $('wback').onclick = () => { want = ''; if (step === 'tag') { start++; $('go').disabled = false; } show('haupt'); };
  $('wq').onclick = () => show('quellen'); $('wg').onclick = () => show('grafik');
  $('go').onclick = async () => {
    const b = $('go'); if (step === 'tag') { const n = ++start, gilt = () => step === 'tag' && n === start; b.disabled = true; $('hint').textContent = 'Das Revier wird geladen'; let h = ''; try { await g.tages.start(gilt); } catch { h = 'Das Revier ließ sich nicht laden. Prüf die Verbindung und tipp noch einmal.'; } if (gilt()) { $('hint').textContent = h; b.disabled = false; } return; }
    if (step !== 'haupt') return show('haupt'); let gut = true; b.disabled = true;
    while (busy) { const n = busy; gut = await n; if (busy === n) busy = null; } // lädt noch ein Revier, wartet der Start darauf
    b.disabled = false; if (gut && step === 'haupt') g.play();
  };
  return { show, get step() { return step; } };
}
