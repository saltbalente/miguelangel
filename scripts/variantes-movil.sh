#!/usr/bin/env bash
# Genera variantes WebP más livianas de las imágenes del sitio para el srcset móvil.
# No toca los archivos originales: solo crea <nombre>-<ancho>.webp junto a ellos.
# Uso: bash scripts/variantes-movil.sh
set -euo pipefail

cd "$(dirname "$0")/.."
DEST=assets/images

# ancho:calidad por tamaño
genera() {
  local src="$1"
  local base="${src%.*}"
  local ancho_real
  ancho_real=$(gm identify -format "%w" "$src")

  for ancho in 480 800; do
    if [ "$ancho_real" -gt "$((ancho + 80))" ]; then
      gm convert "$src" -resize "${ancho}x>" -strip -quality 78 "${base}-${ancho}.webp"
      echo "  ${base}-${ancho}.webp"
    fi
  done
}

# Miniaturas para las fotos de los testimonios (se muestran a 90 px)
miniatura() {
  local src="$1"
  local base="${src%.*}"
  gm convert "$src" -resize "160x160^" -gravity center -extent 160x160 -strip -quality 80 "${base}-160.webp"
  echo "  ${base}-160.webp"
}

echo "Variantes grandes:"
for f in \
  "$DEST/magia-amor-brujeria.webp" \
  "$DEST/image_016.jpg" \
  "$DEST/image_015.jpg" \
  "$DEST/altar-brujeria.webp" \
  "$DEST/BANN3.jpg" \
  "$DEST/BANN4.jpg" \
  "$DEST/FOOTER.jpg" \
  "$DEST/whatsapp-testi.jpg" \
  "$DEST/whatsapp-testi2.jpg" \
  "$DEST/whatsapp.jpg"; do
  [ -f "$f" ] || { echo "  (falta $f)"; continue; }
  genera "$f"
done

echo "Miniaturas de testimonios:"
for f in "$DEST/ny-testi.jpg" "$DEST/ny-testi2.jpg" "$DEST/ny-testi3.jpg"; do
  [ -f "$f" ] || { echo "  (falta $f)"; continue; }
  miniatura "$f"
done

echo "Listo."
