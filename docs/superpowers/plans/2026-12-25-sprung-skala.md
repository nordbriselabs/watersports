# Sprung-Skala: Plan

**Entwurf:** `docs/superpowers/specs/2026-12-25-sprung-skala-design.md`

**Aufbau:** `js/skala.js` kennt nur Zeit und Zonen (`zeiger`, `zone`, `spannung`, `WERT`) und läuft ohne Browser. `js/game.js` zählt die Haltezeit in `P.hz` (0: Skala aus) und ersetzt damit `P.chg` und `P.send`. `P.load` ist die Spannung an dieser Stelle (0 bis 1, bei Grün 1) und steuert Haltung, Kante und Tauchtiefe des Foils.

- [x] `js/skala.js` mit Test in `tests/physics.mjs`
- [x] Absprung aller Sportarten über die Skala, Test `tests/play.py --teil skala`
- [x] Kiten: Kite folgt dem Zeiger in den Zenit, Kante und Haltung mit der Spannung
- [x] Balken in `index.html`, Anzeige in `hud`, Tastenleiste und Hinweise
- [x] Alte Tests halten bis Grün (`T.gruen`), README, alle Teile grün
- [x] Nach dem ersten Ausprobieren: straffe Leinen nach sauberem Absprung bis nach der Landung, Verdrillung erst ab gut einer halben Drehung, Bar nach echtem Vorbild auf der Linie zum Kite, Test in `--teil leinen`

**Worauf achten:** Halten über Landung, Halse oder Wellenanfang hinweg, Abbruch durch Stall oder Technik, Skala am Ufer, Sprung aus der SUP-Trickliste, große Kites bei 12 Knoten, die Skala darf Fahrer, Trickleiste und Knöpfe nicht verdecken.
