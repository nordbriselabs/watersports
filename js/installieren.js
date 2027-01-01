// „Als App installieren“ im Startmenü. Android und PC (Chrome, Edge) bekommen den Dialog des Browsers, iPhone und iPad eine Anleitung, denn dort darf eine Seite nicht selbst fragen.
// Das Angebot des Browsers fängt index.html auf (window.angebot), es kann vor den Modulen kommen
import { txt } from './sprache.js';
import { zeigeBlatt, schliesse } from './blatt.js';
import { alsApp } from './ohnenetz.js';
const $ = i => document.getElementById(i), wi = $('wi');
const apple = navigator.standalone === false; // die Angabe gibt es nur auf iPhone und iPad
let offen = false;

const zeigen = () => { wi.hidden = alsApp() || !(window.angebot || apple); };
const zu = () => { offen = false; schliesse(); $('menu').inert = false; wi.focus({ preventScroll: true }); };
wi.onclick = async () => {
  const a = window.angebot;
  if (a) { window.angebot = null; zeigen(); await Promise.resolve(a.prompt()).catch(() => {}); return; } // jedes Angebot gilt nur für eine Frage. Lehnt man ab, schickt der Browser ein neues
  if (!apple) return; offen = true; $('menu').inert = true;
  zeigeBlatt({ titel: txt('Als App installieren'), unter: txt('Dann hat das Spiel ein eigenes Symbol und startet auch ohne Netz. Dein Level aus Safari kommt nicht mit, in der App fängst du neu an.'),
    schritte: [txt('Tippe in Safari auf „Teilen“, das Quadrat mit dem Pfeil nach oben. Siehst du es nicht, steckt es hinter den drei Punkten.'), txt('Wähle „Zum Home-Bildschirm“.'), txt('Tippe auf „Hinzufügen“.')], knoepfe: [[txt('Verstanden'), zu]], esc: zu });
};
$('blatt').addEventListener('keydown', e => { if (offen && e.code === 'Escape') zu(); }); // während der Fahrt kümmert sich js/game.js um Esc
addEventListener('angebot', zeigen); addEventListener('appinstalled', () => { window.angebot = null; zeigen(); }); zeigen();
