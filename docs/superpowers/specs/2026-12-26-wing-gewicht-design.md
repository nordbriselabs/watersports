# Wingfoilen: Gewichtsverteilung

**Ziel:** Wingfoilen soll sich echter anfühlen. Auf dem Wasser steuert man die Flughöhe mit dem Gewicht: vorderer Fuß drückt das Foil nach unten, hinterer Fuß lässt es steigen. Das soll man im Spiel selbst tun, ohne dass es jemanden überfordert.

Vor der Änderung hielt der Fahrer die Höhe ganz von selbst. Der Stick vor und zurück gab mehr oder weniger Zug im Wing.

## Verhalten

Der Stick vor und zurück (am PC W und S) ist beim Wingfoilen das Gewicht.

| Stick | Wirkung |
|---|---|
| Mitte | Der Fahrer fliegt stabil auf mittlerer Höhe und gleicht kleine Wellen aus |
| vor | Nase runter, das Foil sinkt. Je weiter vorn, desto tiefer. Ganz vorn setzt das Board auf und bremst. Auf dem Wasser hält es das Board unten, und der Fahrer öffnet den Wing: So bremst man |
| zurück | Nase hoch, das Foil steigt. Je weiter hinten, desto schneller. Beim Anpumpen hebt es früher ab. Halb hinten fliegt hoch und etwas schneller, ganz hinten steigt der Flügel durch die Oberfläche: Warnung, dann Sturz |

- Zu viel Tempo oder Druck aus dem Pumpen hebt das Foil wie bisher. Gewicht nach vorn fängt das jetzt ab, Gewicht hinten löst es früher aus.
- Hoch fliegen heißt weniger Mast im Wasser und etwas mehr Tempo, tief fliegen ist sicherer und langsamer.
- Den Wing holt der Fahrer selbst dicht und öffnet ihn, bevor es zu schnell wird. „Pumpen“ bleibt, wie es war.
- Der Fahrer verlagert sich sichtbar auf den vorderen oder hinteren Fuß.
- Der Ring um „Pumpen“ zeigt im Flug, wie nah der Flügel der Oberfläche ist. Eine Marke neben dem Knopf zeigt das Gewicht.
- Die Hinweise sagen jetzt „Stick nach vorn“, wo sie vorher „Stick zurück“ sagten.
- Tasten wirken weich: Das Gewicht folgt dem Stick mit kurzer Verzögerung, ein Tipp auf W oder S verlagert nur wenig.

## Wege, die zur Wahl standen

1. **Stick ist das Gewicht, der Wing regelt sich selbst** (gewählt). Ein Stick, klare Wirkung, entspricht dem, was Füße und Hände auf dem Wasser tun.
2. Stick bleibt Zug, Gewicht auf zwei neue Knöpfe. Mehr Knöpfe, am Handy kaum gleichzeitig zu bedienen.
3. Gewicht ganz ohne Hilfe, der Spieler muss die Höhe ständig selbst halten. Echt, aber überfordert Einsteiger.

## Grenzen

- Nur Wingfoil. Foilboard am Kite und SUP-Foil bleiben, wie sie sind.
- In der Wende lenkt das Spiel, dort steht das Gewicht in der Mitte.
- In hohen Wellen kann das Foil auch mit Stick in der Mitte herauskommen, wie vorher.

## Umsetzung

`P.gw` in `js/game.js` ist das Gewicht (1 ganz vorn, −1 ganz hinten), `P.go` die Höhe, um die es das Foil hebt oder senkt (`GWR`, `GWK`). `swim` rechnet beides in die Sollhöhe und in das Tempo zum Abheben, `tooFast` den Sturz bei zu viel Gewicht hinten. Die Haltung steht in `js/rider.js` (`st.gw`). Den Test startet `--teil gewicht`.
