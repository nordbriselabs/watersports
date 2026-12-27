// Quellen, Lizenzen und was das Spiel speichert, im Menü hinter „Quellen“. Mehrere Lizenzen verlangen die Nennung. Kommen neue Daten dazu, hier und in der README eintragen
const BY = ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/deed.de'], AHN = ['AHN', 'https://www.ahn.nl'];
export const QUELLEN = [ // je Abschnitt: Überschrift, dann Absätze aus Text und Links [Text, Adresse]
  ['Luftbilder und Höhen', [
    ['Lauterbourg: IGN, BD ORTHO und RGE ALTI, abgerufen im Dezember 2026, ', ['Licence Ouverte 2.0', 'https://www.etalab.gouv.fr/licence-ouverte-open-licence/']],
    ['Epplesee: LGL-BW (2026), Datenlizenz Deutschland – Namensnennung – Version 2.0, ', ['www.lgl-bw.de', 'https://www.lgl-bw.de'], ', ', ['dl-de/by-2-0', 'https://www.govdata.de/dl-de/by-2-0']],
    ['Plobsheim: kein Luftbild. Farben gemalt, Höhen geschätzt, Umrisse aus OpenStreetMap (siehe Karten)'],
    ['Brouwersdam: Luftbild ', ['Beeldmateriaal.nl', 'https://www.beeldmateriaal.nl'], ' über PDOK, ', BY, '. Höhen ', AHN, ' über PDOK, CC0'],
    ['Maasvlakte, Strand und Slufterbucht: Luftbild ', ['Beeldmateriaal.nl', 'https://www.beeldmateriaal.nl'], ' über den PDOK-Viewer, ', BY, '. Höhen und Tiefen geschätzt'],
    ['Reschensee: Autonome Provinz Bozen – Südtirol, ', ['Orthofoto 2023', 'https://geonetwork1.civis.bz.it/geonetwork/srv/api/records/p_bz:Orthoimagery:Aerial-2023-RGB'], ', ', BY],
    ['Ellenbogen, Gold, Kapstadt und das Umland aller Spots außer Plobsheim und Maasvlakte: enthält veränderte Copernicus-Sentinel-Daten 2024 und 2025, für Kapstadt 2026'],
    ['Übrige Höhen: ', ['Terrain Tiles', 'https://registry.opendata.aws/terrain-tiles/'], ' von Mapzen. Darin SRTM und GMTED2010 (U.S. Geological Survey), ETOPO1 (U.S. National Oceanic and Atmospheric Administration), Digitales Geländemodell Österreich (offene Daten Österreichs) und EU-DEM, erstellt mit Daten und Informationen von Copernicus, finanziert von der Europäischen Union'],
  ]],
  ['Karten', [
    ['Ufer, Wald, Häuser und Straßen: ', ['Overture Maps Foundation', 'https://overturemaps.org'], ', ', ['© OpenStreetMap-Mitwirkende', 'https://www.openstreetmap.org/copyright'], ', ', ['ODbL', 'https://opendatacommons.org/licenses/odbl/'], '. Die daraus abgeleiteten Kartendaten im Spiel stehen ebenfalls unter der ODbL'],
    ['Alle Daten sind für das Spiel bearbeitet. Zum Navigieren taugen sie nicht. Wo du in echt aufs Wasser darfst, regeln Gemeinde und Verein vor Ort, nicht dieses Spiel.'],
  ]],
  ['Figur und Technik', [
    ['Körpermodell: ', ['MakeHuman', 'https://github.com/makehumancommunity/mpfb2'], ', CC0. 3D-Bibliothek: ', ['three.js', 'https://threejs.org'], ', MIT. Schriften: ', ['Space Grotesk', 'https://github.com/floriankarsten/space-grotesk'], ' und ', ['JetBrains Mono', 'https://github.com/JetBrains/JetBrainsMono'], ', SIL Open Font License'],
  ]],
  ['Deine Daten', [
    ['Einstellungen, Punkte und Level speichert das Spiel nur in deinem Browser. Löschst du dort die Websitedaten, sind sie weg. Es gibt keine Cookies und kein Tracking, und nichts wird von fremden Servern geladen. Alles Weitere steht im ', ['Datenschutz', 'https://nordbriselabs.de/datenschutz.html']],
  ]],
];
