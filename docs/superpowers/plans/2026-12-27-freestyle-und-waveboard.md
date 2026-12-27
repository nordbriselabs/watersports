# Freestyle-Twintip und Waveboard-Tricks: Plan

**Goal:** Drei unterscheidbare Kite-Stile: Freeride, Freestyle, Waveboard.

**Spec:** docs/superpowers/specs/2026-12-27-freestyle-und-waveboard-design.md

**Architecture:** Neue Liste in `js/tricks.js`, Weiche `freestyle()` und Pop-Absprung in `js/game.js`, Kachel in `js/menu.js`, Farbe in `js/rider.js`. Das Aerial merkt sich den Ritt in `P.ae`.

## Review Focus

- Listenwechsel mitten im Sprung (Rand der Slufterbucht): Der Sprung behält seine Liste.
- Vorgemerkter Trick, den die neue Liste nicht kennt: wird ignoriert.
- Aerial verpasst die Welle: normale Landung, der Ritt wird gewertet.
- Gespeichertes `twintip` bleibt gültig, `freestyle` wird gespeichert.
- 12 und 33 Knoten: Jeder Trick muss auch dort gelingen können.

## Aufgaben

- [x] **1 Freestyle:** Test `--teil freestyle` (alle Tricks landen, Höhe 1 bis 4 m, Kite bleibt unter 60°, jedes Level bringt etwas, Brandung und Slufterbucht), dann Liste, Weiche, Absprung, Menü, Board
- [x] **2 Waveboard:** Test `--teil wellentricks` (Snap, Floater, Aerial landen, Twintip bekommt keine), dann Erkennung in `wellenritt` und `P.ae`
- [x] **3 Abschluss:** README, „Das ist neu“, bestehende Tests, Commit und Push
