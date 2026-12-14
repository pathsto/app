#!/usr/bin/env bash
# Compara trabajo/respuesta.txt con la cantidad real de renglones.
set -euo pipefail
cd "$(dirname "$0")/trabajo"
[ "$(tr -d '[:space:]' < respuesta.txt)" = "$(grep -c '' registro.txt)" ] && echo "✓ bien" || { echo "✗ no es esa cantidad"; exit 1; }
