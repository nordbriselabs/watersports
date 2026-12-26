# Kitestart, Wasserstart und Höhelaufen: Plan

**Entwurf:** `docs/superpowers/specs/2026-12-26-kite-wasserstart-design.md`

**Aufbau:** `js/relaunch.js` kennt nur Geometrie und Zeit und läuft ohne Browser: `beginn(k, h, L)` merkt sich, wo der Kite abstürzt, `bahn(b, f, u)` liefert daraus Ort, Lage der Kappe und Nase, `zaeh(A, wind)` streckt die Dauer. `js/game.js` führt damit in `kiteSim` den Kite, solange `K.down > 0` ist (Restzeit in Sekunden, alle bisherigen Abfragen bleiben gültig). `P.ws` ist der laufende Wasserstart: `{ t, sd }`, Phasen: sitzen, abtauchen, nach Lee. Er nutzt denselben Zug wie das Anfahren nach der Wende (`P.wz`) und die Sitzhaltung vom Strandstart (`st.auf`).

- [x] `js/relaunch.js` mit Test in `tests/physics.mjs`: Bahn ohne Sprung, Kite nie unter Wasser, Ende am Fensterrand bei rund 50°, Dauer 3 bis 4,5 s bei 18 kn mit 12 m², länger bei 12 kn
- [x] Kitestart im Spiel, Test `tests/play.py --teil kitestart`: bei 12, 18, 25 und 33 kn aus Front- und Backstall. Kein Bild mit mehr als 6° Bewegung, danach 10 s in der Luft, Lenken gegen den Wind verkürzt
- [x] Wasserstart nach Sturz und beim „Los“ am Strand, Test `tests/play.py --teil wasserstart`: erst sitzen, Kite taucht durch die Powerzone, erster Kurs 100 bis 125° zum Wind, dann Halbwind, 5 s nach dem Auftauchen über 20 km/h (bei 12 kn über 15, Foilboard über 12)
- [x] Höhelaufen: Kite 33 bis 42° über dem Wasser bei gehaltenem Stick, Höhe gegen den Wind nicht schlechter als vorher, Test in `--teil kitestart`
- [x] README, alle Testteile grün außer `bretter` (Wing und SUP), das schon vor der Änderung mit denselben Meldungen fehlschlug. `sw.js` lernt neue Dateien von selbst

**Worauf achten:** Kite im Wasser während eines Sturzes, Halse oder Sprungknopf während des Starts, Foilboard und Directional, Windloch hinter Wald, Ufer kurz nach dem Start.
