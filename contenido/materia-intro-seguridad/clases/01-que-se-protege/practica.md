# Práctica: tu vida digital y el comercio de Rosa

Tiene dos partes: el inventario de tu propia vida digital (puntos 1 a 4) y un laboratorio chico que corre en tu computadora (punto 5).

**Tiempo estimado:** 2 horas y 40 minutos. **Sin IA:** hacela a mano. Si después querés comparar con lo que propone un asistente, anotalo en el informe de verificación de la entrega.

> **Cuidado con lo que escribís.** Lo que pongas en el sitio queda guardado en tu progreso. Describí los activos de forma general ("mail personal", "home banking de mi banco principal"). Nunca escribas contraseñas, números de cuenta, códigos ni datos de otras personas.

## 1. Listá tus activos (40 minutos)

Anotá **al menos 12 activos** de tu vida digital. Usá las cinco familias de la lectura para no olvidarte de ninguna: información, cuentas, dispositivos, servicios, y personas y reputación. Si usás algún asistente de IA con acceso a tus cosas, va en la lista.

## 2. Clasificá cada uno (40 minutos)

Para cada activo completá una fila de esta tabla. El impacto es **bajo**, **medio** o **alto**, como en FIPS 199: bajo es una molestia, medio es un daño serio que se arregla, alto es un daño grave o difícil de revertir.

| Activo | Familia | Dónde vive | C | I | A | Qué pasa si se pierde | Se recupera con… |
|---|---|---|---|---|---|---|---|
| Mail personal | Cuenta | Gmail | alto | alto | alto | Pierdo acceso a casi todo lo demás | Teléfono (SMS) |
| … | | | | | | | |

La columna **"Se recupera con…"** es la importante: anotá qué otro activo te permite recuperar este si lo perdés (otra cuenta, el teléfono, un papel guardado, nada).

## 3. Encontrá tus llaves maestras (20 minutos)

Mirá la última columna y contá cuántas veces aparece cada activo. Los que aparecen más son tus llaves maestras. Dibujá en un papel un diagrama con flechas: de cada activo, una flecha hacia el que lo recupera.

Respondé:

1. ¿Cuáles son tus tres llaves maestras?
2. ¿Hay algún activo que **no se recupera con nada**? ¿Qué harías si lo perdés mañana?
3. ¿Hay un ciclo, por ejemplo el mail se recupera con el teléfono y el teléfono se restaura con el mail? ¿Qué pasa si perdés los dos a la vez, como en un robo?

## 4. Elegí una acción (20 minutos)

Elegí **una sola** acción concreta que puedas hacer esta semana para proteger tu llave maestra más débil. Ejemplos: activar un segundo factor con app, imprimir los códigos de recuperación y guardarlos en un lugar físico, sacar una cuenta vieja de la lista de recuperación. Anotá qué propiedad de la tríada mejora y si empeora alguna otra.

## 5. El comercio de Rosa (40 minutos)

Rosa tiene una librería y guarda todo en una carpeta. Algo pasó durante el fin de semana. Encontrá **qué archivo perdió cada propiedad**: uno perdió integridad, otro quedó expuesto (confidencialidad) y otro ya no sirve cuando se lo necesita (disponibilidad).

El laboratorio está en la carpeta de la materia, en `labs/01-que-se-protege` (la ruta completa figura al final de esta consigna). Su `README.md` explica cómo levantarlo. Corre en tu computadora, sin red. Vas a usar solo comandos básicos: `ls -l`, `sha256sum`, `tar` y `cat`. Si no los conocés, buscá qué hace cada uno en su documentación; no le pidas la respuesta a una IA.

Completá `respuestas.txt`, corré `check.sh` y anotá:

- qué archivo encontraste para cada propiedad;
- **cómo lo comprobaste**: el comando y la parte de la salida que lo demuestra. Esa es tu evidencia, y es lo que cuenta.

## Qué entregar

En el sitio, pegá la tabla (o un resumen si es muy larga, sin datos sensibles), las respuestas del punto 3, la acción del punto 4 y los tres archivos del punto 5 con su evidencia. Cuando lo guardes vas a ver una resolución de referencia para comparar. No hace falta que esté prolijo: hace falta que esté pensado.
