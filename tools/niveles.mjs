// El nivel de una clase en tramo.json: «esencial» o «profundizar» (docs/formato.md). Sin nivel, la clase se ve siempre, como
// una esencial. Como quien estudia puede ocultar las de profundizar, una que se ve siempre no puede requerir una de esas.

/**
 * Los errores de nivel. clases: id («contar/01») → { nivel, requiere, ruta }. Sin ruta, es de otro repo (un tramo común de
 * una base): la cadena pasa por ella, y sus errores los da la validación de su repo.
 */
export function erroresDeNivel(clases) {
  const errores = [];
  for (const [id, clase] of clases) {
    if (!clase.ruta || clase.nivel === "profundizar") continue;
    const cadena = haciaProfundizar(clases, id);
    if (!cadena) continue;
    const ultima = cadena.at(-1);
    const como = cadena.length === 2 ? `requiere ${ultima}` : `requiere ${ultima} a través de otras (${cadena.join(" → ")})`;
    const es = clase.nivel ? "es esencial" : "no tiene nivel, así que se ve siempre,";
    errores.push(`${clase.ruta}: ${id} ${es} y ${como}, que es para profundizar y se puede ocultar: cambiá el nivel de una de las dos o sacá el requisito`);
  }
  return errores;
}

/** La cadena de requisitos más corta desde una clase hasta una de profundizar, con las dos puntas, o null. Un ciclo no la cuelga. */
function haciaProfundizar(clases, desde) {
  const vistas = new Set([desde]);
  const cola = [[desde]];
  for (const cadena of cola) {
    for (const id of clases.get(cadena.at(-1))?.requiere ?? []) {
      if (vistas.has(id)) continue;
      vistas.add(id);
      if (clases.get(id)?.nivel === "profundizar") return [...cadena, id];
      cola.push([...cadena, id]);
    }
  }
  return null;
}
