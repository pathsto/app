#!/usr/bin/env bash
# Compara respuestas.txt con lo que armó preparar.sh
set -euo pipefail
cd "$(dirname "$0")/trabajo"
command -v sha256sum >/dev/null || sha256sum() { shasum -a 256 "$@"; }
[ -f .esperado ] || { echo "Primero corré ./preparar.sh"; exit 2; }
h() { printf '%s' "$1" | sha256sum | cut -c1-16; }
bien=0
for prop in integridad confidencialidad disponibilidad; do
  r=$(grep -E "^${prop}=" respuestas.txt | head -1 | cut -d= -f2- | tr -d '[:space:]' | sed 's#.*/##')
  e=$(grep -E "^${prop}=" .esperado | cut -d= -f2)
  if [ -n "$r" ] && [ "$(h "$r")" = "$e" ]; then echo "✓ $prop"; bien=$((bien+1)); else echo "✗ $prop"; fi
done
echo "$bien de 3."
[ "$bien" -eq 3 ] && echo "Ahora anotá en tu entrega cómo lo comprobaste: comando y salida." || true
[ "$bien" -eq 3 ]
