-- El avance cifrado de quien estudia («Llevar mi avance», docs/llevar-avance.md). El sitio no tiene cuentas: el avance vive
-- en el navegador, y quien quiere llevarlo a otro dispositivo sube una copia cifrada con una clave que el servidor nunca
-- ve (va después del # del link). Esta tabla guarda solo eso: el bulto cifrado y lo justo para cambiarlo o borrarlo.
--
-- id          lo calcula el navegador a partir de la clave (HKDF): no dice nada de quien estudia.
-- token_hash  sha256 del token de escritura, que también sale de la clave. Sin la clave no se lee, no se cambia ni se borra.
-- datos       el bulto cifrado (AES-GCM), tal como lo manda el navegador. Tope de tamaño en la API.
-- version     sube con cada cambio: dos dispositivos que escriben a la vez no se pisan (el segundo recibe 409 y vuelve a leer).
-- usado       último día en que se leyó o se escribió: lo que no se usa en DIAS_SIN_USO días vence y después se borra (api/src/app.ts).
--
-- Las fechas van como texto ISO 8601 en UTC con milisegundos («2026-12-18T10:00:00.000Z»), así se comparan como texto.
-- No hay IPs, nombres ni mails en ninguna parte.

create table bultos (
  id          text primary key,
  token_hash  text not null,
  datos       blob not null,
  version     integer not null default 1,
  creado      text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  actualizado text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  usado       text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create index bultos_usado on bultos (usado);
