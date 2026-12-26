# Rallye-95

Pixel-Rallyespiel fürs Handy im Querformat. Lenken durch Neigen, Gas und Bremse per Touch. Reines HTML, CSS und JavaScript mit WebGL 2 (iPhone ab iOS 15), ohne Build-Schritt und ohne Bibliotheken.

## Starten

- Lokal: `npm start`, dann `http://localhost:8080`. Die Neigungssensoren gibt der Browser am Handy nur über HTTPS frei.
- GitHub Pages: Settings → Pages → „Deploy from a branch“, Branch `main`, Ordner `/ (root)`.
- Vollbild auf dem iPhone: in Safari „Teilen“ → „Zum Home-Bildschirm“.

## Steuerung

| | Touch | Tastatur |
|---|---|---|
| Lenken | Handy neigen oder Pfeiltasten | ← → / A D |
| Gas | rechtes Pedal | ↑ / W |
| Bremse, im Stand rückwärts | linkes Pedal | ↓ / S / Leertaste |
| Kamera, Pause | Menü | C, P |

**Driften:** In der Kurve kurz die Bremse antippen und Gas halten. Solange Gas und Lenkeinschlag bleiben, hält der Drift, mehr Einschlag heißt mehr Winkel und engerer Bogen. Geradestellen, leicht gegenlenken oder Gas wegnehmen fängt das Auto wieder ab.

## Aufbau

| Datei | Inhalt |
|---|---|
| `js/version.js` | Versionsnummer |
| `js/base.js` | Helfer, Speicher, Pixelfont |
| `js/stages.js` | Etappen: Streckenverlauf als Kurzschrift (oben in der Datei erklärt), Farben, Bewuchs |
| `js/track.js` | Streckenberechnung, Richttempo, Ansagen des Copiloten |
| `js/gl.js` | WebGL 2: Shader, Texturen, Netzbausteine, Pixel-Nachbearbeitung |
| `js/dinge.js` | Im Code gemalte Texturen für Gebautes, Staub, Schatten |
| `js/tafeln.js` | Lage der Pflanzen, Tiere und Zuschauer in ihren Bildern (erzeugt) |
| `js/welt.js` | Landschaft, Fernsicht, Fahrbahn, Bewuchs, Häuser, Zäune |
| `js/cars.js` | Autos: Form, Lackierung, Fugen |
| `js/audio.js` | Einstellungen, Schwierigkeit, Fahrgeräusche, Effekte, Musikwiedergabe, Sprachausgabe |
| `js/music.js` | Die sechs Musikstücke als Noten und ihr Synthesizer, läuft als Web Worker |
| `js/input.js` | Neigungssensor, Touchflächen, Tastatur, Gamepad, Ansicht |
| `js/game.js` | Fahrphysik, Antrieb, Federung, Gegner, Rennablauf, HUD |
| `js/bild.js` | Kamera und Bildaufbau |
| `js/update.js` | Versionsprüfung und Update |
| `js/ui.js` | Menüs und Hauptschleife |
| `sw.js` | Offline-Cache, neue Dateien dort in `FILES` eintragen |
| `bilder/` | Pixelbilder für Böden, Himmel und Bewuchs |
| `werkzeug/backen/` | Erzeugt `bilder/` und `js/tafeln.js`, wird zum Spielen nicht gebraucht |

`js/gfx.js` und `js/atlas.js` sind leer, müssen aber bleiben: Der Update-Knopf der Versionen bis 1.4.1 lädt sie noch einmal.

Bis auf `music.js` und `sw.js` werden die Skripte in dieser Reihenfolge geladen und teilen sich einen Gültigkeitsbereich.

## So entsteht das Bild

1. Die Szene wird mit Sonnenlicht, Schattenkarte, Spiegelungen und Dunst in etwa 300 Zeilen Höhe gerechnet.
2. Danach kommen dunkle Umrisse, Lichtschein um helle Stellen und eine Farbreduktion mit festem 4x4-Raster dazu.
3. Das Ergebnis wird ohne Weichzeichnen auf ganze Vielfache vergrößert.

Der Stand vor diesem Umbau liegt im Branch `pixel-version-1.4.1`.

## Herkunft der Bilder

- Böden und Himmel: Material von Poly Haven und ambientCG (CC0), bezogen über das npm-Paket `aframe-enviropacks` (MIT), danach in Pixelgrafik umgerechnet.
- Pflanzen und Felsen: eigene Bilder aus `ez-tree` (MIT, Daniel Greenheck), gerendert mit `three.js` (MIT).
- Autos, Zuschauer, Tiere, Gebäude, Klänge und Musik entstehen im eigenen Code.

## Neue Version veröffentlichen

`VERSION` in `js/version.js` hochzählen und auf `main` pushen. Das Spiel vergleicht seine Nummer beim Start mit dem Server und zeigt bei einer höheren einen Update-Button. Ohne neue Nummer erscheint kein Button.

## Ton

Alle Klänge entstehen im Code, es gibt keine Audiodateien. Lautstärke von Musik und Effekten steht in den Optionen. Am iPhone gilt der Stummschalter auch fürs Spiel.

## Test

`npm install && npx playwright install chromium && npm test` prüft Tasten, Lenkrichtung, Rückwärtsgang, Neigung, Ton, alle Etappen, Drift, Update und Offline-Betrieb.
