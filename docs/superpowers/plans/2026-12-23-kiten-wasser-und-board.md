# Kiten: Wasser und Board, Umsetzungsplan

**Ziel:** Wasser mit Orbitalbewegung und Schaum mit Gedächtnis, Kiteboard als schwimmender Körper.
**Vorgabe:** `docs/superpowers/specs/2026-12-23-kiten-wasser-und-board-design.md`
**Technik:** three.js 0.180.0, kein Build-Schritt, keine neuen Abhängigkeiten. Texte deutsch.

## Worauf zu achten ist
- Falten im Wasser: Die Verschiebung darf die Fläche bei keiner Windstärke umklappen.
- Shader und JavaScript laufen auseinander: ein Test vergleicht beide.
- Harte Landung oder niedrige Bildrate lässt die Federung explodieren.
- Sehr langsame Fahrt: Das Board sinkt ein, kommt aber wieder ins Gleiten.
- Der Schaum schmiert am Rand seines Ausschnitts, wenn der Fahrer weit fährt oder neu startet.

## Schritte
- [ ] **1. Wellen** (`js/waves.js`, `tests/physics.mjs`): waagerechte Verschiebung `SWAY = 0.5` mal Teilwelle. `rest(x, z)` findet den Ruhepunkt, `surface(x, z, o)` liefert `h, sx, sz, vx, vy, vz`. `capJ` ist die Schwelle, ab der Kämme brechen, aus dem Anteil je Windstärke bestimmt. Tests: Umkehrung auf 1 cm, keine Falten, Tempo gleich der Zeitableitung, Shader gleich JavaScript.
- [ ] **2. Schaum und Wasserfarbe** (`js/foam.js`, `js/world.js`): Schaumkarte im Ruhezustand des Wassers, wandert mit dem Fahrer. Test: Schaum ist nach dem Brechen noch da und nach 40 s weg.
- [ ] **3. Board** (`js/board.js`, `js/game.js`): drei Auftriebspunkte, Fahrer auf gefederten Beinen, Nickbewegung. Zug, Kante und Widerstand wirken nur mit Wasserkontakt und gegen das bewegte Wasser. Tests: gleitet bei 9 m/s 2 bis 10 cm tief, sinkt im Stand ein, übersteht 8 m/s Aufprall, gleiches Ergebnis bei 30 und 60 Bildern.
- [ ] **4. Abnahme:** alle Testfahrten wie vorher grün, Bilder vorher und nachher, README.
