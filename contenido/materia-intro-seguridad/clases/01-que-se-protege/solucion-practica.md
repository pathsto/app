# Resolución de referencia

## Tu inventario (puntos 1 a 4)

No hay una única respuesta. Una buena tabla tiene estas señales:

- Separa C, I y A en vez de poner "alto" en todo. Si todo es alto, no hay prioridades.
- Cada nivel tiene una razón concreta: a quién afecta y si tiene arreglo.
- La columna "Se recupera con…" muestra tus llaves maestras: el mail y el número de teléfono suelen aparecer más que el resto.
- Si hay un ciclo, por ejemplo mail y teléfono que se recuperan entre sí, hay una salida que no depende de ninguno de los dos, como los códigos de recuperación impresos.
- La disponibilidad de las fotos o los documentos se piensa junto con las copias: si hay copia, el impacto baja.

## El comercio de Rosa (punto 5)

Los archivos cambian en cada laboratorio, porque `preparar.sh` elige al azar. El método es siempre el mismo:

- **Integridad:** `sha256sum -c SHA256SUMS` compara cada archivo con la huella que se guardó la semana pasada. El que da `FAILED` cambió. Abrilo con `cat` y mirá qué cambió: casi siempre es un dato que le conviene a alguien.
- **Confidencialidad:** `ls -l` muestra los permisos. Entre los archivos con datos sensibles (clientes, proveedores, empleados y las copias), el que tiene permiso de lectura para cualquiera (`-rw-r--r--`) está expuesto a todo usuario de la máquina; los demás tienen `-rw-------`. Los precios y las notas también los puede leer cualquiera, pero no son confidenciales.
- **Disponibilidad:** `tar -tzf` sobre cada copia de seguridad. La que da error está rota: existe, pero no sirve el día que la necesitás. Una copia que nunca se probó no es una copia.

Fijate que ninguna de las tres se nota a simple vista. Por eso la práctica pide el comando y su salida.
