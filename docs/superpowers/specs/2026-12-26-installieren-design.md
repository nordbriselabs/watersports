# „Als App installieren“ im Startmenü

**Ziel:** Das Spiel lässt sich seit #33 als App installieren, sagt es aber nirgends. Wer im Startmenü ist, soll es sehen und ohne Suche im Browsermenü tun können.

## Verhalten

- Unten im Startmenü, in der Zeile mit der Version, steht „Als App installieren“.
- **Android und PC (Chrome, Edge):** Ein Tipp öffnet den Installationsdialog des Browsers.
- **iPhone und iPad:** Ein Tipp zeigt eine Anleitung in drei Schritten, denn Apple erlaubt keinen Knopf, der direkt installiert. Sie sagt auch, dass das Level aus Safari nicht mitkommt: Apps auf dem Home-Bildschirm haben einen eigenen Speicher ([WebKit 181849](https://bugs.webkit.org/show_bug.cgi?id=181849)).
- Als App geöffnet, schon installiert oder in einem Browser ohne Installation fehlt der Eintrag.

## Nicht dabei

Ein Hinweis, der von selbst aufspringt. Mitnehmen des Levels von Safari in die App. Änderungen an `sw.js` und Manifest.

## Ansätze

1. **Eintrag in der Fußzeile des Menüs (gewählt).** Immer da, stört nicht, das Menü bleibt auf einer Seite.
2. Hinweis beim Start: fällt mehr auf, nervt aber beim täglichen Spielen.
3. Eigene Seite im Menü mit Anleitungen für alle Browser: viel Text, der mit jeder Browserfassung veraltet.
