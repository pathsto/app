# Laboratorio 01: el comercio de Rosa

Corre en tu computadora, sin red y sin nada vulnerable expuesto. Genera una carpeta con los archivos de una librería después de un fin de semana con problemas. Cada vez que lo preparás, los archivos afectados cambian.

## Con Docker (recomendado)

```sh
# desde la carpeta de la materia
cd labs/01-que-se-protege
docker build -t gufa-lab-01 .
docker run --rm -it --network none -v "$PWD/trabajo:/lab/trabajo" gufa-lab-01
```

Adentro del contenedor:

```sh
./preparar.sh          # arma la carpeta comercio/ dentro de trabajo/
cd trabajo/comercio
# investigá con ls -l, sha256sum, tar, cat
# completá ../respuestas.txt
cd .. && ../check.sh   # te dice si acertaste
```

Tus respuestas quedan en la carpeta `trabajo/` de tu máquina, así podés copiarlas a la entrega.

## Sin Docker

Necesitás un shell de Linux o macOS con `bash`, `sha256sum` (en macOS: `shasum -a 256`), `tar` y `gzip`. Corré `./preparar.sh` y seguí los mismos pasos desde la carpeta del laboratorio.

## Qué entregar

En `trabajo/respuestas.txt`, tres líneas:

```
integridad=NOMBRE_DEL_ARCHIVO
confidencialidad=NOMBRE_DEL_ARCHIVO
disponibilidad=NOMBRE_DEL_ARCHIVO
```

Y en la práctica de la clase, en el sitio, el comando y la salida que prueban cada respuesta.

## Para quien arma clases

`preparar.sh` elige los archivos al azar y guarda las respuestas esperadas como huellas en `trabajo/.esperado`, para que no se lean a simple vista. `check.sh` compara. Para probar el laboratorio de punta a punta sin mirar: `./probar.sh` (rehace `trabajo/` y borra `respuestas.txt`, así que no lo corras sobre un laboratorio a medio resolver).
