#!/usr/bin/env bash
# Crea una copia del sito in $1 con la chat in modalità anteprima (risposte di esempio).
set -euo pipefail
SRC="$(cd "$(dirname "$0")/../../.." && pwd)"; OUT="${1:?cartella di destinazione}"
rm -rf "$OUT"; mkdir -p "$OUT"
(cd "$SRC" && tar --exclude=.git --exclude=server -cf - .) | (cd "$OUT" && tar -xf -)
cp "$(dirname "$0")/assistente-demo.js" "$OUT/assets/js/"
find "$OUT" -name '*.html' -exec sed -i -E 's#<script src="([./]*)assets/js/assistente.js" defer data-endpoint="[^"]*"></script>#<script src="\1assets/js/assistente-demo.js"></script>\n  <script src="\1assets/js/assistente.js" defer data-demo></script>#' {} +
echo "Anteprima pronta in $OUT"
