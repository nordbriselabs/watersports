# Foilboard beim Kiten: Plan

**Entwurf:** `docs/superpowers/specs/2026-12-25-kite-foilboard-design.md`

**Aufbau:** `cfg.board === 'foil'`. `kf()` in `js/game.js` heißt „Kite mit Foil“, `direkt()` gilt weiter für beide Bretter ohne Schlaufen. `liste()` liefert `kfoil` für Tricks, Rumpf und Trickauswahl.

- [x] Tests: `tests/play.py --teil kfoil` (Menü, Rückfall, Fahrt, Techniken, Aushebeln, Tricks, Strandstart, Flachwasser)
- [x] Menü und Einstellungen: `js/menu.js`, `js/game.js`, Größen `foil` in `js/kites.js`
- [x] Modell und Haltung: `js/rider.js`, `js/strand.js` (Board am Strand mit dem Foil nach oben)
- [x] Fahrt: `kiteBoard`, `swim`, `tooFast`, `kiteAir`, `turnStep` in `js/game.js`, `HULLS.kfoil` in `js/board.js`
- [x] Tricks und Wenden: `TRICKS.kfoil`, `TURNS_F` in `js/tricks.js`
- [x] README mit gemessenen Werten, alle Tests

**Worauf achten:** gespeichertes Foilboard mit 18 Knoten, Profi-Modus, Windlöcher, Landung zurück aufs Foil, andere Boards unverändert.
