// Verticales: el área a la que pertenece cada carrera (tecnología, salud, artes…). La declara cada carrera en su
// carrera.json, en "vertical": { "id": "tecnologia", "nombre": "Tecnología" }. El id agrupa: dos carreras con el mismo id
// van juntas aunque escriban el nombre distinto. El nombre se traduce como cualquier texto de carrera.json
// (carrera.en.json → vertical.nombre). La app no tiene ninguna vertical escrita: salen todas de las carreras.
// Lo usan la portada del sitio y el validador. Sin dependencias.

/**
 * Las carreras agrupadas por vertical, en el orden en que aparece cada vertical en la lista (el de carreras.json).
 * Las carreras sin vertical van a un último grupo con id null y nombre null: la portada le pone su propio nombre.
 * El nombre de cada vertical es el de la primera carrera que la declara.
 * @template {{ vertical?: { id: string, nombre: string } }} C
 * @param {C[]} carreras
 * @returns {{ id: string | null, nombre: string | null, carreras: C[] }[]}
 */
export function agruparPorVertical(carreras) {
  /** @type {Map<string, { id: string, nombre: string, carreras: C[] }>} */
  const grupos = new Map();
  /** @type {C[]} */
  const sinVertical = [];
  for (const c of carreras) {
    const v = c.vertical;
    if (!v?.id) {
      sinVertical.push(c);
      continue;
    }
    if (!grupos.has(v.id)) grupos.set(v.id, { id: v.id, nombre: v.nombre || v.id, carreras: [] });
    grupos.get(v.id).carreras.push(c);
  }
  const lista = [...grupos.values()];
  return sinVertical.length ? [...lista, { id: null, nombre: null, carreras: sinVertical }] : lista;
}

/**
 * Avisos de verticales entre carreras: el mismo id con nombres distintos. No es un error (manda el de la primera),
 * pero seguramente es un descuido.
 * @param {{ dir: string, vertical?: { id: string, nombre: string } }[]} carreras
 * @returns {string[]}
 */
export function avisosDeVerticales(carreras) {
  /** @type {Map<string, { nombre: string, dir: string }>} */
  const vistas = new Map();
  const avisos = [];
  for (const { dir, vertical } of carreras) {
    if (!vertical?.id) continue;
    const antes = vistas.get(vertical.id);
    if (!antes) vistas.set(vertical.id, { nombre: vertical.nombre, dir });
    else if (antes.nombre !== vertical.nombre) {
      avisos.push(`${dir}: la vertical ${vertical.id} se llama "${vertical.nombre}", y en ${antes.dir} "${antes.nombre}"; el sitio usa "${antes.nombre}"`);
    }
  }
  return avisos;
}
