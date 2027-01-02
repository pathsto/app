import { clase, recursos, unidades, type Materia, type Recurso } from "./contenido.ts";

interface Fuente {
  recurso: Recurso;
  creditos: Set<string>;
  motivos: Set<string>;
  clases: Set<number>;
  base: boolean;
  citada: boolean;
}

// Una obra puede tener varias referencias. Conservamos la URL completa (incluidos los
// fragmentos) y una sola ficha, aunque sea base en una clase y ampliación en otra.
export function fuentesDeTramo(materia: Materia, idioma: string) {
  const porUrl = new Map<string, Fuente>();
  const porRef = new Map<string, Fuente>();
  for (const r of recursos(materia, idioma).values()) {
    const fuente = porUrl.get(r.url) ?? { recurso: r, creditos: new Set<string>(), motivos: new Set<string>(), clases: new Set<number>(), base: false, citada: false };
    fuente.creditos.add(`${r.autor} · ${r.licencia}`);
    fuente.motivos.add(r.por_que);
    porUrl.set(r.url, fuente);
    porRef.set(r.id, fuente);
  }
  const porClase = new Map<number, number>();
  for (const u of unidades(materia.clases, materia.desafios)) {
    if (u.tipo === "unidad") for (const c of u.clases) porClase.set(c.numero, u.desafio.numero);
  }
  for (const c of materia.clases) {
    if (!c.carpeta) continue;
    const datos = clase(materia, c, idioma);
    const asociar = (ref: string, base?: boolean) => {
      const fuente = porRef.get(ref);
      if (!fuente) return;
      fuente.clases.add(c.numero);
      // Si hay una clasificación editorial, prevalece sobre la aparición en un paso.
      if (base !== undefined) {
        fuente.base = base || (fuente.citada && fuente.base);
        fuente.citada = true;
      } else if (!fuente.citada) fuente.base = true;
    };
    for (const obra of datos.bibliografia ?? []) asociar(obra.ref, obra.grupo === "base");
    // Los videos y otros recursos de los pasos no siempre figuran en la bibliografía.
    for (const paso of datos.pasos) {
      if (paso.tipo === "recurso" && typeof paso.ref === "string") asociar(paso.ref);
    }
  }
  return Array.from(porUrl.values(), (f) => {
    const clases = [...f.clases];
    const grupos = new Set(clases.map((n) => porClase.get(n)));
    return { ...f, clases, unidad: grupos.size === 1 ? porClase.get(clases[0]) : undefined };
  });
}
