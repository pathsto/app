import { claveLocal } from "../lib/local";
import { tramoSuyo } from "../lib/clase-suya";
import { avanceDeCarrera, leerEstadoLocal, type MateriaDelPlan } from "../lib/avance";
import { estadoLocal, evaluacionesLocales } from "../lib/avance-cliente";
import { avisoCorto } from "../lib/programa-anterior";
import { combinadaLocal, enSuspenso, guardarCombinada } from "../lib/combinada";
import { guardarRecuperado, guardarTerminado, terminadoQueVale } from "../lib/terminado";
import { guardarRevertidas } from "../lib/evaluarte-cliente";
import { CAMBIO } from "../lib/niveles";
import { tPagina } from "../lib/textos";
const t = tPagina();
const caja = document.getElementById("seguir")!;

// «Terminado» y «Aprobado»: aprobado, con la misma cuenta que Mi avance (avance.ts). «Seguí por acá»: el primer tramo, en orden, sin
// aprobar y con alguna clase sin terminar que no sea para profundizar, se vean o no esas. El avance es el de este navegador.
// Los datos: datosJson, arriba.
const datos = JSON.parse(document.querySelector("[data-camino-datos]")!.textContent!);
const filas = [...document.querySelectorAll<HTMLElement>(".gufa-camino-tramo")];
const publicado = filas.map((f): MateriaDelPlan => {
  const id = f.dataset.tramo!;
  const { clases, ...m } = datos.tramos[id];
  return { ...m, id, titulo: "", paso: 0, requiere: [], href: "", clases: clases.map(([numero, pasos]: [number, number]) => ({ id: `${id}/${String(numero).padStart(2, "0")}`, numero, pasos })) };
});
// "<ámbito> <id de la clase>" → su nombre en el idioma de la página (solo las clases de esta carrera).
const publicadas: Record<string, string> = datos.clases;
const profundas = new Set<string>(JSON.parse(caja.dataset.profundas!));
const camino = document.querySelector<HTMLElement>(".gufa-tramos")!.dataset.camino!;
const plan = publicado.map((m) => tramoSuyo(m, camino));
const hechos = new Map<string, number>();
const fechas = new Map<string, string>();
for (const k of new Set([...Object.keys(publicadas), ...plan.flatMap((m) => m.clases.map((c) => `${m.ambito} ${c.id}`))])) {
  const [ambito, clase] = k.split(" ");
  try {
    const e = leerEstadoLocal(localStorage.getItem(claveLocal(ambito, clase, camino)));
    if (!e) continue;
    hechos.set(k, e.completos.length);
    fechas.set(k, Object.values(e.fechas).sort().at(-1) ?? "");
  } catch {
    // sin acceso al almacenamiento del navegador: queda el primero con clases
  }
}

const evaluaciones = evaluacionesLocales(plan.filter((m) => m.ambito && m.evaluacion).map((m) => ({ ambito: m.ambito!, materia: m.id, soloLeer: m.evaluacion })));

for (const m of plan) guardarTerminado(camino, m, (ambito, clase) => ({ pasos: hechos.get(`${ambito} ${clase}`) ?? 0, fecha: fechas.get(`${ambito} ${clase}`) }));
for (const m of plan) if (m.evaluacion) guardarCombinada(camino, m, (ambito, clase) => estadoLocal(ambito, clase, camino), evaluaciones.get(`${m.ambito} ${m.id}`));
const leerClase = (ambito: string, clase: string) => estadoLocal(ambito, clase, camino);
for (const m of plan) guardarRecuperado(camino, m, leerClase);
for (const m of plan) guardarRevertidas(camino, m, leerClase);
const terminados = new Map(plan.map((m) => [m.id, terminadoQueVale(camino, m, leerClase)]));
const combinadas = new Map(plan.map((m) => [m.id, combinadaLocal(camino, m.id)]));
// Falta saber la fecha del cambio de su evaluación, y no algo que tenga que hacer: Evaluarte y Mi avance lo explican.
const suspensos = new Set(plan.filter((m) => enSuspenso(m, combinadas.get(m.id)!, (ambito, clase) => estadoLocal(ambito, clase, camino), evaluaciones.get(`${m.ambito} ${m.id}`))).map((m) => m.id));

// Se vuelve a dibujar al mostrar u ocultar las clases para profundizar: no escribe nada de lo hecho.
function dibujar() {
  const sinProfundas = document.documentElement.dataset.profundizar === "no";
  // La clase con el paso completado más nuevo: para «Seguí donde quedaste». En el orden de publicadas, como el script en
  // línea de arriba, así con un empate eligen la misma.
  let ultima: { k: string; fecha: string; pasos: number } | null = null;
  for (const k of Object.keys(publicadas)) {
    const fecha = fechas.get(k);
    if (sinProfundas && profundas.has(k)) continue;
    if (fecha !== undefined && (!ultima || fecha > ultima.fecha)) ultima = { k, fecha, pasos: hechos.get(k)! };
  }
  const avance = avanceDeCarrera(plan, (ambito, clase) => hechos.get(`${ambito} ${clase}`) ?? 0, (ambito, materia) => evaluaciones.get(`${ambito} ${materia}`), sinProfundas, (id) => terminados.get(id) ?? [], (id) => combinadas.get(id) ?? []);
  const de = (f: HTMLElement) => avance.get(f.dataset.tramo!)!;
  // Aprobado: «Terminado» si hizo todas sus clases, «Aprobado» si le queda alguna, o qué se sumó desde que lo aprobó.
  for (const f of filas) {
    const { estado, todoHecho, programaAnterior } = de(f);
    const hecho = f.querySelector<HTMLElement>(".gufa-camino-tramo-hecho")!;
    hecho.textContent = avisoCorto(t, programaAnterior) ?? t(todoHecho ? "inicio.tramoHecho" : "inicio.tramoAprobado");
    hecho.hidden = estado !== "aprobada";
  }
  // Terminó las clases publicadas, pero todavía no está aprobado: qué falta.
  for (const f of filas) {
    const { alDia } = de(f);
    const senal = f.querySelector<HTMLElement>(".gufa-camino-tramo-al-dia")!;
    senal.textContent = !alDia ? "" : t(!alDia.evaluacion ? "inicio.tramoAlDia" : alDia.sinPublicar ? "inicio.tramoAlDiaEvaluacion" : alDia.quedanProfundizar ? "inicio.tramoEsencialesEvaluacion" : "inicio.tramoEvaluacion");
    senal.hidden = !alDia || suspensos.has(f.dataset.tramo!);
  }
  const siguiente = filas.find((f) => de(f).quedanClases);
  for (const f of filas) {
    f.classList.toggle("siguiente", f === siguiente);
    if (f === siguiente) f.setAttribute("aria-current", "step");
    else f.removeAttribute("aria-current");
  }
  // Sin avance no dice nada: el aviso para guardar aparece recién después del primer logro (AvisoGuardar.html).
  caja.replaceChildren();
  if (ultima) {
    const [antes, despues = ""] = t("inicio.seguiDonde", { n: ultima.pasos }).split('<a href="{href}">{clase}</a>');
    const enlace = document.createElement("a");
    const partes = `${datos.tramosEn}${ultima.k.split(" ")[1]}`.split("/").filter(Boolean);
    if (!partes.length || !partes.every((p) => /^[A-Za-z0-9_-]+$/.test(p))) return;
    const u = new URL("/", location.origin);
    u.pathname = "/" + partes.map(encodeURIComponent).join("/") + "/";
    if (u.origin === location.origin && u.pathname.startsWith("/") && !u.pathname.startsWith("//")) enlace.setAttribute("href", u.pathname);
    enlace.textContent = publicadas[ultima.k];
    caja.append(antes, enlace, despues);
  }
  caja.hidden = !ultima;
}
dibujar();
addEventListener(CAMBIO, dibujar);
