# Kite auf der Welle: Plan

**Ziel:** Der Kite fliegt beim Wellenreiten passend zu Bottom Turn und Top Turn und wirkt auf Zug und Tempo.

**Entwurf:** `docs/superpowers/specs/2026-12-28-kite-auf-der-welle-design.md`

**Aufbau:** `js/rittkite.js` rechnet ohne Browser, wohin der Kite soll (`fuehre`). `schweben` und `wellenritt` in `js/game.js` setzen es um.

- [x] Tests in `tests/physics.mjs`: Kite steigt im Bottom Turn, ist vor dem Top Turn wieder unten, kleiner Weg bei viel Wind, größer bei auflandigem Wind, Bar, Rhythmus
- [x] `fuehre(k, dt, { lenk, auf, turns, kn, land })` in `js/rittkite.js`
- [x] Teil `wellenkite` in `tests/play.py`: dasselbe im echten Ritt, dazu Bauarten und Tempo
- [x] `schweben` und `wellenritt` anschließen
- [x] Bestehende Teile `welle` bis `welle4` und `wellentricks` bis `wellentricks3` laufen weiter
- [x] README, `js/neu.js`
