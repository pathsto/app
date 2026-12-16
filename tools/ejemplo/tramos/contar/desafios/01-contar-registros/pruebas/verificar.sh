#!/usr/bin/env bash
# Pruebas de práctica: miran el estado final de trabajo/ y escriben resultado.json.
set -euo pipefail
cd "$(dirname "$0")/.."
huella() { sha256sum | cut -d' ' -f1; }
esperado_mayor="$(sed -n 1p trabajo/.esperado)"
esperado_registros="$(sed -n 2p trabajo/.esperado)"

respuesta="$(tr -d '[:space:]' < trabajo/respuestas/mayor.txt 2>/dev/null || true)"
if [ "$(printf '%s' "$respuesta" | huella)" = "$esperado_mayor" ]; then
  mayor='{ "id": "mayor", "paso": true }'
else
  mayor='{ "id": "mayor", "paso": false, "mensaje": "El archivo indicado no es el que tiene más renglones." }'
fi
if [ "$(cat trabajo/registros/* 2>/dev/null | huella)" = "$esperado_registros" ]; then
  intactos='{ "id": "registros-intactos", "paso": true }'
else
  intactos='{ "id": "registros-intactos", "paso": false, "mensaje": "Los registros no son los que había al empezar." }'
fi
aprobado=false
[[ "$mayor $intactos" != *'"paso": false'* ]] && aprobado=true
echo "{ \"aprobado\": $aprobado, \"pruebas\": [ $mayor, $intactos ] }" | tee resultado.json
