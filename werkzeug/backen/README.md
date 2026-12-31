# Bilder erzeugen

Nur nötig, wenn sich `bilder/` ändern soll. Gebraucht werden Node mit Playwright, Python mit Pillow und NumPy sowie die entpackten npm-Pakete `three`, `ez-tree` und `aframe-enviropacks` in einem Ordner `<npm>`.

```sh
node backen.js <npm> <bake>                                  # Pflanzen und Felsen rendern
python3 -I figuren.py <bake>                                 # Zuschauer und Tiere
python3 -I flaechen.py <npm> <fotos>                         # Böden und Himmel als Fotos
python3 -I atlas.py <bake> <fotos> ../../js/tafeln.js        # Tafeln je Etappe zusammenstellen
python3 -I pixeln.py <fotos> ../../bilder                    # alles in Pixelgrafik umrechnen
python3 -I rauheit.py <npm> ../../bilder                     # Rauheit der Böden
```

Nach einer Änderung `VERSION` in `js/version.js` hochzählen.
