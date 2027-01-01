# Luv und Lee

3D-Wassersportspiel für den Browser: Windsurfen, Kitesurfen und Wingfoilen. Neun Reviere bilden echte Orte nach, acht davon aus Luftbildern, Höhendaten und Karten: die Baggerseen von Lauterbourg und Rheinstetten (Epplesee), Brouwersdam, Reschensee, Sylt Ellenbogen, Fehmarn Gold, Maasvlakte bei Rotterdam und Kapstadt (Kite Beach, Blouberg). Plobsheim am Rhein entsteht aus der Karte allein.

## Starten

Es gibt keinen Build-Schritt, ein einfacher Webserver reicht:

```sh
npm start        # http://localhost:8080
```

Three.js 0.180.0 liegt in `js/lib`, die Schriften Space Grotesk und JetBrains Mono (SIL Open Font License) in `assets/schrift`, jeweils mit Lizenztext. Das Spiel lädt nichts von fremden Servern. Nach einem Update von `three` in `package.json` die beiden Dateien aus `node_modules/three/build` neu kopieren, `tests/play.py` prüft, dass sie gleich sind.

## Intro

Beim Start läuft ein Intro: Aus einem blinkenden Cursor entsteht das Logo von nordbriselabs, seine Welle wird zum Meer, der Kite aus dem Vereinslogo von Kitefun fliegt einen Loop und zieht den Schriftzug hinter sich her. Danach wischt eine Welle durchs Bild, der Titel schlägt ein und schrumpft auf seinen Platz im Menü. Das dauert knapp neun Sekunden und läuft bei jedem Aufruf. Tippen, Klicken oder eine Taste überspringt. Wer im System weniger Bewegung eingestellt hat, sieht nur Überblendungen. Ton gibt es keinen, Browser erlauben ihn erst nach einer Berührung.

Das Spiel lädt dahinter. Alles im Intro bewegt sich nur über `transform` und `opacity` und ist vorab geplant, deshalb läuft es auch weiter, während `setup()` rechnet. Dafür darf jede Eigenschaft eines Elements nur eine Animation haben, sonst rechnet Chromium sie im Hauptthread und das Element fehlt, solange das Spiel lädt. Das erste gezeichnete Bild übersetzt die Shader und hält auf manchen Geräten auch die Animation an. Es wartet darum, bis die Logos stehen. Dauert das Laden länger, bleibt erst das Logo stehen und bei langsamem Netz der Titel.

`js/game.js` kennt vom Intro nur zwei Stellen: `Intro.laden` startet das Spiel, `Intro.ruht` hält die Schleife an, solange das Bild verdeckt ist. Fehlt `js/intro.js`, startet das Spiel wie ohne Intro. Mit `#test` läuft es nicht. Den Test startet `--teil intro`.

Für den Loop ist der Kite aus dem Logo räumlich nachgebaut. `LOGO` hält seine Umrisse und die Mittellinie, abgelesen vom Vereinslogo, `LATTEN` die Striche darauf. Er fliegt auf einer Kugel um den Fahrer, die Nase voran und die Kappe immer nach außen, wie an echten Leinen. Auf dem letzten Stück dreht er in die Haltung aus dem Logo. Weil im Intro nur `transform` und `opacity` erlaubt sind, ist der Flug ein Daumenkino aus rund 50 gezeichneten Ansichten (`kiteBild`). Jede wird, solange sie zu sehen ist, passend zur Bewegung verschoben und verzerrt.

Die Logos liegen als Pfade in `js/intro-bilder.js`. `tools/build_intro.py` zeichnet sie aus der Logodatei des Vereins nach, auf dunklem Grund wird Schwarz zu Hell und das Rot bleibt. E-Mail, Webadresse, Buggy und Landboard fehlen, die Leine läuft dort durch, wo im Original die Adresse steht. Die Schriftzüge sind Umrisse aus [Space Grotesk](https://github.com/floriankarsten/space-grotesk) und [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono), beide unter der [SIL Open Font License 1.1](https://openfontlicense.org/).

## Steuerung

| | Handy | Tastatur |
|---|---|---|
| Lenken | Stick links/rechts | A/D oder Pfeile |
| Mehr oder weniger Zug | Stick hoch/runter | W/S oder Pfeile |
| Gewicht vor oder zurück (Wingfoil) | Stick hoch/runter | W/S oder Pfeile |
| Springen | Knopf rechts halten, bei Grün loslassen | Leertaste halten, bei Grün loslassen |
| Kraft: Pumpen, Power | eigener Knopf | E |
| Wenden oder Tricks öffnen | eigener Knopf | Q |
| Trick im Sprung | Leiste unten antippen oder links wischen | 1 bis 6 |
| Loop (Kiten) | Knopf ganz rechts unten, in Fahrt und im Sprung | F, im Sprung auch Leertaste |
| Kamera | Symbol oben rechts, erscheint nach einem Tipp ins Bild | C |
| Pause | Symbol oben rechts | Esc |
| Tastenleiste ein/aus | | H |

Am PC trägt jeder Knopf seine Taste, und unten steht eine Leiste mit allen Tasten der Sportart. Was gerade nicht geht, ist blass. Die Einträge stehen in `js/tasten.js`, den Test startet `--teil tasten`. X, J und L wirken weiter wie E, Sprung und F.

Auf dem Wasser liegen alle Knöpfe unten am Rand: links der Stick, rechts „Sprung“ und im Bogen darum die übrigen. Beim Kiten sitzt ganz unten rechts der „Loop“, „Sprung“ liegt darüber. In der Luft verschwindet alles bis auf die Höhe, eine flache Leiste mit den Tricks und beim Kiten den Loop-Knopf, die Kamera rückt näher an den Fahrer. Am Handy erscheint die Leiste erst nach dem Loslassen. Beim Aufladen machen Karte, Tipp und Nebenknöpfe dem Balken Platz. Die Zustände heißen `luft`, `laden`, `tricks`, `turns` und `ruhig` (Klassen an `#hud`, gesetzt in `trickMenu`, `skalaZeigen` und `hud`). Ob der Fahrer im Sprung frei im Bild steht, prüft `--teil luft`, überdeckte Knöpfe findet `--teil quer`.

### Pause und Ton

Der Menüknopf und Esc halten das Spiel an, statt die Fahrt zu beenden: „Weiter“ fährt an derselben Stelle weiter, „Ins Menü“ hört auf. Wer die App wechselt oder das Handy sperrt, findet das Spiel danach angehalten vor. Im Hintergrund ist der Ton still, und „Ton aus“ bleibt bis zum nächsten Mal gespeichert. Das Blatt mit den Knöpfen steht in `js/blatt.js`, den Test startet `--teil pause`.

### Das ist neu

Wer das Spiel schon gespielt hat und nach einem Update wiederkommt, sieht nach dem Intro einmal ein Blatt „Das ist neu“ mit den Neuerungen seit seinem letzten Besuch. Wer zum ersten Mal spielt, sieht nichts. Die Einträge stehen als kurze Sätze in `NEU` in `js/neu.js`: Für jedes Update kommt oben einer mit der nächsten Nummer dazu, sonst bleibt das Blatt aus. Der Browser merkt sich die Nummer des letzten gelesenen Eintrags (`luv-neu` im localStorage). Den Test startet `--teil neu`.

### Sprache

Das Spiel gibt es auf Deutsch und Englisch. Es richtet sich nach der Sprache des Browsers: Deutsch bei deutschen Browsern, sonst Englisch. Im Menü oben rechts schaltet man um, der Browser merkt sich die Wahl (`luv-sprache` im localStorage).

Im Code stehen weiter die deutschen Texte, eingefasst in `txt('…')` oder mit Werten als ``txt`Noch ${n} …` `` (`js/sprache.js`). Die Übersetzung dazu steht in `js/englisch.js`. Wer einen Text ändert oder ergänzt, trägt ihn dort nach, sonst erscheint er auch im englischen Spiel deutsch. Namen und Beschreibungen der Tricks und die Einträge in `NEU` brauchen kein `txt`, nur die Übersetzung. `node tests/sprache.mjs` findet, was fehlt, `--teil sprache` schaltet im Browser hin und her.

### Tagesfahrt

Jeden Tag gibt es eine Fahrt, die für alle gleich ist: Sportart, Revier, Wind, Wetter, Material, Bojen und drei Aufgaben hängen nur am Datum. Zwei Minuten, jede geschaffte Aufgabe bringt 500 Punkte zu denen für Bojen, Sprünge und Tricks. Läuft die Zeit im Sprung ab, zählt er noch. Danach zeigt ein Blatt das Ergebnis und den eigenen Rekord des Tages. „Teilen“ gibt einen Text für die Vereinsgruppe weiter, der Link darin (`#tag` an der Adresse) öffnet die Tagesfahrt direkt. Böen und Wellen sind bei jeder Fahrt etwas anders.

Es gibt keinen Server und keine gemeinsame Rangliste, der Rekord liegt nur im Browser (`luv-tag` im localStorage). Eigene Einstellungen bleiben unberührt und gelten danach wieder. Die Punkte der Tagesfahrt zählen für den Level, aber nicht für den Rekord beim freien Fahren. Alle Tricks der Aufgaben sind frei, auch wenn dein Level sie noch nicht hat.

`js/tagesfahrt.js` leitet den Tag aus dem Datum ab. `ORTE` legt je Sportart fest, wo gefahren wird und wie viele Bojen, welche Sprunghöhe und welches Tempo dort verlangt werden. Wer daran etwas ändert, ändert auch die kommenden Tage. Der Kurs (`kurs` in `js/game.js`) legt die Bojen quer zum Wind mit leichtem Zug nach Lee und startet deshalb so weit in Luv, wie Platz ist. `--teil tagesfahrt2` und `tagesfahrt3` lassen einen Autopiloten jedes Revier fahren und melden, wenn eine Aufgabe nicht zu schaffen ist. `node tests/tagesfahrt.mjs` prüft die Regeln ohne Browser, `--teil tagesfahrt` den Ablauf.

### Springen

Solange du den Sprungknopf hältst, läuft ein Zeiger über einen Balken von Rot über Gelb und Grün wieder nach Rot und zurück. Beim Loslassen zählt, wo er steht:

| Zeiger | Sprung |
|---|---|
| Rot links | zu früh: nur ein flacher Hüpfer |
| Gelb | mittlere Höhe |
| Grün | volle Höhe |
| Rot rechts | zu spät: Der Fahrer stürzt kopfüber nach vorn |

In jeder Sportart zählt außerdem, wie genau du triffst und wie gut du bist. Der helle Streifen in der Mitte ist der perfekte Absprung, zum Rand von Grün hin wird der Sprung niedriger. Am Kicker gilt das genauso. Jedes Level hebt die Decke, und auch das Tempo beim Absprung zählt (`schwung`): Langsam fehlt der Druck auf der Kante, mit Anlauf geht es höher. Wer beim Kiten besser fährt, wird bis zur Grenze von gut 60 km/h schneller, hält „Power“ länger durch und kann die Kante bei mehr Tempo noch halten. Gemessen an der Küste bei 25 Knoten, perfekt getroffen:

| Level | langsam | ruhige Fahrt | mit Power angefahren |
|---|---|---|---|
| 1 | 4 m | 7 m | 8 m |
| 3 | 6 m | 11 m | 11 m |
| 6 | 8 m | 13 m | 14 m |
| 12 | 10 m | 17 m | 18 m |

Es zählt das Tempo, mit dem du anfährst: Im ersten Lauf des Zeigers steckt es noch in der Kante, auch wenn das Aufladen bremst. Wer auf den Rückweg wartet, verliert es. Die ersten Level bringen am meisten.

Wer nur knapp Grün trifft, kommt trotzdem nicht höher als ein Anfänger mit perfektem Absprung. Unter dem Balken steht beim Halten, wie hoch es mit deinem Tempo, Level, Wind, Kite und Revier etwa gehen kann und ob ein Kicker mehr hergibt, und nach dem Loslassen, wie gut der Absprung saß. Ab 10 m heißt der Sprung „Big Air“. In der Tagesfahrt springen alle wie auf Level 6. Die Formel steht in `hoeher` (`js/skala.js`), die Höhen misst `--teil bigair`.

Beim Windsurfen und Wingfoilen gilt dasselbe, `steigt` (`js/game.js`) rechnet daraus den Absprung. Druck aus dem Pumpen und eine Welle im richtigen Moment kommen dazu. Gemessen, perfekt getroffen, je drei Sprünge aus normaler Fahrt:

| Level | Windsurfen, Fehmarn Gold, 25 kn | Wingfoilen, Reschensee, 18 kn | Wingfoilen, Fehmarn Gold, 25 kn |
|---|---|---|---|
| 1 | 3 bis 4 m | 2,5 m | 5 m |
| 4 | 4 bis 5,5 m | 3,5 bis 4 m | 7 m |
| 12 | 6 bis 7 m | 5 m | 9 m |

Dass Tempo die Höhe bringt, sagen auch die Anleitungen von surf-magazin.de zum [Chop Hop](https://www.surf-magazin.de/windsurfen/how-to/fahrtechnik/fahrtechnik-springen-so-gelingen-die-ersten-sprunge-beim-windsurfen/) und zum [Springen beim Wingfoilen](https://www.surf-magazin.de/wingsurfen/how-to/fahrtechnik/springen-beim-wingsurfen-tipps-im-video-tutorial/). Die besten Wingfoiler springen laut [Benjamin May](https://www.surf-magazin.de/wingsurfen/szene-und-events/interview-benjamin-may-ueber-die-faszination-big-air/) im Schnitt 10 bis 13 m. Alle drei Seiten waren nur in Suchauszügen einsehbar. Die Zahlen im Spiel sind von Hand abgestimmt.

Von einem Ende zum anderen braucht der Zeiger 1,5 Sekunden, beim Kiten 1,8. Wer nach drei Läufen noch hält, springt nicht, und der Balken verschwindet ohne Strafe.

**Big Air:** Beim Kiten vor dem Brouwersdam sind die Wellen ab 25 Knoten steil genug für einen Kicker. Zeigt der Sprungknopf „Kicker“, sofort drücken und bei Grün loslassen: Der Fahrer fährt die Welle noch hinauf und hebt oben ab. Bei 33 Knoten geht es auf einer guten Welle rund 20 m hoch, auf hohem Level bis etwa 25 m.

Beim Kiten zeigen Fahrer und Kite dasselbe wie der Balken: Der Kite steigt in den Zenit, und der Fahrer kantet das Board immer härter an. Bei Grün steht der Kite über ihm, und die Kante hält am stärksten. Danach zieht der Kite hinter ihn, und die Kante lässt nach. So beschreiben es auch Anleitungen zum [Basic Jump](https://kitesurfingofficial.com/tricks/basic-jump) und zum [höheren Springen](https://www.thekitesurfcentre.com/blogs/news/how-to-jump-higher-kitesurfing): Kite nach oben lenken, gegen die Kante halten und abspringen, wenn er oben ankommt. Beide Seiten waren nur in Suchauszügen einsehbar. Der sichere Sturz beim zu späten Absprung ist dagegen eine Spielregel.

Wer bei Gelb oder Grün abspringt, hat bis nach der Landung Zug auf den Leinen, sie bleiben straff und gerade. Durchhängen können sie nur, wenn etwas schiefgeht: zu früh oder zu spät losgelassen, oder nach der Landung gleich dem Kite hinterhergelenkt.

Zonen, Zeiten und Farben stehen in `js/skala.js`, den Absprung rechnen `springen`, `takeoff` und `kiteJump` (`js/game.js`). Den Test startet `--teil skala`.

### Landen

Wie die Landung wird, hängt am letzten Trick: Wie viel Zeit blieb danach noch bis zum Wasser? Es gibt keine Anzeige und keinen Extraknopf.

| Trick | Landung | Punkte |
|---|---|---|
| mindestens 0,45 s vorher fertig | perfekt | 125 % |
| rechtzeitig fertig | sauber | 100 % |
| gerade so fertig | wacklig, 35 % langsamer | 60 % |
| noch mittendrin | Sturz kopfüber | keine |

Sprünge ohne Trick landen immer sauber, ebenso Hüpfer über Wellen und das Aerial auf der Welle. In der Trickleiste sind Tricks gelb, wenn es knapp wird, und ausgegraut, wenn sie nicht mehr aufgehen. Ein ausgegrauter Trick startet trotzdem noch, solange er gut ein Drittel seiner Zeit (`min`) hat, und endet dann oft im Sturz. Der Fahrer beeilt sich, wenn die Zeit knapp wird, aber höchstens auf 65 % von `min`. Vorgemerkte und gehaltene Tricks fängt er nur an, wenn sie noch aufgehen.

**Heliloop:** Beim Kiten wird im Sinkflug kurz vor der Landung aus „Loop“ der Heliloop. Der Kite dreht einen engen Kreis hoch über dem Fahrer und setzt ihn weich ab. Das bringt 150 Punkte und etwas mehr Zeit, auch für einen Trick, der noch läuft. Er geht ab Level 1. Wer den Kiteloop noch nicht hat, kann ihn im ganzen Sinkflug ziehen. Beim Freestyle im Flachwasser steht der Kite dafür zu tief.

Die Regeln stehen in `js/tricks.js` (`LANDUNG`, `Tricks.urteil`), die Folgen in `aufgesetzt` und `heliloop` (`js/game.js`). Den Test startet `--teil landen`.

### Kiten

Du lenkst nur links und rechts, den Kite fliegt das Spiel. Losgelassen hält das Board den gewählten Kurs. Zum Höhelaufen kurz anluven und Fahrt halten: Wer ganz hoch an den Wind geht, wird langsamer. Der Kite steht dabei 35 bis 40° über dem Wasser.

Fällt der Kite ins Wasser, startet er von selbst wieder: Er dreht sich auf den Rücken, krabbelt an den Rand des Windfensters, stellt sich dort auf und steigt in zwei Stufen. Bei 18 Knoten dauert das vom Absturz an rund 4 s, bei 12 Knoten rund 7 s. Liegt er auf der falschen Seite, kommen etwa 1,5 s dazu. Lenkst du gegen den Wind, geht es rund ein Drittel schneller. Ohne Zug wird das Board langsam, und du setzt dich ins Wasser.

Nach einem Sturz sitzt du etwa zwei Sekunden im Wasser. Dann taucht der Kite durch die Powerzone ab und zieht dich aufs Board. Du fährst erst ein Stück nach Lee, bis das Board gleitet, danach auf Halbwind.

Eine Landehilfe bremst den Fall aus hohen Sprüngen. Den Trick musst du selbst rechtzeitig beenden.

### Kites und Boards

Alles Material ist von Anfang an frei. Gewählt wird es im Schritt „Welches Material?“, gespeichert mit den übrigen Einstellungen. Ohne Wahl fährst du Freeride-Kite und Freeride-Twintip.

| Kite | Bauart | Fahrgefühl |
|---|---|---|
| Freeride | Tubekite mit fünf Latten, wenig gebogen | Ruhig, springt hoch, viel Zeit in der Luft |
| Wave | Tubekite mit drei Latten, kleiner gefahren | Dreht schnell und eng, wenig Zug im Loop, springt niedriger, schwebt auf der Welle ruhig mit |
| C-Kite | Fünf Latten, stark gebogen | Direkt, enger Loop mit vollem Zug, läuft weniger Höhe |
| Matte | Softkite mit 31 Kammern, Waage und Bremsleinen | Viel Höhe am Wind, stark bei wenig Wind, gleitet lange, dreht langsam |

Gemessen mit Twintip bei 18 Knoten, Sprünge bei Grün vor dem Brouwersdam im Mittel:

| Kite | halber Wind | voll angeluvt | Höhe gegen den Wind | Sprung | Luftzeit | Loop |
|---|---|---|---|---|---|---|
| Freeride 12 m² | 42 km/h | 28 km/h (66°) | 12 km/h | 6,0 m | 4,4 s | 1,9 s |
| Wave 10 m² | 41 km/h | 27 km/h (69°) | 9 km/h | 4,8 m | 3,6 s | 1,4 s |
| C-Kite 12 m² | 45 km/h | 28 km/h (68°) | 10 km/h | 5,0 m | 4,2 s | 1,6 s |
| Matte 12 m² | 45 km/h | 28 km/h (63°) | 13 km/h | 6,5 m | 5,8 s | 2,5 s |

**Größe:** „Passend“ ist die übliche Größe für den Wind. Mehr Tuch zieht stärker, und bei viel Wind wird das zum Problem, wie im Lehrbuch „Kitesurfen für Anfänger“ (WWS-WWC, S. 11 und 31). Gemessen mit Freeride-Kite und Twintip:

| Wind | Größe | halber Wind | Höhe gegen den Wind | „Power“ halten bis zum Sturz |
|---|---|---|---|---|
| 12 kn | 14 m² | 28 km/h | 5,5 km/h | hält |
| | 17 m² | 33 km/h | 6,4 km/h | hält |
| | 19 m² | 33 km/h | 6,3 km/h | fast eine Minute |
| 18 kn | 10 m² | 41 km/h | 10,7 km/h | 15 s |
| | 12 m² | 44 km/h | 11,9 km/h | 6 s |
| | 14 m² | 44 km/h | 10,9 km/h | 2,5 s |
| 25 kn | 7 m² | 48 km/h | 13 km/h | gut 30 s |
| | 9 m² | 52 km/h | 14 km/h | 4 s |
| | 11 m² | 48 km/h | 8 km/h | 2 s |
| 33 kn | 5 m² | 54 km/h | 14 km/h | gut 30 s |
| | 6 m² | 55 km/h | 14 km/h | 4 bis 5 s |
| | 7 m² | 54 km/h | 6 km/h | 2,5 s |

- **Zu klein bei wenig Wind:** Ein stehender Kite zieht zu schwach. Mit „Power“ fliegt er S-Kurven, dann stimmt das Tempo wieder.
- **Zu groß ab 25 Knoten:** Er zieht dich nach Lee. In Böen füllt sich der Ring um „Power“ von selbst. Kommt „Böe! Gegen den Wind lenken“, bleiben mindestens zwei Sekunden, sonst reißt dich der Kite um. Wer nie gegenlenkt, stürzt je nach Revier im Schnitt alle 30 s bis 2 min. Mit höherem Level hältst du länger dagegen. Bei 18 Knoten bleibt es bei der Warnung.

Es zählt der Wind am Kite: Im Windloch schadet ein großer Kite auch bei viel Wind nicht. Die Tagesfahrt fahren alle mit der passenden Größe. Die Rechnung steht bei `passung`, `zuGross`, `zuKlein` und `boeRing` (`js/game.js`), den Test startet `--teil groesse`.

Maße, Farben und Beiwerte stehen in `KITE` (`js/kites.js`). Die Beiwerte sind Faktoren zum Freeride-Kite. Sie sind geschätzt und folgen dem, was Hersteller und Tests über solche Kites schreiben, nicht eigenen Messungen.

Das **Directional** ist ein Wellenbrett ohne Schlaufen mit drei Finnen. Die Nase bleibt immer vorn, deshalb wechselt nach der Halse der Fahrer die Füße und nicht das Board die Richtung. Bis dahin fährst du auf den Zehen (Toeside). Es gleitet früher an als das Twintip, carvt stärker über die Kante und springt niedriger ab. In der Luft hält eine Hand das Board oder der Wind drückt es an die Füße.

Das **Foilboard** steht nur bei 12 Knoten zur Wahl (`FOILWIND`). Bei mehr Wind stellt das Spiel auf Twintip um und sagt es im Menü. Das Board schwimmt bis etwa 15 km/h, dann hebt es ab. Oben bremst das Wasser kaum noch, deshalb reichen kleinere Kites (`foil` in `KITE`). Auf dem Foil bleibt man auch in Halse und Wende. Wird es zu schnell, kommt eine Warnung, danach hebelt das Foil aus. Das passiert, wenn du „Power“ zu lange hältst: Loslassen genügt. Sprünge fallen niedriger aus, mit Fahrt landest du wieder auf dem Foil. Es braucht etwa einen Meter Wasser: Beim Strandstart geht der Fahrer deshalb tiefer hinein, im Flachen steckt es im Sand.

Gemessen bei 12 Knoten mit Freeride-Kite:

| Board | Kite | Halber Wind | Volle Höhe, Winkel zum Wind |
|---|---|---|---|
| Twintip | 17 m² | 33 km/h | 75° mit 21 km/h |
| Foilboard | 10 m² | 33 km/h | 57° mit 21 km/h |

Haltung und Füße kommen vom Directional, die Höhenregelung vom Wingfoil (`swim`, `tooFast`). Widerstand und Seitenhalt rechnet `foilFahrt` in `js/game.js`. Die Werte sind geschätzt und von Hand abgestimmt. Die Tests starten `--teil kfoil`, `kfoil2` und `kfoil3`.

### Seitenwechsel beim Kiten

Mit dem Stick nach Lee fährst du wie bisher eine einfache Halse. Dabei klappt eine Liste mit weiteren Techniken auf. An der Brandung (Brouwersdam, Kapstadt, Wellenstrand der Maasvlakte) bleibt sie zu, weil man dort auch in die Welle abfällt. Sie öffnet sich auch über den Knopf „Wenden“ oder die Taste Q, am Rechner wählen die Tasten 1 bis 4.

| Technik | Beginnt | Endet | Seite |
| --- | --- | --- | --- |
| Halse into switch | normal | switch | neu |
| Halse aus switch | switch | normal | neu |
| Fußwechsel into switch | normal | switch | gleich |
| Fußwechsel aus switch | switch | normal | gleich |
| Wende | normal | normal | neu |
| Wende mit 180° Rotation | normal | switch | neu |

Die Halse am Stick ist eine kurze Kurve, auch aus dem Switch zurück in die normale Stellung: Vom Druck auf den Stick bis zum Halbwindkurs auf der neuen Seite vergehen bei 18 Knoten rund 2,5 Sekunden, bei 12 Knoten mit großem Kite rund 3. Auf dem Foil sind es rund 3,5, denn dort begrenzt die Schräglage den Bogen, sonst käme die Flügelspitze aus dem Wasser. Einmal angefangen, läuft sie von selbst durch, egal wie weit der Stick ausgelenkt ist. Gegenlenken bricht sie ab. Den Bogen rechnet `halsBogen` (`js/game.js`), den Test startet `--teil kurzhalse`.

Bei der Wende auf dem Twintip fährst du in den Wind hinein. Der Kite steigt auf 12 Uhr, der Fahrer stemmt die Kante ins Wasser und bremst in rund zwei Sekunden fast bis zum Stillstand. Dann zieht der Kite zur anderen Seite, und das bisher hintere Boardende fährt voran. Die Nase geht dabei nie durch den Wind, und die Füße bleiben, wo sie sind. Drei Sekunden später fährt er bei 18 Knoten wieder gut 30 km/h. Den Ablauf rechnet `gleitWende`, die Fahrtrichtung kehrt `umkehren` um (`js/game.js`): Dort dreht alles mit, was sich Board, Körper und Kamera gemerkt haben, damit im Bild nichts springt. Den Test startet `--teil gleitwende`. Anluven allein wechselt die Seite nicht, sonst ließe sich keine Höhe laufen.

Switch heißt, dass der Zug auf den Zehen statt auf der Ferse liegt. Du läufst dann etwas weniger Höhe. Während der Technik führt das Spiel den Kite. Beim Sprung stellt sich der Fahrer wieder normal hin und landet auch so, außer bei Tricks mit Landung auf der Zehenkante. Das prüft `--teil haltung`, ebenso die hintere Hand: Bei viel Wind bleibt sie an der Bar. Die Abläufe folgen den [Wendetechniken der Kiteschule NRW](https://www.kiteschule-nrw.eu/kite-wiki/kitesurfen-grundlagen/wendetechniken/), die Wende der Trambahnhalse unter [Richtungswechsel](https://www.kiteschule-nrw.eu/kite-wiki/kitesurfen-grundlagen/richtungswechsel/). Namen und Punkte stehen in `TURNS` (`js/tricks.js`), der Ablauf in `turnStep` (`js/game.js`).

Das Directional hat eine eigene Liste (`TURNS_D`):

| Technik | Beginnt | Endet | Seite |
| --- | --- | --- | --- |
| Halse auf Toeside | Heelside | Toeside | neu |
| Halse mit Fußwechsel | Heelside | Heelside | neu |
| Fußwechsel auf Toeside | Heelside | Toeside | gleich |
| Wende auf Toeside | Heelside | Toeside | neu |
| Gesprungene Wende | Heelside | Toeside | neu |
| Halse aus Toeside | Toeside | Heelside | neu |
| Fußwechsel auf Heelside | Toeside | Heelside | gleich |
| Wende aus Toeside | Toeside | Heelside | neu |

Mit dem Foilboard gilt dieselbe Liste ohne die gesprungene Wende (`TURNS_F`). Nach der einfachen Halse am Stick wechselt der Fahrer die Füße von selbst. In den Wenden bleiben sie stehen: Mitten im Wind kann niemand umsteigen. Du kommst auf den Zehen heraus und wechselst danach mit „Fußwechsel auf Heelside“. Auf dem Twintip stecken die Füße in den Schlaufen. Beim Fußwechsel springt der Fahrer um und dreht das Board mit. Die Tests starten `--teil direkt3` und `--teil schlaufen`.

### Strandstart in Lauterbourg und Plobsheim

Beim Kiten in Lauterbourg beginnt die Fahrt auf der Landzunge. Ein Helfer hält den Kite am Rand des Windfensters. Ein Knopf führt durch den Start: „Daumen hoch“, der Helfer lässt los, der Kite steigt in den Zenit. „Laufen“ halten, dann geht der Fahrer mit dem Board unterm Arm ins Wasser und setzt sich hin. „Los“ lässt den Kite abtauchen und zieht ihn aufs Board. Am Rechner macht das alles die Leertaste.

In Plobsheim beginnt die Fahrt auf dem Damm: Der Fahrer steht oben auf der Krone bei der Kitefun-Flagge, der Helfer hält den Kite unten auf der Wiese am Gegenkanal. Danach geht es die Betonböschung hinunter ins Wasser. Das klappt bei Wind aus Nord über Ost bis Süd. Bei Südwest bis Nordwest startet das Spiel im Wasser, dann läge der Kite im Windschatten. In `strand` (`js/spots.js`) steht dafür mit `oben` die Mindesthöhe des Fahrers und mit `wiese` der Höhenbereich des Helfers.

„Überspringen“ (Enter) startet sofort auf dem Wasser. Im Menü beim Kite lässt sich der Strandstart auch ganz abschalten. Nach einem Sturz geht es im Wasser weiter.

Den Platz sucht `strandPlatz` (`js/strand.js`) passend zur Windrichtung: Der Helfer steht an Land quer zum Wind, der Weg zum Wasser ist frei, und vom Einstieg aus sind 200 m Platz zum Losfahren. Bis zum Wasserstart folgt der Kite einer festen Bahn, danach rechnet die Flugphysik. Den Test startet `--teil strand`.

### Power und Loop beim Fahren

Der Knopf „Power“ (am Rechner E) zieht den Kite in S-Kurven auf und ab durch die Powerzone, von etwa halb elf oder halb zwei bis dicht über das Wasser. Antippen fliegt eine Kurve, der Kite kommt dabei auf etwa 15° über dem Wasser herunter. Halten fliegt weiter, dann sind es rund 10°, also gut 4 m. Das bringt Power zum Anfahren, bei wenig Wind und im Windloch. Ab etwa 15 Knoten kann der Fahrer den Zug nicht lange halten: Der Ring um den Knopf füllt sich, es kommt eine Warnung, danach reißt ihn der Kite um. Aufhören baut den Druck wieder ab. Mit mehr Tuch füllt sich der Ring schneller, mit weniger langsamer.

Geflogen wird die S-Kurve über die Nase des Kites: Sie kippt als Sinus vor und zurück, abwärts zuerst (`skNase`, Ausschlag `SK_N`). Dazu läuft eine Sollbahn für die Uhrposition mit (`SK_M`, `SK_A`). Weicht der Kite davon ab, kippt die Nase etwas mehr oder weniger. Bei viel Wind fliegt der Kite schneller und braucht weniger Ausschlag. So entstehen runde Bögen mit gleichmäßiger Drehung, und jeder Schwung sieht aus wie der davor. Vorher lenkte der Kite mit vollem Einschlag einem Ziel hinterher, das er nie erreichte, und wurde erst kurz über dem Wasser abgefangen: Das sah eckig aus.

Der runde Knopf „Loop“ (am Rechner F) ist beim Kiten immer da, blass, wenn gerade kein Loop geht. Frei ist der Loop ab Level 4, in Fahrt wie im Sprung. Bis dahin steht das Level auf dem Knopf. In Fahrt fliegt er einen Downloop, Halten hängt weitere an. Der Kite kippt eng über die Flügelspitze ab (`LOOPENG`), holt dann aus und wird unten in der Powerzone am schnellsten. Dort zieht er gut anderthalbmal so stark wie in ruhiger Fahrt (`LOOPZUG`), auch aus dem Stand oder einem Windloch heraus. Der Fahrer lässt das Board dabei mitlaufen (`LOOPLAUF`): Ein Loop bringt ein paar km/h, statt wie vorher Fahrt zu kosten. Je schneller das Board im Vergleich zum Wind fährt, desto weniger schiebt er (`LOOPFAHRT`). Die Bahn (`downloop`) ist ein Kreis, der ein Stück in die Powerzone wandert und dort endet, wo der Kite weiterfliegt. Danach steht die Bar wieder wie vor dem Loop, der Zug ist sofort wieder da. Tempo, Drehung und Zug laufen ohne Sprung durch, und die Leinen bleiben straff. Ab etwa 15 Knoten füllt jede Runde den Ring um „Power“ um 40 %, die dritte am Stück reißt den Fahrer um. Mit einem größeren Kite füllt er sich schneller, mit einem kleineren langsamer.

Beides kostet Höhe: Reißt der Kite durch die Powerzone, hält die Kante nicht alles, und das Board rutscht ein Stück nach Lee (`nachLee`). Ein Loop versetzt dich je nach Wind um 2 bis 4,5 m, mit dem Wave-Kite etwas weniger. „Power“ zieht mit bis zu 1,4 m/s, solange der Kite stark zieht. Bei wenig Wind ist es weniger. Die Werte sind geschätzt.

Im Sprung startet derselbe Knopf den Kiteloop. Schon beim Aufladen gedrückt, ist er vorgemerkt und startet nach dem Absprung. In der Trickleiste steht der einfache Kiteloop deshalb nur, wenn du ihn im Trickbuch selbst auswählst.

Der Code steht in `js/loops.js`, dazu `sKurve` und `loopKnopf` in `js/game.js`. Der zusätzliche Zug beim Abwärtsflug und die Grenze zum Umreißen sind geschätzt und auf glaubwürdige Tempi eingestellt. Den Test startet `--teil skurve`.

### Tricks

Jede Sportart hat ihre eigene Trickleiter mit zwölf Leveln und ihre eigene Erfahrung: Kiten mit dem Twintip 36 Tricks, Windsurfen 26, Wingfoilen 25. Erfahrung sammelst du mit jedem gefahrenen Meter (ein halber Punkt) und mit allen Punkten für Landungen, Bojen und Seitenwechsel. Zweimal hintereinander derselbe Sprung zählt beim zweiten Mal halb. Der Balken unter den Punkten zeigt den Weg zum nächsten Level. Im simulierten Dauerspringen dauerte es ein bis zwei Minuten bis Level 2 und drei bis sieben Minuten bis Level 4. Level 12 braucht beim Kiten gut eine Stunde, bei den anderen Sportarten hochgerechnet etwa genauso lang.

Auf der Startseite öffnet „Level …“ das Trickbuch. Dort wählst du die sechs Tricks, die beim Springen im Menü stehen. Ohne eigene Wahl sind es die zwei neuesten und die Klassiker. „Alle Tricks freischalten“ öffnet alles zum Ausprobieren, dein Level zählt weiter.

Zu Kombinationen wie dem Backroll Kiteloop gehört ein voller Loop. Ihn fliegt der Kite von selbst. Fehlt der Loop, zählt der Trick nicht. Bei ausgehakten Tricks wie Raley, S-Bend oder 313 steht der Kite tief und die Haltung stimmt, ein echtes Aushaken mit anderem Zug rechnet das Spiel nicht.

Air Jibe und Spock 540 landen beim Windsurfen in der Gegenrichtung, du fährst danach auf dem anderen Bug weiter.

Backrolls und Backloops drehen die Nase nach Luv, Frontrolls und Frontloops nach Lee.

**Quellen und Grenzen.** Kiten: Namen und grobe Reihenfolge folgen dem Trickbaum von [kitesurfingofficial.com](https://kitesurfingofficial.com/tricks), der für diese Liste nur über Suchergebnisse einsehbar war. Windsurfen: Schwierigkeitsgrade der [Fahrtechnik bei dailydose.de](https://www.dailydose.de/windsurf-fahrtechnik/index.htm), dort haben die meisten Sprünge denselben höchsten Grad, die Reihenfolge darin ist eigen. Wingfoilen: Anleitungen von [GONG](https://www.gong-galaxy.com/en/blogs/how-to/frontside-360) und Grundpunkte der GWA-Trickliste 2023, die nur im Suchauszug lesbar war. Die Verteilung auf Level ist überall eigen. Die Tricks stehen in `TRICKS`, die Stufen in `STUFEN` (`js/tricks.js`), Freischaltung und Plätze in `frei` und `slots` (`js/game.js`), das Trickbuch in `js/menu.js`. Die Tests starten `--teil stufen` bis `--teil stufen5`.

Das Foilboard hat zwölf Tricks aus der Liste des Directionals (`TRICKS.kfoil`): Grabs, einfache Rollen und den Kiteloop, aber keine Brettdrehungen. Auch dafür merkt sich das Spiel eine eigene Auswahl.

Der **Freestyle-Twintip** hat 21 eigene Tricks (`TRICKS.kfree`). Der Kite bleibt beim Laden und im Flug tief (`POPKITE`), der Sprung ist flach: rund 3 m und gut zwei Sekunden. Wo Wellen brechen, gelten Sprung und Tricks vom Freeride-Twintip, in der Slufterbucht vor Maasvlakte geht Freestyle. Die Weiche ist `freestyle` in `js/game.js`.

| Level | Tricks |
|---|---|
| 1 | Indy Grab, Tail Grab |
| 2 | Backroll, Hooked Raley |
| 3 | Frontroll, Backroll Toeside |
| 4 | Raley, Kiteloop |
| 5 | Krypt, Backroll ausgehakt |
| 6 | S-Bend, Frontroll ausgehakt |
| 7 | S-Bend Toeside |
| 8 | Flat 3 |
| 9 | 313 |
| 10 | Blind Judge 3, Back Mobe |
| 11 | KGB, Crow Mobe |
| 12 | Heart Attack, Back Mobe 7 |

Back Mobe und KGB folgen den Beschreibungen bei [Seabreeze](https://www.seabreeze.com.au/Articles/Kitesurfing/Kitesurfing-Terminology-Lingo), [windy.app](https://media.windy.app/kite_tricks_quiz) und [Progression](https://progression.me/blog/understand-how-to-nail-a-kgb), der Crow Mobe der [Trickliste im Wakeboard von 2007](https://www.cablewakeboard.net/press/2007/RULES/EAME-WCWC_Trick_List_2007.pdf). Alle vier waren nur im Suchauszug lesbar. Die Verteilung auf Level und die Sprunghöhe sind eigen. Landungen „blind“, also rückwärts zum Kite, gibt es nicht. Die Tests starten `--teil freestyle` und `--teil freestyle2`.

Das Directional, im Menü „Waveboard“, hat 27 eigene Tricks ohne Schlaufen (`TRICKS.direct`). Die Erfahrung ist dieselbe wie beim Twintip, die Auswahl der sechs Tricks merkt sich das Spiel je Board:

| Level | Tricks |
|---|---|
| 1 | Indy Grab, Melon Grab |
| 2 | Backroll Grab, Stalefish |
| 3 | Frontroll Grab, Tail Grab |
| 4 | Kiteloop, Backroll, Nose Grab |
| 5 | Frontroll, Shove-it |
| 6 | Board-off, Frontside 360 |
| 7 | Tic Tac, Double Backroll |
| 8 | Backroll Kiteloop, Backroll Shove-it |
| 9 | Frontroll Shove-it, Kickflip |
| 10 | Double Frontroll, Tic Tac Kiteloop |
| 11 | Shove-it 720, Frontroll Kiteloop, Backroll Kickflip |
| 12 | Megaloop, Flat 3, Backroll Tic Tac |

Beim Shove-it dreht sich das Board flach unter den Füßen, beim Kickflip um die Längsachse. Beim Tic Tac dreht es die Hand. Die Zuordnung zu Leveln ist auch hier eigen. Die Tests starten `--teil direkt` und `--teil direkt2`.

Das Menü ist eine einzige Seite: oben die Sportart, darunter Revier, Wind, Windrichtung, Wetter und beim Kiten das Material, unten „Aufs Wasser“. Alles steht so wie beim letzten Mal, ein Tipp genügt zum Losfahren. Wer etwas ändern will, tippt die Kachel an, wählt aus und ist wieder auf der Startseite. Der Anflug über das Revier läuft beim ersten Start in jedem Revier, danach geht es direkt los. Die Windrichtung stellst du an einer Windrose auf der Karte des Reviers ein, ohne Wahl weht der typische Wind. Beim Wetter gibt es Sonne, Abendsonne, Bedeckt, Regen und Nebel. Der Code dazu steht in `js/menu.js`, die Kartenbilder baut `tools/build_karten.py`.

Am Handy geht beides, quer siehst du mehr vom Revier. Dort wählt die Kamera beim Kiten Abstand und Bildwinkel so, dass Fahrer und Kite zusammen ins Bild passen (`flat` in `draw`, `js/game.js`).

Jeder Start beginnt mit einem Überflug: Die Kamera kommt von hoch über dem Spot zum Fahrer, der schon unterwegs ist. Danach übernimmst du. Antippen oder eine Taste kürzt den Flug ab. Der Code steht in `js/anflug.js`, im Test misst ihn `--teil flug`.

Der Wind weht nicht überall gleich. Hinter Wald, Häusern und Dünen liegt ein Windloch, das nach etwa 20 Baumhöhen verschwunden ist. Dort ist das Wasser glatt und der Wind böig und unstet. Bei Wind vom Wasser her bleibt er gleichmäßig. Die gewählte Windstärke gilt draußen auf dem freien Wasser, die Zahl unter dem Kompass zeigt den Wind am Fahrer. Der Kite fliegt weiter in Lee und höher und spürt deshalb seinen eigenen Wind. Das Feld rechnet `windfeld` in `js/wind.js` einmal je Spot und Richtung. Die Kurve hinter Hindernissen folgt Richtwerten für Windschutzhecken, Baumhöhen und Dichte sind geschätzt. Den Test startet `--teil wind`.

Die kleine Karte zeigt das Revier mit Norden oben: weißer Pfeil für dich, orange für die nächste Boje, helle Punkte für die anderen Kiter. Helle Flecken auf dem Wasser sind Windlöcher. Sie zeigt höchstens 1,9 km, in größeren Revieren wandert der Ausschnitt mit.

Sobald du abspringst, erscheint unten die Trickleiste, am Rechner schon beim Aufladen. Antippen genügt, dort gehen auch die Tasten 1 bis 6. Vor dem Absprung gewählt startet der Trick von selbst. Vier Tricks liegen zusätzlich auf dem Stick und den Pfeiltasten. Halten hängt weitere Drehungen an.

- Bis zur Wahl läuft die Zeit etwa eine halbe Sekunde langsamer.
- Blasse Tricks gehen nicht mehr, gelb umrandete werden knapp. Wer mitten im Trick landet, stürzt.
- Verschiedene Tricks in einem Sprung erhöhen den Punktefaktor.
- Beim Wingfoilen pumpst du mit dem Knopf „Pumpen“ oder der Taste E. Halten bringt das Board aufs Foil. Danach geben kurze Züge Tempo, Höhe und mehr Schwung für den Sprung. Der Ring um den Knopf zeigt, wie nah der Flügel der Oberfläche ist. Wird er rot, machst du eine Pause oder nimmst das Gewicht nach vorn. Sonst kommt das Foil aus dem Wasser und verliert den Auftrieb: Das Board bremst sofort, und der Fahrer fliegt kopfüber nach vorn. In Wellen kommt es schon früher raus, wenn du am Kamm pumpst oder das Gewicht hinten hast. Das gilt für jedes Foil, auch am Kite: Sobald der Flügel unten am Mast Luft zieht, trägt er nicht mehr, und du stürzt. Nur wenn er die Oberfläche kurz antippt und gleich wieder eintaucht, sackt das Board durch und du fährst weiter. In der Kurve hebt die Schräglage den Flügel an, deshalb fährt der Fahrer dort tiefer.
- Der Stick vor und zurück ist beim Wingfoilen das Gewicht, am PC W und S. In der Mitte fliegt der Fahrer von selbst stabil. Gewicht nach vorn drückt die Nase runter und das Foil sinkt, je weiter vorn, desto tiefer. Ganz vorn setzt das Board auf und bremst, und solange du vorn bleibst, hebt es nicht wieder ab. So hältst du an. Gewicht nach hinten lässt das Foil steigen, je weiter hinten, desto schneller: Beim Anpumpen hebt es so früher ab, und hoch fliegt es sich etwas schneller, weil weniger Mast im Wasser ist. Ganz hinten steigt der Flügel durch die Oberfläche. Dann kommt „Das Foil kommt hoch!“, und wer nicht nach vorn geht, stürzt. Zu viel Tempo oder Druck aus dem Pumpen hebt das Foil ebenfalls, auch dann hilft Gewicht nach vorn. Die Marke links neben „Pumpen“ zeigt, wo dein Gewicht steht. Den Wing holt der Fahrer selbst dicht. Die Werte sind geschätzt und von Hand abgestimmt, den Test startet `--teil gewicht`.

Namen, Punkte, Drehachsen und Mindestzeiten stehen in `js/tricks.js`.

### Tricks auf der Welle

Mit dem Waveboard am Kite zählen auf der Welle drei Tricks, ohne eigenen Knopf (`wellentrick`, `floater` und `aerialEnde` in `js/game.js`):

| Trick | So geht er | Punkte |
|---|---|---|
| Snap | hoch zur Lippe, dann scharf zurück in Richtung Weißwasser drehen | 120 |
| Floater | oben an der Lippe entlangfahren: Der Abschnitt bricht unter dir, danach wieder hinunter auf die grüne Welle | 180 |
| Aerial | auf der Welle abspringen und wieder auf ihr landen, dazu gehen die Tricks ohne Schlaufen | 200 und die Punkte des Tricks |

Jeder Absprung von der Welle ist mit dem Waveboard klein und fliegt mit ihr mit. Verpasst du sie, zählt der Ritt trotzdem. Höhen und Punkte sind geschätzt. Die Tests starten `--teil wellentricks` bis `--teil wellentricks3`.

### Wellen abreiten

Am Brouwersdam, am Weststrand der Maasvlakte und in Kapstadt brechen Wellen, und die reitest du in allen drei Sportarten ab. Einen Knopf gibt es dafür nicht: Fährst du Richtung Strand und eine Welle ist nah genug, hoch genug und noch nicht gebrochen, nimmt sie dich mit (`welleSuchen`). Wer den Sprungknopf hält oder gerade halst, bekommt keine.

- **Linie:** Losgelassen läufst du schräg am Hang entlang. Zum Strand hin geht es hinunter und schneller, zurück hinauf zum Kamm. Unten zählt ein Bottom Turn, oben ein Cutback.
- **Welle:** Unter dir baut sie sich in zwei Sekunden auf und wird höher und steiler als die übrigen, bei 25 Knoten 2,5 m am Brouwersdam und 3,4 m in Kapstadt. Die Kamera steht dabei tief im Wellental und blickt schräg zurück auf die Wand.
- **Waveboard:** Es dreht schärfer als die anderen Boards (`WAVEBOARD` statt `RUHIG` in `js/wellenritt.js`): bis 137 statt 109 Grad je Sekunde und bis 57 statt 49 Grad auf der Kante. Es fährt die ganze Wand aus, vom Tal bis an die Lippe, und wirft im Bogen einen Gischtfächer. Auf der Zehenkante zum Kamm hinauf dreht es noch einmal ein Viertel schneller (`zehen`) und darf über den Kurs vor dem Wind hinaus (`lee`), bis es gut 20 Grad zum Kamm zurück zeigt (`auf`). Damit der Cutback nicht unter der Lippe endet, hält die Brechkante gut 20 m Abstand. Über den Kamm hinaus geht es erst, wenn du ganz oben weiterlenkst.
- **Brechkante:** Die Lippe schlägt gut zehn Meter hinter dir über und jagt dir nach. Fährst du lange geradeaus auf den Strand zu, holt sie dich ein. Nach etwa zweieinhalb Sekunden im Weißwasser ist der Ritt vorbei.
- **Kite:** Er fliegt von selbst passend zu deinen Kurven. Im Bottom Turn steigt er und schwenkt zur Welle, die Bar kommt heran, und du nimmst Tempo mit. Vor dem Top Turn fliegt er wieder nach vorn auf 45° oder tiefer, die Bar geht auf, und er zieht dich die Welle hinunter. Bei 12 und 18 Knoten ist sein Weg groß (rund 35° bis 71° über dem Wasser), ab 25 Knoten kleiner (38° bis 65°), bei auflandigem Wind größer. Zwischen den Kurven fliegt er kleine Achten. Der Wave-Kite folgt am schnellsten, die Matte am langsamsten.
- **Rhythmus:** Kurven halten Zug und Tempo. Solange du lenkst und zweieinhalb Sekunden danach sind die Leinen straff, ebenso beim Wegfahren über den Kamm. Fährst du lange geradeaus, schwebt der Wave-Kite ruhig voraus. Der Freeride-Kite sackt ab und ruckt, seine Leinen hängen dann bis zu 80 cm durch, C-Kite und Matte noch etwas mehr.
- **Ende:** am Strand, im Weißwasser oder mit einem Sprung von der Welle. Danach dreht dich das Spiel wieder aufs Meer, jede Lenkung bricht das ab. Willst du früher weg, lenkst du am Kamm weiter vom Strand weg: Nach gut einer halben Sekunde fährst du über den Kamm hinaus.
- **Punkte:** 15 je Sekunde auf der grünen Welle, am Ende noch einmal 20 je Sekunde und 30 je Kurve. Der längste Ritt steht bei den Rekorden.

Am Brouwersdam sind die Wellen erst ab 18 Knoten groß genug. Dort dauert ein Ritt bei 18 Knoten 15 bis 25 Sekunden, bei 25 Knoten und in Kapstadt meist 20 bis 55. Das ist länger als in echt, wo die Welle meist nach 10 bis 20 Sekunden zu Ende ist.

Welle, Linie und Kurven rechnet `js/wellenritt.js`, Fahrer, Kite und Knopf führt der Abschnitt „Wellenritt“ in `js/game.js`. Auf der Welle gilt eine eigene, einfache Rechnung statt der normalen Fahrphysik. Ihre Werte sind geschätzt und von Hand abgestimmt. Wohin der Kite fliegt, rechnet `fuehre` in `js/rittkite.js`, `schweben` setzt es um. Vorlage sind das Lehrvideo „Basic Wave Riding Side Shore“ der Duotone Academy und die Wellentipps von Naish. Den Test starten `--teil welle` bis `welle4`, `--teil wellenkite`, `--teil wellenleinen` und `--teil wellenturns`.

### Die anderen auf dem Wasser

Auf dem Wasser gelten Vorfahrtsregeln, wie im Lehrbuch „Kitesurfen für Anfänger“ (WWS-WWC, S. 21 und 22). Die erste passende zählt:

1. **Wer überholt, weicht aus.** Es überholt, wer aus mehr als 22,5° hinter querab kommt.
2. **Wind von rechts vor Wind von links.**
3. **Lee vor Luv**, wenn beide den Wind von derselben Seite haben.

- **Du hast Vorfahrt:** Halte Kurs, der andere weicht aus. Er schaut drei Sekunden voraus, nimmt die kleinste Kursänderung, mit der er im Abstand von 3,5 m an dir vorbeikommt, und fährt danach in Ruhe auf seine Bahn zurück. In der letzten Sekunde plant er nicht mehr um: Lenkst du da noch auf ihn ein, kracht es.
- **Er hat Vorfahrt:** Oben steht „Ausweichen!“ mit Grund, ein gelber Pfeil zeigt auf ihn, notfalls vom Bildrand aus. Du hast dafür mindestens zweieinhalb Sekunden. Er hält Kurs und reißt erst im letzten Augenblick herum.
- **Sonderfälle:** Wer gerade halst, weicht dir aus. Springst du, wartest du oder fährst du erst an (unter 14 km/h), weichen dir alle aus.
- **45-Grad-Regel:** Passieren sich zwei Kiter, fliegt der in Luv den Kite höher als 45° und der in Lee tiefer. Das macht das Spiel für beide von selbst.

Gemessen mitten im vollen Feld auf dem Epplesee, je 35 Minuten: etwa 1,5 Mal je Minute musst du ausweichen, 2,5 Mal hast du Vorfahrt. Wer den Hinweisen folgte, kam keinem Vorfahrtberechtigten näher als 4 m. Wer sie ignorierte, stieß bei 56 Begegnungen dreimal zusammen und kam ein Dutzend Mal sehr knapp vorbei.

Bei einem Zusammenstoß stürzt ihr beide. Du fliegst nach vorn über das Board und startest ein paar Meter neben dem anderen neu. Er liegt fünf Sekunden im Wasser, rappelt sich auf und fährt weiter. Es kracht nur, wenn du selbst schneller als 7 km/h fährst, also nie im Warten. In den ersten drei Sekunden nach einem Start oder Neustart passiert nichts, und wer hoch genug springt, fliegt über den anderen hinweg. Kites und Leinen verheddern sich nicht.

Die Regeln und Werte stehen in `js/verkehr.js`, `PLATZ` und `KURZ` bestimmen, wie leicht man jemanden erwischt, `ENG` und `FRIST`, ab wann eine Regel greift, und `ZULETZT`, wie spät ein anderer mit Vorfahrt herumreißt. Die Tests dazu sind `node tests/physics.mjs`, `--teil vorfahrt` und `--teil stoss`.

### Am Ufer

Das Wasser läuft auf den Strand auf, und der Grund ist echt: Zu flach heißt aufsetzen. Langsam rutschst du auf den Sand und bleibst stehen, bei Tempo hakt die Finne oder das Foil ein. Mit dem Knopf „Ins Wasser“ (Leertaste) startest du von dort neu.

## Aussehen

Farben, Schriften und Zeichen folgen der Corporate Identity von nordbriselabs (`nordbriselabs/corporate-identity`), und zwar der dunklen Fassung wie auf nordbriselabs.de: Tiefsee `#0e2a47` als Fläche, Schaum `#e8f4f3` für Text, Gischt `#5fd3c9` als einziger Akzent, Space Grotesk für alles, JetBrains Mono für Uhr, Windstärke, Datum und Version. Flächen sind einfarbig, ohne Verlauf, die Kante zum Bild ist die Welle. Die Werte stehen als Variablen oben in `index.html`. Gelb und Rot sind keine Schmuckfarben: Sie warnen auf der Sprung-Skala, beim Pumpen und bei riskanten Tricks. Orange bleibt die Boje, damit man sie auf dem Wasser findet.

Das Zeichen des Spiels ist ein Segel über einer Welle, gebaut wie die anderen Produktmarken: Raster 120 × 120, runde Striche der Stärke 13. `tools/build_symbole.py` macht daraus die App-Symbole und mit einer Szene aus dem Spiel das Vorschaubild für geteilte Links (`assets/teilen.jpg`).

## Aufbau

| Datei | Inhalt |
|---|---|
| `index.html` | Seite, Menü, Anzeigen |
| `js/menu.js` | Startseite mit allen Einstellungen, Windrose, Trickbuch |
| `js/blatt.js` | Blatt über dem angehaltenen Spiel: Pause und Ergebnis, im Menü die Anleitung zum Installieren |
| `js/neu.js` | „Das ist neu“: Liste der Neuerungen und das Blatt, das sie nach einem Update einmal zeigt |
| `js/tagesfahrt.js` | Tagesfahrt: Datum zu Revier, Wind und Aufgaben, Punkte, Rekord, Text zum Teilen |
| `js/ohnenetz.js` | Meldet `sw.js`, welche Dateien ohne Netz da sein müssen |
| `js/installieren.js` | „Als App installieren“ im Startmenü |
| `js/quellen.js` | Quellen und Lizenzen für die Seite „Quellen“ im Menü |
| `js/intro.js` | Intro mit den Logos von nordbriselabs und Kitefun e.V., Übergang ins Menü |
| `js/intro-bilder.js` | Umrisse der Logos und Schriftzüge, erzeugt |
| `js/game.js` | Ablauf, Fahrphysik, Kite im Windfenster, Kamera, was Tasten und Knöpfe auslösen |
| `js/einstellungen.js` | Einstellungen und Rekorde laden, prüfen und speichern, dazu was aus der Wahl folgt, etwa der Tiefgang |
| `js/sportarten.js` | Sportarten: Namen, Hinweise und Fahrwerte |
| `js/eingabe.js` | Tasten, Daumenstick und Knöpfe zum Halten |
| `js/karte.js` | Kleine Karte im Spiel und im Menü |
| `js/anflug.js` | Überflug zum Start |
| `js/pfeil.js` | Pfeil über dem, dem man ausweichen muss |
| `js/regen.js` | Regenfäden |
| `js/boje.js` | Die Wendeboje |
| `js/tuchfarbe.js` | Färbt die Kites der anderen um |
| `js/mathe.js`, `js/vektor.js` | Rechenhelfer für alle Module |
| `js/andere.js` | Die anderen auf dem Wasser: Kiter setzen und bewegen, Sprünge der Profis, Vorfahrt ansagen, Zusammenstoß |
| `js/startplatz.js` | Plätze auf dem Wasser suchen: Start, Weiterfahrt nach dem Sturz, Bojen |
| `js/fortschritt.js` | Erfahrung, Level, Rekorde und die sechs Tricks im Menü in der Luft |
| `js/leinendrehung.js` | Zählt, wie oft die Leinen verdreht sind, und dreht sie wieder aus |
| `js/spuren.js` | Kielwasser, Kantengischt und die Gischt, die der Wind von den Kämmen reißt |
| `js/loops.js` | Kiteloop, Heliloop und Downloop: Bahn und Zug des Kites |
| `js/takt.js` | Fester Rechenschritt von 1/60 s und Zwischenbilder |
| `js/foil.js` | Hydrofoil: Auftrieb, Widerstand und Abriss |
| `js/aero.js` | Ziehende Böen und Winddreher, Anstellwinkel des Kites, Powerzone, Halt der Finne |
| `js/leinenband.js` | Kiteleinen als Bänder, die sich zur Kamera drehen |
| `js/qualitaet.js` | Vier Grafikstufen und die Automatik dazu |
| `js/tageslauf.js` | Stand der Sonne und Farben im Lauf eines Tages |
| `js/wetter.js` | Wechselhaftes Wetter: Himmel, Regen, Böenfront und Winddreher aus einer Uhr |
| `js/glanz.js` | Sonne und Glitzern überstrahlen |
| `js/nach.js` | Verdeckung, Überstrahlen, ACES-Tonkurve und Kantenglättung |
| `js/waves.js` | Wellenmodell für Physik und Shader |
| `js/wellenritt.js` | Wellen abreiten: welche Welle trägt, Linie am Hang, Kurven zählen |
| `js/rittkite.js` | Kite auf der Welle: Höhe, Schwenk, Bar und Rhythmus passend zu den Kurven |
| `js/board.js` | Alle Bretter als schwimmende Körper, Fahrer auf federnden Beinen |
| `js/foam.js` | Schaumkarte, die sich merkt, wo Wellen gebrochen sind, dazu Bugwellen und Ringe |
| `js/wasser.js` | Wasserfläche: Kräuselung, Spiegelung, Schaum, Farbe |
| `js/muster.js` | malt die Muster für Kräuselung und Schaum beim Start |
| `js/spray.js` | Gischt aus Tropfen und feinem Nebel |
| `js/world.js` | Tonkurve, Himmel mit Wolken, Landschaften |
| `js/trees.js` | Bäume, Büsche und Gras, Baumschatten auf dem Boden |
| `js/houses.js` | Häuser, Fassaden und Dächer aus dem Shader |
| `js/life.js` | Leute, Hunde, Möwen, Schattenflecken, Wasserlinie |
| `js/foiler.js` | Die anderen Wingfoiler und Windsurfer (Epplesee, Plobsheim): Bahnen, Halsen, Pumpen |
| `js/verkehr.js` | Verkehr auf dem Wasser: wer Vorfahrt hat, wie die anderen ausweichen, wann sich zwei berühren, Sturz der anderen |
| `js/strand.js` | Strandstart: Platz auf der Landzunge suchen, Gehen und Stehen an Land |
| `js/relaunch.js` | Kitestart aus dem Wasser: Bahn und Lage des Kites vom Absturz bis zum Fliegen |
| `js/wind.js` | Windfeld: Windlöcher, Böigkeit, Seeweg der Wellen |
| `js/sound.js` | Wind, Wasser, Brandung, Möwen, Glocken |
| `js/spots.js` | Die neun echten Reviere: Gelände laden, Farben, Wind, Start, Wahrzeichen |
| `js/horizont.js` | Fernsicht in Kapstadt: Tafelberg, Stadt, Robben Island und das Tafeltuch |
| `js/meer.js` | Wale, Haie, Delfine, Robben und Seehunde |
| `js/rider.js` | Haltung des Fahrers je Sportart, Boards, Segel, Wing und Bar |
| `js/kites.js` | Die vier Kites: Form, Aussehen, Waage, Größen und Flugwerte |
| `js/jibe.js` | Halsen und Wenden beim Windsurfen und Wingfoilen als Bewegungsablauf |
| `js/schwung.js` | Trägheit im Körper: Nachfedern, Kopf voraus, Blick, Atem, Gleichgewicht |
| `js/body.js` | Körper: Netz über 27 Knochen, rechnet Gelenke aus wenigen Zielpunkten |
| `js/skala.js` | Sprung-Skala: Zonen, Lauf des Zeigers, Farben |
| `js/tricks.js` | Tricks je Sportart, Techniken zum Seitenwechsel, Ablauf in der Luft, Wertung |
| `js/ragdoll.js` | Sturz: 13 Massepunkte, die fallen, eintauchen und auftreiben |
| `assets/` | Fertige Fahrerfigur, Geländedaten der Reviere (`spots/`) |
| `sw.js`, `manifest.webmanifest` | Spielen ohne Netz und als installierte App |
| `tools/build_symbole.py` | Baut App-Symbole und Vorschaubild neu, das Spiel braucht es nicht |
| `tools/build_rider.py` | Baut `assets/rider*` neu, das Spiel braucht es nicht |
| `tools/build_spots.py` | Baut `assets/spots/*` neu, das Spiel braucht es nicht |
| `tools/build_intro.py` | Baut `js/intro-bilder.js` neu, das Spiel braucht es nicht |
| `tests/physics.mjs` | Prüft Wellen, Board, Wind, Kitezug, Foil, Takt, Wetter, Sprung-Skala, Kiteloops, Kitestart und Sturz ohne Browser |
| `tests/tagesfahrt.mjs` | Prüft die Regeln der Tagesfahrt ohne Browser |
| `tests/play.py` | Automatische Testfahrten |
| `tests/ablauf.py` | Die Teile Pause, Tagesfahrt, Spielen ohne Netz und Installieren, gestartet von `tests/play.py` |

Die Wellenformel steht in `js/waves.js` zweimal, in JavaScript und in GLSL. Änderungen müssen in beiden gleich sein, sonst schwebt der Fahrer über dem Wasser oder versinkt. `tests/play.py` vergleicht beide.

Das Wasser bewegt sich auch waagerecht: am Kamm nach vorn, im Tal zurück. `waves.surface(x, z)` liefert Höhe, Neigung und Strömung an der Oberfläche, `waves.strom(x, z, tiefe)` die Strömung darunter: Sie klingt mit der Tiefe ab, lange Wellen reichen tiefer. Die Bretter spüren sie an der Oberfläche, das Foil in seiner Tiefe.

Wie viel der Fläche je Windstärke bricht, steht in `BREAK` in `js/waves.js`.

Die Fahrwerte je Sportart (Vortrieb, Widerstand, Sprungkraft) stehen in `SPORTS` (`js/sportarten.js`).

Der Seegang je Windstärke (signifikante Höhe, Wellenlänge) steht in `SEA` in `js/waves.js`.

### Fahrer

`poseRider` in `js/rider.js` gibt nur Ziele vor: Becken, Brust, Hände, Füße, Blick und je Hand eine Griffachse. `Body` macht daraus eine Haltung, in der Knochenlängen und Griffe stimmen. Die Beine federn Schläge ab. Bei einem Sturz übernimmt `Ragdoll`, und das Board treibt für sich weiter.

Darüber liegt `js/schwung.js`. Es liest aus der Lage des Boards im Bild Stöße und Drehungen ab: Hüfte, Brust und freie Arme federn nach, Kopf und Schultern gehen einer Drehung voraus, der Blick bleibt ruhig, der Atem folgt der Anstrengung. Die Fahrphysik merkt davon nichts. `kiteLeben` (`js/rider.js`) macht das Gewicht beim Kiten: Laden, Strecken beim Absprung, Knie anziehen, vor dem Wasser strecken, beim Aufsetzen durchfedern.

Das Körpermodell stammt aus [MakeHuman/MPFB2](https://github.com/makehumancommunity/mpfb2) und steht dort unter CC0. Anzug, Trapez, Prallschutzweste, Haare und Texturen entstehen in `tools/build_rider.py`. In `rider-bump.jpg` steckt im roten Kanal das Relief, im grünen die Rauheit.

### Reviere

`tools/build_spots.py` holt Luftbilder, Höhen und Karten und schreibt je Revier drei Stufen: den Startplatz (512 m, 2 m Punktabstand), den Nahbereich (3 bis 5 km) und das Umland (16 km). `js/spots.js` lädt sie, setzt Häuser, Straßen, Wald und Gras an die Stellen aus den Daten und stellt die Wahrzeichen von Hand auf.

| | Echt | Geschätzt |
|---|---|---|
| Alle | Ufer, Höhen, Bodenfarben, Wald, Straßen, Lage und Grundriss der Häuser | Wassertiefe, Seegang, viele Gebäudehöhen, Dachformen, Autos, Leute, Schilf |
| Lauterbourg | Luftbild und Höhen am Boden, Form der Landzunge, Parkreihen, Kieswerke | Jollen und Kites auf der Zunge, Stege, Vereinsflagge |
| Epplesee | Luftbild und Höhen am Boden, Lage von Wiese, Parkplatz, Badestränden, Vereinsstegen, Schwimmbagger und Förderband | Wings und Boards auf der Wiese, Bojen, Aussehen von Bagger und Kieswerk. Die Wiese ist grüner als auf dem Bild vom August |
| Plobsheim | Umrisse von Becken, Damm, Gegenkanal, Wald, Orten und Straßen aus OpenStreetMap, Breite von Damm und Wiese am Start | Alle Höhen und Bodenfarben (kein Luftbild), Lage der meisten Treppen, Flagge, Boote, Frachter, Aussehen der Brücken |
| Brouwersdam | Luftbild und Höhen am Boden, Damm, Strand, Port Zélande | Aussehen der Pavillons, Boote im Hafen |
| Reschensee | Luftbild, Lage des Kirchturms, Damm und Parkplatz | Fassade des Turms. Das Luftbild zeigt den See mit wenig Wasser, im Spiel ist er voll |
| Ellenbogen | Bucht, Dünen und Strand aus dem Satellitenbild (10 m), Leuchtturm List-Ost | Feine Formen am Strand |
| Gold | Ufer und Felder aus dem Satellitenbild (10 m), Maße der Fehmarnsundbrücke | Feine Formen am Strand, Aussehen der Windräder |
| Maasvlakte | Luftbild und Höhen am Boden, Weststrand, Slufterdamm, Sandspitze und Bucht, Lage und Bauart der 27 Windräder, Radarturm, Straßen und Parkplatz | Wassertiefe, Höhe der Sandbänke, Nabenhöhe der zwölf V162 (119 m), Platz der Kräne, Containerstapel und Schiffe, parkende Kites, Bojen, Zahl und Liegeplatz der Seehunde |
| Kapstadt | Strand, Dünen und Bodenfarben aus dem Satellitenbild (10 m), Form und Lage von Tafelberg, Lion's Head und Robben Island, Lage der Häuser, Sonnenlauf der Südhalbkugel, Reede der Frachter | Tiefe mit Sandbank, Höhe der Dünung, Stockwerke am Strand, Contest-Gelände, Palmen. Die Tiere kommen näher ans Ufer als üblich |

Fahne und Schild auf der Landzunge zeigen das echte Logo von Kitefun. `tools/build_kitefun.py` baut beide Bilder aus der Logodatei, die Fahne folgt im Aufbau einem Foto der echten.

Die Wassertiefe folgt aus dem Abstand zum Ufer und am Meer aus der Helligkeit des Bildes. Echte Peilungen sind das nicht. In Lauterbourg ist Kiten laut Spotführern nur im Schulungsbetrieb erlaubt.

In Plobsheim sind sieben Kiter, sieben Wingfoiler und sieben Windsurfer unterwegs (`art: 'wind'` im Feld). Auf dem Epplesee sind außer dir 26 Wingfoiler und zwei Kiter unterwegs. Die Felder stehen in `foiler` (Zahl, Mitte, Halbmesser) in `js/spots.js`, `tabu` hält Bagger und Badezone frei. Die Foiler fahren Achten quer zum Wind und weichen dem Spieler aus (siehe [Die anderen auf dem Wasser](#die-anderen-auf-dem-wasser)).

Plobsheim baut `tools/build_plobsheim.py` aus Kartenbildern von OpenStreetMap. Wer Zugang zu den Diensten der IGN hat, kann das Revier später wie Lauterbourg aus Luftbild und Laserhöhen bauen, die Koordinaten passen dazu.

#### Maasvlakte

- **Zwei Wasser:** Am Weststrand bricht die Nordsee, im Süden liegt hinter der Sandspitze die Slufterbucht. Die Dünung endet kurz vor dem Strand, `ruhe(x, z)` nimmt in der Bucht auch die Windsee heraus (`js/wind.js`, Physik und Shader lesen dasselbe Feld), und `uRuh` glättet dort die Oberfläche. Bei 18 Knoten bleiben von 1,4 m Wellenhöhe 0,15 m übrig.
- **Bucht:** `bucht` nennt Name, Grenze, Platz und Zahl der Kiter. Hinter der Grenze öffnet sich die Trickliste beim Wenden wie auf Flachwasser, und die Brandung verstummt.
- **Versatz:** Die Bucht liegt gut einen Kilometer vom Start entfernt. `versatz` schiebt deshalb die Mitte des Nahbereichs, in `tools/build_spots.py` und `js/spots.js` gleich.
- **Windräder:** 14 Vestas V112, 12 V162 und die Haliade-X mit 260 m. `userData.gier` dreht die Gondel langsam in den Wind.
- **Seehunde:** Sie liegen im Rudel an der Wasserlinie der Sandbänke (`baenke`). Ab 26 bis 48 m Abstand robben sie ins Wasser und stecken die Nachbarn an, schauen von dort zu und kehren zurück, wenn es ruhig ist (`seehund()` in `js/meer.js`).

Den Test startet `--teil maasvlakte`. Er fährt vom Wellenstrand um die Spitze in die Bucht, vergleicht die Wellen und scheucht die Seehunde auf.

#### Kapstadt

- **Fernsicht:** Der Tafelberg steht 16 km weit weg, das Umland reicht nur 8 km. `horizont()` in `tools/build_spots.py` schreibt deshalb ein zweites, gröberes Gelände, `js/horizont.js` zeichnet es mit eigenem Dunst. Bei Südost ab 18 Knoten liegt das Tafeltuch auf dem Berg.
- **Dünung:** `welle` in `js/spots.js` nennt Höhe je Windstärke, Tempo, Abstand und Brechzone (`bz`, auch je Windstärke: höhere Wellen brechen weiter draußen, die kleinen eines Sets später).
- **Brechstellen:** Jede Welle beginnt etwa alle 150 m zu brechen (`PEAK` in `js/waves.js`), je Welle an anderen Stellen. Von dort läuft das Weißwasser nach beiden Seiten. Wird es zu flach für ihre Höhe, bricht sie überall. Formel und Shader rechnen dasselbe. `--teil kapstadt` misst an acht Stellen, wie weit vor dem Ufer es bricht.
- **Sets:** `set: 1` (`js/waves.js`) lässt sie in Sets kommen: drei große Wellen, davor und danach je eine mittlere, dann zwei kleine. `wild` (0 bis 1) biegt die Kämme und macht Abstand und Höhe leicht ungleich. `quer` schickt jede dritte der kurzen Teilwellen aus der Richtung der Dünung, dadurch kabbelt es leicht.
- **Profis:** `profis` nennt, wie viele der Mitfahrer Big Air springen (`profiSprung` in `js/andere.js`): bis 7, 15, 23 und 30 m bei 12, 18, 25 und 33 Knoten.
- **Tiere:** `tiere` nennt Art und Zahl. Ab wie vielen Metern vom Strand es sie gibt, steht in `ARTEN` (`js/meer.js`): Robben 160, Delfine 230, Haie 520, Südkaper 750, Buckelwale 900. Vom Hai sieht man nur die Flosse. Wer einen Wal rammt, stürzt.
- **Sonne:** `sonne` verschiebt den Sonnenlauf. Bei „Sonnig“ steht sie nachmittags im Westen, im Tageslauf zieht sie über den Norden, abends geht sie über dem Meer unter.

Ein neues Revier braucht einen Eintrag in `SPOTS` (Werkzeug), in `REAL` (`js/spots.js`), in `PLACE` und `THUMBS` (`js/menu.js`) und in `SEA` (`js/waves.js`). Danach die Liste in `tools/build_karten.py` und die Breite von `.thumb` (`index.html`) anpassen und das Werkzeug laufen lassen.

Die Daten sind bearbeitet und stammen aus diesen Quellen. Im Spiel stehen sie auf der Startseite hinter „Quellen“ (`js/quellen.js`), dort muss jede neue Quelle ebenfalls hinein. Daneben führen Links zu Impressum und Datenschutz von nordbriselabs.de:

- Luftbild und Höhen Lauterbourg: IGN, BD ORTHO und RGE ALTI, [Licence Ouverte 2.0](https://www.etalab.gouv.fr/licence-ouverte-open-licence/)
- Luftbild und Höhen Epplesee: LGL-BW (2026), Datenlizenz Deutschland – Namensnennung – Version 2.0, [www.lgl-bw.de](https://www.lgl-bw.de), [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0)
- Luftbild Brouwersdam und Maasvlakte: Beeldmateriaal.nl über PDOK, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.de). Höhen: AHN über PDOK, CC0
- Luftbild Reschensee: Autonome Provinz Bozen – Südtirol, [Orthofoto 2023](https://geonetwork1.civis.bz.it/geonetwork/srv/api/records/p_bz:Orthoimagery:Aerial-2023-RGB), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.de)
- Plobsheim: Umrisse © OpenStreetMap-Mitwirkende, ODbL. Farben und Höhen sind eigene Arbeit
- Sylt, Fehmarn und das Umland überall außer in Plobsheim: enthält veränderte Copernicus-Sentinel-Daten 2024 und 2025, für Kapstadt 2026
- Übrige Höhen: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen/Tilezen). Darin stecken unter anderem SRTM (NASA/USGS), ETOPO1 (NOAA) und EU-DEM, erstellt mit Daten des EU-Programms Copernicus
- Ufer, Wald, Häuser, Straßen: [Overture Maps](https://overturemaps.org), © OpenStreetMap-Mitwirkende, [ODbL](https://opendatacommons.org/licenses/odbl/). Die daraus abgeleiteten Kartendaten in `assets/spots/*.bin` stehen ebenfalls unter der ODbL

### Ufer

`waves.ground(x, z)` liefert den Grund, `waves.shore(x, z)` die auslaufenden Wellen. Beide stehen auch im Shader. `shoal` in `js/game.js` bremst das Board auf dem Grund, der Tiefgang je Sportart steht in `DRAFT` (`js/einstellungen.js`).

### Kiteboard

`BoardBody` in `js/board.js` tastet das Wasser unter Heck, Mitte und Nase ab. Auftrieb wächst mit dem Quadrat der Fahrt, die eingegrabene Kante hält das Board unten, und die Beine federn. Ohne Wasserkontakt gibt es weder Halt noch Widerstand. Über einen Kamm kann das Board deshalb abheben. Alle Beiwerte sind geschätzt und stehen am Anfang der Datei.

Alle anderen Bretter nutzen denselben Körper mit eigenen Maßen (`HULLS`). In `js/game.js` setzt `swim` Trimm und Auftrieb je Sportart, beim Wingfoil auch den Auftrieb des Foils: Er wächst mit dem Quadrat der Fahrt und reißt nahe der Oberfläche ab. Wie tief der Flügel wirklich unter Wasser ist, rechnet `foilTiefe` aus Mastlänge, Schräglage und dem Wasser an seiner Stelle (`FOILS`, Maße wie im Bild). Eine Flügelspitze in der Luft kostet Auftrieb. Ist die Flügelmitte länger als 0,2 s draußen oder mehr als 12 cm, ohne dass das Board schon zurückfällt, stürzt der Fahrer (`tooFast`). In der Kurve fährt er tiefer, und das Board legt sich höchstens gut 30° schräg (`foilLage`), der Fahrer lehnt sich weiter hinein. Nur in der Wende kippt es weiter. Im Flug kann das Foil auch nach unten ziehen, so folgt das Board dem Wellenrücken. Zum Abheben geht die Nase hoch, oben stellt er das Board flach. Den Test startet `--teil foilluft`. Beim Start schwimmt das Board, Mast und Foil hängen ganz im Wasser. `pump` bringt mit Zügen am Wing Fahrt ins Board, ab `LIFTV` steigt es aufs Foil. `tooFast` rechnet das Aushebeln: Über etwa 43 km/h mit voller Kraft steigt das Board, bis das Foil in der Luft hängt und der Fahrer stürzt. Vorher kommt eine Warnung, Gewicht nach vorn fängt es ab. Das Gewicht (`P.gw`, 1 ganz vorn) verschiebt die Sollhöhe um `P.go` und das Tempo zum Abheben. Kurven auf dem Foil entstehen aus der Schräglage. `airStep` fliegt die Sprünge: Der Bug steigt, das Rigg trägt mit, das Heck landet zuerst.

Das Bild: Die ACES-Tonkurve in `js/nach.js` hält die Lichter weich. Der Himmel wird einmal je Wetter gemalt: Streulicht wie in der Luft, oben tiefer, am Horizont dunstig, mit einem warmen Hof um die Sonne. Die Haufenwolken entstehen dabei in 38 Schichten mit Licht von der Sonne. `js/nach.js` zeichnet die Szene zuerst linear, legt ab Hoch eine Verdeckung in die Fugen, lässt die Sonne überstrahlen, zeigt das Bild mit der ACES-Tonkurve und glättet ab Mittel die Kanten. Auf Niedrig bleiben Verdeckung, Überstrahlen und Kantenglättung weg. `js/wasser.js` spiegelt diesen Himmel samt Ufer, in der Ferne stärker, und legt Schaum nach einem Muster aus Blasen und Fäden darüber: Je mehr Schaum die Karte aus `js/foam.js` meldet, desto dichter schließt es sich. In der Brandung brodelt das Weißwasser im Bild etwas höher, als die Wellenformel sagt, direkt am Brett nicht. Vor der Brechkante kippt die Welle über (`brand` im Vertexshader von `js/wasser.js`): Die obere Wand biegt sich zur Decke einer Röhre, der Kamm fällt als Lippe. Auch das kennt die Physik nicht, sie rechnet mit der glatten Welle. Die Wellen kommen in Sätzen (`satz` in `js/waves.js`), zwischen 70 und 112 % der vollen Höhe. Ab 25 Knoten zieht der Wind den Schaum zu langen Bahnen in Windrichtung aus, die Schaumkronen sind in Windrichtung gestreckt. Die Wolkenschatten, die über das Land ziehen (`cloudSh` in `js/world.js`), ziehen genauso übers Wasser: Dort fehlen Glitzern und Sonnenlicht im Wasser, der Himmel spiegelt sich weiter. Das Wasser liest die Schattenkarte der Sonne, deshalb fallen Fahrer, Segel und Brett als Schatten darauf. Auf dem Deck wird es ausgespart. Die Windsee besteht aus 16 Teilwellen (`js/waves.js`) mit krummen Längenverhältnissen, damit sich das Bild nicht wiederholt. Das Wassernetz ist in der Mitte ein feines Quadrat und außen ein Kranz aus Ringen, die mit der Entfernung wachsen. Was das Netz in der Ferne nicht mehr formt, rechnet jeder Bildpunkt als Neigung nach. Fahrer, Brett, Kite und Bojen zeichnet `Water.nah` je Bild zweimal klein: gespiegelt für das Spiegelbild und mit Tiefe für alles, was eingetaucht durchs Wasser scheint. Am Handy läuft das Wasser sparsam (`Water.spare`): zehn Teilwellen, ein kleineres Netz, keine Zusatzbilder und kein Nachrechnen in der Ferne. Ein langsamer Rechner schaltet von selbst auf sparsam, bevor er die Auflösung senkt. Segel, Kite und Wing lassen in `thin` (`js/rider.js`) Licht von der Rückseite durch.

Das Ufer: Bäume entstehen beim Start als 3D-Modelle und werden aus acht Richtungen in eine Textur gemalt, mit Farbe, Normalen und Verdeckung. Im Spiel stehen dann flache Bilder da, die trotzdem richtig beleuchtet sind. Fenster, Türen, Putz und Ziegel rechnet `js/houses.js` aus der Lage auf der Wand in Metern, abends brennt in manchen Häusern Licht.

`coast` in `js/life.js` sucht vom Startpunkt das nächste Ufer und folgt der Wasserlinie. Darauf verteilen sich die Leute in einem Fenster von 460 m rund um den Fahrer. Wie viele Leute und Möwen ein Revier hat, steht in `FOLK` und `BIRDS`. Bei Regen und Sturm sind es weniger. Bei hohen Sprüngen jubeln die Leute in der Nähe.

Der Ton kommt ohne Dateien aus: `js/sound.js` filtert Rauschen und Schwingungen. `sound` in `js/game.js` meldet ihm Wind, Fahrt, Abstand und Richtung zum Ufer.

### Fester Takt

Die Physik rechnet immer in Schritten von 1/60 s, egal wie schnell der Bildschirm ist (`js/takt.js`). Zwischen den letzten beiden Schritten mischt `zeichne3d` das Bild, danach stellt es die gerechneten Werte wieder her. Dieselbe Fahrt endet dadurch mit 30, 60 und 144 Bildern je Sekunde am selben Ort. Den Test startet `--teil bildrate`.

### Wind

Zum Wind aus `js/wind.js` kommen große Böen und Winddreher (`js/aero.js`). Sie ziehen als Muster mit 80 % des Windtempos über das Revier. Der Kite 20 m in Lee steht darum in anderem Wind als der Fahrer, bis zu gut 20 %. Hinter Land pendelt die Richtung um gut 10 Grad, auf offenem Wasser um 3. Beim Kiten sind die Böen etwas kräftiger, und auf dem Wasser sieht man sie als dunklere, rauere Flecken.

In Fahrt zieht der Kite in der Powerzone stärker als am Fensterrand (`powerzone` in `js/aero.js`). Hoch im Zenit und weit draußen bleibt weniger Zug, tief in Lee mehr. Im Sprung und beim Laden gilt das nicht, dort führt das Spiel den Kite. Vor dem Angleiten sitzt das Brett tiefer und die Kante hält weniger, im Gleiten trägt die Kante den seitlichen Zug. Die Leinen zeichnet `js/leinenband.js` als schmale Bänder.

### Foil

`js/foil.js` rechnet Wingfoil und Foilboard als Tragflügel: Auftrieb steigt mit dem Quadrat der Fahrt und mit dem Anstellwinkel, bis die Strömung abreißt. Der Widerstand besteht aus Profil und Mast und dem Anteil, der mit dem Auftrieb wächst. Am leichtesten gleitet es deshalb knapp über dem Abhebetempo. Der Fahrer stellt den Flügel über sein Gewicht an, das dauert 0,07 s und geht nur in Grenzen. Zu langsam sinkt er also ab, in einem steilen Wellenhang kommt er zu spät. Flächen und Spannweiten stehen in `FLUEGEL`, sie sind an übliche Größen angelehnt. Die Widerstandswerte sind so gewählt, dass die Höchsttempi aus dem Spiel gleich bleiben. Nur das Foilboard am Kite hat einen kleineren Wert: Es läuft halbwinds so schnell wie das Twintip und deutlich höher am Wind.

Seitlich steht kein Brett still: Damit die Finne den Druck hält, läuft es ein paar Grad schräg durchs Wasser (`finne`), langsam mehr, schnell weniger.

### Grafikstufen und Tageslauf

Im Menü unter „Grafik“ stehen vier Stufen und „Automatisch“. Was eine Stufe umfasst, steht in `STUFE` in `js/qualitaet.js`: Auflösung, Netz der Wasserfläche, feines Netz um den Fahrer, Schaumkarte, Schatten, Gischt, Spiegelung, Bugwellen, Überstrahlen. Ab Mittel liegt um den Fahrer ein dichteres Netz, ab Hoch spiegelt das Wasser das vorige Bild und ein zweiter, weiterer Schatten fällt auf Ufer und Wasser. Die Wellenformel bleibt dieselbe wie in der Physik, auch die kürzeren Teilwellen. Die Physik ist in allen Stufen dieselbe. Auf Niedrig rechnet das Wasser außerdem je Bildpunkt weniger (`schlicht`): ohne die feinste Kräusellage, ohne Lichtnetz am Grund und ohne Relief im Schaum, und ohne das feine Netz. Die Automatik beginnt am Handy mit Mittel, sonst mit Hoch. Dauert ein Bild im Schnitt länger als 24 ms, geht sie eine Stufe herunter, unter Niedrig senkt sie die Auflösung. Läuft es 25 s flüssig, geht sie wieder hinauf, aber nie auf eine Stufe, die schon einmal zu langsam war. Ultra gibt es nur von Hand. Den Test startet `--teil grafik`.

Beim Wetter „Tageslauf“ wandert die Sonne in 13 Minuten von Morgen bis Abend, die Nacht dauert 24 Sekunden Dämmerung. `Sky.tick` malt je Bild nur einen schmalen Streifen Himmel neu und alle 6 s das Umgebungslicht. Den Test startet `--teil tageslauf`. In der Tagesfahrt kommt dieses Wetter nicht vor.

### Wechselhaftes Wetter

Beim Wetter „Wechselhaft“ zieht in gut fünf Minuten ein Schauer durch: 70 s Sonne, dann schließt sich die Decke, nach zweieinhalb Minuten regnet es gut eine Minute lang, danach reißt es wieder auf. `js/wetter.js` leitet alles aus einer Uhr ab (`sky.wuhr`), ohne Grafik:

| Wert | Wirkung |
|---|---|
| `sonne`, `grau`, `dunkel` | Der Himmel mischt die festen Wetter „Sonnig“, „Bedeckt“ und „Regen“ und malt wie beim Tageslauf in Streifen nach |
| `front` | Vor dem Regen frischt der Wind um ein Sechstel auf und dreht 12 Grad nach rechts, das Wasser raut auf und wirft mehr Schaumkronen |
| `regen` | Fäden in der Luft, Ringe und Kronen auf dem Wasser, Dunst, Rauschen im Ton |
| `wind`, `dreh`, `boe` | gehen in denselben Wind ein, den Kite, Segel und Wing spüren. Im Schauer ist er böiger, dahinter kommt ein Loch von 13 % |

Der Seegang selbst (Höhe und Länge der Wellen) bleibt beim gewählten Wind: Er braucht in echt länger als ein Schauer dauert. Die festen Wetter kennen weder Front noch Regenstärke und fahren sich wie bisher. In der Tagesfahrt kommt dieses Wetter nicht vor. `node tests/physics.mjs` prüft den Ablauf, `--teil wetter` Himmel, Wind und Stürze in der Front.

Bugwellen und Ringe nach Landungen rechnet die Schaumkarte in ihren zwei freien Kanälen als Wellengleichung mit. Sie verändern nur das Bild, das Brett spürt sie nicht.

### Kitephysik

Der Zug folgt dem Anstellwinkel (`kiteBeiwert` in `js/aero.js`). Im ruhigen Flug kommt die Luft unter dem Gleitwinkel an, dann gilt der eingestellte Beiwert. Trifft eine Böe den Kite, steht sie steiler: Der Zug steigt sofort, noch bevor der Kite schneller fliegt. Wird es zu steil, reißt die Strömung ab und der Zug bricht ein. Beim Laden und im Sprung wirkt das nur halb, weil dort das Spiel den Kite führt.


Wie hoch ein Sprung wird, hängt auch vom Spot ab: An den Seen in Lauterbourg und Karlsruhe reißt der böige Wind nach oben ab, dort sind es auf Level 1 mit voller Power 3 bis 5 m und rund 4 Sekunden, an der Küste 5 bis 9 m, mit hohem Level gut das Doppelte. Der Reschensee liegt dazwischen. Der Wert heißt `hub` in `js/spots.js`, die Größen sind geschätzt. Den Test startet `--teil weite`.

Ganz hoch geht es nur mit einer Welle als **Kicker**. `wellenVoraus` (`js/game.js`) rechnet zehnmal in der Sekunde aus, welche Hänge das Board in den nächsten 2,4 Sekunden hinauffährt, und bewertet sie nach Steigung und Höhe vom Tal bis zum Kamm. Lohnt sich einer, steht auf dem Sprungknopf „Kicker“. Lässt der Fahrer bei Grün los, bleibt er auf der Kante, bis er fast oben ist (`P.kw` in `kiteJump`), und die Stärke der Welle geht in Absprung und Auftrieb ein. Am Rand von Grün zählt sie nur halb. Vor dem Brouwersdam sind es auf Level 1 bei 33 Knoten im Mittel rund 17 m und auf den besten Wellen über 20 m, bei 25 Knoten 8 bis 14 m. Ab Level 6 sind es bei 33 Knoten im Mittel rund 22 m. Level, Treffer, Anlauf und Kicker vervielfachen zusammen die Höhe, `gesamt` begrenzt das auf rund 25 m. Bei weniger Wind und auf den Seen sind die Wellen zu klein. Die Höhen sind so gewählt, nicht gemessen. Den Test startet `--teil kicker`.

Rollen und Loops verdrehen die Leinen. `leinenDrehung` (`js/leinendrehung.js`) zählt die Runden zwischen Bar und Kite mit, gezeichnet wird die Verdrillung gut 2 m über der Bar, aber erst ab gut einer halben Drehung. Vorher berühren sich die Leinen nicht. Der Kite fliegt damit normal weiter. Sobald der Fahrer nach der Landung sicher fährt, hält eine Hand die Mitte und die andere dreht die Bar zurück, knapp eine Sekunde je Runde. Gegenläufige Drehungen heben sich auf. Den Test startet `--teil leinen`.

Die Bar (`buildBar` in `js/rider.js`) folgt dem Bild einer echten Bar im [Handbuch der Flysurfer Infinity 2.0](https://flysurfer.com//files/catalogue/Infinity2.0Bar_gear_guide.pdf): Der Depowertampen läuft vom Haken am Trapez durch das Loch in der Mitte zum Adjuster, dort beginnen die Frontleinen. Die Steuerleinen gehen von den Enden ab, erst durch die Floater, dann als farbige Vorleinen (links rot, rechts blau). Eingehakt liegt die Bar immer auf der Linie vom Haken zum Kite (`barOrt`). Sie richtet sich nach der Haltung, bevor die Arme am Oberkörper ziehen (`Body.frei`), sonst zögen sich Bar und Fahrer gegenseitig aus der Haltung.

Der Kiteloop im Sprung (`fliegeLoop` in `js/loops.js`) fliegt einen Kreis, dessen Radius mit der Kitegröße wächst. Eine Runde dauert mit 12 m² bei 18 Knoten etwa 1,9 s, mit 9 m² bei 25 Knoten 1,5 s und mit 6 m² bei 33 Knoten 1,1 s. Abwärts durch die Powerzone fliegt der Kite am schnellsten. Die Zeitlupe für die Trickauswahl endet, sobald der Loop beginnt.

`kiteSim` in `js/game.js` rechnet einen Punktkite an straffen Leinen. Seine Quergeschwindigkeit ist der Querwind plus Gleitzahl mal radialer Wind in Richtung der Anströmkante. Daraus entsteht das Windfenster von selbst. Der Leinenzug wächst mit Fläche, Anstellung und dem Quadrat des Winds am Kite. `kiteBoard` verrechnet Zug, Gewicht, Kante und Wasserwiderstand, `kiteAir` den Flug. Vereinfacht sind das straffe Leinenmodell, ein Fahrer mit 85 kg samt Material und angenommene Beiwerte.

Drei Dinge hängen an Höhe und Anströmung des Kites:

- **Windprofil** (`hoehenWind`): Über Wasser wächst der Wind mit der Höhe etwa wie h^0,12. Tief am Fensterrand hat der Kite rund ein Zehntel weniger Wind als im Zenit, im hohen Sprung etwas mehr. In der üblichen Flughöhe beim Fahren bleibt es beim Faktor 1,1 zum Wind am Wasser.
- **Gewicht und Trägheit** (`schwer`, `traege`): Die Luftkraft wächst mit dem Quadrat der Anströmung, das Gewicht bleibt. Bei wenig Wind sackt ein großer Kite deshalb stärker durch und folgt der Bar zäh, im Sturm steht ein kleiner Kite fest und reagiert sofort. Beide Faktoren sind 1 für 12 m² bei 18 Knoten in Fahrt.
- **Lenkung braucht Zug:** Unter etwa 90 N Leinenzug kommt vom Lenken nur noch ein Drittel am Kite an. Ein Kite mit losen Leinen lässt sich kaum drehen.

Die Leinen können durchhängen (`losen`). Trägt der Wind am Kite sein Gewicht samt Leinen nicht mehr, kommt er auf den Fahrer zu: `K.s` ist die Lose in Metern. Das passiert vor allem, wenn man bei wenig Wind oder mit viel Fahrt auf den Kite zufährt. Werden die Leinen wieder straff, gibt es einen Ruck. Bleiben sie lose, stallt der Kite (`stallFly`):

- **Frontstall:** Bar offen, oder der Fahrer hat den Kite überholt. Die Nase klappt zum Fahrer, der Kite fällt ins Windfenster und öffnet sich dort mit viel Zug. Rettung: anluven und kurz an der Bar ziehen.
- **Backstall:** Bar herangezogen. Der Kite fliegt rückwärts und sinkt. Rettung: Bar wegschieben.

Der Fahrer stellt die Bar selbst, du musst nur gegen den Wind lenken. Im Sprung, in den ersten Sekunden nach der Landung und am Anfang eines Seitenwechsels stallt der Kite nicht.

Nach einem sauberen Absprung führt das Spiel den Leinenzug (`hebt`, `hubZug`, `landeZug`): beim Abheben gut das Anderthalbfache des Gewichts, bis zum Scheitel gut die Hälfte, nach der Landung mindestens rund 300 N, bis wieder Fahrt da ist. Der Punktkite allein käme beim schnellen Abheben und beim Aufsetzen kurz auf null. Diese Werte sind gesetzt, nicht gemessen.

Kurz vor der Landung taucht der Kite nach Lee ins Windfenster (`tauch` in `kiteSim`), damit er Druck behält, wenn der Fahrtwind von unten wegfällt. Danach läuft das Board erst auf den Kite zu und luvt an, sobald er wieder zieht. Den Test startet `--teil landung`.
 Wie lange ein Kite lose Leinen verzeiht, steht als `S` in `js/kites.js`: der Wave-Kite am längsten, die Matte am kürzesten. Diese Zeiten sind geschätzt. Den Test startet `--teil stall`.

Den **Kitestart aus dem Wasser** beschreibt `js/relaunch.js` als feste Bahn, die Reihenfolge stammt aus dem Lehrbuch „Kitesurfen für Anfänger“ (WWS-WWC, S. 27). `kiteStarten` in `js/game.js` führt den Kite darauf, solange `K.down` größer als null ist, und legt seinen tiefsten Punkt auf die Welle. Danach übernimmt die Flugphysik ohne Sprung. In den ersten 5 s wird er nicht wieder richtig lose, sonst fiele er bei wenig Wind gleich noch einmal. Die Dauer wächst mit dem Weg zum Rand und mit der Wurzel aus der Fläche, viel Wind verkürzt sie. Die Zeiten sind geschätzt. Den Test startet `--teil kitestart`.

Der **Wasserstart** (`wasserstart`, `wasserstartStep`, Lehrbuch S. 30) fliegt mit der Flugphysik: Der Kite steht kurz auf der Gegenseite, taucht dann ab, und der Fahrer steht auf, sobald er über den Zenit ist oder das Board losfährt. Bis es gleitet, fährt er rund 110° zum Wind. Das „Los“ beim Strandstart nutzt dasselbe. Schwimmen am Kite ohne Board und das Auslösen der Sicherheit fehlen. Den Test startet `--teil wasserstart`.

Das Spiel führt die Bar nach: Lässt der Zug nach, zieht es heran, wird er zu stark, öffnet es. Höhe gibt es nur mit Fahrt. Wird das Board langsam, fällt es von selbst ab, bis es wieder gleitet. Gemessen mit Freeride-Kite und Twintip auf flachem Wasser (Tempo in km/h, dahinter der Winkel zum Wind über Grund):

| Wind | Kite | halber Wind | Raumwind | voll angeluvt | Höhe voll angeluvt |
|---|---|---|---|---|---|
| 12 kn | 17 m² | 34 (91°) | 36 (111°) | 23 (71°) | 7 |
| 18 kn | 12 m² | 44 (89°) | 50 (110°) | 30 (68°) | 11 |
| 25 kn | 9 m² | 53 (90°) | 57 (110°) | 37 (70°) | 13 |
| 33 kn | 6 m² | 57 (91°) | 59 (111°) | 42 (72°) | 13 |

„Höhe“ ist das Tempo genau gegen den Wind, ebenfalls in km/h. In der Welle sind Höhe und Tempo bei viel Wind geringer, weil das Board über Kämme springt.

Gleitzahl, Widerstand und Zielzug sind so abgestimmt, dass diese Werte zu einem gut angepowerten Fahrer auf einem Twintip passen. Messdaten eines echten Boards stecken nicht darin.

Beim Aufladen stemmt der Fahrer die Kante gegen den Kite, das kostet 15 bis 20 % Tempo. Ab gut 50 km/h schlägt das Board übers Wasser und saugt sich fest, bei gut 60 km/h ist deshalb auch im Sturm und auf Level 12 Schluss. Nur wenn es über einen Kamm hüpft, bremst kurz kein Wasser, dann steht für einen Moment auch mehr da. Bei 33 Knoten springt er so mit rund 50 km/h ab. Beides steht in `kiteBoard` und gilt für Twintip und Directional, die Zahlen sind geschätzt. Den Test startet `--teil absprung`.

### Segel und Wing

Windsurfsegel und Wing kennen in `step` einen Seitendruck. Mehr als `side` kann der Fahrer nicht halten, den Rest lässt er aus dem Segel. Finne und Foil bremsen, je mehr sie dagegenhalten (`ind`). Darum ist Raumwind beim Windsurfen am schnellsten, und Höhe kostet Fahrt. Der Wing erreicht bei viel Wind auf beiden Kursen sein Höchsttempo. Die Fläche passt zum Wind (`rig`): bei 12 Knoten das Anderthalbfache, bei 33 Knoten gut zwei Drittel. Segel und Wing sind im Bild entsprechend größer oder kleiner (`gr` in `buildCraft`): Beim Segel wächst das Vorliek weniger als der Gabelbaum, die Gabel bleibt auf ihrer Höhe. So gleitet das Brett auch bei 12 Knoten auf allen Kursen von 75° bis 130° zum Wind, und der Wing hält das Foil bis etwa 65°. Schnelle Fahrt durch raue See kostet das Windsurfbrett Tempo (`seegang`): am Brouwersdam bei 25 Knoten rund 5 % und bei 33 Knoten knapp 10 %, am Wind nichts. Das Foil fliegt darüber.

Der Wing beschleunigt bei 25 Knoten in knapp 3 Sekunden auf 35 km/h und dreht über die Schräglage. Ab `HOT` hebt das Foil aus, ebenso bei zu viel Druck aus dem Pumpen (`P.dk` in `pump`). Das Windsurfsegel spürt Böen stärker als der Wing. Mit dem Tempo rückt die Kamera bei beiden näher ans Wasser, weitet den Blick und legt sich mit in die Kurve. `jump` begrenzt den Absprung, weil die Wellenbewegung an einer brechenden Kante kurz hochschießt.

Die Halse läuft als Bewegung ab: `jibing` in `js/game.js` führt den Fortschritt `P.jb.q`, `js/jibe.js` macht daraus die Haltung. Bis vor den Wind folgt sie dem Kurs und lässt sich abbrechen. Etwa 25° dahinter schiftet der Fahrer. Das Windsurfsegel steht dann mit dem Schothorn voraus, die Füße wechseln, und der Baum schwingt über den Bug auf die neue Seite. Den Wing hebt er über den Kopf und greift um, fährt etwa eine Sekunde verkehrt herum weiter und wechselt erst dann die Füße. In der Mitte fehlt kurz der Druck, darum kostet eine Halse Fahrt.

Beim Windsurfen öffnet der Knopf „Wenden“ oder die Taste Q eine Auswahl. Das Spiel lenkt dabei selbst:

| Technik | Punkte | Ablauf |
|---|---|---|
| Schnelle Wende | 120 | Durch den Wind, der Fahrer geht vorn um den Mast herum |
| Powerhalse | 100 | Mit Tempo durchcarven, das Segel schwingt über den Bug |
| Duck Jibe | 180 | Vor dem Wind kippt das Rigg nach vorn, der Fahrer taucht unter dem Baum durch |
| Helitack | 220 | Durch den Wind, das Segel bleibt kurz back und schlägt dann über den Bug herum |
| Carving 360 | 250 | Ein voller Kreis nach Lee |

Halsen und Carving 360 brauchen gut 25 km/h, die Wenden nur etwas Fahrt. Fällt das Brett in der Halse aus dem Gleiten, gibt es weniger Punkte. Die Liste steht in `TURNS_S` (`js/tricks.js`), den Test startet `--teil windwende`. Grundlage waren Suchauszüge zu [Duck Jibe](https://www.surf-magazin.de/windsurfen/fahrtechnik/manoever/fahrtechnik-so-meisterst-du-die-duck-jibe/), [Powerhalse](https://www.surf-magazin.de/fahrtechnik/tipps/windsurf-tutorial-powerhalse) und [Wenden](https://www.windsurf.co.uk/jem-hall-light-wind-transitions/). Die Bewegungen sind vereinfacht: Beim Carving 360 bleibt der Fahrer die ganze Drehung auf seiner Seite.

Beim Wingfoilen öffnet der Knopf „Wenden“ oder die Taste Q eine Auswahl, sobald das Board auf dem Foil fährt. Das Spiel lenkt dabei selbst. Punkte gibt es voll, wenn das Board oben bleibt, setzt es unterwegs auf, deutlich weniger.

| Technik | Punkte | Ablauf |
|---|---|---|
| Wende | 150 | In den Wind carven, Wing flach über den Kopf, umgreifen. Die Füße wechselt der Fahrer danach |
| Duck Jibe | 180 | Halse, bei der der Wing schon vor dem Wind vorn tief durchtaucht |
| Foil 360 | 250 | Ein voller Kreis nach Lee, der Wing schwebt über dem Kopf. Das letzte Viertel kostet viel Fahrt, bei wenig Wind setzt das Board auf |
| Halse auf Toeside | 100 | Halse ohne Fußwechsel, danach liegt der Zug auf den Zehen |
| Fußwechsel auf Toeside | 40 | Füße tauschen, ohne die Seite zu wechseln |
| Wende aus Toeside | 180 | Über die Zehen durch den Wind, die Füße bleiben stehen, danach steht er normal |
| Halse aus Toeside | 100 | Halse ohne Fußwechsel zurück in die normale Stellung |
| Fußwechsel auf Heelside | 40 | Zurück in die normale Stellung |

Die unteren drei erscheinen, solange der Fahrer Toeside fährt (`P.tw`). Auch die einfache Halse am Stick führt aus Toeside zurück. Die Liste steht in `TURNS_W` (`js/tricks.js`), der Start in `segelWende`, den Ablauf führt `jibing` (`P.jb.w` Wende, `a` gelenkte Halse, `duck`, `k` Kreis, `halt` Toeside bleiben). Vorlage waren die Fahrtechnik-Anleitungen von surf-magazin.de zu [Duck Jibe](https://www.surf-magazin.de/wingsurfen/how-to/fahrtechnik/die-duckjibe-beim-wingfoilen-technik-tipps-typische-fehler/) und [Foil 360](https://www.surf-magazin.de/wingsurfen/how-to/fahrtechnik/wingfoil-tutorial-so-gelingt-der-foil-360-technik-und-typische-fehler/) und von Tonic zur [Wende aus Toeside](https://www.tonicmag.com/technique/wing-foil/the-toe-to-heel-tack). Die Bewegungen sind vereinfacht: Beim Foil 360 bleibt der Wing die ganze Drehung über dem Kopf, und Heineken Jibe, Race Jibe und die Wende aus dem Kreuzhang fehlen noch. Den Test startet `--teil wingwende`.

## Testen

```sh
npm install
pip install playwright && playwright install chromium
npm test
python3 tests/play.py shots   # zusätzlich Screenshots
python3 tests/play.py --teil 25   # nur ein Teil: intro, pause, tagesfahrt, tagesfahrt2, tagesfahrt3, offline, installieren, tasten, skala, landen, fahrten, reviere, reviere2, ufer, ufer2, sturz, wasser, tricks, tricks2, menue, quer, bretter, leben, wenden, wenden2, wenden3, gleitwende, kurzhalse, stoss, material, material2, direkt, direkt2, direkt3, kfoil, kfoil2, kfoil3, foilluft, gewicht, neu, kurse, halsen, halsen2, wingwende, schlaufen, antritt, druck, grafik, tageslauf, wetter, bildrate, 12, 18, 25 oder 33
```

Mit `#test` an der Adresse hält das Spiel an und lässt sich über `window.T` schrittweise steuern.

## Version und Aktualität

Im Startmenü steht neben „Quellen“ die Version, zum Beispiel `v2026.12.25-0919`. Das ist der Zeitpunkt des Deployments in deiner Ortszeit (`Last-Modified` der Seite), sie muss nicht gepflegt werden. `sw.js` fragt jede Datei beim Server nach, damit nach einem Deployment nichts Altes aus dem Browser-Cache kommt.

## Ohne Netz und als App

Mit Netz gilt immer die Fassung vom Server, ohne Netz startet das Spiel aus dem Speicher des Browsers. Dasselbe passiert, wenn die Seite nach vier Sekunden nicht angekommen ist. `sw.js` führt dafür zwei Speicher: In `neu` landet, was gerade geladen wird. Erst wenn das Spiel damit vollständig gestartet ist, meldet es sich (`js/ohnenetz.js`), und die Dateien wandern nach `luv`, die Fassung für ohne Netz. So treffen auch nach einem Deployment bei schlechtem Empfang nie alte und neue Dateien aufeinander.

Unten im Startmenü steht „Als App installieren“. Unter Android und am PC (Chrome, Edge) öffnet ein Tipp den Dialog des Browsers, auf iPhone und iPad erscheint eine Anleitung, denn dort darf eine Seite nicht selbst fragen. In der installierten App und in Browsern ohne Installation fehlt der Eintrag. Auf dem iPhone hat die App einen eigenen Speicher: Level und Rekorde aus Safari kommen nicht mit. Den Test dazu startet `--teil installieren`.

Jedes Revier lädt erst, wenn du es wählst, im Browser wie in der App. Ohne Netz liegen die Reviere bereit, die du schon geöffnet hast. Unter der Revierwahl holt „Alle Reviere offline laden“ den Rest, zusammen rund 15 MB. Der Knopf zeigt, wie viele Reviere fehlen, und nach einem Abbruch geht es beim fehlenden Revier weiter. Ein gespeichertes Revier erneuert sich, wenn es wieder mit Netz geöffnet wird. Den Test startet `--teil offline`, er fährt einen echten Server hoch, schaltet ihn ab und bremst ihn aus.
