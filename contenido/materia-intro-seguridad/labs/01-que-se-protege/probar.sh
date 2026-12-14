#!/usr/bin/env bash
# Prueba de punta a punta para quien mantiene el laboratorio: lo resuelve con el método de la solución.
set -euo pipefail
cd "$(dirname "$0")"
command -v sha256sum >/dev/null || sha256sum() { shasum -a 256 "$@"; }
./preparar.sh >/dev/null
cd trabajo/comercio
I=$( (sha256sum -c SHA256SUMS 2>/dev/null || true) | grep FAILED | cut -d: -f1)
C=$(for f in clientes.csv empleados.csv proveedores.csv; do [ "$(stat -c %a "$f" 2>/dev/null || stat -f %Lp "$f")" = "644" ] && echo "$f"; done; true)
D=$(for f in copias/*.tar.gz; do tar -tzf "$f" >/dev/null 2>&1 || basename "$f"; done; true)
printf 'integridad=%s\nconfidencialidad=%s\ndisponibilidad=%s\n' "$I" "$C" "$D" > ../respuestas.txt
cd ../..
./check.sh
rm -f trabajo/respuestas.txt
