# Revier Maasvlakte: Entwurf

## Ziel

Auf Wunsch: der Kitespot Maasvlakte in Holland, so detailgetreu wie möglich. Im Norden der Wavespot, von dort fährt man hinunter in die Bucht mit Flachwasser für Freestyle. Dazu Windräder, Deiche und ein paar Seehunde.

## Entscheidungen

- **Ort:** Maasvlaktestrand und Slufterbucht in einer Karte, ohne Ladepause dazwischen. Gedreht um −104,7°, das Meer liegt bei −z, die Bucht bei +z. Der Nahbereich ist 4,8 km groß und um (−300, 1200) verschoben.
- **Daten:** Luftbild und Laserhöhen über PDOK, Umland aus Sentinel-2, Straßen, Häuser und Windräder aus Overture Maps.
- **Wasser:** draußen Dünung und Brandung, in der Bucht nur kleine Rippel. Ein Faktor im Windfeld dämpft dort, Physik und Shader lesen ihn gemeinsam.
- **Windräder:** jedes am echten Platz, nach Bauart verschieden groß. Die Gondeln folgen dem Wind.
- **Seehunde:** 17 auf zwei Sandbankgruppen, dazu zwei Robben im Wasser. Sie fliehen vor dem Fahrer und kommen wieder.
- **Mitfahrer:** zwölf Kiter, je zur Hälfte am Wellenstrand und in der Bucht.

## Grenzen

- Tiefe, Höhe der Sandbänke, Nabenhöhe der V162 sowie Kräne und Schiffe sind geschätzt. Das Wasser steht rund einen Meter höher als im Luftbild, Ebbe und Flut gibt es nicht.
- Die Tagesfahrt fährt die Maasvlakte nicht an: Ein Eintrag in `ORTE` würde alle kommenden Tage verändern.
