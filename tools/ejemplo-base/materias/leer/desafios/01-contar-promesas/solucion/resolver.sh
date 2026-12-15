#!/usr/bin/env bash
# Solución de referencia: resuelve cualquier instancia.
set -euo pipefail
cd "$(dirname "$0")/../trabajo"
grep -l 'gratis' avisos/* | wc -l | tr -d ' ' > respuestas/gratis.txt
