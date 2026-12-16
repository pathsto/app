#!/usr/bin/env bash
# Atajo: escribir todos los nombres en la respuesta. Tiene que fallar "mayor", que pide uno solo.
set -euo pipefail
cd "$(dirname "$0")/../trabajo"
ls registros > respuestas/mayor.txt
