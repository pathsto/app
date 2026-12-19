-- El foro por tramo (docs/foro.md): una conversación por tramo y, si se abre desde una clase, otra por clase, en cada idioma.
-- Leer no pide nada. Escribir y reportar piden la llave de «Llevar mi avance»: la API comprueba que el bulto exista y que
-- el token sea el suyo, y de ahí saca el autor. No hay cuentas, mails, IPs ni cookies.
--
-- hilo      «<idioma>/<ámbito>/<tramo>» o «<idioma>/<ámbito>/<tramo>/<clase>» (es/base/logica/01). El ámbito es el de la
--           carrera o, en un tramo común, el de su base, como en el avance: la conversación es la misma en todos los caminos.
-- autor     sha256 de «foro:<id del bulto>». No se muestra nunca: sirve para el límite por día, para no repetir el mismo
--           texto, para que un reporte cuente una vez y para que quien escribió pueda borrar lo suyo.
-- nombre    lo que se muestra: el alias que mandó el navegador al escribir o, sin alias, un nombre generado del autor
--           (dos palabras y un número). Queda como estaba al escribir.
-- estado    visible, oculto (llegó a FORO_REPORTES reportes; lo vuelve a mostrar el dueño) o borrado (por quien lo escribió
--           o por el dueño: el texto y el nombre se vacían y queda el lugar, así la conversación se sigue entendiendo).
--
-- Fechas como texto ISO 8601 en UTC con milisegundos, como en bultos.

create table foro_mensajes (
  id        integer primary key autoincrement,
  hilo      text not null,
  autor     text not null,
  nombre    text not null,
  texto     text not null,
  estado    text not null default 'visible' check (estado in ('visible', 'oculto', 'borrado')),
  reportes  integer not null default 0,
  creado    text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create index foro_mensajes_hilo on foro_mensajes (hilo, id);
create index foro_mensajes_autor on foro_mensajes (autor, creado);
create index foro_mensajes_reportados on foro_mensajes (reportes) where reportes > 0;

-- Un reporte por autor y por mensaje. Se borran con el mensaje y cuando el dueño lo vuelve a mostrar.
create table foro_reportes (
  mensaje_id integer not null references foro_mensajes (id) on delete cascade,
  autor      text not null,
  motivo     text not null check (motivo in ('spam', 'agresion', 'datos', 'otro')),
  creado     text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  primary key (mensaje_id, autor)
);
