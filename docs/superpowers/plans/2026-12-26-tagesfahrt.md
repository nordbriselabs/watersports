# Pause, Ton, Installieren und Tagesfahrt: Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Schritte haben Kästchen (`- [ ]`).

**Goal:** Drei Ärgernisse beheben und eine tägliche Zwei-Minuten-Fahrt mit drei Aufgaben einbauen.

**Architecture:** `js/tagesfahrt.js` ist reine Logik ohne DOM, `js/blatt.js` zeigt Pause und Ergebnis, `js/game.js` bekommt nur Haken. `sw.js` merkt sich, was die Seite geladen hat.

**Tech Stack:** JavaScript-Module ohne Build, Three.js 0.180, Tests mit Node und Playwright (`tests/play.py`).

**Spec:** docs/superpowers/specs/2026-12-26-tagesfahrt-design.md

## Global Constraints

- Nichts von fremden Servern laden. Kein Build-Schritt.
- Texte deutsch, geduzt, mit „…“ als Anführung. Zahlen mit Komma.
- Fahrzeit 120 s, je Aufgabe 500 Punkte, Boje wie bisher 100 + max(0, 150 − 3·s).
- Eigene Einstellungen (`luv-cfg`) dürfen durch die Tagesfahrt nicht verändert werden.

## Review Focus

- Tab während der Tagesfahrt schließen: Beim nächsten Start gelten die eigenen Einstellungen (Task 3).
- Mitternacht während der Fahrt: Ergebnis zählt für den Tag des Starts (Task 2).
- Zeit läuft im Sprung oder im Sturz ab: Sprung zählt noch, danach genau ein Ergebnisblatt (Task 3).
- `localStorage` gesperrt oder kaputt: Tagesfahrt läuft trotzdem (Task 2).
- Teilen abgebrochen oder Zwischenablage gesperrt: kein Fehler, Text bleibt kopierbar (Task 3).

### Task 1: Pause und Ton
**Files:** Create `js/blatt.js`; Modify `js/game.js`, `js/sound.js`, `index.html`; Test `tests/play.py --teil pause`
**Interfaces:** Produces `zeigeBlatt({ titel, unter, gross, zeilen: [[ok, text]], knoepfe: [[text, fn]], esc })`, `schliesse()`; in `game.js` `pause()`, `weiter()`, `halt`; `Sound.ruhe(an)`
- [ ] Test: Knopf und Esc öffnen das Blatt; Lage und Punkte bleiben bei „Weiter“ gleich; die Schleife steht (`T.loop`); „Ins Menü“ beendet; `visibilitychange` hält an; Ton steht auf `suspended`; `luv-cfg.stumm` übersteht das Neuladen
- [ ] Test schlägt fehl, umsetzen, Test läuft, `--teil menue` und `tasten` laufen, Commit

### Task 2: Logik der Tagesfahrt
**Files:** Create `js/tagesfahrt.js`, `tests/tagesfahrt.mjs`; Modify `package.json`
**Interfaces:** Produces `tagVon(datum) → { key, name, kurz, cfg, saat, aufgaben: [{ art, v, id, text }], tricks: [id] }`; `class Fahrt { rest, punkte, bojen; wurf(); tick(dt, kmh, luft) → 'zehn' | 'ende' | undefined; boje(); sprung(h, seq); trick(id); neu() → [Aufgabe]; stand() → [[ok, text]] }`; `rekord(key)`, `merke(key, punkte, geschafft) → istRekord`; `teiltext(tag, punkte, stand, url)`
- [ ] Tests: gleicher Tag gleich, 400 Tage gültig (Sportart nach Wochentag, Revier fährt die Sportart, drei verschiedene Aufgaben, Trick in `tricks`, höchstens sechs Plätze), gleicher Kurswurf, jede Aufgabenart wird genau einmal erfüllt, Zeit im Sprung, Speicher kaputt
- [ ] Test schlägt fehl, umsetzen, Test läuft, Commit

### Task 3: Tagesfahrt im Spiel
**Files:** Modify `js/game.js`, `js/menu.js`, `index.html`; Test `tests/play.py --teil tagesfahrt`, `tagesfahrt2`
**Interfaces:** Consumes Task 1 und 2. Produces `g.tages = { tag(), rekord(), start() }` für `js/menu.js`, Schritt `tag` im Menü
- [ ] Test: Kachel, Seite, Start, gleicher Kurs bei „Nochmal“, Uhr steht im Anflug, Ergebnis genau einmal, Rekord, Einstellungen unverändert, `#tag` öffnet die Seite, Teilen mit und ohne `navigator.share`, nichts ragt in 320x568 bis 844x390 heraus
- [ ] Test: Autopilot schafft in jedem Revier der Tabelle Bojen und Höhe der Aufgabe, sonst Tabelle anpassen
- [ ] Umsetzen, Tests laufen, Commit

### Task 4: Teilen, Installieren, ohne Netz
**Files:** Create `tools/build_symbole.py`, `manifest.webmanifest`, `assets/symbol-*.png`, `assets/teilen.jpg`; Modify `sw.js`, `index.html`, `js/game.js`; Test `tests/play.py --teil offline`
- [ ] Test: nach dem ersten Besuch startet das Spiel ohne Netz im selben Revier; geänderte Datei kommt mit Netz sofort an; Manifest und Bilder haben die genannten Maße
- [ ] Umsetzen, Test läuft, Commit

### Task 5: README und Durchsicht
- [ ] README (Tagesfahrt, Pause, ohne Netz, Tabelle, Testteile), alle Testteile, frische Durchsicht des ganzen Zweigs, Push
