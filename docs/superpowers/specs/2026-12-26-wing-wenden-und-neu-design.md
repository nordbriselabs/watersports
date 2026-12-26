# Wingfoilen: mehr Wenden und Halsen, dazu „Das ist neu“

## Wenden und Halsen

**Ziel:** Beim Wingfoilen gab es nur die Halse am Stick und eine Wende über den Knopf. Auf dem Wasser gibt es deutlich mehr. Der Knopf „Wenden“ (Taste Q) öffnet jetzt wie beim Kiten eine Auswahl.

Nachgelesen bei surf-magazin.de (Duck Jibe, Heineken Jibe, Race Jibe, Foil 360, Wende aus dem Kreuzhang) und tonicmag.com (Toe-to-heel Tack). Eingebaut ist, was sich mit dem vorhandenen Ablauf aus Halse und Wende ehrlich darstellen lässt:

| Stellung | Technik | Punkte |
|---|---|---|
| normal | Wende (wie bisher, Fußwechsel danach) | 150 |
| normal | Duck Jibe: Der Wing taucht schon vor dem Wind vorn durch | 180 |
| normal | Foil 360: voller Kreis nach Lee | 250 |
| normal | Halse auf Toeside: ohne Fußwechsel | 100 |
| normal | Fußwechsel auf Toeside | 40 |
| Toeside | Wende aus Toeside: Füße bleiben, danach normal | 180 |
| Toeside | Halse aus Toeside | 100 |
| Toeside | Fußwechsel auf Heelside | 40 |

- Das Spiel lenkt jede Technik selbst, wie bisher die Wende.
- Volle Punkte nur, wenn das Board auf dem Foil bleibt.
- Toeside ist ein Zustand (`P.tw`): Die Füße bleiben verkehrt herum stehen, bis eine Technik oder die Halse am Stick zurückführt.
- Die Halse am Stick bleibt, wie sie war.

**Wege, die zur Wahl standen:** (1) Auswahl wie beim Kiten mit dem vorhandenen Ablauf (gewählt): wenig neuer Code, dieselbe Bedienung wie beim Kiten. (2) Jede Technik als eigene, frei gesteuerte Bewegung: echter, aber am Handy kaum zu bedienen. (3) Nur Namen und Punkte ohne eigenen Ablauf: zu wenig.

**Grenzen:** Heineken Jibe, Race Jibe, Upwind 360 und die Wende aus dem Kreuzhang fehlen, weil ihre Wing-Führung eine eigene Haltung braucht. Beim Foil 360 schwebt der Wing die ganze Drehung über dem Kopf. Toeside fährt sich wie die normale Stellung.

## Das ist neu

**Ziel:** Wer auf einer älteren Fassung gespielt hat und mit einer neueren wiederkommt, liest einmal kurz als Text, was neu ist.

- Die Fassung des Spiels ist der Zeitpunkt des Deployments, daraus lässt sich kein Text ableiten. Deshalb führt `js/neu.js` eine eigene Liste `NEU` mit fortlaufenden Nummern.
- Der Browser merkt sich die letzte gelesene Nummer (`luv-neu`). Gezeigt werden alle Einträge darüber, höchstens acht Zeilen, die neuesten zuerst.
- Erster Besuch (kein Speicherstand des Spiels): nichts zeigen, Nummer merken.
- Das Blatt erscheint nach dem Intro über dem Menü und geht mit „Weiter“ oder Esc zu.
- Ohne neuen Eintrag in `NEU` bleibt ein Update still. Das ist Absicht: Nicht jede Änderung ist eine Meldung wert.
