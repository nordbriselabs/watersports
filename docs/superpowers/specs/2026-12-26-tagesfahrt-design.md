# Pause, Ton, Installieren und Tagesfahrt

**Ziel:** Wer im Verein ist, soll einen Grund haben, jeden Tag kurz zu fahren und sein Ergebnis zu vergleichen. Vorher verschwinden drei Ärgernisse, die beim täglichen Spielen am meisten stören.

## Ärgernisse

- **Pause:** Menüknopf und Esc halten die Fahrt an, statt sie zu beenden. Ein Blatt bietet „Weiter“ und „Ins Menü“. Wechselt der Tab oder geht das Handy in den Ruhezustand, hält das Spiel von selbst an.
- **Ton:** „Ton aus“ bleibt gespeichert. In der Pause und im Hintergrund ist es still.
- **Teilen und Installieren:** Vorschaubild und Beschreibung für geteilte Links, App-Symbol, Installation als App im Vollbild. Was einmal geladen war, läuft ohne Netz. Als App installiert lädt das Spiel alle Reviere im Hintergrund nach. Mit Netz kommt weiter immer die neueste Fassung.

## Tagesfahrt

- Zwei Minuten Spielzeit. Sportart, Revier, Wind, Wetter, Bojenkurs, Aufgaben und Tricks sind an einem Tag für alle gleich, um Mitternacht wechselt alles. Der Tag folgt aus dem Datum, einen Server braucht es nicht.
- Kitefun ist ein Kiteverein: Dienstag, Donnerstag, Samstag und Sonntag wird gekitet, Montag ist Wingfoil, Mittwoch Windsurfen, Freitag SUP. Surfen fehlt, dort gibt es keine Bojen.
- Drei Aufgaben: Bojen, etwas mit Höhe, Tempo oder Zahl der Sprünge, und ein Trick. Jede bringt 500 Punkte. Die Vorgaben sind je Revier gemessen und auch auf Level 1 schaffbar.
- Alle fahren dasselbe Material (Freeride-Kite, Twintip, passende Größe, Wasserstart, normales SUP) und haben dieselben Tricks, auch ohne das Level dafür. Sonst zählte, wer schon länger spielt.
- Die Uhr läuft ab dem Ende des Anflugs, steht in der Pause und läuft in der Zeitlupe langsamer mit. Ein Sprung, der bei null noch in der Luft ist, zählt.
- Am Ende: Punkte, Aufgaben, Tagesrekord, „Teilen“, „Nochmal“, „Ins Menü“. Beliebig viele Versuche. Geteilt wird ein kurzer Text mit Link, der die Tagesfahrt direkt öffnet.
- Erfahrung zählt wie sonst. Der Punkterekord des freien Fahrens bleibt unberührt, ebenso die eigenen Einstellungen im Menü.

## Nicht dabei

Rangliste (bräuchte einen Server und eine Datenschutzfrage), Serien über mehrere Tage, Änderungen am freien Fahren.

## Ansätze

1. **Eigenes Modul mit wenigen Haken im Spiel (gewählt).** `js/tagesfahrt.js` kennt Tag, Aufgaben und Wertung ohne Browser und lässt sich mit Node prüfen. `js/game.js` meldet nur Bojen, Landungen und Zeit.
2. Eigener Spielmodus neben `menu` und `play`: Jede Abfrage auf `mode === 'play'` müsste mit, zu viele Stellen.
3. Alles in `js/game.js`: am wenigsten Dateien, aber die Datei ist schon 193 KB groß.

Beim Speichern ohne Netz: Dateiliste im Service Worker von Hand pflegen (vergisst man) oder merken, was die Seite wirklich geladen hat (gewählt).
