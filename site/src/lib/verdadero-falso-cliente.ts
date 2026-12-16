// La página del verdadero o falso de una materia, en el navegador. Todo el banco viene en la página; cada intento sortea
// porCriterio afirmaciones de cada criterio, las corrige acá mismo (+1, −1 y 0 por «No sé») y muestra la explicación
// de las erradas y las «No sé» (las acertadas, solo marcadas) y, por criterio, si quedó flojo y qué clases repasar. Aprueba con el requisito de tools/verdadero-falso.mjs:
// el total y el mínimo en cada criterio. Sin servicios externos.
// El resultado se guarda en este navegador y, si quien estudia entró con su mail, en su cuenta, como una autoevaluación
// de la clase <materia>/evaluacion (pregunta «verdadero-falso», el último intento; y «verdadero-falso-aprobado», el último
// aprobado, que no se pierde si después reprueba otro). Aprobarlo es una de las tres cosas que pide la materia para
// contar como aprobada para vos (ver aprobacion.ts).
// Las respuestas viajan en la página: alcanza para validarse uno mismo. Si algún día cuenta para aprobar, la corrección
// tiene que ir al servidor.
// Cada intento guarda también cómo le fue en cada afirmación (repaso-cliente.ts), para la cola de repaso de Mi avance.
// Con ?repaso=<criterio> la página es un repaso: unas pocas afirmaciones de ese criterio, primero las que no respondió
// nunca. Un repaso no es un intento: no cuenta para aprobar el verdadero o falso.
// Si la materia todavía no tiene todas las clases que cubre la prueba, cada intento pregunta solo los criterios ya
// enseñados y no aprueba (data-fuera); con ?completa es la prueba entera, que sí aprueba.
import { api, ErrorApi, yo } from "./api";
import { tPagina, prefijoPagina } from "./textos";
import { claveEvaluacion, intentosLocales, textoIntento, type Intento } from "./evaluarte-cliente";
import { NO_SE, criterioDe, evaluar, puntuar, sortear } from "../../../tools/verdadero-falso.mjs";
import { AFIRMACIONES_POR_REPASO, colaDeRepaso, dia, diasEntre, juntarRespuestas, proponer, resultadosVf, type RespuestaVf, type RespuestasVf } from "./repaso";
import { deLaMateria, guardarRespuestasVf, nuevoId, respuestasVfLocales, type RespuestasDeCuenta } from "./repaso-cliente";

/** Cuántos intentos guarda este navegador. */
const INTENTOS = 20;
/** La «pregunta» con que se guarda el resultado en la API, y la del último aprobado. */
const PREGUNTA = "verdadero-falso";
const PREGUNTA_APROBADO = "verdadero-falso-aprobado";

const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function iniciarVerdaderoFalso(raiz: HTMLElement) {
  const t = tPagina();
  const idioma = document.documentElement.lang || "es";
  const { ambito, materia, version } = raiz.dataset as Record<string, string>;
  const porCriterio = Number(raiz.dataset.porCriterio);
  const aprueba = Number(raiz.dataset.aprueba);
  const minimoPorCriterio = Number(raiz.dataset.minimoPorCriterio);
  const requisito = raiz.dataset.requisito ?? "";
  const volver = raiz.dataset.volver ?? "";
  const todosLosCriterios: { prefijo: string; nombre: string; clases: number[]; repasar: { texto: string; href?: string }[] }[] = JSON.parse(raiz.dataset.criterios ?? "[]");
  // Si las clases que cubre la prueba no están todas publicadas, cada intento pregunta solo lo que ya se enseñó (ver
  // cobertura.ts): no aprueba la materia, que pide la prueba completa (?completa).
  const fuera: string[] = JSON.parse(raiz.dataset.fuera ?? "[]");
  const params = new URLSearchParams(location.search);
  const parcial = fuera.length > 0 && !params.has("completa") && todosLosCriterios.some((c) => !fuera.includes(c.prefijo));
  const criterios = parcial ? todosLosCriterios.filter((c) => !fuera.includes(c.prefijo)) : todosLosCriterios;
  const apruebaIntento = parcial ? Number(raiz.dataset.apruebaParcial) : aprueba;
  const porCriterioIntento = parcial ? Number(raiz.dataset.porCriterioParcial) : porCriterio;
  const requisitoIntento = parcial ? (raiz.dataset.requisitoParcial ?? requisito) : requisito;
  const reglasDelIntento = { aprueba: apruebaIntento, minimoPorCriterio, criterios };
  const clase = `${materia}/evaluacion`;
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => raiz.querySelector<T>(sel)!;

  const form = $<HTMLFormElement>("#vf-form");
  const ol = $<HTMLOListElement>("#vf-afirmaciones");
  const items = [...ol.querySelectorAll<HTMLLIElement>(".gufa-vf-afirmacion")];
  const porId = new Map(items.map((li) => [li.dataset.id!, li]));
  const bancoEntero = items.map((li) => ({ id: li.dataset.id!, correcta: Number(li.dataset.correcta) }));
  const banco = bancoEntero.filter((q) => criterios.some((c) => c.prefijo === criterioDe(q.id)) || !todosLosCriterios.some((c) => c.prefijo === criterioDe(q.id)));
  const faltan = $("#vf-faltan");
  const resultado = $("#vf-resultado");
  const guardado = $("#vf-guardado");
  const corregir = $<HTMLButtonElement>("#vf-corregir");
  const ultimo = $("#vf-ultimo");
  const otroAbajo = $<HTMLButtonElement>("#vf-otro-abajo");
  let elegidas: string[] = [];

  // Un repaso: el criterio de ?repaso=, si es de este banco. Para elegir afirmaciones distintas de las que ya respondió
  // se juntan las respuestas de este navegador y, con sesión, las de la cuenta.
  const repaso = todosLosCriterios.find((c) => c.prefijo === params.get("repaso"));
  let deCuenta: RespuestasVf[] = [];
  if (repaso && (await yo())) {
    try {
      deCuenta = deLaMateria((await api<{ respuestasVf?: RespuestasDeCuenta[] }>("/evaluaciones")).respuestasVf, ambito, materia);
    } catch {
      // Sin la cuenta, con lo de este navegador.
    }
  }
  const todasLasRespuestas = () => juntarRespuestas(respuestasVfLocales(ambito, materia), deCuenta);
  const enCola = () => colaDeRepaso(resultadosVf(todasLasRespuestas())).find((r) => r.tipo === "vf" && r.criterio === repaso?.prefijo);
  const elegirRepaso = (prefijo: string) => {
    const deEste = resultadosVf(todasLasRespuestas()).filter((r) => r.criterio === prefijo);
    const ids = items.map((li) => li.dataset.id!).filter((id) => criterioDe(id) === prefijo);
    return proponer(ids, { vistos: deEste.flatMap((r) => r.vistos), fallados: deEste.flatMap((r) => r.fallados) }, AFIRMACIONES_POR_REPASO);
  };
  if (repaso) {
    $(".gufa-vf-reglas").hidden = true;
    const aviso = $("#vf-repaso");
    aviso.innerHTML = t("vf.repaso.intro", {
      criterio: escapar(repaso.nombre),
      avance: `${prefijoPagina()}/mi-avance/`,
      completo: location.pathname,
    });
    aviso.hidden = false;
  }
  if (!repaso && fuera.length) {
    // Parcial: el aviso, lo que queda afuera y el link a la otra prueba; las reglas, con lo que pide este intento.
    const aviso = $("#vf-parcial");
    const nombres = new Intl.ListFormat(idioma, { type: "conjunction" }).format(todosLosCriterios.filter((c) => fuera.includes(c.prefijo)).map((c) => c.nombre));
    if (parcial) {
      aviso.innerHTML = `${escapar(t("vf.parcial.aviso"))} ${escapar(t("vf.parcial.fuera", { lista: nombres }))} <a href="?completa">${escapar(t("vf.parcial.completa"))}</a>`;
      $("#vf-sorteo").textContent = t("vf.reglas.sorteoParcial", { n: Number(raiz.dataset.totalParcial), por: porCriterioIntento });
      $("#vf-requisito").replaceChildren(Object.assign(document.createElement("strong"), { textContent: t("vf.reglas.alcanza", { requisito: requisitoIntento }) }));
    } else if (todosLosCriterios.some((c) => !fuera.includes(c.prefijo))) {
      aviso.innerHTML = t("vf.parcial.esCompleta", { href: location.pathname });
    } else aviso.textContent = `${t("vf.parcial.fuera", { lista: nombres })}`;
    aviso.hidden = false;
  }
  const mostrarUltimo = (i: Intento | undefined) => {
    ultimo.hidden = !i;
    if (i) ultimo.textContent = textoIntento(i, idioma, t);
  };
  mostrarUltimo(intentosLocales(ambito, materia).at(-1));

  const opcion = (li: HTMLLIElement, k: number) => li.querySelectorAll<HTMLLabelElement>(".gufa-opciones label")[k];
  const textoOpcion = (li: HTMLLIElement, k: number) => opcion(li, k)?.textContent?.trim() ?? "";
  const elegida = (li: HTMLLIElement) => li.querySelector<HTMLInputElement>("input[type=radio]:checked");

  // «Repasá la clase 1, «…» y la clase 3, «…».», con link a cada clase escrita; sin clases en materia.json, a la materia.
  function textoRepasar(repasar: { texto: string; href?: string }[]): (Node | string)[] {
    const link = (texto: string, href?: string) => {
      if (!href) return texto;
      const a = document.createElement("a");
      a.href = href;
      a.textContent = texto;
      return a;
    };
    if (!repasar.length) return [link(t("vf.repasarMateria"), volver ? `${volver}#clases` : undefined)];
    const MARCA = "\u0000";
    const [antes, despues] = t("vf.repasarClases", { clases: MARCA }).split(MARCA);
    const partes = new Intl.ListFormat(idioma, { type: "conjunction" }).formatToParts(repasar.map((c) => c.texto));
    let i = 0;
    return [antes, ...partes.map((p) => (p.type === "element" ? link(p.value, repasar[i++].href) : p.value)), despues ?? ""];
  }

  function nuevoIntento() {
    elegidas = repaso ? elegirRepaso(repaso.prefijo) : sortear(banco, porCriterioIntento);
    for (const li of items) {
      li.hidden = true;
      li.classList.remove("corregida");
      li.querySelector("fieldset")!.removeAttribute("aria-invalid");
      for (const input of li.querySelectorAll<HTMLInputElement>("input[type=radio]")) {
        input.checked = false;
        input.disabled = false;
      }
      for (const l of li.querySelectorAll("label")) l.classList.remove("correcta", "elegida");
      li.querySelector<HTMLElement>(".gufa-devolucion")!.hidden = true;
    }
    elegidas.forEach((id, i) => {
      const li = porId.get(id)!;
      li.querySelector<HTMLElement>(".gufa-vf-numero")!.textContent = t("vf.numero", { i: i + 1, n: elegidas.length });
      ol.append(li);
      li.hidden = false;
    });
    faltan.hidden = true;
    resultado.hidden = true;
    corregir.hidden = false;
    otroAbajo.hidden = true;
  }

  async function guardar(intento: Intento, respuestas: Record<string, number>, porCrit: Record<string, number>, flojos: string[]) {
    // Primero en este navegador, que no falla por red.
    try {
      const intentos = [...intentosLocales(ambito, materia), intento].slice(-INTENTOS);
      localStorage.setItem(claveEvaluacion(ambito, materia), JSON.stringify({ intentos }));
    } catch {
      // Sin localStorage queda solo en la cuenta, si hay sesión.
    }
    mostrarUltimo(intento);
    const alumno = await yo();
    if (!alumno) {
      guardado.innerHTML = t("vf.guardadoLocal", { href: `${prefijoPagina()}/entrar/?volver=${encodeURIComponent(location.pathname)}` });
      return;
    }
    const respuesta = JSON.stringify({ ...intento, minimoPorCriterio, criterios: porCrit, flojos, respuestas });
    try {
      await api("/autoevaluaciones", { body: { carrera: ambito, clase, pregunta: PREGUNTA, version, respuesta, correcta: intento.aprobado } });
      if (intento.aprobado) await api("/autoevaluaciones", { body: { carrera: ambito, clase, pregunta: PREGUNTA_APROBADO, version, respuesta, correcta: true } });
      guardado.textContent = t("vf.guardadoCuenta");
    } catch (e) {
      guardado.textContent = t("vf.noGuardado", { msg: e instanceof ErrorApi || e instanceof Error ? e.message : String(e) });
    }
  }

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const sinResponder = elegidas.map((id) => porId.get(id)!).filter((li) => !elegida(li));
    for (const li of elegidas.map((id) => porId.get(id)!)) {
      const fs = li.querySelector("fieldset")!;
      if (sinResponder.includes(li)) fs.setAttribute("aria-invalid", "true");
      else fs.removeAttribute("aria-invalid");
    }
    if (sinResponder.length) {
      faltan.textContent = t("vf.faltan", { n: sinResponder.length });
      faltan.hidden = false;
      sinResponder[0].querySelector<HTMLInputElement>("input[type=radio]")!.focus();
      return;
    }
    faltan.hidden = true;
    const respuestas: Record<string, number> = Object.fromEntries(elegidas.map((id) => [id, Number(elegida(porId.get(id)!)!.value)]));
    const r = puntuar(
      elegidas.map((id) => bancoEntero.find((q) => q.id === id)!),
      respuestas,
    );

    // La devolución de cada afirmación: si estuvo bien y, si la erró o eligió «No sé», cuál era y por qué. Las acertadas
    // quedan marcadas sin explicación, así otro intento no muestra resuelto todo el banco.
    for (const id of elegidas) {
      const li = porId.get(id)!;
      const correcta = Number(li.dataset.correcta);
      const k = respuestas[id];
      li.classList.add("corregida");
      for (const input of li.querySelectorAll<HTMLInputElement>("input[type=radio]")) input.disabled = true;
      opcion(li, correcta).classList.add("correcta");
      opcion(li, k).classList.add("elegida");
      const p = li.querySelector<HTMLElement>(".gufa-resultado")!;
      const vars = { correcta: textoOpcion(li, correcta) };
      p.textContent = k === NO_SE ? t("vf.noSe", vars) : k === correcta ? t("vf.bien") : t("vf.mal", vars);
      p.className = `gufa-resultado ${k === NO_SE ? "" : k === correcta ? "ok" : "mal"}`;
      li.querySelector<HTMLElement>(".gufa-explicacion")!.hidden = k === correcta;
      li.querySelector<HTMLElement>(".gufa-devolucion")!.hidden = false;
    }

    // Cómo le fue en cada afirmación, para la cola de repaso.
    const registro: RespuestasVf = {
      id: nuevoId(),
      fecha: new Date().toISOString(),
      repaso: !!repaso,
      respuestas: Object.fromEntries(
        elegidas.map((id): [string, RespuestaVf] => [id, respuestas[id] === NO_SE ? "no-se" : respuestas[id] === Number(porId.get(id)!.dataset.correcta) ? "bien" : "mal"]),
      ),
    };

    if (repaso) {
      // Un repaso: cuántas bien y cuándo vuelve el criterio. No se guarda como intento del verdadero o falso.
      const antes = enCola();
      corregir.hidden = true;
      otroAbajo.hidden = false;
      guardado.textContent = "";
      $("#vf-puntaje").textContent = t("vf.repaso.resultado", { criterio: repaso.nombre, bien: r.aciertos, n: elegidas.length });
      $("#vf-puntaje").className = `gufa-vf-puntaje ${r.errores || r.noSe ? "mal" : "ok"}`;
      $(".gufa-vf-tabla").hidden = true;
      $("#vf-repasar-nota").hidden = true;
      $("#vf-detalle").textContent = "";
      resultado.hidden = false;
      resultado.focus();
      resultado.scrollIntoView({ block: "start" });
      const donde = await guardarRespuestasVf(ambito, materia, version, registro);
      const despues = enCola();
      const hoy = dia(new Date());
      const cuando = (d: string) => new Intl.DateTimeFormat(idioma, { dateStyle: "long" }).format(new Date(`${d}T12:00:00`));
      $("#vf-detalle").textContent = !despues
        ? t(antes ? "vf.repaso.sale" : "vf.repaso.sinCola")
        : r.errores || r.noSe
          ? t("vf.repaso.vuelve", { n: diasEntre(hoy, despues.proxima), fecha: cuando(despues.proxima) })
          : antes && antes.fase === despues.fase
            ? t("vf.repaso.todaviaNo", { fecha: cuando(despues.proxima) })
            : t("vf.repaso.espacia", { n: diasEntre(hoy, despues.proxima), fecha: cuando(despues.proxima) });
      if (donde === "navegador") guardado.innerHTML = t("vf.guardadoLocal", { href: `${prefijoPagina()}/entrar/?volver=${encodeURIComponent(location.pathname + location.search)}` });
      else guardado.textContent = t(donde === "cuenta" ? "vf.guardadoCuenta" : "vf.repaso.noGuardado");
      return;
    }
    void guardarRespuestasVf(ambito, materia, version, registro);

    // El resumen, arriba: puntaje, si aprobó (el total y el mínimo en cada criterio) y, por criterio, si quedó flojo y
    // qué repasar.
    const total = elegidas.length;
    const evaluado = evaluar(reglasDelIntento, r);
    const flojos = evaluado.flojos;
    // Una parcial no aprueba la prueba: dice cómo le fue en lo que ya se enseñó.
    const aprobado = evaluado.aprobado && !parcial;
    $("#vf-puntaje").textContent = parcial
      ? t("vf.parcial.resultado", { puntaje: r.puntaje, total })
      : t(aprobado ? "vf.aprobado" : "vf.todaviaNo", { puntaje: r.puntaje, total, requisito: requisitoIntento });
    $("#vf-puntaje").className = `gufa-vf-puntaje ${evaluado.aprobado ? "ok" : "mal"}`;
    $("#vf-detalle").textContent = t("vf.detalle", { aciertos: r.aciertos, errores: r.errores, noSe: r.noSe });
    const avisoFlojos = $("#vf-flojos");
    avisoFlojos.hidden = flojos.length === 0;
    avisoFlojos.textContent = flojos.length ? t("vf.flojos", { n: flojos.length }) : "";
    const cuerpo = $("#vf-criterios");
    cuerpo.replaceChildren(
      ...criterios.map(({ prefijo, nombre, repasar }) => {
        const tr = document.createElement("tr");
        tr.dataset.criterio = prefijo;
        const puntos = r.porCriterio[prefijo] ?? 0;
        const n = elegidas.filter((id) => criterioDe(id) === prefijo).length;
        const th = document.createElement("th");
        th.scope = "row";
        th.textContent = nombre;
        const td = document.createElement("td");
        td.textContent = t("vf.deCriterio", { p: puntos, n });
        const qué = document.createElement("td");
        qué.className = "gufa-vf-repasar";
        if (flojos.includes(prefijo)) {
          tr.classList.add("repasar");
          const marca = document.createElement("span");
          marca.className = "gufa-etiqueta";
          marca.textContent = t("vf.flojo");
          td.append(" ", marca);
          qué.append(...textoRepasar(repasar));
        } else {
          qué.textContent = t("vf.alcanza");
        }
        tr.append(th, td, qué);
        return tr;
      }),
    );
    corregir.hidden = true;
    otroAbajo.hidden = false;
    guardado.textContent = "";
    resultado.hidden = false;
    resultado.focus();
    resultado.scrollIntoView({ block: "start" });

    await guardar({ fecha: new Date().toISOString(), puntaje: r.puntaje, total, aprueba: apruebaIntento, aprobado, ...(parcial ? { parcial: true } : {}) }, respuestas, r.porCriterio, flojos);
  });

  for (const b of raiz.querySelectorAll<HTMLButtonElement>("[data-accion=otro]")) {
    b.addEventListener("click", () => {
      nuevoIntento();
      raiz.scrollIntoView({ block: "start" });
      porId.get(elegidas[0])?.querySelector<HTMLInputElement>("input[type=radio]")?.focus({ preventScroll: true });
    });
  }

  // Cada respuesta saca la marca de «falta responder» de su afirmación.
  ol.addEventListener("change", (ev) => {
    const li = (ev.target as HTMLElement).closest<HTMLLIElement>(".gufa-vf-afirmacion");
    li?.querySelector("fieldset")!.removeAttribute("aria-invalid");
  });

  nuevoIntento();
  raiz.classList.add("listo");
}
