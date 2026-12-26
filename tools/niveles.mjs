// El nivel de una clase en tramo.json: «esencial» o «profundizar» (docs/formato.md). Sin nivel, la clase se ve siempre, como
// una esencial. Como quien estudia puede ocultar las de profundizar, una que se ve siempre no puede requerir una de esas.

/** Los valores de nivel, para el mensaje de uno que no vale. */
export const NIVELES = ["esencial", "profundizar"];

/**
 * Los errores de nivel. clases: id («contar/01») → { nivel, requiere, ruta, base }. base es el repo de una clase de un
 * tramo común, y falta en las del repo que se valida. Si toda la cadena de una clase común queda en su base, el error lo
 * da la validación de esa base; si sale de ella (al camino o a otra base), solo se ve desde el camino, y va acá.
 */
export function erroresDeNivel(clases) {
  const errores = [];
  for (const [id, clase] of clases) {
    if (clase.nivel === "profundizar") continue;
    const cadena = haciaProfundizar(clases, id);
    if (!cadena) continue;
    const ultima = cadena.at(-1);
    const directa = cadena.length === 2;
    const como = directa ? `requiere ${ultima}` : `requiere ${ultima} a través de otras (${cadena.join(" → ")})`;
    const es = clase.nivel ? "es esencial" : "no tiene nivel, así que se ve siempre,";
    const arreglo = directa ? `cambiá el nivel de una de las dos o sacá ese requisito de su clase.json` : `cambiá el nivel de ${ultima} o sacá uno de los requisitos de la cadena, en el clase.json de quien lo pide`;
    errores.push(`${clase.ruta}: ${id} ${es} y ${como}, que es para profundizar y se puede ocultar: ${arreglo}`);
  }
  return errores;
}

/**
 * La cadena de requisitos más corta desde una clase hasta una de profundizar, con las dos puntas, o null. Un ciclo no la
 * cuelga. Desde una clase común, la que queda entera en su base no cuenta, y se sigue buscando otra que salga.
 */
function haciaProfundizar(clases, desde) {
  const { base } = clases.get(desde);
  const vistas = new Set([desde]);
  const cola = [[desde]];
  for (const cadena of cola) {
    for (const id of clases.get(cadena.at(-1))?.requiere ?? []) {
      if (vistas.has(id)) continue;
      vistas.add(id);
      const hasta = [...cadena, id];
      if (clases.get(id)?.nivel !== "profundizar") cola.push(hasta);
      else if (!base || hasta.some((x) => clases.get(x).base !== base)) return hasta;
    }
  }
  return null;
}
