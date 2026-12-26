# Physik und Grafik: Entwurf

## Befund

| Bereich | Vorher | Problem |
|---|---|---|
| Takt | Schrittweite gleich Bildzeit | Fahrten hängen von der Bildrate ab |
| Böen | große Böen als Funktion der Zeit | überall gleichzeitig, Kite und Fahrer im selben Wind |
| Kite | Zug aus Tempo und eingestelltem Beiwert | kein Anstellwinkel, eine Böe wirkt erst über das Tempo, kein Abriss |
| Foil | Höhenregler mit begrenzter Kraft | kein Anstellwinkel, kein Abriss, Widerstand unabhängig vom Auftrieb |
| Finne | seitliches Rutschen fest gedämpft | keine Abdrift |
| Wasser | Strömung der Wellen nur am Kiteboard | andere Bretter und das Foil spüren sie nicht |
| Bild | Wetter fest, eine Stufe, nur nach unten angepasst | kein Tageslauf, starke Rechner bleiben ungenutzt |
| Kamera | Zittern mit Zufallszahlen | unruhig und von der Bildrate abhängig |

Physik und Bild lasen Wellen und Wind schon vorher aus denselben Werten (`js/waves.js`). Das bleibt so: Neue Kräfte lesen dort, neue Bildeffekte (Bugwellen, Säule nach der Landung) ändern die Wasserhöhe nicht.

## Entscheidungen

- **Kleine Module ohne Spiel und Bild** (`foil.js`, `aero.js`, `takt.js`, `tageslauf.js`), damit sie sich in Node prüfen lassen.
- **Fahrgefühl als Grenze.** Tempi und Sprunghöhen sollten bleiben. Verglichen wurde mit der Fassung davor über mehrere Startzeiten, weil eine einzelne Böe sonst entscheidet.
- **Der Fahrer regelt weiter.** Er gibt eine Kraft vor, das Foil liefert, was Fahrt und Anstellwinkel hergeben. Versuche, ihn die Strömung vorausahnen zu lassen oder sie gar nicht auszugleichen, führten in Wellen zu mehr Stürzen und sind verworfen.
- **Kite im Sprung nur halb.** Dort führt das Spiel den Kite, der volle Effekt hätte Sprünge unplausibel niedrig gemacht.
- **Himmel in 64 Streifen** statt zwei Himmel zu überblenden: kein zweites Bild im Wassershader, gleichmäßige Last.
- **Überstrahlen auf dem fertigen Bild** statt einer eigenen HDR-Kette: Die Kantenglättung des Browsers bleibt erhalten.

## Grenzen

- Der Kite bleibt ein Punkt auf einer Kugel mit Leinenlänge, keine Strömungsrechnung über die Kappe.
- Beiwerte sind aus Traglinientheorie und üblichen Größen abgeleitet und am Spiel abgeglichen, nicht an Messfahrten.
- Bildraten auf echten Grafikkarten und Handys sind nicht gemessen, die Tests zeichnen ohne Grafikkarte.
