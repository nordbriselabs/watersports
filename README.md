# Luv und Lee

3D-Wassersportspiel für den Browser: Surfen, Windsurfen, Kitesurfen, Wingfoil und SUP an der Nordsee, auf einem Bergsee und auf einer Flusswelle.

## Starten

Es gibt keinen Build-Schritt, ein einfacher Webserver reicht:

```sh
npm start        # http://localhost:8080
```

Three.js 0.180.0 und die Schrift kommen per CDN, das Spiel braucht also eine Internetverbindung.

## Steuerung

| | Handy | Tastatur |
|---|---|---|
| Lenken | Stick links/rechts | Pfeile oder A/D |
| Mehr oder weniger Zug | Stick hoch/runter | Pfeile oder W/S |
| Springen, Paddeln | Knopf rechts | Leertaste |
| Kamera, Menü | Symbole oben rechts | C, Esc |

### Kiten

- **Einfach:** Du lenkst nur links und rechts, den Kite fliegt das Spiel. Knopf halten baut Power auf, loslassen springt.

Im einfachen Modus fängt eine Landehilfe hohe Sprünge ab.

- **Profi (zwei Sticks):** Der rechte Stick ist die Bar (Tastatur: A und D lenken, S zieht heran, W schiebt weg). Zum Springen ankanten (linker Stick nach unten), den Kite Richtung 12 Uhr schicken und die Bar heranziehen. Voller Einschlag fliegt in der Luft den Loop, zur Landung lenkst du nach vorn.

### Tricks

Sobald du einen Sprung auflädst oder in der Luft bist, erscheint das Trick-Menü. Antippen genügt, am Rechner gehen die Tasten 1 bis 6. Vor dem Absprung gewählt startet der Trick von selbst. Vier Tricks liegen zusätzlich auf dem Stick und den Pfeiltasten. Halten hängt weitere Drehungen an.

- Bis zur Wahl läuft die Zeit kurz langsamer.
- Blasse Tricks gehen nicht mehr, gelb umrandete werden knapp. Wer mitten im Trick landet, stürzt.
- Verschiedene Tricks in einem Sprung erhöhen den Punktefaktor.
- Auf dem SUP springst du mit dem Knopf „Sprung“ oder der Taste X.

Namen, Punkte, Drehachsen und Mindestzeiten stehen in `js/tricks.js`.

## Aufbau

| Datei | Inhalt |
|---|---|
| `index.html` | Seite, Menü, Anzeigen |
| `js/game.js` | Ablauf, Fahrphysik, Kite im Windfenster, Kamera, Eingabe, Ton |
| `js/waves.js` | Wellenmodell für Physik und Shader |
| `js/board.js` | Kiteboard als schwimmender Körper, Fahrer auf federnden Beinen |
| `js/foam.js` | Schaumkarte, die sich merkt, wo Wellen gebrochen sind |
| `js/world.js` | Himmel, Wasser, Landschaften |
| `js/rider.js` | Haltung des Fahrers je Sportart, Material |
| `js/body.js` | Körper: Netz über 27 Knochen, rechnet Gelenke aus wenigen Zielpunkten |
| `js/tricks.js` | Tricks je Sportart, Ablauf in der Luft, Wertung |
| `js/ragdoll.js` | Sturz: 13 Massepunkte, die fallen, eintauchen und auftreiben |
| `assets/` | Fertige Fahrerfigur (Netz und Texturen) |
| `tools/build_rider.py` | Baut `assets/rider*` neu, das Spiel braucht es nicht |
| `tests/physics.mjs` | Prüft Wellen, Board und Sturz ohne Browser |
| `tests/play.py` | Automatische Testfahrten |

Die Wellenformel steht in `js/waves.js` zweimal, in JavaScript und in GLSL. Änderungen müssen in beiden gleich sein, sonst schwebt der Fahrer über dem Wasser oder versinkt. `tests/play.py` vergleicht beide.

Das Wasser bewegt sich auch waagerecht: am Kamm nach vorn, im Tal zurück. `waves.surface(x, z)` liefert Höhe, Neigung und Strömung an einem Ort. Bisher spürt nur das Kiteboard die Strömung.

Wie viel der Fläche je Windstärke bricht, steht in `BREAK` in `js/waves.js`.

Die Fahrwerte je Sportart (Vortrieb, Widerstand, Sprungkraft) stehen in `SPORTS` am Anfang von `js/game.js`.

Der Seegang je Windstärke (signifikante Höhe, Wellenlänge) steht in `SEA` in `js/waves.js`.

### Fahrer

`poseRider` in `js/rider.js` gibt nur Ziele vor: Becken, Brust, Hände, Füße, Blick und je Hand eine Griffachse. `Body` macht daraus eine Haltung, in der Knochenlängen und Griffe stimmen. Die Beine federn Schläge ab. Bei einem Sturz übernimmt `Ragdoll`, und das Board treibt für sich weiter.

Das Körpermodell stammt aus [MakeHuman/MPFB2](https://github.com/makehumancommunity/mpfb2) und steht dort unter CC0. Anzug, Trapez, Haare und Texturen entstehen in `tools/build_rider.py`.

### Kiteboard

`BoardBody` in `js/board.js` tastet das Wasser unter Heck, Mitte und Nase ab. Auftrieb wächst mit dem Quadrat der Fahrt, die eingegrabene Kante hält das Board unten, und die Beine federn. Ohne Wasserkontakt gibt es weder Halt noch Widerstand. Über einen Kamm kann das Board deshalb abheben. Alle Beiwerte sind geschätzt und stehen am Anfang der Datei.

### Kitephysik

Der Kiteloop im einfachen Modus (`loopFly`) fliegt einen Kreis, dessen Radius mit der Kitegröße wächst.

`kiteSim` in `js/game.js` rechnet einen Punktkite an straffen Leinen. Seine Quergeschwindigkeit ist der Querwind plus Gleitzahl mal radialer Wind in Richtung der Anströmkante. Daraus entsteht das Windfenster von selbst. Der Leinenzug wächst mit Fläche, Anstellung und dem Quadrat des Winds am Kite. `kiteBoard` verrechnet Zug, Gewicht, Kante und Wasserwiderstand, `kiteAir` den Flug. Vereinfacht sind das straffe Leinenmodell, ein Fahrer mit 85 kg samt Material und angenommene Beiwerte.

## Testen

```sh
npm install
pip install playwright && playwright install chromium
npm test
python3 tests/play.py shots   # zusätzlich Screenshots
python3 tests/play.py --teil 25   # nur ein Teil: fahrten, sturz, wasser, tricks, tricks2, 12, 18, 25 oder 33
```

Mit `#test` an der Adresse hält das Spiel an und lässt sich über `window.T` schrittweise steuern.
