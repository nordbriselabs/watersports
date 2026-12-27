# Wellen abreiten: Entwurf

## Ziel

Auf Wunsch: Wellen abreiten in allen drei Sportarten. Beim Kiten soll der Kite mitschweben, am besten der Wave-Kite. Der Auftrag lautete, es gleich zu bauen. Die Entscheidungen unten sind deshalb Vorschläge, die sich noch ändern lassen.

## Erwogene Wege

- **Nur die normale Physik verbessern:** am echtesten, aber der Spieler müsste Welle, Timing und Tempo selbst treffen. Am Handy mit einem Stick ist das kaum zu schaffen.
- **Fester Ablauf wie bei den Halsen:** sieht immer gut aus, lässt sich aber nicht lenken.
- **Eigener Fahrzustand (gewählt):** Das Spiel nimmt den Fahrer auf die Welle, sobald er sie erwischt, danach lenkt er selbst am Hang.

## Entscheidungen

- **Orte:** nur Brouwersdam und Kapstadt, weil nur dort Wellen brechen. 
- **Kein Knopf:** Das Spiel erkennt selbst, dass der Fahrer Richtung Strand fährt und eine Welle erwischt. Eine erste Fassung mit Knopf „Welle“ hat der Auftraggeber abgelehnt. Hinaus geht es über den Kamm: weiter vom Strand weglenken.
- **Wendemenü:** klappt an der Brandung nicht mehr von selbst auf, weil man dort zum Reiten abfällt. „Wenden“ und Q öffnen es weiter.
- **Seite:** mit dem Wind am Strand entlang, damit der Kite vorausschwebt.
- **Brechkante:** Die gerittene Welle bricht hinter dem Fahrer. Physik und Shader rechnen dieselbe Formel (`uRitt`), andere Wellen bleiben, wie sie sind.
- **Kite:** Wie ruhig er schwebt, folgt aus dem Beiwert fürs Driften (`KITE.D`). Alle Kites gehen, der Wave-Kite am besten. Das Spiel stellt den Kite nicht um, sondern sagt es nach dem ersten Ritt.
- **Kamera:** blickt am Kamm entlang, damit die Wellenwand im Bild steht.

## Grenzen

- Kein Barrel, kein Überschlag von der Lippe. Die Wellenform bleibt eine Höhenkarte und kann nicht überhängen.
- Ritte sind länger als in echt.
- Die Tagesfahrt bekommt keine Aufgabe dazu, sonst änderten sich alle kommenden Tage.
