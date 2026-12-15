#!/usr/bin/env bash
# Pruebas de práctica: miran el estado final de trabajo/ y escriben resultado.json.
set -euo pipefail
cd "$(dirname "$0")/.."
huella() { sha256sum | cut -d' ' -f1; }
esperada_cuenta="$(sed -n 1p trabajo/.esperado)"
esperados_avisos="$(sed -n 2p trabajo/.esperado)"

respuesta="$(tr -d '[:space:]' < trabajo/respuestas/gratis.txt 2>/dev/null || true)"
if [ "$(printf '%s' "$respuesta" | huella)" = "$esperada_cuenta" ]; then
  cuenta='{ "id": "cuenta", "paso": true }'
else
  cuenta='{ "id": "cuenta", "paso": false, "mensaje": "La cuenta no es la de los avisos que dicen «gratis»." }'
fi
if [ "$(cat trabajo/avisos/* 2>/dev/null | huella)" = "$esperados_avisos" ]; then
  intactos='{ "id": "avisos-intactos", "paso": true }'
else
  intactos='{ "id": "avisos-intactos", "paso": false, "mensaje": "Los avisos no son los que había al empezar." }'
fi
aprobado=false
[[ "$cuenta $intactos" != *'"paso": false'* ]] && aprobado=true
echo "{ \"aprobado\": $aprobado, \"pruebas\": [ $cuenta, $intactos ] }" | tee resultado.json
