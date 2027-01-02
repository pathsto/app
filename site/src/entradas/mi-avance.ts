import { llaveGuardada } from "../lib/sesion-cliente";
import { iniciarLlevar } from "../lib/llevar-pagina";
import { actividad, avanceDeCarrera, contar, soloProfundizar, textoDisponible, type MateriaDelPlan, type AvanceMateria, type DiaActividad } from "../lib/avance";
import { avisoCorto, avisoLargo, sinAviso } from "../lib/programa-anterior";
import { avisoDeHoy, consignaIncierta, intentosDeHoy } from "../lib/versiones";
import { combinadaLocal, enSuspenso, guardarCombinada, textoCombinada } from "../lib/combinada";
import { guardarRecuperado, guardarTerminado, terminadoQueVale } from "../lib/terminado";
import { estadoLocal, evaluacionesLocales, fechasLocales, pasosLocales, traerDatos } from "../lib/avance-cliente";
import { bienDespues, comparar, decisionesTomadas, ultimaClase, NO_SE, type Respuestas } from "../lib/decisiones";
import { textoTramo } from "../lib/aprobacion";
import { textoEstadoTramo } from "../lib/estado-tramo";
import { ocultas } from "../lib/niveles";
import { claseSuya, pasosNuevos } from "../lib/clase-suya";
import { tPagina } from "../lib/textos";
import { enLista } from "../lib/traductor";
import type { MateriaParaRepaso } from "../lib/contenido";
import { colaDeRepaso, dia, evidenciaCasos, evidenciaVf, proponer, repartir, resultadosCasos, resultadosVf, type Repaso, type RespuestasVf } from "../lib/repaso";
import { respuestasVfLocales } from "../lib/repaso-cliente";
import { guardarRevertidas, intentosListaLocales } from "../lib/evaluarte-cliente";

const t = tPagina();
const raiz = document.querySelector<HTMLElement>(".gufa-avance")!;
const $ = (id: string) => document.getElementById(id)!;
// Si el último toque fue con el dedo: el primer toque en un cuadrado muestra su detalle en vez de seguir el enlace.
let conDedo = false;
addEventListener("pointerdown", (e) => (conDedo = e.pointerType === "touch"), { capture: true });

const svg = (d: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const TILDE = svg('<path d="M5 12.5l4.5 4.5L19 7.5" stroke-width="3"/>');

// Dónde está: con llave, su nombre; sin llave, un enlace a guardarlo (abajo, en esta página). Al cambiar la llave
// (crearla, salir, borrar), se pone al día.
const donde = () => {
  const llave = llaveGuardada();
  if (llave && !llave.sinCopia) $("avance-donde").textContent = t("avance.dondeLlave", { nombre: llave.nombre });
  else $("avance-donde").innerHTML = t("avance.dondeNavegador");
};
donde();
addEventListener("gufa:llave", donde);
// Si la llave trae avance de otro dispositivo con la página abierta, se vuelve a dibujar todo. Lo que se hace abajo
// (recuperar, subir un archivo, salir) recarga solo al terminar, con su mensaje (lib/llevar-pagina.ts).
addEventListener("gufa:avance", () => {
  if (!("ocupado" in raiz.dataset)) location.reload();
});
// Guardar, llevar y recuperar no necesitan los datos: andan aunque no lleguen. Para ir a una tarjeta (#guardar) se espera
// a que lo de arriba esté dibujado.
let dibujada = () => {};
iniciarLlevar(raiz, new Promise<void>((ok) => (dibujada = ok)));

// --- El catálogo, que está en archivos aparte. Mientras no llegue entero no se dibuja nada: con una parte, lo que falta
// se vería como sin empezar. No se escribe nada en lo guardado.
const { trozos } = JSON.parse(raiz.querySelector("[data-avance-datos]")!.textContent!) as { trozos: string[] };
const datos = await datosOReintento();
const { catalogo, evaluaciones: catalogoEv, clases: clasesPublicadas, repasos: materiasRepaso } = datos;

/** Trae los datos; si no se puede, lo dice y espera a «Probar de nuevo» o a que vuelva la señal. */
async function datosOReintento() {
  const aviso = raiz.querySelector<HTMLElement>("[data-sin-datos]")!;
  const esperas = [...raiz.querySelectorAll<HTMLElement>("[data-decisiones-estado], [data-repaso-estado], [data-total], [data-demostrado] > p, .gufa-avance-lista [data-estado]")];
  const buscando = esperas.map((x) => x.textContent);
  // Arriba, si hay clases empezadas, el script en línea ya sacó «Todavía no completaste ningún paso» (data-empezar).
  const arriba = $("avance-seguir-texto");
  const empezar = arriba.dataset.empezar;
  const decirArriba = (texto: string) => {
    if (empezar !== undefined) arriba.firstElementChild!.textContent = texto;
  };
  for (let intento = 0; ; intento++) {
    // Al reintentar, sin la caché: un 404 de un despliegue a medias podría haber quedado guardado.
    const llegaron = await traerDatos(trozos, intento ? "reload" : "default");
    if (llegaron && llegaron !== "viejos") {
      // Si el foco estaba en el botón, que no se pierda al sacarlo.
      const conFoco = aviso.contains(document.activeElement);
      aviso.replaceChildren();
      if (empezar !== undefined) {
        delete arriba.dataset.empezar;
        arriba.textContent = empezar;
      }
      document.getElementById("avance-seguir")?.style.removeProperty("visibility");
      if (conFoco) {
        const titulo = raiz.querySelector<HTMLElement>("#titulo-repaso")!;
        titulo.tabIndex = -1;
        titulo.focus();
      }
      return llegaron;
    }
    // La página es de antes de un despliegue y sus archivos ya no están: hace falta la nueva. Solo después de un reintento,
    // así no queda recargándose sola.
    if (llegaron === "viejos" && intento) {
      location.reload();
      await new Promise(() => {});
    }
    dibujada();
    for (const x of esperas) x.textContent = aviso.dataset.corto!;
    decirArriba(aviso.dataset.arriba!);
    const caja = document.createElement("div");
    caja.className = "gufa-aviso";
    caja.setAttribute("role", "alert");
    const texto = document.createElement("p");
    texto.textContent = aviso.dataset.texto!;
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "btn";
    boton.textContent = aviso.dataset.boton!;
    const pie = document.createElement("p");
    pie.append(boton);
    caja.append(texto, pie);
    const conFoco = aviso.contains(document.activeElement);
    aviso.replaceChildren(caja);
    if (conFoco) boton.focus();
    await new Promise<void>((ok) => {
      boton.addEventListener("click", () => ok(), { once: true });
      addEventListener("online", () => ok(), { once: true });
    });
    // aria-disabled y no disabled: con disabled, el foco se perdería.
    boton.setAttribute("aria-disabled", "true");
    boton.textContent = aviso.dataset.buscando!;
    decirArriba(aviso.dataset.buscando!);
    esperas.forEach((x, i) => (x.textContent = buscando[i]));
  }
}

// --- De dónde sale el avance: de este navegador (con lo que haya traído la llave, si hay una).
const hechos = pasosLocales(catalogo);
// Una clase terminada antes de que se le sumaran pasos cuenta terminada, con los pasos que tenía (clase-terminada.ts).
const antesDe = new Map(catalogo.map(({ ambito, clase, antes }) => [`${ambito} ${clase}`, antes]));
for (const plan of Object.values(datos.planes)) for (const m of plan) if (m.ambito) m.clases = m.clases.map((c) => claseSuya(m.ambito!, c, antesDe.get(`${m.ambito} ${c.id}`)));
const reglas = new Map(Object.values(datos.planes).flatMap((plan) => plan.flatMap((m) => (m.evaluacion && m.ambito ? [[`${m.ambito} ${m.id}`, m.evaluacion] as const] : []))));
const evaluaciones = evaluacionesLocales(catalogoEv, reglas);
const fechas = Promise.resolve(fechasLocales(catalogo));
// Cuándo tocó cada clase por última vez: "<ámbito> <clase>" → fecha.
const ultimas = new Map<string, string | null>(catalogo.map(({ ambito, clase, antes }) => [`${ambito} ${clase}`, ultimaFecha(estadoLocal(ambito, clase, antes))]));

// --- Seguí donde dejaste: la clase con el paso completado más nuevo.
function ultimaFecha(e: { fechas: Record<string, string> } | null): string | null {
  const fs = Object.values(e?.fechas ?? {}).sort();
  return fs.at(-1) ?? null;
}
{
  // De una para profundizar, el enlace de un camino donde se vea; oculta en todos los que la tienen, no se ofrece.
  for (const [k, c] of Object.entries(clasesPublicadas)) {
    if (!c.caminos) continue;
    const seVe = c.caminos.find(([camino]) => !ocultas(camino));
    if (seVe) c.href = seVe[1];
    else delete clasesPublicadas[k];
  }
  // La elección cambió en otra pestaña, o se vuelve con el botón atrás: se dibuja de nuevo, salvo que esté escribiendo.
  const caminos = Object.keys(datos.planes);
  const eleccion = () => caminos.filter(ocultas).join(" ");
  const dibujada = eleccion();
  const revisar = () => eleccion() !== dibujada && !document.activeElement?.matches("input, textarea") && location.reload();
  addEventListener("storage", revisar);
  addEventListener("pageshow", revisar);
  const clave = ultimaClase([...ultimas].filter(([k]) => k in clasesPublicadas));
  const boton = document.getElementById("avance-seguir") as HTMLAnchorElement | null;
  const primera = Object.values(clasesPublicadas).find((c) => !c.caminos) ?? Object.values(clasesPublicadas)[0];
  if (!clave && boton && primera) {
    $("avance-seguir-texto").textContent = t("avance.arriba.empezar", { clase: primera.titulo });
    boton.href = primera.href;
  }
  if (!primera && boton) {
    $("avance-seguir-texto").textContent = t("profundizar.todoOculto");
    boton.remove();
  }
  if (clave && boton) {
    const c = clasesPublicadas[clave];
    $("avance-seguir-texto").textContent = t("avance.arriba.seguir", { clase: c.titulo, materia: c.materia });
    boton.href = c.href;
    boton.textContent = `${t("avance.arriba.botonSeguir")} →`;
  }
}

// --- Decisiones para revisar: las de este navegador.
function dibujarDecisiones() {
  const seccion = raiz.querySelector<HTMLElement>(".gufa-decisiones");
  if (!seccion) return;
  const catalogoDec = datos.decisiones;
  const antesDe = new Map(catalogo.map((c) => [`${c.ambito} ${c.clase}`, c.antes]));
  const respuestas = new Map<string, Respuestas>();
  for (const d of catalogoDec) {
    const e = estadoLocal(d.ambito, d.clase, antesDe.get(`${d.ambito} ${d.clase}`));
    if (e) respuestas.set(`${d.ambito} ${d.clase}`, { ...e.autoev });
  }
  const tomadas = decisionesTomadas(catalogoDec, (ambito, clase) => respuestas.get(`${ambito} ${clase}`) ?? null);
  const estado = seccion.querySelector<HTMLElement>("[data-decisiones-estado]")!;
  const ul = seccion.querySelector<HTMLElement>("[data-decisiones-lista]")!;
  const mas = seccion.querySelector<HTMLElement>("[data-decisiones-mas]")!;
  const pendientes = tomadas.filter((d) => !d.despues).length;
  estado.textContent = !tomadas.length
    ? t("avance.decisiones.ninguna")
    : pendientes
      ? t("avance.decisiones.pendientes", { n: pendientes })
      : t("avance.decisiones.todas");
  const MAXIMO = 6;
  ul.replaceChildren(
    ...tomadas.slice(0, MAXIMO).map((d) => {
      // Comparada, dice si lo elegido antes era la correcta y si lo respondido después lo fue (lib/decisiones.ts).
      const como = d.despues ? comparar(d.elegida, d.despues.respuesta, d.correcta) : null;
      const bien = como !== null && bienDespues(como);
      const li = el("li", undefined, d.despues ? "tarjeta" : "tarjeta activa");
      const num = el("span", !como ? d.clase.split("/")[1] : bien ? "✓" : "✗", !como ? "num sol" : bien ? "num ok" : "num mal");
      num.setAttribute("aria-hidden", "true");
      const h = el("h3", undefined, "tarjeta-titulo");
      const a = el("a", undefined, "tarjeta-link");
      a.href = `${d.href}#decision`;
      a.innerHTML = d.enunciado; // del contenido, armado en el build
      h.append(a);
      const opcion = d.elegida === NO_SE ? t("decision.noSe") : d.opciones[Number(d.elegida)];
      const texto = !como
        ? t(d.elegida === NO_SE ? "avance.decisiones.pendienteNoSe" : "avance.decisiones.pendiente", { opcion, n: d.paso })
        : t(`avance.decisiones.${como}`, { opcion, despues: d.opciones[Number(d.despues!.respuesta)] ?? d.despues!.respuesta, correcta: d.opciones[d.correcta] ?? "" });
      const pie = el("p", d.materia, "tarjeta-pie");
      const ir = el("span", "↗", "ir");
      ir.setAttribute("aria-hidden", "true");
      li.append(num, h, el("p", texto, "tarjeta-texto"), pie, ir);
      return li;
    }),
  );
  ul.hidden = !tomadas.length;
  mas.hidden = tomadas.length <= MAXIMO;
  if (tomadas.length > MAXIMO) mas.textContent = t("avance.decisiones.mas", { n: tomadas.length - MAXIMO });
}

// --- Para repasar hoy y lo demostrado por criterio
const fechaLarga = (d: string) => new Intl.DateTimeFormat(t.idioma, { dateStyle: "long" }).format(new Date(d.length === 10 ? `${d}T12:00:00` : d));
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, texto?: string, clase?: string) => {
  const x = document.createElement(tag);
  if (texto !== undefined) x.textContent = texto;
  if (clase) x.className = clase;
  return x;
};
/** Lo de cada materia: sus respuestas del verdadero o falso, sus intentos de la lista y su cola de repaso. */
const datosRepaso = materiasRepaso.map((m) => {
  const respuestas: RespuestasVf[] = respuestasVfLocales(m.ambito, m.materia);
  // Todos, también los que no cuentan para lo que hoy cubre la evaluación: lo que quedó flojo se sigue repasando.
  const intentos = intentosDeHoy(m.regla, intentosListaLocales(m.ambito, m.materia));
  const desafios = evaluaciones.get(`${m.ambito} ${m.materia}`)?.desafios ?? [];
  const resultados = [...(m.vf ? resultadosVf(respuestas, m.vf.minimoPorCriterio) : []), ...(m.casos && m.regla ? resultadosCasos(m.regla, intentos) : [])];
  return { m, respuestas, intentos, desafios, cola: colaDeRepaso(resultados) };
});

function dibujarRepaso() {
  const seccion = raiz.querySelector<HTMLElement>(".gufa-repaso")!;
  const estado = seccion.querySelector<HTMLElement>("[data-repaso-estado]")!;
  const ul = seccion.querySelector<HTMLElement>("[data-repaso-hoy]")!;
  const despuesEl = seccion.querySelector<HTMLElement>("[data-repaso-despues]")!;
  const hoyDia = dia(new Date());
  const hoy: { m: MateriaParaRepaso; r: Repaso }[] = [];
  const despues: Repaso[] = [];
  for (const d of datosRepaso) {
    const partes = repartir(d.cola);
    hoy.push(...partes.hoy.map((r) => ({ m: d.m, r })));
    despues.push(...partes.despues);
  }
  // Primero los criterios que quedaron flojos en el verdadero o falso; después, por fecha.
  hoy.sort((a, b) => Number(b.r.flojo) - Number(a.r.flojo) || a.r.proxima.localeCompare(b.r.proxima));
  estado.textContent = hoy.length ? t("avance.repaso.hoy", { n: hoy.length }) : t("avance.repaso.nada");
  ul.replaceChildren(
    ...hoy.map(({ m, r }) => {
      const li = el("li");
      const a = el("a");
      let detalle: string;
      if (r.tipo === "vf" && m.vf) {
        const nombre = m.vf.criterios.find((c) => c.prefijo === r.criterio)?.nombre ?? r.criterio;
        a.href = `${m.vf.href}?repaso=${encodeURIComponent(r.criterio)}`;
        a.textContent = t("avance.repaso.vf", { criterio: nombre });
        detalle = t("avance.repaso.detalleVf", { materia: m.titulo });
        if (r.flojo) {
          // Quedó flojo (debajo del mínimo por criterio): antes del repaso, las clases que lo explican.
          const repasar = m.vf.criterios.find((c) => c.prefijo === r.criterio)?.repasar ?? [];
          li.append(a, " ", el("span", t("vf.flojo"), "gufa-etiqueta"));
          const clases = el("span", undefined, "detalle");
          clases.append(`${detalle} `);
          if (repasar.length) {
            clases.append(`${t("avance.repaso.antes")} `);
            let i = 0;
            for (const p of new Intl.ListFormat(t.idioma, { type: "conjunction" }).formatToParts(repasar.map((c) => c.texto))) {
              const c = p.type === "element" ? repasar[i++] : null;
              if (c?.href) {
                const x = el("a", c.texto, "gufa-repaso-clase");
                x.href = c.href;
                clases.append(x);
              } else clases.append(p.value);
            }
            clases.append(".");
          }
          if (r.proxima < hoyDia) clases.append(` ${t("avance.repaso.tocaba", { fecha: fechaLarga(r.proxima) })}`);
          li.append(clases);
          return li;
        }
      } else {
        const caso = proponer(m.casos?.ids ?? [], r, 1)[0] ?? "";
        a.href = `${m.evaluarte}#caso-${encodeURIComponent(caso)}`;
        a.textContent = t("avance.repaso.caso", { caso, criterio: m.casos?.criterios[Number(r.criterio)] ?? String(Number(r.criterio) + 1) });
        detalle = t("avance.repaso.detalleCaso", { materia: m.titulo });
      }
      if (r.proxima < hoyDia) detalle += ` ${t("avance.repaso.tocaba", { fecha: fechaLarga(r.proxima) })}`;
      li.append(a, el("span", detalle, "detalle"));
      return li;
    }),
  );
  ul.hidden = hoy.length === 0;
  despues.sort((a, b) => a.proxima.localeCompare(b.proxima));
  despuesEl.textContent = despues.length ? t("avance.repaso.despues", { n: despues.length, fecha: fechaLarga(despues[0].proxima) }) : "";
  despuesEl.hidden = despues.length === 0;
}

function dibujarDemostrado() {
  const caja = raiz.querySelector<HTMLElement>("[data-demostrado]")!;
  const bloques: HTMLElement[] = [];
  const enRepaso = (cola: Repaso[], tipo: string, criterio: string) => {
    const r = cola.find((x) => x.tipo === tipo && x.criterio === criterio);
    return r ? el("span", t("avance.demostrado.enRepaso", { fecha: fechaLarga(r.proxima) }), "gufa-etiqueta") : null;
  };
  type Celda = string | Node | null | (string | Node | null)[];
  const tabla = (titulos: string[], filas: Celda[][]) => {
    // Los roles van escritos porque en el celu la tabla se ve en bloques, y así sigue siendo una tabla para un lector de pantalla.
    const con = <E extends HTMLElement>(e: E, rol: string) => (e.setAttribute("role", rol), e);
    const table = con(el("table"), "table");
    const thead = con(el("thead"), "rowgroup");
    const tr = con(el("tr"), "row");
    for (const x of titulos) {
      const th = con(el("th", x), "columnheader");
      (th as HTMLTableCellElement).scope = "col";
      tr.append(th);
    }
    thead.append(tr);
    const tbody = con(el("tbody"), "rowgroup");
    for (const fila of filas) {
      const f = con(el("tr"), "row");
      fila.forEach((celda, i) => {
        const c = i === 0 ? con(el("th"), "rowheader") : con(el("td"), "cell");
        if (i === 0) (c as HTMLTableCellElement).scope = "row";
        else c.dataset.columna = titulos[i];
        for (const x of Array.isArray(celda) ? celda : [celda]) if (x !== null) c.append(x, " ");
        f.append(c);
      });
      tbody.append(f);
    }
    table.append(thead, tbody);
    return table;
  };
  for (const { m, respuestas, intentos, desafios, cola } of datosRepaso) {
    const casosDeMateria = new Set(m.casos?.ids ?? []);
    const conCasos = intentos.some((i) => casosDeMateria.has(i.caso));
    if (!respuestas.length && !conCasos && !desafios.length) continue;
    const art = el("article", undefined, "gufa-demostrado-materia");
    const h3 = el("h3");
    const a = el("a", m.titulo);
    a.href = m.href;
    h3.append(a);
    art.append(h3);
    if (m.vf && respuestas.length) {
      art.append(el("h4", t("avance.demostrado.vf")));
      const ev = evidenciaVf(m.vf.criterios.map((c) => c.prefijo), respuestas);
      art.append(
        tabla(
          [t("avance.demostrado.criterio"), t("avance.demostrado.ultima"), t("avance.demostrado.dias")],
          ev.map((e, i) => [
            m.vf!.criterios[i].nombre,
            [e.ultima ? t("avance.demostrado.vfUltima", { fecha: fechaLarga(e.ultima.fecha), bien: e.ultima.bien, mal: e.ultima.mal, noSe: e.ultima.noSe }) : t("avance.demostrado.nunca"), enRepaso(cola, "vf", e.criterio)],
            String(e.diasSinError),
          ]),
        ),
      );
    }
    if (m.casos && m.regla && conCasos) {
      art.append(el("h4", t("avance.demostrado.casos")));
      const ev = evidenciaCasos(m.regla, intentos);
      art.append(
        tabla(
          [t("avance.demostrado.criterio"), t("avance.demostrado.logradoEn"), t("avance.demostrado.ultima")],
          ev.map((e) => {
            const titulo = m.casos!.criterios[e.criterio] ?? String(e.criterio + 1);
            const esencial = m.regla!.esenciales.includes(e.criterio) ? el("span", t("evaluarte.lista.esencial"), "gufa-etiqueta") : null;
            const logrado = e.logrado.length ? enLista(t.idioma, e.logrado.map((x) => t("avance.demostrado.casoFecha", { caso: x.caso, fecha: fechaLarga(x.fecha) }))) : t("avance.demostrado.ninguno");
            const ultimo = e.ultimo ? t("avance.demostrado.casoUltimo", { caso: e.ultimo.caso, fecha: fechaLarga(e.ultimo.fecha), nivel: t(`evaluarte.lista.nivel.${e.ultimo.nivel}`) }) : t("avance.demostrado.nunca");
            return [[titulo, esencial], logrado, [ultimo, enRepaso(cola, "casos", String(e.criterio))]];
          }),
        ),
      );
      for (const caso of m.casos.ids) if (intentos.some((i) => i.caso === caso && consignaIncierta(m.regla, i))) art.append(el("p", t("avance.demostrado.consignaIncierta", { caso }), "gufa-nota"));
    }
    if (m.desafios.length && desafios.length) {
      art.append(el("h4", t("avance.demostrado.desafios")));
      const ul = el("ul");
      for (const d of m.desafios) {
        const li = el("li");
        const enlace = el("a", d.titulo);
        enlace.href = d.href;
        const prueba = desafios.find((p) => p.desafio === d.numero);
        li.append(enlace, `: ${prueba ? t("avance.demostrado.declarado", { fecha: fechaLarga(prueba.fecha) }) : t("avance.demostrado.noDeclarado")}`);
        ul.append(li);
      }
      art.append(ul, el("p", t("avance.demostrado.desafiosNota"), "gufa-nota"));
    }
    bloques.push(art);
  }
  caja.replaceChildren(...(bloques.length ? bloques : [el("p", t("avance.demostrado.nada"))]));
}
dibujarRepaso();
dibujarDemostrado();
dibujarDecisiones();

// --- La tira de actividad
function dibujarTira({ fechas, sinFecha }: { fechas: string[]; sinFecha: number }) {
  const seccion = raiz.querySelector<HTMLElement>(".gufa-actividad")!;
  const tira = seccion.querySelector<HTMLElement>("[data-tira]")!;
  const caja = seccion.querySelector<HTMLElement>("[data-caja]")!;
  const detalle = seccion.querySelector<HTMLElement>("[data-detalle-dia]")!;
  const ayuda = detalle.textContent;
  const a = actividad(fechas);
  const mes = new Intl.DateTimeFormat(t.idioma, { month: "short" });
  const diaSemana = new Intl.DateTimeFormat(t.idioma, { weekday: "short" });
  const diaSemanaLargo = new Intl.DateTimeFormat(t.idioma, { weekday: "long" });
  const largo = new Intl.DateTimeFormat(t.idioma, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const frase = (d: DiaActividad) => (d.pasos ? t("avance.actividad.dia", { n: d.pasos, fecha: largo.format(d.fecha) }) : t("avance.actividad.diaNinguno", { fecha: largo.format(d.fecha) }));

  seccion.querySelector("[data-total]")!.textContent = t("avance.actividad.total", { n: a.total });
  const resumen = a.total
    ? `${t("avance.actividad.dias", { n: a.diasActivos })} · ${t("avance.actividad.racha", { n: a.rachaActual })} · ${t("avance.actividad.rachaMayor", { n: a.rachaMayor })}.`
    : t("avance.actividad.nada");
  seccion.querySelector("[data-resumen-dia]")!.textContent = sinFecha ? `${resumen} ${t("avance.actividad.sinFecha", { n: sinFecha })}` : resumen;

  tira.style.setProperty("--semanas", String(a.semanas.length));
  const html: string[] = ['<span class="esquina" aria-hidden="true"></span>'];
  for (const m of a.meses) html.push(`<span class="mes" aria-hidden="true" style="grid-column: ${m.semana + 2}">${mes.format(m.fecha)}</span>`);
  // Una fila por día de la semana (de lunes a domingo); los rótulos visibles, como en el original: lun, mié y vie.
  for (let fila = 0; fila < 7; fila++) {
    const ejemplo = a.semanas.find((s) => s[fila])![fila]!.fecha;
    html.push(`<div role="row"><span role="rowheader" style="grid-row: ${fila + 2}" aria-label="${diaSemanaLargo.format(ejemplo)}">${fila % 2 || fila === 6 ? "" : diaSemana.format(ejemplo)}</span>`);
    a.semanas.forEach((s, col) => {
      const d = s[fila];
      const lugar = `grid-row: ${fila + 2}; grid-column: ${col + 2}`;
      html.push(
        d
          ? `<span role="gridcell" tabindex="-1" class="gufa-dia nivel-${d.nivel}" style="${lugar}" data-dia="${d.dia}" data-fila="${fila}" data-col="${col}" aria-label="${frase(d)}"></span>`
          : `<span aria-hidden="true" style="${lugar}"></span>`,
      );
    });
    html.push("</div>");
  }
  tira.innerHTML = html.join("");

  const celdas = new Map<string, HTMLElement>();
  const dias = new Map<string, DiaActividad>();
  for (const s of a.semanas) for (const d of s) if (d) dias.set(d.dia, d);
  for (const c of tira.querySelectorAll<HTMLElement>("[role=gridcell]")) celdas.set(`${c.dataset.fila} ${c.dataset.col}`, c);
  // En orden de fecha (el DOM va por filas): el primero es hace un año y el último, hoy.
  const enOrden = [...celdas.values()].sort((x, y) => x.dataset.dia!.localeCompare(y.dataset.dia!));
  // Un solo punto de foco: hoy. Las flechas recorren los días (izquierda y derecha, semanas; arriba y abajo, días).
  let actual = enOrden.at(-1)!;
  actual.tabIndex = 0;
  const ver = (c: HTMLElement | null) => {
    for (const x of tira.querySelectorAll(".elegido")) x.classList.remove("elegido");
    detalle.textContent = c ? frase(dias.get(c.dataset.dia!)!) : ayuda;
    detalle.classList.toggle("activo", c !== null);
    c?.classList.add("elegido");
  };
  const ir = (c: HTMLElement | undefined) => {
    if (!c) return;
    actual.tabIndex = -1;
    actual = c;
    c.tabIndex = 0;
    c.focus({ preventScroll: true });
    c.scrollIntoView({ block: "nearest", inline: "nearest" });
  };
  tira.addEventListener("keydown", (e) => {
    const fila = Number(actual.dataset.fila), col = Number(actual.dataset.col);
    const en = (f: number, c: number) => celdas.get(`${f} ${c}`);
    const destino: Record<string, () => HTMLElement | undefined> = {
      ArrowLeft: () => en(fila, col - 1),
      ArrowRight: () => en(fila, col + 1),
      ArrowUp: () => en(fila - 1, col),
      ArrowDown: () => en(fila + 1, col),
      Home: () => enOrden[0],
      End: () => enOrden.at(-1),
    };
    if (!(e.key in destino)) return;
    e.preventDefault();
    ir(destino[e.key]());
  });
  tira.addEventListener("focusin", (e) => ver(e.target as HTMLElement));
  tira.addEventListener("focusout", () => ver(null));
  tira.addEventListener("pointerover", (e) => {
    const c = (e.target as HTMLElement).closest<HTMLElement>("[role=gridcell]");
    if (c) ver(c);
  });
  tira.addEventListener("pointerleave", () => ver(tira.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null));
  tira.addEventListener("click", (e) => {
    const c = (e.target as HTMLElement).closest<HTMLElement>("[role=gridcell]");
    if (c) {
      ver(c);
      actual.tabIndex = -1;
      actual = c;
      c.tabIndex = 0;
    }
  });
  // Empieza mostrando hoy, a la derecha.
  caja.scrollLeft = caja.scrollWidth;
}
fechas.then(dibujarTira);

// --- Cada carrera
const FALTA = { "verdadero-falso": t("evaluarte.regla.faltaVf"), casos: t("evaluarte.regla.faltaCasos") };
const textoDesafios = (a: AvanceMateria) => (a.desafios ? ` ${t("avance.largo.desafios", { n: a.desafios.total, pasados: a.desafios.pasados })}` : "");
// conFalta: con la frase de lo que le falta de la evaluación (para el aria-label); sin ella, va aparte como lista con
// un enlace a cada cosa (ver listaFalta).
const textoSinVersion = (m: MateriaDelPlan, a: AvanceMateria, titulos: Map<string, string>, conFalta = true): string => {
  const faltan = a.faltan.length > 4 ? t("avance.faltanN", { n: a.faltan.length }) : t("avance.faltan", { lista: enLista(t.idioma, a.faltan.map((id) => titulos.get(id)!)) });
  const publicadas =
    a.todoOculto ? ` ${t("profundizar.oculto")}` : a.clasesPublicadas === 0 ? ` ${t("avance.sinClases")}` : a.clasesPublicadas < a.clasesTotal ? ` ${t("avance.publicadas", { n: a.clasesPublicadas, total: a.clasesTotal })}` : "";
  const minuscula = (s: string) => `${s[0].toLocaleLowerCase(t.idioma)}${s.slice(1)}`;
  const mayuscula = (s: string) => `${s[0].toLocaleUpperCase(t.idioma)}${s.slice(1)}`;
  // Las pruebas de los desafíos: cuántos marcó como pasados.
  const desafios = textoDesafios(a);
  // Si la evaluación cubre un tramo de clases, qué le falta para aprobarlas. Con esa evaluación aprobada, ver textoDelTramo.
  const tramo = a.tramo;
  // Algunas de sus clases son para profundizar: no cuentan para aprobar.
  const mezcla = !!m.profundizar?.length && !soloProfundizar(m);
  const faltaEv = conFalta && !a.enSuspenso && a.faltaEvaluacion?.length ? a.faltaEvaluacion.map((f) => FALTA[f]).join("; ") : "";
  // Aprobada antes de que cambiara lo que pide, o con intentos que ya no están: desde cuándo.
  const largo = (iso: string) => ({ fecha: fechaLarga(iso) });
  const desde = a.aprobadaAntes && largo(a.aprobadaAntes);
  switch (a.estado) {
    case "aprobada":
      // Terminó las clases que pedía y hoy pide otra cosa: cuándo las terminó. Si algo cambió después, ver programa-anterior.ts.
      if (a.programaAnterior) return sinAviso(t, a.programaAnterior, fechaLarga(a.programaAnterior.fecha)) + desafios;
      // La evaluación decía cubrir el tramo entero y no era así: qué se corrigió. Va después de lo que se evaluó.
      if (a.evaluadas?.clases.length) return (a.evaluadas.corregida ? t("avance.largo.historica") : a.combinada ? textoCombinada(t, a.combinada) : "") + desafios;
      // Todas las que cubría eran para profundizar: no se evaluó ninguna.
      if (a.combinada?.cubria) return minuscula(textoCombinada(t, a.combinada)) + desafios;
      if (desde) return (a.sinAlcance ? t("avance.largo.sinAlcance") : t("avance.largo.aprobadaAntes", desde)) + desafios;
      return (a.faltaEvaluacion ? t("avance.largo.aprobadaEvaluacion") : mezcla ? t("profundizar.aprobado", { n: m.clasesEnPrograma - m.profundizar!.length }) : t("avance.largo.aprobada", { n: m.clasesEnPrograma })) + desafios;
    case "en-curso":
      return (
        (a.enSuspenso ? `${t("evaluarte.tramo.enSuspenso")} ` : "") +
        (a.todoOculto ? "" : t("avance.largo.enCurso", {
          clases: t("avance.largo.clases", { n: a.clasesPublicadas, hechas: a.clasesHechas }),
          pasos: t("avance.largo.pasos", { n: a.pasosPublicados, hechas: a.pasosHechos }),
        })) +
        publicadas +
        desafios +
        (faltaEv ? ` ${tramo ? textoTramo(t, "avance.largo.faltaTramo", tramo.clases, { lista: faltaEv }) : t("avance.largo.faltaEvaluacion", { lista: faltaEv })}` : "") +
        (a.faltan.length ? ` ${mayuscula(faltan)}` : "")
      );
    case "disponible":
      return t(textoDisponible(a, m)) + publicadas;
    case "sin-clases":
      return t("avance.largo.sinClases");
    case "bloqueada":
      return t("avance.largo.bloqueada", { faltan });
  }
};
// Si la prueba que aprobó no medía todo lo de hoy, o no se sabe, va al final: esté aprobado el tramo o en curso.
const conAviso = (texto: string, a: AvanceMateria): string => {
  const aviso = a.avisoPrueba && !a.enSuspenso ? avisoDeHoy(t, a.avisoPrueba, a.estado === "aprobada", a.faltaEvaluacion ?? []) : "";
  return texto + (aviso ? ` ${aviso}` : "");
};
const textoEstado: typeof textoSinVersion = (m, a, ...resto) => conAviso(textoSinVersion(m, a, ...resto), a);
/** Con la evaluación de algunas clases aprobada, la frase entera, con el estado del tramo adelante (estado-tramo.ts). Si no, vacío. */
const textoDelTramo = (a: AvanceMateria, titulos: Map<string, string>): string => {
  const antes = !a.aprobadaAntes ? "" : a.sinAlcance ? t("evaluarte.regla.sinAlcance") : t("evaluarte.regla.aprobadaAntes", { fecha: fechaLarga(a.aprobadaAntes) });
  const texto = textoEstadoTramo(t, a, { antes, correlativas: a.faltan.map((id) => titulos.get(id)!), desafios: textoDesafios(a) });
  return texto ? conAviso(texto, a) : "";
};

/** Lo que le falta de la evaluación a una materia en curso: «Para aprobar esta materia te falta:» y un enlace a cada cosa. */
// conLinks: en el detalle del mapa, que es aria-hidden, van sin enlaces (el mapa ya lleva a la materia).
const listaFalta = (m: MateriaDelPlan, a: AvanceMateria, conLinks = true): HTMLElement | null => {
  if (a.estado !== "en-curso" || a.enSuspenso || !a.faltaEvaluacion?.length) return null;
  const destino = { "verdadero-falso": `${m.href}evaluacion/`, casos: `${m.href}evaluarte/#casos` };
  const div = el("div", undefined, "gufa-avance-falta");
  div.append(el("p", a.tramo ? textoTramo(t, "evaluarte.tramo.falta", a.tramo.clases) : t("evaluarte.regla.falta")));
  const ul = el("ul");
  for (const f of a.faltaEvaluacion) {
    const li = el("li");
    if (conLinks) {
      const link = el("a", FALTA[f]);
      link.href = destino[f];
      li.append(link);
    } else li.textContent = FALTA[f];
    ul.append(li);
  }
  div.append(ul);
  return div;
};

for (const seccion of raiz.querySelectorAll<HTMLElement>(".gufa-avance-carrera")) {
  const plan = datos.planes[seccion.dataset.carrera!];
  const titulos = new Map(plan.map((m) => [m.id, m.titulo]));
  const camino = seccion.dataset.carrera!;
  // Un tramo sin evaluación que terminó queda guardado (terminado.ts), por si llegó en dos partes.
  for (const m of plan) guardarTerminado(camino, m, (ambito, clase) => ({ pasos: hechos.get(`${ambito} ${clase}`) ?? 0, fecha: ultimas.get(`${ambito} ${clase}`) ?? undefined }));
  for (const m of plan) if (m.evaluacion) guardarCombinada(camino, m, (ambito, clase) => estadoLocal(ambito, clase, antesDe.get(`${ambito} ${clase}`)), evaluaciones.get(`${m.ambito} ${m.id}`));
  const leerClase = (ambito: string, clase: string) => estadoLocal(ambito, clase, antesDe.get(`${ambito} ${clase}`));
  for (const m of plan) guardarRecuperado(camino, m, leerClase);
  for (const m of plan) guardarRevertidas(camino, m, leerClase);
  const porId = new Map(plan.map((m) => [m.id, m]));
  const avance = avanceDeCarrera(
    plan,
    (ambito, clase) => hechos.get(`${ambito} ${clase}`) ?? 0,
    (ambito, materia) => evaluaciones.get(`${ambito} ${materia}`),
    ocultas(camino),
    (id) => terminadoQueVale(camino, porId.get(id)!, leerClase),
    (id) => combinadaLocal(camino, id),
  );
  for (const m of plan) {
    const a = avance.get(m.id);
    if (a?.estado === "en-curso" && enSuspenso(m, combinadaLocal(camino, m.id), (ambito, clase) => estadoLocal(ambito, clase, antesDe.get(`${ambito} ${clase}`)), evaluaciones.get(`${m.ambito} ${m.id}`))) a.enSuspenso = true;
  }
  const nota = seccion.querySelector<HTMLElement>("[data-ocultas]");
  if (nota) nota.hidden = !ocultas(seccion.dataset.carrera!);
  const detalle = seccion.querySelector<HTMLElement>("[data-detalle]")!;
  const detalleTexto = detalle.querySelector<HTMLElement>("[data-detalle-texto]")!;
  const detalleIr = detalle.querySelector<HTMLAnchorElement>("[data-detalle-ir]")!;
  const ayuda = detalleTexto.textContent;
  const textos = new Map<string, string>();
  const visibles = new Map<string, { texto: string; falta: HTMLElement | null }>();

  for (const m of plan) {
    const a = avance.get(m.id)!;
    const estado = t(`avance.estado.${a.estado}`);
    const largo = textoEstado(m, a, titulos);
    // Las frases que ya traen el estado del tramo adelante.
    const entera = a.evaluadas?.clases.length ? `${textoTramo(t, "evaluarte.tramo.historica", a.evaluadas.clases)}. ${largo.trim()}`.trim() : textoDelTramo(a, titulos);
    const aviso = avisoCorto(t, a.programaAnterior);
    const frase = entera ? t("avance.anterior.cuadrado", { t: m.titulo, n: m.paso, aviso: entera.replace(/\.$/, "") }) : aviso ? t("avance.anterior.cuadrado", { t: m.titulo, n: m.paso, aviso }) + textoDesafios(a) : t("avance.etiqueta", { t: m.titulo, n: m.paso, estado, largo });
    textos.set(m.id, frase);
    const falta = listaFalta(m, a);
    const corto = falta ? textoEstado(m, a, titulos, false) : largo;
    visibles.set(m.id, { texto: falta ? t("avance.etiqueta", { t: m.titulo, n: m.paso, estado, largo: corto }) : frase, falta: listaFalta(m, a, false) });

    const cuadro = seccion.querySelector<HTMLAnchorElement>(`.gufa-cuadro[data-id="${m.id}"]`);
    if (cuadro) {
      cuadro.classList.remove("cargando");
      cuadro.classList.add(a.estado, `nivel-${a.nivel}`);
      cuadro.dataset.nivel = String(a.nivel);
      cuadro.setAttribute("aria-label", frase);
      cuadro.title = frase;
      cuadro.querySelector<HTMLElement>(".gufa-cuadro-marca")!.innerHTML = a.estado === "aprobada" ? TILDE : "";
    }
    const item = seccion.querySelector<HTMLElement>(`.gufa-avance-lista li[data-id="${m.id}"]`);
    if (item) {
      const span = item.querySelector<HTMLElement>("[data-estado]")!;
      if (aviso) {
        span.textContent = `${estado}: `;
        for (const x of avisoLargo(t, a.programaAnterior!, fechaLarga(a.programaAnterior!.fecha))) {
          if (typeof x === "string") span.append(x);
          else {
            const link = el("a", x.texto);
            link.href = `${m.href}${x.clase ? String(x.clase.numero).padStart(2, "0") : "evaluarte"}/`;
            span.append(link);
          }
        }
        span.append(textoDesafios(a));
      } else span.textContent = entera || `${estado}: ${corto}`;
      for (const c of m.clases) {
        const n = m.ambito ? pasosNuevos(m.ambito, c.id, antesDe.get(`${m.ambito} ${c.id}`)) : 0;
        if (!n) continue;
        const link = el("a", t("avance.pasosNuevos", { n }), "gufa-etiqueta");
        link.href = `${m.href}${c.id.split("/")[1]}/`;
        link.setAttribute("aria-label", t("avance.pasosNuevosEn", { n, clase: c.titulo ?? c.id }));
        span.append(" ", link);
      }
      if (falta) span.append(falta.cloneNode(true));
    }
  }

  const n = contar(avance);
  seccion.querySelector("[data-resumen]")!.textContent = (["aprobada", "en-curso", "disponible", "sin-clases", "bloqueada"] as const)
    .filter((e) => e !== "sin-clases" || n[e] > 0)
    .map((e) => t(`avance.resumen.${e}`, { n: n[e] }))
    .join(" · ");

  // El detalle de la materia que se señala, se enfoca o se toca. Con mouse o teclado es para quien ve el mapa (el
  // lector de pantalla ya oye el aria-label); con el dedo, el primer toque lo muestra con un enlace a la materia.
  const ver = (cuadro: HTMLAnchorElement | null, tocado = false) => {
    const v = cuadro ? visibles.get(cuadro.dataset.id!) : undefined;
    detalleTexto.textContent = v ? v.texto : ayuda;
    if (v?.falta) detalleTexto.append(v.falta.cloneNode(true));
    detalle.classList.toggle("activo", cuadro !== null);
    detalleIr.hidden = !tocado;
    if (cuadro && tocado) {
      detalleIr.href = cuadro.href;
      detalleIr.textContent = t("avance.detalleIr", { t: titulos.get(cuadro.dataset.id!)! });
    }
  };
  const cuadros = [...seccion.querySelectorAll<HTMLAnchorElement>("a.gufa-cuadro")];
  let tocado: HTMLAnchorElement | null = null;
  for (const cuadro of cuadros) {
    cuadro.addEventListener("mouseenter", () => !tocado && ver(cuadro));
    cuadro.addEventListener("focus", () => !tocado && ver(cuadro));
    cuadro.addEventListener("mouseleave", () => !tocado && ver(seccion.contains(document.activeElement) && (document.activeElement as HTMLElement).dataset.id ? (document.activeElement as HTMLAnchorElement) : null));
    cuadro.addEventListener("blur", () => !tocado && ver(null));
    cuadro.addEventListener("click", (e) => {
      // Con el dedo: el primer toque muestra el detalle; el segundo, en el mismo cuadrado, va a la materia.
      if (!conDedo || tocado === cuadro) return;
      e.preventDefault();
      for (const c of cuadros) c.classList.toggle("elegido", c === cuadro);
      tocado = cuadro;
      ver(cuadro, true);
      detalle.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    });
  }
}
dibujada();
