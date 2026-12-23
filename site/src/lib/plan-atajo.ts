// Qué cuenta en un atajo con partes optativas o grupos de elección (docs/atajos.md): por dónde seguir, cuándo está
// terminado y cuánto lleva. Sin DOM ni red: lo usan el plan al armarse y el navegador, con lo leído.
import { porDondeSeguir, type Lugar } from "./lugar.ts";

/** Una parte del plan, en su orden. Sin optativa ni grupo, es obligatoria. */
export interface ParteDelPlan {
  /** <etapa>/<NN>, como en el avance. */
  id: string;
  minutos: number;
  optativa?: true;
  /** De las partes de un mismo grupo alcanza con completar una. */
  grupo?: string;
  /** Es parte del recorrido rápido. */
  rapida?: true;
  /** Los minutos de lo que necesita de una lección que el rápido saltea. */
  preparacion?: number;
}
/** Lo hecho en este navegador, por id de parte. */
export interface Hecho {
  leidas: ReadonlySet<string>;
  /** Con un paso completo o una respuesta guardada. Abrir una parte no la empieza. */
  empezadas: ReadonlySet<string>;
  /** Las que la persona dejó con «Volver al recorrido». */
  apartadas: ReadonlySet<string>;
}

interface PlanAtajo {
  etapas: { id: string; lecciones: { numero: number; minutos: number; optativa?: true; grupo_eleccion?: string; rapida?: true; preparacion?: { minutos: number } }[] }[];
}

export const partesDelPlan = (plan: PlanAtajo): ParteDelPlan[] =>
  plan.etapas.flatMap((e) =>
    e.lecciones.map((l) => ({
      id: `${e.id}/${String(l.numero).padStart(2, "0")}`,
      minutos: l.minutos,
      ...(l.optativa && { optativa: l.optativa }),
      ...(l.grupo_eleccion && { grupo: l.grupo_eleccion }),
      ...(l.rapida && { rapida: l.rapida }),
      ...(l.preparacion && { preparacion: l.preparacion.minutos }),
    })),
  );

/** El plan como cuenta en el recorrido rápido: con sus preparaciones, y todo lo que no es suyo, optativo. Los ids y el orden no cambian. */
export const enElRapido = <P extends ParteDelPlan>(partes: P[]): P[] =>
  partes.map((p) => (p.rapida ? { ...p, minutos: p.minutos + (p.preparacion ?? 0) } : { ...p, optativa: true, grupo: undefined }));

const obligatorias = (partes: ParteDelPlan[]) => partes.filter((p) => !p.optativa && !p.grupo);
/** Los grupos con sus partes, en el orden en que aparecen. */
const grupos = (partes: ParteDelPlan[]) => [...new Set(partes.flatMap((p) => p.grupo ?? []))].map((grupo) => partes.filter((p) => p.grupo === grupo));

/** Cuánto falta para terminar: cada obligatoria cuenta una, y cada grupo también, con cualquiera de sus partes. */
export function cuenta(partes: ParteDelPlan[], leidas: Hecho["leidas"]): { hechas: number; total: number } {
  const pasos = [...obligatorias(partes).map((p) => [p]), ...grupos(partes)];
  return { hechas: pasos.filter((opciones) => opciones.some((p) => leidas.has(p.id))).length, total: pasos.length };
}

/** Terminado: todas las obligatorias y al menos una parte de cada grupo. Las optativas no hacen falta. */
export function terminado(partes: ParteDelPlan[], leidas: Hecho["leidas"]): boolean {
  const { hechas, total } = cuenta(partes, leidas);
  return hechas === total;
}

/** A una parte, o a elegir entre las de un grupo. */
export type Paso =
  | {
      lugar: Lugar;
      /** Si la parte no es obligatoria, a dónde lleva «Volver al recorrido». */
      volver?: Paso;
      /** Si es de un grupo, las otras sin leer. */
      otras?: ParteDelPlan[];
    }
  | { elegir: ParteDelPlan[] };

/**
 * Por dónde seguir. Una optativa o una de un grupo, solo si es donde quedó, la empezó y no la apartó. Si no, las
 * obligatorias: donde quedó o la primera sin leer. Sin obligatorias pendientes, el primer grupo sin completar: la que ya
 * empezó (una apartada, solo si no hay otra) o, si no empezó ninguna, elegir. null si terminó.
 */
export function seguirEnElPlan(partes: ParteDelPlan[], { leidas, empezadas, apartadas }: Hecho, lugar: Lugar | null): Paso | null {
  const en = (p: ParteDelPlan): Paso => {
    const otras = partes.filter((x) => p.grupo && x.grupo === p.grupo && x.id !== p.id && !leidas.has(x.id));
    return { lugar: lugar?.id === p.id ? lugar : { id: p.id, seccion: "lectura" }, ...(otras.length && { otras }) };
  };
  const recorrido = (): Paso | null => {
    const sigue = porDondeSeguir(obligatorias(partes), (id) => leidas.has(id), lugar);
    if (sigue) return { lugar: sigue };
    const elegir = grupos(partes).find((opciones) => !opciones.some((p) => leidas.has(p.id)));
    if (!elegir) return null;
    const suyas = elegir.filter((p) => empezadas.has(p.id));
    const quedan = suyas.filter((p) => !apartadas.has(p.id));
    const empezada = quedan.find((p) => p.id === lugar?.id) ?? quedan[0] ?? suyas[0];
    // Con una sola, como en el recorrido rápido, no hay nada que elegir.
    return empezada ? en(empezada) : elegir.length === 1 ? en(elegir[0]) : { elegir };
  };
  const quedo = partes.find((p) => p.id === lugar?.id && (p.optativa || p.grupo) && empezadas.has(p.id) && !leidas.has(p.id) && !apartadas.has(p.id));
  const volver = recorrido();
  if (!quedo) return volver;
  const vuelveAlMismo = volver && "lugar" in volver && volver.lugar.id === quedo.id;
  return { ...en(quedo), ...(volver && !vuelveAlMismo && { volver }) };
}

/** Los minutos para terminar: las obligatorias y la más larga de cada grupo. No cambian con lo hecho. Las optativas, aparte. */
export function minutosDelPlan(partes: ParteDelPlan[]): { paraTerminar: number; optativas: number } {
  const sumar = (minutos: number[]) => minutos.reduce((n, m) => n + m, 0);
  return {
    paraTerminar: sumar([...obligatorias(partes).map((p) => p.minutos), ...grupos(partes).map((opciones) => Math.max(...opciones.map((p) => p.minutos)))]),
    optativas: sumar(partes.filter((p) => p.optativa).map((p) => p.minutos)),
  };
}

/** Las que cuentan en lo leído de una etapa: las obligatorias y lo que se haya leído. Lo que se salteó no se muestra como deuda. */
export const cuentanEnLaEtapa = (partes: ParteDelPlan[], leidas: Hecho["leidas"]) => partes.filter((p) => (!p.optativa && !p.grupo) || leidas.has(p.id));
