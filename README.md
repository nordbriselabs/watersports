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
| Kiteloop | in der Luft noch einmal drücken | Leertaste |
| Kamera, Menü | Symbole oben rechts | C, Esc |

Kite-Sprung: Taste halten, der Kite steigt. Loslassen, wenn er bei 12 Uhr im gelben Bereich steht.

## Aufbau

| Datei | Inhalt |
|---|---|
| `index.html` | Seite, Menü, Anzeigen |
| `js/game.js` | Ablauf, Fahrphysik, Kite im Windfenster, Kamera, Eingabe, Ton |
| `js/waves.js` | Wellenmodell für Physik und Shader |
| `js/world.js` | Himmel, Wasser, Landschaften |
| `js/rider.js` | Fahrer (inverse Kinematik) und Material |
| `tests/play.py` | Automatische Testfahrten |

Die Wellenformel steht in `js/waves.js` zweimal, in JavaScript und in GLSL. Änderungen müssen in beiden gleich sein, sonst schwebt der Fahrer über dem Wasser oder versinkt.

Die Fahrwerte je Sportart (Vortrieb, Widerstand, Sprungkraft) stehen in `SPORTS` am Anfang von `js/game.js`.

Der Seegang je Windstärke (signifikante Höhe, Wellenlänge) steht in `SEA` in `js/waves.js`.

## Testen

```sh
npm install
pip install playwright && playwright install chromium
npm test
python3 tests/play.py shots   # zusätzlich Screenshots
```

Mit `#test` an der Adresse hält das Spiel an und lässt sich über `window.T` schrittweise steuern.
