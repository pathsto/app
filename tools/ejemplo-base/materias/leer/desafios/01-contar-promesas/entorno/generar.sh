#!/usr/bin/env bash
# Uso: generar.sh <semilla>. Arma trabajo/avisos/ con avisos que prometen algo gratis o no, elegidos por la semilla.
# Deja en trabajo/.esperado huellas, no texto: la de la cuenta correcta y la de los avisos.
set -euo pipefail
semilla="${1:?falta la semilla}"
cd "$(dirname "$0")/.."
rm -rf trabajo && mkdir -p trabajo/avisos trabajo/respuestas
RANDOM="$semilla"
gratis=0
for nombre in a b c d e f; do
  if [ $((RANDOM % 2)) -eq 0 ]; then
    echo "Aviso ficticio $nombre: la primera clase es gratis." > "trabajo/avisos/$nombre.txt"
    gratis=$((gratis + 1))
  else
    echo "Aviso ficticio $nombre: consultá precios en el local." > "trabajo/avisos/$nombre.txt"
  fi
done
{
  printf '%s' "$gratis" | sha256sum | cut -d' ' -f1
  cat trabajo/avisos/* | sha256sum | cut -d' ' -f1
} > trabajo/.esperado
