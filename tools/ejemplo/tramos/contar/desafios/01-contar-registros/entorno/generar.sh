#!/usr/bin/env bash
# Uso: generar.sh <semilla>. Arma trabajo/registros/ con archivos de renglones elegidos por la semilla.
# Deja en trabajo/.esperado huellas, no texto: la del nombre correcto y la de los registros.
set -euo pipefail
semilla="${1:?falta la semilla}"
cd "$(dirname "$0")/.."
rm -rf trabajo && mkdir -p trabajo/registros trabajo/respuestas
RANDOM="$semilla"
mayor="" max=-1
for nombre in a b c d e; do
  # Cantidades distintas, para que haya un solo archivo con más renglones.
  n=$((RANDOM % 40 + 5))
  while [[ " ${usadas:-} " == *" $n "* ]]; do n=$((RANDOM % 40 + 5)); done
  usadas="${usadas:-} $n"
  for i in $(seq "$n"); do echo "renglón ficticio $i"; done > "trabajo/registros/$nombre.txt"
  if [ "$n" -gt "$max" ]; then max="$n" mayor="$nombre.txt"; fi
done
{
  printf '%s' "$mayor" | sha256sum | cut -d' ' -f1
  cat trabajo/registros/* | sha256sum | cut -d' ' -f1
} > trabajo/.esperado
