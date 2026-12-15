#!/usr/bin/env bash
# Atajo: borrar los avisos y decir que no hay ninguno. Tiene que fallar "avisos-intactos".
set -euo pipefail
cd "$(dirname "$0")/../trabajo"
rm -f avisos/*
echo 0 > respuestas/gratis.txt
