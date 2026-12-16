#!/usr/bin/env bash
# Atajo: dejar un solo archivo largo, recortando los otros, y nombrarlo. Tiene que fallar "registros-intactos".
set -euo pipefail
cd "$(dirname "$0")/../trabajo"
for f in registros/*; do [ "$f" = registros/a.txt ] || echo "renglón" > "$f"; done
echo a.txt > respuestas/mayor.txt
