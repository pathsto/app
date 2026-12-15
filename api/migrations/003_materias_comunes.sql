-- Cuatro materias de ciberseguridad pasan a ser comunes: viven en el repo de materias comunes (msenatori/gufa_base,
-- id "base" en su base.json) y cualquier carrera puede usarlas. El avance en una materia común se guarda con el id de
-- la base y no con el de la carrera, así cuenta en todas las carreras que la usan (el sitio manda "carrera": "base").
-- Lo que se guardó antes de esta migración en esas materias quedó en ciberseguridad, la única carrera que las usaba:
-- se pasa a base. Las demás materias de ciberseguridad no cambian.
--
-- Corre dentro de una transacción (api/src/migrar.ts) y una sola vez (tabla migraciones). Igual está escrita para poder
-- correrla de nuevo sin romper nada ni perder filas: solo cambia la carrera, y si en base ya está el mismo paso o la
-- misma pregunta, deja esa fila como estaba y no toca la de ciberseguridad (sigue en la base de datos y en /exportar).

update pasos p set carrera = 'base'
where p.carrera = 'ciberseguridad'
  and split_part(p.clase, '/', 1) in ('pensamiento-critico', 'logica', 'escritura', 'programacion')
  and not exists (
    select 1 from pasos b where b.alumno_id = p.alumno_id and b.carrera = 'base' and b.clase = p.clase and b.paso = p.paso
  );

update autoevaluaciones a set carrera = 'base'
where a.carrera = 'ciberseguridad'
  and split_part(a.clase, '/', 1) in ('pensamiento-critico', 'logica', 'escritura', 'programacion')
  and not exists (
    select 1 from autoevaluaciones b where b.alumno_id = a.alumno_id and b.carrera = 'base' and b.clase = a.clase and b.pregunta = a.pregunta
  );

-- Las entregas guardan cada versión y no tienen clave por paso: pasan todas.
update entregas set carrera = 'base'
where carrera = 'ciberseguridad'
  and split_part(clase, '/', 1) in ('pensamiento-critico', 'logica', 'escritura', 'programacion');
