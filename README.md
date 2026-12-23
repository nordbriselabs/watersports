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

Tricks in der Luft (linker Stick oder Pfeile): links Backroll, rechts Frontroll, hoch Grab, runter Board-off, Knopf Kiteloop (gehalten folgt der nächste). Halten hängt weitere Rollen an, verschiedene Tricks in einem Sprung erhöhen den Punktefaktor. Im einfachen Modus fängt eine Landehilfe hohe Sprünge ab.

- **Profi (zwei Sticks):** Der rechte Stick ist die Bar (Tastatur: A und D lenken, S zieht heran, W schiebt weg). Zum Springen ankanten (linker Stick nach unten), den Kite Richtung 12 Uhr schicken und die Bar heranziehen. Voller Einschlag fliegt in der Luft den Loop, zur Landung lenkst du nach vorn.

## Aufbau

| Datei | Inhalt |
|---|---|
| `index.html` | Seite, Menü, Anzeigen |
| `js/game.js` | Ablauf, Fahrphysik, Kite im Windfenster, Kamera, Eingabe, Ton |
| `js/waves.js` | Wellenmodell für Physik und Shader |
| `js/board.js` | Kiteboard als schwimmender Körper, Fahrer auf federnden Beinen |
| `js/foam.js` | Schaumkarte, die sich merkt, wo Wellen gebrochen sind |
| `js/world.js` | Himmel, Wasser, Landschaften |
| `js/rider.js` | Fahrer (inverse Kinematik) und Material |
| `tests/physics.mjs` | Prüft Wellen und Board ohne Browser |
| `tests/play.py` | Automatische Testfahrten |

Die Wellenformel steht in `js/waves.js` zweimal, in JavaScript und in GLSL. Änderungen müssen in beiden gleich sein, sonst schwebt der Fahrer über dem Wasser oder versinkt. `tests/play.py` vergleicht beide.

Das Wasser bewegt sich auch waagerecht: am Kamm nach vorn, im Tal zurück. `waves.surface(x, z)` liefert Höhe, Neigung und Strömung an einem Ort. Bisher spürt nur das Kiteboard die Strömung.

Wie viel der Fläche je Windstärke bricht, steht in `BREAK` in `js/waves.js`.

Die Fahrwerte je Sportart (Vortrieb, Widerstand, Sprungkraft) stehen in `SPORTS` am Anfang von `js/game.js`.

Der Seegang je Windstärke (signifikante Höhe, Wellenlänge) steht in `SEA` in `js/waves.js`.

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
python3 tests/play.py --teil 25   # nur ein Teil: fahrten, 12, 18, 25 oder 33
```

Mit `#test` an der Adresse hält das Spiel an und lässt sich über `window.T` schrittweise steuern.
