import { claveLocal } from "../lib/local";
import { tramoSuyo } from "../lib/clase-suya";
import { CAMBIO } from "../lib/niveles";
import { tPagina } from "../lib/textos";
const t = tPagina();

const raiz = document.querySelector<HTMLElement>(".gufa-correl")!;
const svg = raiz.querySelector<SVGSVGElement>(".gufa-grafo")!;
const flechas = [...svg.querySelectorAll<SVGPathElement>(".flecha, .junta")];
const nodos = [...svg.querySelectorAll<SVGAElement>(".nodo")];

// --- Resaltar al pasar o enfocar: lo que necesita (previa) y lo que habilita (siguiente). Lo que solo ayuda (sugerida) no se apaga.
function resaltar(id: string | null) {
  svg.classList.toggle("resaltando", id !== null);
  const previas = new Set<string>(), siguientes = new Set<string>(), sugeridas = new Set<string>();
  for (const f of flechas) {
    const { de, a } = f.dataset;
    const on = id !== null && (de === id || a === id);
    f.classList.toggle("on", on);
    if (f.classList.contains("flecha")) f.setAttribute("marker-end", on ? "url(#punta-on)" : "url(#punta)");
    if (!on) continue;
    if (f.classList.contains("junta")) siguientes.add(de === id ? a! : de!);
    else if (f.classList.contains("ayuda")) sugeridas.add(a === id ? de! : a!);
    else if (a === id) previas.add(de!);
    else siguientes.add(a!);
  }
  for (const n of nodos) {
    const nid = n.dataset.id!;
    n.classList.toggle("foco", nid === id);
    n.classList.toggle("previa", previas.has(nid));
    n.classList.toggle("siguiente", siguientes.has(nid));
    n.classList.toggle("sugerida", sugeridas.has(nid));
  }
}
for (const n of nodos) {
  n.addEventListener("mouseenter", () => resaltar(n.dataset.id!));
  n.addEventListener("focus", () => resaltar(n.dataset.id!));
}
svg.addEventListener("mouseleave", () => resaltar(svg.contains(document.activeElement) ? (document.activeElement as SVGAElement).dataset.id ?? null : null));
svg.addEventListener("focusout", (e) => {
  if (!svg.contains(e.relatedTarget as Node | null)) resaltar(null);
});

// --- Avance: el que quedó en este navegador.
// El ámbito de cada materia es la carrera o, si es común, su base: con ese id se guarda su avance.
type Avance = Record<string, { ambito: string; clasesEnPrograma: number; aLaVista?: number; clases: { id: string; pasos: number; profunda?: true }[] }>;
const avance: Avance = JSON.parse(raiz.querySelector("[data-correl-datos]")!.textContent!);

const enNavegador = (ambito: string, clase: string): number => {
  try {
    const e = JSON.parse(localStorage.getItem(claveLocal(ambito, clase, raiz.dataset.carrera)) ?? "{}");
    return Array.isArray(e.completos) ? e.completos.length : 0;
  } catch {
    return 0;
  }
};

const hechos = enNavegador;

addEventListener(CAMBIO, () => location.reload());
let conAvance = 0;
const sinProfundas = document.documentElement.dataset.profundizar === "no";
for (const [materia, publicado] of Object.entries(avance)) {
  const m = tramoSuyo(publicado, raiz.dataset.carrera);
  const { ambito } = m;
  const oculta = sinProfundas && m.aLaVista !== undefined;
  const clases = oculta ? m.clases.filter((c) => !c.profunda) : m.clases;
  // Terminada: las que cuentan para aprobar (avance.ts), se vean o no las de profundizar. Si son todas de esas, todas.
  const piden = m.aLaVista ? m.clases.filter((c) => !c.profunda) : m.clases;
  const lista = (c: { id: string; pasos: number }) => hechos(ambito, c.id) >= c.pasos;
  const hecha = piden.length > 0 && piden.every(lista) && piden.some((c) => c.pasos > 0);
  const total = clases.reduce((s, c) => s + c.pasos, 0);
  const listos = clases.reduce((s, c) => s + Math.min(hechos(ambito, c.id), c.pasos), 0);
  if (!hecha && (total === 0 || listos === 0)) continue;
  conAvance++;
  const terminadas = clases.filter(lista).length;
  const enPrograma = m.aLaVista || m.clasesEnPrograma;
  const corto = hecha ? t(piden.length === enPrograma ? "correl.terminada" : "correl.alDia") : t("correl.enCurso", { listos, total });
  const largo = hecha
    ? piden.length === enPrograma
      ? t(m.clases.every(lista) && m.clases.length === m.clasesEnPrograma ? "correl.terminasteTodas" : "profundizar.terminaste")
      : t("correl.terminastePublicadas", { n: piden.length, total: enPrograma })
    : t("correl.enCursoLargo", { listos, total, terminadas, n: clases.length });

  const nodo = svg.querySelector<SVGAElement>(`.nodo[data-id="${materia}"]`);
  if (nodo) {
    nodo.classList.toggle("hecha", hecha);
    nodo.querySelector(".estado")!.textContent = corto;
    nodo.setAttribute("aria-label", `${nodo.dataset.etiqueta} ${largo}`);
  }
  const item = raiz.querySelector<HTMLElement>(`#materia-${materia}`);
  if (item) {
    item.classList.toggle("hecha", hecha);
    const etiqueta = item.querySelector<HTMLElement>(".estado-avance")!;
    etiqueta.textContent = corto;
    etiqueta.title = largo;
    etiqueta.hidden = false;
  }
}

if (conAvance > 0) {
  const aviso = raiz.querySelector<HTMLElement>("#correl-avance")!;
  aviso.textContent = t("correl.avanceNavegador");
  aviso.hidden = false;
}
