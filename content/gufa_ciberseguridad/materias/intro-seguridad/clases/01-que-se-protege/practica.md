# Práctica: tus activos y un comercio en problemas

Tiene dos partes. La primera es a mano y sobre tu propia vida digital. La segunda es un laboratorio chico que corre en tu computadora.

## Parte A: inventario de tu vida digital (a mano, sin IA)

No anotes contraseñas, números de cuenta ni datos de otras personas. Alcanza con el tipo de activo, por ejemplo "mail personal" o "fotos de la familia en la nube".

1. Listá **al menos ocho activos** tuyos: información, equipos, servicios y cuentas.
2. Para cada uno, poné el impacto **bajo, moderado o alto** en confidencialidad, integridad y disponibilidad. Usá una tabla como esta:

   | Activo | C | I | D | Por qué el más alto |
   |---|---|---|---|---|
   | Mail personal | alto | moderado | alto | Con él se recuperan casi todas mis otras cuentas |

3. Marcá los **tres activos que más te dolería perder** y, para cada uno, escribí qué pasaría si mañana se pierde la propiedad que marcaste más alta.
4. Buscá **una dependencia escondida**: un activo que parece menor pero del que dependen otros (por ejemplo, el número de celular que recibe los códigos de verificación).

## Parte B: laboratorio "el comercio de Rosa"

Rosa tiene una librería y guarda todo en una carpeta. Algo pasó durante el fin de semana. Tu trabajo es encontrar **qué archivo perdió cada propiedad**: uno perdió integridad, otro está expuesto (confidencialidad) y otro ya no sirve cuando se lo necesita (disponibilidad).

Levantá el laboratorio siguiendo el `README.md` de `labs/01-que-se-protege`. Adentro vas a usar solo comandos básicos: `ls -l`, `sha256sum`, `tar` y `cat`. Si no los conocés, buscá qué hace cada uno con `man` o en la documentación; no le pidas la respuesta a una IA.

Cuando termines, completá `respuestas.txt` y corré `./check.sh`. Anotá acá:

- Qué archivo encontraste para cada propiedad.
- **Cómo lo comprobaste**: el comando y la parte de la salida que lo demuestra. Esto es tu evidencia, y es lo que cuenta.
