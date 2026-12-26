// „Das ist neu“: Wer das Spiel schon kennt und nach einem Update wiederkommt, liest einmal kurz, was sich geändert hat.
// Der Browser merkt sich die Nummer des letzten gelesenen Eintrags (luv-neu). Wer zum ersten Mal spielt, bekommt nichts gezeigt.
// Neue Einträge kommen oben dazu, mit der nächsten Nummer. Kurze Sätze für Spieler, keine Technik
import { zeigeBlatt, schliesse } from './blatt.js';
export const NEU = [
  { nr: 3, was: ['Neues Wetter „Wechselhaft“: Erst scheint die Sonne, dann zieht es zu. Vor dem Schauer frischt der Wind auf und dreht, dahinter kommt ein Loch.', 'Regen fällt in feinen Fäden und schlägt Ringe aufs Wasser.'] },
  { nr: 2, was: ['Foil: Es trägt jetzt wie ein echter Flügel. Zu langsam sinkst du ab, in Böen und steilen Wellen musst du mehr ausgleichen.', 'Kiten: Böen treffen den Kite sofort und ziehen über das Wasser, du siehst und spürst sie kommen.', 'Neues Wetter „Tageslauf“: Die Sonne zieht vom Morgen bis zum Abend.', 'Im Menü unter „Grafik“ stellst du ein, wie fein das Bild ist. „Automatisch“ passt sich deinem Gerät an.'] },
  { nr: 1, was: ['Wingfoilen: Der Stick vor und zurück ist jetzt dein Gewicht. Nach vorn sinkt das Foil, nach hinten steigt es. Zu weit hinten kommt es aus dem Wasser.', 'Wingfoilen: „Wenden“ öffnet eine Auswahl mit Duck Jibe, Foil 360, Halsen und Wenden auf und aus Toeside und dem Fußwechsel.'] },
];
export const STAND = Math.max(...NEU.map(e => e.nr));
// alt: Nummer, die der Spieler zuletzt gesehen hat. Liefert die Zeilen der neueren Einträge, die neuesten zuerst und höchstens acht
export const neues = (alt, liste = NEU) => liste.filter(e => e.nr > alt).sort((a, b) => b.nr - a.nr).flatMap(e => e.was).slice(0, 8);
// gesehen: was im Speicher steht (null: noch nie), kennt: ob der Browser das Spiel schon gespielt hat
export const gelesen = (gesehen, kennt) => gesehen === null ? (kennt ? 0 : STAND) : Number(gesehen) || 0;
export function zeigeNeu() {
  let alt = STAND; try { alt = gelesen(localStorage.getItem('luv-neu'), !!(localStorage.getItem('luv-cfg') || localStorage.getItem('luv-best'))); localStorage.setItem('luv-neu', STAND); } catch { return false; }
  const zeilen = neues(alt); if (!zeilen.length) return false;
  const los = () => { if (document.getElementById('intro') || !document.getElementById('blatt').hidden) return setTimeout(los, 300); /* erst nach dem Intro, und nie über einem anderen Blatt */ zeigeBlatt({ titel: 'Das ist neu', unter: 'Seit deinem letzten Besuch:', schritte: zeilen, knoepfe: [['Weiter', schliesse]], esc: schliesse, sperre: 400 }); }; los(); return true;
}
