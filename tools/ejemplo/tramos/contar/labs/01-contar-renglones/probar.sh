#!/usr/bin/env bash
# Prueba de punta a punta: prepara el laboratorio y lo resuelve con el método de la solución.
set -euo pipefail
cd "$(dirname "$0")"
./preparar.sh
wc -l < trabajo/registro.txt > trabajo/respuesta.txt
./check.sh
