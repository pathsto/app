-- La fecha de un paso (pasos.completado) pasa a poder faltar. Mi avance muestra los pasos de cada día del último año, y
-- un paso que se completó sin cuenta, en un navegador que todavía no guardaba la fecha, llega a la cuenta sin fecha
-- conocida: se guarda con completado null en vez de inventarle una (la del día en que se sumó a la cuenta). Cuenta igual
-- para el avance de la materia; solo no aparece en la tira de días.
--
-- Lo que ya estaba guardado no cambia: los pasos completados con cuenta tienen la fecha en que se completaron. Los que se
-- sumaron con /api/progreso/fusionar antes de esta migración tienen la fecha en que se sumaron (no hay forma de saber la
-- verdadera).
--
-- Corre dentro de una transacción (api/src/migrar.ts) y una sola vez (tabla migraciones). Se puede correr de nuevo.

alter table pasos alter column completado drop not null;
