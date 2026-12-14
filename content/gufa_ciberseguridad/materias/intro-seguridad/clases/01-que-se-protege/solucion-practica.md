# Resolución de referencia

## Parte A

No hay una única respuesta. Una buena tabla tiene estas señales:

- Separa C, I y D en vez de poner "alto" en todo. Si todo es alto, no hay prioridades.
- Cada nivel tiene una razón concreta: a quién afecta y si tiene arreglo.
- Aparece al menos una dependencia: el mail y el número de celular suelen ser la llave de todo lo demás.
- La disponibilidad de las fotos o los documentos se piensa junto con las copias: si hay copia, el impacto baja.

## Parte B

Los archivos cambian en cada laboratorio, porque `preparar.sh` elige al azar. El método es siempre el mismo:

- **Integridad:** `sha256sum -c SHA256SUMS` compara cada archivo con la huella que se guardó la semana pasada. El que da `FAILED` cambió. Abrilo con `cat` y mirá qué cambió: casi siempre es un dato que le conviene a alguien.
- **Confidencialidad:** `ls -l` muestra los permisos. El archivo con datos de clientes que tiene permiso de lectura para cualquiera (`-rw-r--r--`) está expuesto a todo usuario de la máquina. Los demás archivos sensibles tienen `-rw-------`.
- **Disponibilidad:** `tar -tzf` sobre cada copia de seguridad. La que da error está rota: existe, pero no sirve el día que la necesitás. Una copia que nunca se probó no es una copia.

Fijate que ninguna de las tres se nota a simple vista. Por eso el informe pide el comando y su salida.
