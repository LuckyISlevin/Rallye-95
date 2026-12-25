# Rallye-95

Pixel-Rallyespiel fürs Handy im Querformat. Lenken durch Neigen, Gas und Bremse per Touch. Reines HTML, CSS und JavaScript mit WebGL, ohne Build-Schritt und ohne Bibliotheken.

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
| `js/gfx.js` | WebGL, Shader, Himmel, Landschaft |
| `js/atlas.js` | Gemalte Texturen und Sprites |
| `js/cars.js` | Autos: Netz und Lackierung |
| `js/audio.js` | Einstellungen, Schwierigkeit, Fahrgeräusche, Effekte, Musikwiedergabe, Sprachausgabe |
| `js/music.js` | Die sechs Musikstücke als Noten und ihr Synthesizer, läuft als Web Worker |
| `js/input.js` | Neigungssensor, Touchflächen, Tastatur, Gamepad, Ansicht |
| `js/game.js` | Fahrphysik, Gegner, Rennablauf, Zeichnen, HUD |
| `js/update.js` | Versionsprüfung und Update |
| `js/ui.js` | Menüs und Hauptschleife |
| `sw.js` | Offline-Cache, neue Dateien dort in `FILES` eintragen |

Bis auf `music.js` und `sw.js` werden die Skripte in dieser Reihenfolge geladen und teilen sich einen Gültigkeitsbereich.

## Neue Version veröffentlichen

`VERSION` in `js/version.js` hochzählen und auf `main` pushen. Das Spiel vergleicht seine Nummer beim Start mit dem Server und zeigt bei einer höheren einen Update-Button. Ohne neue Nummer erscheint kein Button.

## Ton

Alle Klänge entstehen im Code, es gibt keine Audiodateien. Lautstärke von Musik und Effekten steht in den Optionen. Am iPhone gilt der Stummschalter auch fürs Spiel.

## Test

`npm install && npx playwright install chromium && npm test` prüft Tasten, Lenkrichtung, Rückwärtsgang, Neigung, Ton, alle Etappen, Drift, Update und Offline-Betrieb.
