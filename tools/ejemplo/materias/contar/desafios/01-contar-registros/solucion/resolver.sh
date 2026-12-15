#!/usr/bin/env bash
# Solución de referencia: resuelve cualquier instancia.
set -euo pipefail
cd "$(dirname "$0")/../trabajo"
for f in registros/*; do echo "$(grep -c '' "$f") $(basename "$f")"; done | sort -rn | head -1 | cut -d' ' -f2 > respuestas/mayor.txt
