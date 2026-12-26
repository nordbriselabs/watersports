# Nächste Stufe: Bestandsaufnahme und Plan

**Goal:** Das Spiel dort besser machen, wo es noch sichtbar oder messbar hinter der Wirklichkeit liegt. Nicht mehr Code, sondern belegte Verbesserungen: jede Etappe mit Vorher-Nachher-Bild oder Messwert.

**Architecture:** Bleibt wie sie ist. Three.js 0.180 ohne Build, kleine Module ohne Spiel und Bild für alles, was sich in Node prüfen lässt, `js/game.js` bekommt nur Haken.

**Tech Stack:** JavaScript-Module, GLSL in den Modulen, Tests mit Node (`tests/physics.mjs`) und Playwright (`tests/play.py`).

## Bestandsaufnahme

Stand `f35f5a4`, 45 zusammengeführte Pull Requests. Gesichtet sind alle, gemessen wurde am laufenden Spiel.

### Was schon da ist

| Bereich | Stand | zuletzt |
|---|---|---|
| Wasser | Seegang je Windstärke aus einer Formel für Bild und Physik, Kräuselung in fünf Lagen, Spiegelung der Umgebung und des Fahrers, Brechung, Schaumkarte, Brandung mit Lippe, Bugwellen | #19 bis #23, #44 |
| Wind | Windfeld mit Abdeckung, Höhenprofil, ziehende Böen und Dreher | #9, #18, #44 |
| Kite | Windfenster, Anstellwinkel mit Abriss, vier Kites, Loop, Start aus dem Wasser, Größenwahl | #2, #3, #18, #34, #41, #42, #44 |
| Board und Foil | Schwimmkörper auf drei Punkten, Beine als Feder, Foil als Tragflügel, Abdrift der Finne | #15, #31, #44 |
| Fahrer | Figur mit 27 Knochen, Haltung je Sportart, Trägheit, Sturz mit Massepunkten | #14, #15, #24 |
| Bild | vier Grafikstufen mit Automatik, Tageslauf, Überstrahlen, fester Takt mit Zwischenbildern | #20, #44 |
| Reviere | sieben echte Reviere und die Flusswelle, Leben am Ufer, andere auf dem Wasser mit Vorfahrt | #8, #12, #36, #37, #42 |

### Wo es noch hakt

Gemessen mit Autopilot über 25 bis 30 s je Kurs (Reschensee, Fassung `f35f5a4`) und im Software-Renderer bei 844 × 390 Bildpunkten.

| Nr. | Befund | Beleg | wirklich |
|---|---|---|---|
| W1 | Das Wetter steht still. Nur die Sonne wandert im Tageslauf | sechs feste Wetter in `LIGHTS` | Schauer ziehen durch, davor frischt es auf |
| W2 | Regen sind dicke weiße Striche, das Wasser merkt nichts davon | Bild `04-regen` | feine Fäden, Ringe auf dem Wasser, matter Glanz |
| W3 | Die Glitzerbahn zur tiefen Sonne ist ein schmaler Strich | Bild `02-abend-sonne` | breite Bahn bis vor die Füße, je rauer das Wasser, desto breiter |
| P1 | Windsurfer ist langsamer als das Twintip | 18 kn halbwinds 36 gegen 45 km/h | Freeride 40 bis 50, Twintip 30 bis 40 |
| P2 | Segel und Wing wachsen bei wenig Wind nicht mit | 12 kn: Gleiten nur genau halbwinds, Wing fällt bei 60° vom Foil | 7,5 bis 8,5 m², Gleiten mit 25 bis 32 km/h |
| P3 | Seegang kostet kein Tempo | Ellenbogen 55, Brouwersdam 54 km/h bei 25 kn | 15 bis 25 % weniger |
| P4 | SUP fährt gegen 25 kn noch 4,5 km/h | ruhig 7,4 km/h | 0 bis 2 km/h |
| P5 | Kitefoil ist langsamer als das Twintip | 12 kn: 25 bis 29 gegen 33 km/h | 32 bis 40 km/h |
| P6 | Böen kommen am Kite kaum an | 7 bis 9 N je kn statt 75 bis 95 | Zug folgt der Böe zur Hälfte |
| P7 | Halsen sind sehr eng | Kite 17 m Durchmesser, 2,3 g | 25 bis 35 m |
| M1 | Die Stufe „Niedrig“ spart am Wasser nichts außer Bildpunkten | Wasser kostet in jeder Stufe rund die Hälfte der Bildzeit | am Handy zählt jede Rechnung je Bildpunkt |
| G1 | Die Flusswelle hat Mauern aus groben Klötzen | Bild `07-fluss` | Mauerwerk, Wasser staut sich an der Welle |
| A | Fahrer, Material und Modelle | Audit läuft, Ergebnis folgt unten | |

Für gut befunden und nicht angefasst: scheinbarer Wind an Kite, Segel und Wing, Leinenzug, Höhelaufen des Twintips, Wing auf dem Foil, hohe Sprünge, SUP in Ruhe, Seegangstabelle, Windfeld, fester Takt.

## Global Constraints

- Fünf Sportarten und alle acht Reviere bleiben. Nichts von fremden Servern, kein Build-Schritt.
- Physik und Bild lesen dieselben Werte: Was man sieht (Front, Regen, Seegang), spürt man.
- Handy: Touch-Steuerung unverändert, keine Etappe darf die Stufen „Niedrig“ und „Mittel“ teurer machen.
- Feste Wetter und Windstärken fahren sich wie bisher, außer wo ein Befund oben es anders verlangt. Jede Änderung an Fahrwerten wird vorher und nachher gemessen.
- Texte deutsch, geduzt, mit „…“. `README.md` und `js/neu.js` wandern mit.

## Etappen

Reihenfolge nach Wirkung je Aufwand und nach Risiko für bestehende Tests.

### Etappe 1: Wechselhaftes Wetter (W1, W2)
**Files:** Create `js/wetter.js`; Modify `js/world.js`, `js/game.js`, `js/wasser.js`, `js/menu.js`, `js/sound.js`; Test `tests/physics.mjs`, `tests/play.py --teil wetter`
- [ ] `wetter(u)`: Anteile Sonne, Grau, Dunkel, dazu Regen, Front, Windfaktor, Dreher. Ohne Grafik, in Node geprüft
- [ ] Himmel mischt die drei festen Wetter und malt in Streifen nach wie beim Tageslauf
- [ ] Front: Wind frischt um ein Sechstel auf und dreht rechts, im Schauer böiger, dahinter ein Loch. Wasser raut auf und wirft mehr Schaumkronen
- [ ] Regen: feine Fäden mit Stärke, Ringe und Kronen auf dem Wasser, Ton nach Stärke
- [ ] Neues Wetter „Wechselhaft“ im Menü, feste Wetter unverändert

### Etappe 2: Fahrwerte nach Messung (P1 bis P5)
**Files:** Modify `js/game.js`, `js/foil.js`; Test `tests/physics.mjs`, `tests/play.py --teil kurse, antritt, halsen2, wingwende, sup, kfoil, 33`
- [ ] P1: Windsurfer gleitet freier (`ind`, `c2`), Ziel 40 bis 45 km/h bei 18 kn
- [ ] P2: größeres Segel und größerer Wing unter 18 kn
- [ ] P3: Seegang bremst Brett und Twintip, nicht das Foil
- [ ] P4: SUP im Gegenwind
- [ ] P5: Kitefoil mit weniger Profilwiderstand
- [ ] Polare vorher und nachher als Tabelle im README

P6 und P7 ändern das Fahrgefühl am stärksten und reißen die meisten Prüfungen (`antritt`, `kurzhalse`, `druck`). Sie kommen erst nach einer Probefahrt mit dir dran.

### Etappe 3: Wasser im Licht (W3)
**Files:** Modify `js/wasser.js`; Test `tests/play.py --teil wasser, grafik`
- [ ] Breite der Glitzerbahn aus der Rauheit des Wassers, tiefe Sonne zieht sie lang

### Etappe 4: Sparsames Wasser am Handy (M1)
**Files:** Modify `js/wasser.js`, `js/qualitaet.js`, `js/game.js`; Test `tests/play.py --teil grafik`
- [ ] Eigene Fassung des Wassershaders für „Niedrig“ ohne Kaustik, Schaumrelief, Schaumstreifen und feinste Kräuselung
- [ ] Bildzeit im Software-Renderer vorher und nachher

### Etappe 5: Fahrer, Material und Modelle (A)
Das Audit hat acht Punkte gefunden. Der Reihe nach, was man beim Fahren am meisten sieht:

**Files:** Modify `js/rider.js`, `js/kites.js`
- [ ] A1 Foil: gepfeilter Flügel mit Profil, Mast mit Tropfenprofil statt Quadern (`hydrofoil()`)
- [ ] A2 Fußschlaufen als gepolsterte Bänder, Füße des Windsurfers stehen darin, Mastfuß am Brett (`strap()`, `buildCraft`, `buildSail`)
- [ ] A3 Wing: Fronttube und Strut mit Bauch, Tuch mit Segmenten, Griffe (`buildWing()`)
- [ ] A4 Segeltuch gibt im Wind nach, statt starr zu stehen (`buildSail().set`)

Später, nach einer Probefahrt: Mitfahrer als Kapselpuppen (`person()` in `js/spots.js`, `js/foiler.js`), der Wing kippt das Bild nach der Halse um 51 Grad, Haare und Boje.

### Etappe 6: Flusswelle (G1)
**Files:** Modify `js/world.js`
- [ ] Mauerwerk und Brücke mit Fugen und Bewuchs statt Klötzen

## Review Focus

- Feste Wetter: Bild und Fahrt müssen ohne „Wechselhaft“ bitgleich zum Stand davor bleiben (Etappe 1).
- Front bei 33 Knoten: Die zusätzliche Böe darf niemanden reihenweise umwerfen.
- Tagesfahrt: Ihr Wetter kommt aus einer eigenen Liste, die Tage dürfen sich nicht ändern.
- Fahrwerte: Jede Zahl im README, die sich ändert, wird neu gemessen.
