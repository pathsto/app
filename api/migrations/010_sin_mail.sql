-- Cuentas sin mail en claro (2 de 2). Después de 009_cuentas_anonimas.sql, cada cuenta tiene huella y nombre: se borra
-- la columna del mail y las dos pasan a ser obligatorias. Si alguna cuenta quedó sin huella o sin nombre, falla antes
-- de borrar nada y la base queda como estaba (corre dentro de una transacción, api/src/migrar.ts).

do $$
begin
  if exists (select 1 from alumnos where huella is null or nombre is null) then
    raise exception 'hay cuentas sin huella o sin nombre: 009_cuentas_anonimas.sql no las completó';
  end if;
end $$;

alter table alumnos alter column huella set not null;
alter table alumnos alter column nombre set not null;
alter table alumnos drop column if exists email;
