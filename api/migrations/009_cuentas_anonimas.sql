-- Cuentas sin mail en claro (1 de 2). Desde acá la base no guarda el mail de nadie: guarda su huella (HMAC-SHA256 del
-- mail normalizado con EMAIL_HASH_SECRET, una clave que no está en la base) y un nombre de usuario que pone el sistema.
--
-- 1. alumnos suma huella y nombre, los dos únicos. Quedan vacíos acá: el SQL no conoce la clave. Apenas corre este
--    archivo, y dentro de la misma transacción, api/src/migrar.ts calcula la huella de cada mail guardado y le da a cada
--    cuenta un nombre al azar (api/src/nombres.ts). Si hay cuentas y falta EMAIL_HASH_SECRET, la migración falla y la
--    base queda como estaba. No toca ni una fila de progreso: las cuentas conservan su id.
-- 2. tokens_login (links de entrada) cambia el mail por la huella. Los links pendientes se borran: viven 15 minutos y
--    quien estaba por entrar pide otro.
-- 3. limites_login (contadores del formulario de entrada) se vacía: sus claves eran el sha256 del mail y de la IP, que
--    sin clave se pueden adivinar probando mails conocidos. Ahora son HMAC con la misma clave. Las ventanas duran una
--    hora: vaciarla solo reinicia los contadores.
--
-- 010_sin_mail.sql borra la columna del mail.

alter table alumnos add column if not exists huella text unique;
alter table alumnos add column if not exists nombre text unique;

delete from tokens_login;
drop index if exists tokens_login_email_creado;
alter table tokens_login drop column if exists email;
alter table tokens_login add column if not exists huella text not null;
create index if not exists tokens_login_huella on tokens_login (huella, creado);

delete from limites_login;
