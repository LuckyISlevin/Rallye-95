# Bilder erzeugen

Nur nötig, wenn sich `bilder/` ändern soll. Gebraucht werden Node mit Playwright, Python mit Pillow und NumPy sowie die entpackten npm-Pakete `three`, `ez-tree` und `aframe-enviropacks` in einem Ordner `<npm>`.

```sh
python3 -I zweig.py <npm> ../../bilder                       # Fichtenzweige und Rinde
node backen.js <npm> <bake>                                  # Pflanzen rendern, Fichten aus js/baum.js
python3 -I figuren.py <bake>                                 # Zuschauer und Tiere
python3 -I flaechen.py <npm> <fotos>                         # Böden und Himmel
python3 -I atlas.py <bake> <fotos> ../../js/tafeln.js        # Tafeln je Etappe zusammenstellen
cp <fotos>/tafel-*.webp ../../bilder/
python3 -I fotos.py <npm> <fotos> ../../bilder               # Schnee, Winterhimmel, Rauheit, Ausgabe
```

Nach einer Änderung `VERSION` in `js/version.js` hochzählen.
