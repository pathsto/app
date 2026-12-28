#!/usr/bin/env bash
# Instala en el CI los navegadores de Playwright y los paquetes del sistema que piden.
# Uso: bash tools/instalar-navegadores.sh chromium [webkit]
#
# Hace lo mismo que «npx playwright install --with-deps --only-shell», con un tope para bajar los paquetes. A veces el espejo
# de Ubuntu del runner manda a 50 kB/s sin cortarse nunca, y apt no lo cambia: solo pasa a otro si deja de recibir
# (https://github.com/actions/runner-images/issues/14823). Si con el primero no alcanza, sigue con archive.ubuntu.com.
#
# El tope corta solo descargas (apt-get update y --download-only). La instalación va después, con todo en el disco y sin tope.
set -euo pipefail
export LC_ALL=C # los mensajes de apt que se leen acá

TOPE_1=90  # segundos con los espejos del runner, como vienen. Sano, tarda 15
TOPE_2=150 # segundos con el segundo
ESPEJO_2=https://archive.ubuntu.com/ubuntu/
FIRMAS=/usr/share/keyrings/ubuntu-archive-keyring.gpg

[ $# -gt 0 ] || { echo "Uso: bash tools/instalar-navegadores.sh chromium [webkit]" >&2; exit 2; }
playwright=node_modules/.bin/playwright # la versión del proyecto: de ahí salen los paquetes y los navegadores

aparte=$(mktemp -d)
chmod 755 "$aparte" # apt baja con otro usuario
trap 'sudo rm -rf "$aparte"' EXIT
conf=$aparte/apt.conf # se suma a la configuración del runner: vacía, hasta que haga falta el segundo espejo
: > "$conf"
paquetes=()
causa=

# Una descarga con lo que queda del tope. timeout va adentro de sudo: apt corre como root y desde afuera no se lo puede cortar.
# Si algo sale mal, deja escrito por qué en $causa.
descargar() { # qué, argumentos de apt-get
  local que=$1 queda=$((hasta - SECONDS)) salida=0
  shift
  if [ "$queda" -gt 0 ]; then
    sudo timeout --kill-after=10 "$queda" env "APT_CONFIG=$conf" apt-get "$@" 2>&1 | tee -a "$aparte/registro" || salida=${PIPESTATUS[0]}
  else
    salida=124
  fi
  case $salida in
    0) return 0 ;;
    124 | 137) causa="$que no terminó en $tope s" ;;
    *) causa="$que falló: apt terminó con el código $salida" ;;
  esac
  return 1
}

# Los paquetes que faltan para esos navegadores, según la versión de Playwright del proyecto.
listar() {
  local lista
  # Si falta alguno sale con código 1, igual que si algo anda mal: lo que vale es que la lista venga entera.
  lista=$(APT_CONFIG=$conf "$playwright" install-deps --dry-run "$@" 2>&1) || true
  mapfile -t paquetes < <(sed -nE 's/^  ([a-z0-9][a-z0-9.+:-]*)$/\1/p' <<< "$lista")
  if ! grep -qE "^Missing system dependencies \(${#paquetes[@]}\):$|^All system dependencies are installed\.$" <<< "$lista"; then
    echo "$lista"
    # apt-get update termina bien aunque no baje ningún índice, y solo lo avisa. Se mira recién acá para no cambiar de espejo
    # si lo que falló es un repositorio que no hace falta.
    if grep -q "^W: Some index files failed to download" "$aparte/registro"; then
      causa="no se pudieron bajar los índices de apt"
    else
      causa="Playwright no dio la lista de paquetes"
    fi
    return 1
  fi
}

bajados() { sudo du -sm /var/cache/apt/archives | cut -f1; }

# Baja los índices y los paquetes, sin instalar nada, y anota cuánto tardó y de dónde.
bajar() { # tope, navegadores...
  tope=$1
  shift
  local empezo=$SECONDS antes bien=si
  hasta=$((SECONDS + tope))
  antes=$(bajados)
  : > "$aparte/registro"
  descargar "bajar los índices" update && listar "$@" &&
    { [ ${#paquetes[@]} -eq 0 ] || descargar "bajar los paquetes" install -y --no-install-recommends --download-only "${paquetes[@]}"; } || bien=no
  local de
  de=$(sed -nE 's#^(Get|Hit):[0-9]+ https?://([^/ ]+).*#\2#p' "$aparte/registro" | sort | uniq -c | sort -rn | awk '{printf "%s%s (%s)", (NR > 1 ? ", " : ""), $2, $1}')
  echo "Descarga: $([ $bien = si ] && echo completa || echo "incompleta, $causa"). $((SECONDS - empezo)) s, $(($(bajados) - antes)) MB de paquetes, de ${#paquetes[@]} que faltaban. Archivos por servidor: ${de:-ninguno}."
  [ $bien = si ]
}

# Otra lista de espejos y otros índices, en una carpeta aparte: la configuración del runner no se toca. Con las mismas firmas.
usar_segundo_espejo() {
  local version
  version=$(. /etc/os-release && echo "$VERSION_CODENAME")
  mkdir -p "$aparte/espejos" "$aparte/indices"
  cat > "$aparte/espejos/ubuntu.sources" << FIN
Types: deb
URIs: $ESPEJO_2
Suites: $version $version-updates $version-backports $version-security
Components: main restricted universe multiverse
Signed-By: $FIRMAS
FIN
  : > "$aparte/sources.list"
  cat > "$conf" << FIN
Dir::Etc::sourcelist "$aparte/sources.list";
Dir::Etc::sourceparts "$aparte/espejos";
Dir::State::lists "$aparte/indices";
FIN
}

echo "Primer intento: los espejos del runner, con un tope de $TOPE_1 s."
if ! bajar $TOPE_1 "$@"; then
  primera=$causa
  echo "::warning::Con los espejos del runner, $primera. Sigo con $ESPEJO_2, con un tope de $TOPE_2 s."
  usar_segundo_espejo
  if ! bajar $TOPE_2 "$@"; then
    echo "::error::No se pudieron bajar los paquetes del sistema para los navegadores, y las pruebas no llegaron a correr. Con los espejos del runner, $primera. Con $ESPEJO_2, $causa."
    exit 1
  fi
fi

if [ ${#paquetes[@]} -gt 0 ]; then
  sudo env "APT_CONFIG=$conf" apt-get install -y --no-install-recommends --no-download "${paquetes[@]}"
fi
"$playwright" install --only-shell "$@"
echo "Listo en $SECONDS s."
