// „Das ist neu“: Wer das Spiel schon kennt und nach einem Update wiederkommt, liest einmal kurz, was sich geändert hat.
// Der Browser merkt sich die Nummer des letzten gelesenen Eintrags (luv-neu). Wer zum ersten Mal spielt, bekommt nichts gezeigt.
// Neue Einträge kommen oben dazu, mit der nächsten Nummer. Kurze Sätze für Spieler, keine Technik
import { zeigeBlatt, schliesse } from './blatt.js';
export const NEU = [
  { nr: 8, was: ['Wellen abreiten: Fahr am Brouwersdam ab 18 Knoten oder in Kapstadt Richtung Strand. Erwischst du eine Welle, reitest du sie von selbst ab und ziehst mit dem Stick Kurven. Das geht beim Kiten, Windsurfen und Wingfoilen.', 'Kiten: Auf der Welle schwebt der Kite mit, am ruhigsten der Wave-Kite. An der Brandung klappt die Liste der Wenden nicht mehr von selbst auf, sie öffnet über „Wenden“.'] },
  { nr: 7, was: ['Neues Revier Kapstadt: Kite Beach in Blouberg mit Blick auf Tafelberg und Robben Island. Die Dünung rollt in Sets herein: drei große Wellen, dann eine Pause.', 'Kapstadt: Mit dir sind viele Kiter draußen, darunter Profis. Sie springen bei viel Wind bis 30 m hoch, mit Megaloops, Rollen und Board-offs.', 'Kapstadt: Fahr aufs Meer hinaus. Dort triffst du Robben, Delfine, Haie und ganz draußen Wale.'] },
  { nr: 6, was: ['Windsurfen und Wingfoilen: Der Sprungbalken hat jetzt den weißen Streifen in der Mitte. Triff ihn mit viel Fahrt, dann springst du am höchsten. Jedes Level bringt mehr.', 'Windsurfen: „Wenden“ öffnet eine Auswahl mit Schneller Wende, Powerhalse, Duck Jibe, Helitack und Carving 360.', 'Wingfoilen: Das Foil ist schneller, bei 18 Knoten gut 40 km/h, und springt etwa doppelt so hoch.'] },
  { nr: 5, was: ['Surfen und SUP gibt es nicht mehr, mit ihnen geht die Flusswelle. Es bleiben Kiten, Wingfoilen und Windsurfen.', 'Tagesfahrt: Freitags geht es jetzt zum Wingfoilen.'] },
  { nr: 4, was: ['Kiten: Mit „Power“ fliegt der Kite runde, gleichmäßige Bögen statt eckiger Haken.', 'Kiten: Der Downloop in Fahrt kippt eng an, zieht tief durch die Powerzone und schiebt dich spürbar an. Danach ist der Zug sofort wieder da.'] },
  { nr: 3, was: ['Neues Wetter „Wechselhaft“: Erst scheint die Sonne, dann zieht es zu. Vor dem Schauer frischt der Wind auf und dreht, dahinter kommt ein Loch.', 'Regen fällt in feinen Fäden und schlägt Ringe aufs Wasser.', 'Windsurfen: Das Brett gleitet freier, bei 18 Knoten läufst du gut 40 km/h. Raue See kostet etwas Fahrt.', 'Bei 12 Knoten fährst du ein größeres Segel und einen größeren Wing, im Sturm kleinere. Du siehst es am Material.', 'Foilboard am Kite: so schnell wie das Twintip. Wird es zu schnell, rettet dich Power loslassen sofort.', 'Neues Foil, gepolsterte Fußschlaufen, ein neuer Wing, und das Segel steht im Wind und killt ohne Druck.', 'Die tiefe Sonne zieht eine breite Glitzerbahn übers Wasser.'] },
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
