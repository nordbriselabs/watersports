# „Als App installieren“ im Startmenü: Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Schritte haben Kästchen (`- [ ]`).

**Goal:** Ein Eintrag im Startmenü, der die Installation als App anbietet.

**Architecture:** `js/installieren.js` entscheidet, ob der Eintrag `#wi` zu sehen ist, und was ein Tipp auslöst. Das Angebot des Browsers (`beforeinstallprompt`) fängt ein kleines Skript in `index.html` auf, weil es vor den Modulen kommen kann. Die Anleitung nutzt das vorhandene Blatt.

**Tech Stack:** JavaScript-Module ohne Build, Tests mit Playwright (`tests/play.py`).

**Spec:** docs/superpowers/specs/2026-12-26-installieren-design.md

## Global Constraints

- Nichts von fremden Servern laden. Kein Build-Schritt.
- Texte deutsch, geduzt, mit „…“ als Anführung.

## Review Focus

- Das Angebot kommt, bevor die Module geladen sind: Eintrag ist trotzdem da.
- Dialog abgelehnt: `prompt()` geht je Angebot nur einmal, der Eintrag kommt erst mit einem neuen Angebot wieder.
- Über die Adresszeile installiert: Eintrag verschwindet.
- Anleitung offen und Esc oder Tab auf dem iPad: Esc schließt, das Menü darunter ist gesperrt.
- Kleine Handys (320x568) und Querformat (667x331): nichts ragt heraus oder überlappt.

### Task 1: Eintrag, Dialog und Anleitung
**Files:** Create `js/installieren.js`; Modify `index.html`, `js/blatt.js`, `js/ohnenetz.js`, `js/menu.js`, `README.md`; Test `tests/play.py --teil installieren` (`tests/ablauf.py`)
**Interfaces:** Consumes `zeigeBlatt`, `schliesse`. Produces `alsApp(): boolean` in `js/ohnenetz.js`, `zeigeBlatt({ …, schritte: [text] })` als nummerierte Liste, `window.angebot` und das Ereignis `angebot`
- [x] Test für alle Fälle aus Entwurf und Review Focus schreiben, er schlägt fehl
- [x] Umsetzen, Test läuft
- [x] Teile `offline`, `pause`, `menue`, `intro`, `tagesfahrt` laufen weiter, echter Chromium zeigt den Eintrag
- [x] README, Commit, Push
