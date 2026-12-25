# Steuerung am PC

**Ziel:** Am Rechner soll man ohne Ausprobieren sehen, welche Taste was tut, und jede Taste soll in allen Sportarten dasselbe bedeuten. Am Handy ändert sich nichts.

## Tasten

| Taste | Bedeutung |
|---|---|
| A/D, ←/→ | Lenken |
| W/S, ↑/↓ | mehr/weniger Zug, auf dem SUP und vor der Welle paddelt W |
| Leertaste | Springen, dazu der Knopf im Strandstart und „Ins Wasser“ |
| E | Kraft: Pumpen, S-Kurve, Vollgas |
| Q | Wenden oder Tricks |
| 1 bis 6 | Trick wählen |
| F | Kite-Loop |
| H | Tastenleiste ein/aus, wird gespeichert |

- X, J und L bleiben als zweite Belegung. Auf dem SUP springt die Leertaste, statt zu paddeln.
- Profi-Modus beim Kiten: Pfeile fürs Board, WASD für die Bar, unverändert.

## Anzeige

- Jeder Knopf trägt am PC seine Taste, der Stick (reagiert nicht auf die Maus) ist ausgeblendet.
- Unten steht eine Tastenleiste. Was gerade nicht geht, ist blass statt weg, damit nichts springt. Läuft die Trickleiste, macht sie Platz.

## Verworfen

- Nur Tasten anzeigen: Die Leertaste hätte weiter je Sport etwas anderes getan.
- Frei belegbare Tasten: viel Menü für wenig Nutzen, solange die Vorgabe stimmt.

## Umsetzung

`js/tasten.js` liefert die Einträge der Leiste aus dem Zustand, `js/game.js` liest die Eingabe. Test: `tests/play.py --teil tasten`.
