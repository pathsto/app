-- Límite de pedidos de link de entrada, por IP y por mail. La API corre en Cloudflare Workers, donde cada pedido puede
-- caer en una instancia distinta y no hay memoria compartida: el contador tiene que estar en la base.
--
-- Una fila por clave y ventana de tiempo (ventanas fijas de LOGIN_WINDOW_MINUTES). La clave es "ip:" o "mail:" seguido
-- del sha256 de la IP o del mail: no se guarda en claro ni la IP ni el mail de alguien que nunca entró. La API borra
-- de paso las ventanas viejas, así la tabla no crece aunque la llenen pedidos de muchas IPs.
--
-- Se puede correr de nuevo sin romper nada.

create table if not exists limites_login (
  clave    text not null,
  ventana  bigint not null,
  n        integer not null default 1,
  primary key (clave, ventana)
);
create index if not exists limites_login_ventana on limites_login (ventana);
