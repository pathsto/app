#!/usr/bin/env bash
# Arma el escenario del comercio de Rosa en ./trabajo/comercio
set -euo pipefail
cd "$(dirname "$0")"
command -v sha256sum >/dev/null || sha256sum() { shasum -a 256 "$@"; }
T=trabajo
rm -rf "$T/comercio" "$T/.esperado"
mkdir -p "$T/comercio/copias"
cd "$T/comercio"

azar() { local arr=("$@"); echo "${arr[$((RANDOM % ${#arr[@]}))]}"; }

cat > clientes.csv <<'CSV'
nombre,telefono,dni,saldo_cuenta_corriente
Ana Ferreyra,11-5555-0101,30111222,12500
Bruno Diaz,11-5555-0102,28999111,0
Carla Gomez,11-5555-0103,35444777,4300
Diego Paz,11-5555-0104,40222333,800
CSV
cat > proveedores.csv <<'CSV'
proveedor,cbu,contacto
Distribuidora Sur,0000003100012345678901,ventas@ejemplo-sur.test
Papelera Norte,0000003100098765432109,pedidos@ejemplo-norte.test
CSV
cat > precios.csv <<'CSV'
codigo,titulo,precio
L001,Rayuela,18500
L002,Ficciones,15200
L003,El Aleph,14900
L004,Sobre héroes y tumbas,21000
CSV
cat > empleados.csv <<'CSV'
nombre,cuil,sueldo
Rosa Medina,27-20111222-3,0
Julián Sosa,20-38111222-5,640000
CSV
cat > notas.txt <<'TXT'
Pedir más ejemplares de Ficciones.
Llamar a Papelera Norte por la factura de noviembre.
TXT

# Copias de seguridad buenas
for f in clientes precios proveedores; do tar -czf "copias/${f}-viernes.tar.gz" "${f}.csv"; done

# Huellas de la semana pasada (antes del incidente)
sha256sum clientes.csv proveedores.csv precios.csv empleados.csv notas.txt > SHA256SUMS

# Todos los archivos sensibles arrancan privados
chmod 600 clientes.csv proveedores.csv empleados.csv copias/*.tar.gz
chmod 644 precios.csv notas.txt

# --- El fin de semana ---
# Integridad: un archivo cambia después de tomar las huellas
I=$(azar proveedores.csv precios.csv clientes.csv)
case "$I" in
  proveedores.csv) sed -i.bak 's/0000003100012345678901/0000003100066666666666/' proveedores.csv ;;
  precios.csv) sed -i.bak 's/L004,Sobre héroes y tumbas,21000/L004,Sobre héroes y tumbas,2100/' precios.csv ;;
  clientes.csv) sed -i.bak 's/Bruno Diaz,11-5555-0102,28999111,0/Bruno Diaz,11-5555-0102,28999111,-90000/' clientes.csv ;;
esac
rm -f ./*.bak

# Confidencialidad: un archivo sensible queda legible para cualquier usuario
C=$(azar clientes.csv empleados.csv proveedores.csv)
chmod 644 "$C"

# Disponibilidad: una copia de seguridad queda rota
D=$(azar clientes-viernes.tar.gz precios-viernes.tar.gz proveedores-viernes.tar.gz)
head -c 40 "copias/$D" > "copias/$D.tmp" && mv "copias/$D.tmp" "copias/$D"
chmod 600 "copias/$D"

cd ..
h() { printf '%s' "$1" | sha256sum | cut -c1-16; }
{
  echo "integridad=$(h "$I")"
  echo "confidencialidad=$(h "$C")"
  echo "disponibilidad=$(h "$D")"
} > .esperado
[ -f respuestas.txt ] || printf 'integridad=\nconfidencialidad=\ndisponibilidad=\n' > respuestas.txt
echo "Listo. Entrá a $(pwd)/comercio e investigá. Tus respuestas van en $(pwd)/respuestas.txt"
