#!/usr/bin/env bash
# Arma trabajo/registro.txt con una cantidad de renglones al azar.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p trabajo
for i in $(seq $((RANDOM % 40 + 10))); do echo "renglón ficticio $i"; done > trabajo/registro.txt
