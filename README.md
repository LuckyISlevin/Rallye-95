# Schotter '95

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

Kurz anbremsen und einlenken löst den Drift aus.

## Aufbau

| Datei | Inhalt |
|---|---|
| `js/base.js` | Helfer, Speicher, Pixelfont |
| `js/stages.js` | Etappen: Streckenpunkte, Untergrund, Sprünge, Farben, Bewuchs |
| `js/track.js` | Streckenberechnung, Richttempo, Ansagen des Copiloten |
| `js/gfx.js` | WebGL, Texturen, Autos, Landschaft |
| `js/audio.js` | Einstellungen, Schwierigkeit, Motor, Effekte, Musik, Sprachausgabe |
| `js/input.js` | Neigungssensor, Touchflächen, Tastatur, Gamepad, Ansicht |
| `js/game.js` | Fahrphysik, Gegner, Rennablauf, Zeichnen, HUD |
| `js/ui.js` | Menüs und Hauptschleife |
| `sw.js` | Offline-Cache, neue Dateien dort in `FILES` eintragen |

Die Skripte werden in dieser Reihenfolge geladen und teilen sich einen Gültigkeitsbereich.

## Test

`npm install && npx playwright install chromium && npm test` prüft Tasten, Lenkrichtung, Rückwärtsgang, Neigung und Offline-Betrieb.
