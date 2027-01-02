// La sección «Evaluarte» de la página de una materia, en el navegador: los casos (con «Para comparar» oculto hasta que
// quien estudia dice que respondió y la confianza anotada antes), la lista que se guarda por intento (caso, fecha, la
// frase de cada casilla y la confianza), el último intento del verdadero o falso, copiar el examinador y si la materia ya
// cuenta como aprobada para vos.
// Todo queda en este navegador y viaja con la llave de «Llevar mi avance» si hay una (llevar.ts).
import { copiar } from "./copiar";
import { leerRespuestasVf } from "./repaso";
import { leerEstadoLocal } from "./avance";
import { claveLocal } from "./local";
import { conSusVersiones, tramoSuyo } from "./clase-suya";
import { combinadaLocal, combinadaQueVale, enSuspenso, evaluoLoDeHoy, guardarCombinada, guardarEsenciales, textoCombinada, tramoAprobado, type LeerClase, type TramoConEvaluacion } from "./combinada";
import { conSusAprobaciones, marcasDeReversiones } from "./reversiones";
import { guardarRecuperado, terminadoQueVale } from "./terminado";
import { borradorLocal, listaDe, leerBorrador as comoBorrador, midioDe, nuevoId, sinNada, VACIO, type Aparte, type Borrador } from "./borrador";
import { datosDeLaPagina } from "./evaluacion-en-pagina";
import { idConMedida } from "./medida";
import { tPagina } from "./textos";
import { varsPuntaje } from "./verdadero-falso";
import { aprobacionesAcotadas, avisoDeConsigna, avisoDePrueba, idConConsigna, idConVersion, intentosDeHoy, datosDeHoy, marcasConVersiones, pasarCasillas, avisoDeHoy, recortarLista, versionDelBorrador, type Version } from "./versiones";
import { alcanceHistorico } from "../../../tools/alcance-historico.mjs";
import { aprobadaAntes, aprobadaEntera, aprobadaHistorica, conAlcance, cubreDe, datosDe, evaluadasConHistorica, faltaParaAprobar, intentoSuficiente, intentoSuficienteEnLoDado, juntarMarcas, leerIntento, leerMarcas, nivelDeCriterio, recortarIntentos, sinAlcance, superaLaHistorica, textoTramo, usaEvaluacion, type AlcanceHistorico, type DatosEvaluacion, type Intento, type IntentoLista, type MarcaAprobada, type ReglaEvaluacion } from "./aprobacion";

/** Dónde guarda este navegador lo de la evaluación de una materia: gufa:<ámbito>:<materia>/evaluacion[:parte]. */
export const claveEvaluacion = (ambito: string, materia: string, parte?: string) => `gufa:${ambito}:${materia}/evaluacion${parte ? `:${parte}` : ""}`;

export type { Intento };

/** Cuántos intentos de la lista guarda este navegador por materia, además de los que prueban un aprobado (recortarLista). */
const INTENTOS_LISTA = 100;

const leerJson = (clave: string): unknown => {
  try {
    return JSON.parse(localStorage.getItem(clave) ?? "null");
  } catch {
    return null;
  }
};
const escribir = (clave: string, valor: unknown) => {
  try {
    if (valor === null) localStorage.removeItem(clave);
    else localStorage.setItem(clave, JSON.stringify(valor));
  } catch {
    // Sin localStorage la página anda igual, solo que no queda guardado.
  }
};

/** Los intentos del verdadero o falso guardados en este navegador, del más viejo al último. */
export function intentosLocales(ambito: string, materia: string): Intento[] {
  const v = leerJson(claveEvaluacion(ambito, materia)) as { intentos?: unknown } | null;
  return Array.isArray(v?.intentos) ? (v.intentos as Intento[]) : [];
}

/** Suma un intento del verdadero o falso a los de este navegador. Tira si no se pudo guardar. */
export function guardarIntentoLocal(ambito: string, materia: string, intento: Intento) {
  localStorage.setItem(claveEvaluacion(ambito, materia), JSON.stringify({ intentos: recortarIntentos([...intentosLocales(ambito, materia), intento]) }));
}

/** Las respuestas guardadas de cada intento del verdadero o falso (las escribe repaso-cliente.ts). */
function registrosLocales(ambito: string, materia: string) {
  const v = leerJson(claveEvaluacion(ambito, materia, "respuestas")) as { respuestas?: unknown } | null;
  return Array.isArray(v?.respuestas) ? v.respuestas.map(leerRespuestasVf).filter((r) => r !== null) : [];
}

/**
 * Lo de la evaluación de una materia en este navegador. Con la regla, si los intentos la cumplen, guarda que se aprobó y
 * cuándo (…/evaluacion:aprobada), así la aprobación no depende de que esos intentos sigan ni de que la regla no cambie. Una
 * aprobación guardada no se toca, y una que cubre más se guarda solo con intentos de cuando ya cubría eso (marcasNuevas).
 * Los intentos vienen con las casillas de la lista de hoy (versiones.ts); los guardados no se tocan.
 * Es el único lugar que escribe esa marca: lo usan Mi avance y las dos páginas de la evaluación. La página del camino no la
 * escribe: pasa la regla como soloLeer, que hace falta para leer con versiones y con evaluaciones-historicas.json.
 */
export function evaluacionLocal(ambito: string, materia: string, regla?: ReglaEvaluacion, soloLeer?: ReglaEvaluacion): Omit<DatosEvaluacion, "desafios"> {
  const clave = claveEvaluacion(ambito, materia, "aprobada");
  const vf = intentosLocales(ambito, materia), lista = intentosListaLocales(ambito, materia), aprobadas = leerMarcas(leerJson(clave));
  const historico = alcanceHistorico(ambito, materia);
  const pide = regla ?? soloLeer;
  if (pide && historico) return evaluacionAcotada(historico, regla ? clave : null, pide, { vf, intentos: lista, aprobadas }, registrosLocales(ambito, materia));
  if (!pide) return datosDe(vf, lista, aprobadas);
  const nuevas = marcasConVersiones(pide, vf, lista, aprobadas, registrosLocales(ambito, materia));
  if (nuevas && regla) escribir(clave, { marcas: nuevas });
  return datosDeHoy(pide, vf, lista, nuevas ?? aprobadas, avisoDePrueba(pide, vf, nuevas ?? aprobadas, lista));
}

/**
 * Lo mismo, en un tramo cuya evaluación dijo cubrir más clases de las que cubría (evaluaciones-historicas.json): cuentan solo los
 * intentos que cubren lo de hoy, cada uno con lo que cubría de verdad. Lo guardado queda como estaba: se escribe
 * solo lo aprobado de nuevo, con la regla de hoy o la de una versión anterior, al lado de lo que había, con los datos de su prueba tal como están guardados. Sin clave no se escribe nada.
 */
function evaluacionAcotada(historico: AlcanceHistorico, clave: string | null, regla: ReglaEvaluacion, guardado: { vf: Intento[]; intentos: IntentoLista[]; aprobadas: MarcaAprobada[] }, registros: ReturnType<typeof registrosLocales>) {
  const leido = conAlcance(historico, guardado);
  const nuevas = aprobacionesAcotadas(regla, guardado, leido, registros);
  if (clave && nuevas.length) escribir(clave, { marcas: juntarMarcas(guardado.aprobadas, nuevas) });
  const aprobadas = [...leido.aprobadas, ...nuevas];
  // La prueba de una aprobación que dice «todo», o que no dice nada, es de la lista de entonces, como los intentos. Sin versiones con qué compararla, solo si conAlcance la reconoció.
  const seCompara = !!regla.posiciones?.versiones.length;
  const avisoPrueba = avisoDePrueba(regla, leido.vf, aprobadas.map((m) => (m.prueba && !Array.isArray(m.prueba.cubre) && (seCompara || (m.clases?.length && !m.sinCubre)) ? { ...m, prueba: { ...m.prueba, cubre: historico.clases } } : m)), leido.intentos);
  return datosDeHoy(regla, leido.vf, leido.intentos, aprobadas, avisoPrueba);
}

/**
 * Guarda la marca de quien cumplió un tramo antes de que ese camino apagara los niveles, si se puede recuperar (reversiones.ts). Mira lo
 * guardado tal cual, y no lo que cuenta para la regla de hoy, con las aprobaciones que cumplen esos intentos: no todas las páginas las guardan
 * (evaluacionLocal), y todas tienen que recuperar lo mismo. Va donde va guardarCombinada, después.
 */
export function guardarRevertidas(camino: string, m: TramoConEvaluacion, leer: LeerClase): void {
  if (!m.revertidas?.length || !m.ambito) return;
  const guardado = { vf: intentosLocales(m.ambito, m.id), intentos: intentosListaLocales(m.ambito, m.id), aprobadas: leerMarcas(leerJson(claveEvaluacion(m.ambito, m.id, "aprobada"))) };
  guardarEsenciales(camino, m.id, marcasDeReversiones(m, leer, conSusAprobaciones(m.evaluacion, guardado, alcanceHistorico(m.ambito, m.id), registrosLocales(m.ambito, m.id))));
}

/** Los intentos de la lista guardados en este navegador, del más viejo al último. */
export function intentosListaLocales(ambito: string, materia: string): IntentoLista[] {
  const v = leerJson(claveEvaluacion(ambito, materia, "intentos")) as { intentos?: unknown } | null;
  return Array.isArray(v?.intentos) ? v.intentos.map(leerIntento).filter((i): i is IntentoLista => i !== null) : [];
}

/** Suma intentos a los de este navegador, sin repetir ids. Devuelve si quedaron guardados. regla: para no recortar los que prueban un aprobado. */
export function guardarIntentosLocales(ambito: string, materia: string, nuevos: IntentoLista[], regla?: ReglaEvaluacion): boolean {
  const todos = new Map(intentosListaLocales(ambito, materia).map((i) => [i.id, i]));
  for (const i of nuevos) if (!todos.has(i.id)) todos.set(i.id, i);
  const lista = recortarLista(regla, [...todos.values()].sort((a, b) => a.fecha.localeCompare(b.fecha)), INTENTOS_LISTA);
  escribir(claveEvaluacion(ambito, materia, "intentos"), { intentos: lista });
  const quedaron = new Set(intentosListaLocales(ambito, materia).map((i) => i.id));
  return nuevos.every((i) => quedaron.has(i.id));
}

/** El texto de un intento: «Tu último intento, el 15 de diciembre: 17 puntos de 20, aprobado.» */
export function textoIntento(i: Intento, idioma: string, t = tPagina()): string {
  const fecha = new Intl.DateTimeFormat(idioma, { dateStyle: "long" }).format(new Date(i.fecha));
  return t(i.parcial ? "vf.ultimo.parcial" : i.aprobado ? "vf.ultimo.aprobado" : "vf.ultimo.todaviaNo", { fecha, ...varsPuntaje(t, i.puntaje, i.total) });
}

export function iniciarEvaluarte(raiz: HTMLElement) {
  const t = tPagina();
  const idioma = document.documentElement.lang || "es";
  const { ambito, materia, camino } = raiz.dataset as Record<string, string>;
  const { regla, casos, criterios: titulos, tramos: caminos, midio } = datosDeLaPagina<{
    casos: { id: string; preguntas: number; consigna?: string; de?: string }[];
    criterios: string[];
    /** Qué mide hoy la lista (textoDeMedida). Falta si el tramo no tiene. */
    midio?: string;
  }>(raiz);
  const fecha = (iso: string) => new Intl.DateTimeFormat(idioma, { dateStyle: "long" }).format(new Date(iso));
  const nombreCaso = (caso: string) => (caso === "practica" ? t("evaluarte.lista.practicaNombre") : t("evaluarte.lista.casoNombre", { caso }));

  // --- Examinador
  const area = raiz.querySelector<HTMLTextAreaElement>("#examinador-texto");
  const boton = raiz.querySelector<HTMLButtonElement>("#examinador-copiar");
  const estadoCopia = raiz.querySelector<HTMLElement>("#examinador-estado");
  if (area && boton && estadoCopia) {
    boton.addEventListener("click", async () => {
      const ok = await copiar(area.value, area);
      estadoCopia.textContent = t(ok ? "evaluarte.examinador.copiado" : "evaluarte.examinador.noCopiado");
    });
  }

  // --- Borrador del intento. La lista de antes guardaba solo las casillas marcadas (…:lista): pasan al borrador.
  // Cada versión de la lista tiene su borrador. El de siempre, sin número, es el de la versión de los intentos que no dicen la
  // suya: así una versión vieja del sitio escribe donde corresponde.
  const p = regla?.posiciones, hoy = p?.versiones.at(-1);
  const claveDe = (version?: string) => claveEvaluacion(ambito, materia, version && version !== p?.sin_version ? `borrador:${version}` : "borrador");
  const claveBorrador = claveDe(hoy?.version);
  const leerBorradorDe = (clave: string): Borrador => {
    const b = comoBorrador(leerJson(clave));
    if (clave !== claveDe()) return b;
    const vieja = leerJson(claveEvaluacion(ambito, materia, "lista"));
    if (Array.isArray(vieja)) {
      if (sinNada({ ...b, sueltas: [] })) delete b.consignas; // Es de antes de que se guardaran.
      b.marcadas = [...new Set([...b.marcadas, ...vieja.filter((x) => Number.isInteger(x))])];
      escribir(clave, b);
      escribir(claveEvaluacion(ambito, materia, "lista"), null);
    }
    return b;
  };
  /** Un borrador de otra versión, con las casillas de la de hoy. Las frases que ya no tienen la suya quedan sueltas. */
  const aHoy = (b: Borrador, de: Version): Borrador => {
    const frases = pasarCasillas(b.frases, de, hoy!), marcadas = pasarCasillas(Object.fromEntries(b.marcadas.map((n) => [n, true])), de, hoy!);
    const sueltas = [...(b.sueltas ?? []), ...frases.sueltas.map((k) => b.frases[k])].filter((x) => x.trim());
    return { caso: b.caso, ...(b.consignas ? { consignas: b.consignas } : {}), confianza: b.confianza, marcadas: Object.keys(marcadas.casillas).map(Number), frases: frases.casillas, ...(sueltas.length ? { sueltas } : {}) };
  };
  // Si todavía no hay borrador de la lista de hoy, se sigue con el último que haya: cada casilla en su lugar.
  const borradorGuardado = (): Borrador => {
    const propio = leerBorradorDe(claveBorrador);
    if (!p || !hoy || leerJson(claveBorrador)) return propio;
    leerBorradorDe(claveDe()); // pasa la lista de antes a su borrador
    const de = versionDelBorrador(p, (v) => !!leerJson(claveDe(v.version)));
    if (!de) return propio;
    return aHoy(leerBorradorDe(claveDe(de.version)), de);
  };
  /**
   * Lo escrito para un caso que ya no está no es de ningún otro: las frases quedan aparte, sin casilla. Si está lo dicen los pares y no
   * la página, que con la traducción atrasada puede no mostrarlo.
   */
  const sinCasoViejo = (b: Borrador): Borrador => {
    if (!b.caso || b.caso === "practica" || !regla || regla.pares.some((x) => x.caso === b.caso || x.variante === b.caso)) return b;
    const sueltas = [...(b.sueltas ?? []), ...Object.values(b.frases).filter((x) => x.trim())];
    const { sueltas: _, ...resto } = b;
    return { ...resto, ...VACIO, ...(sueltas.length ? { sueltas } : {}) };
  };
  const borradorDeHoy = () => sinCasoViejo(borradorGuardado());
  let borrador = borradorDeHoy();
  // Quién es cada borrador, qué se vació y qué quedó aparte (borrador.ts).
  const suyo = borradorLocal(claveBorrador, { midio, anteriores: hoy ? p!.versiones.slice(0, -1).map((v) => ({ version: listaDe(claveDe(v.version)).version, pasar: (b) => aHoy(b, v) })) : [] });
  let mostrarApartes = () => {};
  /** La huella con que se guarda lo escrito para un caso. */
  const consignaPara = (caso: string) => (borrador.consignas && (borrador.consignas[caso] ?? casos.find((c) => c.id === caso)?.consigna)) || undefined;
  /** Elegir un caso no cambia de qué texto era lo que ya se le había escrito. */
  const elegirCaso = (caso: string) => {
    if (borrador.consignas && casos.some((c) => c.id === caso)) borrador.consignas = { ...borrador.consignas, [caso]: consignaPara(caso) ?? "" };
    borrador.caso = caso;
  };
  const guardarBorrador = () => {
    try {
      borrador = suyo.editar(borrador);
    } catch {
      // Sin localStorage la página anda igual, solo que no queda guardado.
    }
    mostrarApartes();
  };

  // --- Si ya cuenta como aprobada para vos, con lo de este navegador.
  const estado = raiz.querySelector<HTMLElement>("#evaluarte-estado");
  const conRegla = caminos.filter((m) => m.evaluacion);
  const claseLocal = (a: string, clase: string) => {
    try {
      return conSusVersiones(a, clase, leerEstadoLocal(localStorage.getItem(claveLocal(a, clase, raiz.dataset.antes))), raiz.dataset.antes);
    } catch {
      return null;
    }
  };
  let yaAprobo = false, refrescarResultado = () => {};
  const mostrarEstado = () => {
    if (!estado || !usaEvaluacion(regla)) return;
    const datos = evaluacionLocal(ambito, materia, regla), tramos = conRegla.map((m) => tramoSuyo(m, raiz.dataset.antes));
    for (const m of tramos) guardarCombinada(m.camino, m, claseLocal, { ...datos, desafios: [] });
    for (const m of tramos) guardarRevertidas(m.camino, m, claseLocal);
    // Aprobó una evaluación que cubría menos y terminó las demás clases antes de que se ampliara: conserva el tramo.
    const delCamino = tramos.find((m) => m.camino === camino);
    for (const m of tramos) guardarRecuperado(m.camino, m, claseLocal);
    const terminado = !!delCamino && terminadoQueVale(camino, delCamino, claseLocal).length > 0;
    const conserva = delCamino && !aprobadaHistorica(datos) && !aprobadaEntera(regla, datos) && !terminado ? combinadaQueVale(delCamino, combinadaLocal(camino, materia)) : undefined;
    const combinada = evaluoLoDeHoy(regla, { ...datos, desafios: [] }) ? undefined : conserva;
    // El tramo sigue aprobado aunque la evaluación haya cubierto menos de lo que decía (evaluaciones-historicas.json).
    const conservaElTramo = !!aprobadaHistorica(datos), historica = superaLaHistorica(regla, datos) ? undefined : evaluadasConHistorica(datos);
    const falta = historica || combinada ? [] : faltaParaAprobar(regla, datos);
    if (yaAprobo !== !falta.length) {
      yaAprobo = !falta.length;
      refrescarResultado();
    }
    const entera = aprobadaEntera(regla, datos);
    const antes = entera ?? aprobadaAntes(regla, datos);
    // Con un tramo, cumplir la regla aprueba esas clases y no la materia entera.
    const aprobada = regla.clases?.length ? textoTramo(t, "evaluarte.tramo.aprobada", regla.clases) : t("evaluarte.regla.aprobada");
    // Aprobó el tramo por terminar las clases, antes de que tuviera evaluación (terminado.ts): no le falta nada.
    const porClases = falta.length > 0 && terminado;
    const listo = !falta.length || porClases;
    // Cumplió lo que se pedía mientras cambiaba la evaluación, y todavía no se sabe la fecha del cambio.
    const suspenso = !listo && !conservaElTramo && !entera && !!delCamino && enSuspenso(delCamino, combinadaLocal(camino, materia), claseLocal, { ...datos, desafios: [] });
    const aprobado = tramoAprobado(regla, delCamino, claseLocal, { ...datos, desafios: [] }, terminado || !!conserva);
    // Aprobó la prueba con otra versión: qué cubría, y si la de hoy es opcional o le falta.
    const version = raiz.querySelector<HTMLElement>("#vf-version");
    if (version) {
      const aviso = combinada || suspenso ? undefined : datos.avisoPrueba, texto = aviso ? avisoDeHoy(t, aviso, aprobado, falta) : "";
      if (version.textContent !== texto) version.textContent = texto;
      version.hidden = !texto;
      // Si la de hoy no suma nada, hacerla otra vez es para repasar.
      const ir = raiz.querySelector<HTMLElement>("#vf-ir"), repasar = aviso?.tipo === "mas";
      ir?.classList.toggle("gufa-secundario", repasar);
      if (ir) ir.textContent = t(repasar ? "evaluarte.vf.repasar" : "evaluarte.vf.ir");
    }
    const noSeSabe = `${t("evaluarte.regla.cuenta")} ${t("evaluarte.regla.sinAlcance")}`;
    if (combinada) estado.textContent = combinada.cubria ? `${t("evaluarte.regla.cuenta")} ${textoCombinada(t, combinada)}` : !combinada.evaluadas.length ? noSeSabe : `${textoTramo(t, "evaluarte.tramo.historica", combinada.evaluadas)}. ${textoCombinada(t, combinada)}`.trim();
    else if (historica) estado.textContent = historica.clases.length ? textoTramo(t, "evaluarte.tramo.historica", historica.clases) : sinAlcance({ sinCubre: true }, datos.avisoPrueba) ? noSeSabe : t("evaluarte.regla.cuenta");
    else if (porClases) estado.textContent = t("evaluarte.regla.porClases");
    else if (suspenso) estado.textContent = t("evaluarte.tramo.enSuspenso");
    else if (!falta.length) estado.textContent = antes ? `${regla.clases?.length && !entera ? aprobada : t("evaluarte.regla.cuenta")} ${sinAlcance(antes, datos.avisoPrueba) ? t("evaluarte.regla.sinAlcance") : t("evaluarte.regla.aprobadaAntes", { fecha: fecha(antes.fecha) })}` : aprobada;
    else {
      // «Para aprobar esta materia te falta:» y una lista con un link a cada cosa.
      const p = document.createElement("p");
      p.textContent = raiz.dataset.faltaTitulo ?? "";
      const ul = document.createElement("ul");
      const enlaces = [...(raiz.querySelector<HTMLTemplateElement>("template[data-falta-enlaces]")?.content.querySelectorAll("a") ?? [])];
      for (const f of falta) {
        const li = document.createElement("li");
        const enlace = enlaces.find((a) => a.dataset.falta === f)?.cloneNode(true);
        li.append(enlace ?? f);
        ul.append(li);
      }
      estado.replaceChildren(p, ul);
    }
    estado.classList.toggle("ok", listo);
    // Que aprobar esas clases no aprueba el tramo no vale para quien ya lo tiene aprobado.
    const nota = raiz.querySelector<HTMLElement>("#regla .gufa-tramo");
    if (nota) nota.hidden = conservaElTramo || !!conserva || !!entera;
    const intro = raiz.querySelector("#regla-intro");
    if (intro) intro.textContent = t(porClases || combinada ? "evaluarte.regla.introOpcional" : "evaluarte.regla.intro");
    // Quien ya aprobó lo ve primero, debajo del título; lo que falta va después de lo que se pide. Si pasa con la página
    // abierta, la caja se mueve vacía y el texto entra después: un lector de pantalla no dice lo que ya venía adentro.
    const titulo = raiz.querySelector("#regla-titulo");
    if (listo && titulo && titulo.nextElementSibling !== estado) {
      const texto = estado.textContent, aLaVista = !estado.hidden;
      if (aLaVista) estado.textContent = "";
      titulo.after(estado);
      if (aLaVista) setTimeout(() => void (estado.textContent ||= texto), 150);
    }
    estado.hidden = false;
  };

  // --- Casos: la confianza de cada pregunta y «Ya respondí», que muestra «Para comparar».
  const selectCaso = raiz.querySelector<HTMLSelectElement>("#lista-caso");
  for (const detalles of raiz.querySelectorAll<HTMLDetailsElement>(".gufa-caso")) {
    const id = detalles.dataset.caso!;
    const info = casos.find((c) => c.id === id);
    const radios = [...detalles.querySelectorAll<HTMLInputElement>(".gufa-confianza input[type=radio]")];
    const fieldset = detalles.querySelector<HTMLFieldSetElement>(".gufa-confianza")!;
    const comparar = detalles.querySelector<HTMLElement>("[data-comparar]")!;
    const aviso = detalles.querySelector<HTMLElement>("[data-estado-caso]")!;
    const preguntaDe = (r: HTMLInputElement) => Number(r.name.slice(r.name.lastIndexOf("-") + 1)); // <caso>-<pregunta>
    const elegidas = () => Array.from({ length: info?.preguntas ?? 0 }, (_, q) => {
      const r = radios.find((x) => preguntaDe(x) === q && x.checked);
      return r ? Number(r.value) : null;
    });
    // Si el borrador es de este caso, se ve como quedó.
    if (borrador.caso === id) {
      for (const r of radios) r.checked = borrador.confianza[preguntaDe(r)] === Number(r.value);
      if (borrador.confianza.length && borrador.confianza.every((c) => c !== null)) comparar.hidden = false;
    }
    fieldset.addEventListener("change", () => fieldset.removeAttribute("aria-invalid"));
    detalles.querySelector<HTMLButtonElement>("[data-revelar]")!.addEventListener("click", () => {
      const confianza = elegidas();
      const faltan = confianza.filter((c) => c === null).length;
      if (faltan) {
        fieldset.setAttribute("aria-invalid", "true");
        aviso.textContent = t("evaluarte.casos.faltaConfianza", { n: faltan });
        radios.find((r) => confianza[preguntaDe(r)] === null)?.focus();
        return;
      }
      elegirCaso(id);
      borrador.confianza = confianza;
      guardarBorrador();
      if (selectCaso) selectCaso.value = id;
      comparar.hidden = false;
      aviso.textContent = t("evaluarte.casos.revelado", { caso: id });
      comparar.querySelector<HTMLElement>("h4")?.setAttribute("tabindex", "-1");
      comparar.querySelector<HTMLElement>("h4")?.focus();
    });
  }

  // --- La lista, por intento.
  let refrescarHistorial = () => {};
  const lista = raiz.querySelector<HTMLElement>("#lista-cotejo");
  if (lista) {
    const casillas = [...lista.querySelectorAll<HTMLInputElement>("input[data-casilla]")];
    const frases = new Map([...lista.querySelectorAll<HTMLTextAreaElement>("textarea[data-frase]")].map((x) => [x.dataset.frase!, x]));
    const cuenta = lista.querySelector<HTMLElement>("#lista-cuenta")!;
    const guardado = lista.querySelector<HTMLElement>("#lista-guardado")!;
    const conFrase = (c: HTMLInputElement) => c.checked && (frases.get(c.dataset.casilla!)?.value.trim() ?? "") !== "";
    const cajaSueltas = lista.querySelector<HTMLElement>("#lista-sueltas")!;
    const mostrarSueltas = () => {
      cajaSueltas.querySelector("ul")!.replaceChildren(...(borrador.sueltas ?? []).map((x) => Object.assign(document.createElement("li"), { textContent: x })));
      const n = borrador.sueltas?.length ?? 0;
      cajaSueltas.querySelector("p")!.textContent = t("evaluarte.lista.sueltas", { n });
      cajaSueltas.querySelector("[data-nota]")!.textContent = t("evaluarte.lista.sueltasNota", { n });
      cajaSueltas.hidden = !borrador.sueltas?.length;
    };
    const contar = () => {
      const n = casillas.filter(conFrase).length;
      const sin = casillas.filter((c) => c.checked && !conFrase(c)).length;
      for (const c of casillas) c.closest("li")?.classList.toggle("sin-frase", c.checked && !conFrase(c));
      cuenta.textContent = t("evaluarte.lista.marcadas", { n, total: casillas.length }) + (sin ? ` ${t("evaluarte.lista.sinFrase", { n: sin })}` : "");
    };
    const enLista = (caso: string) => [...(selectCaso?.options ?? [])].some((o) => o.value === caso);
    const aBorrador = () => {
      borrador.marcadas = casillas.filter((c) => c.checked).map((c) => Number(c.dataset.casilla));
      borrador.frases = Object.fromEntries([...frases].map(([k, x]) => [k, x.value]).filter(([, v]) => v.trim()));
      // Un caso que esta página no muestra no está en la lista desplegable: el borrador sigue siendo de ese.
      if (selectCaso && selectCaso.value !== borrador.caso && (selectCaso.value || enLista(borrador.caso))) elegirCaso(selectCaso.value);
      guardarBorrador();
      contar();
    };
    /** El borrador, en la página. */
    const ponerBorrador = () => {
      for (const c of casillas) c.checked = borrador.marcadas.includes(Number(c.dataset.casilla));
      for (const [k, x] of frases) x.value = borrador.frases[k] ?? "";
      if (selectCaso) selectCaso.value = enLista(borrador.caso) ? borrador.caso : (selectCaso.options[0]?.value ?? "");
      mostrarSueltas();
      contar();
      mostrarApartes();
    };
    for (const c of casillas) c.addEventListener("change", aBorrador);
    for (const [k, x] of frases) {
      // Escribir la frase marca la casilla: es la evidencia de que se cumple.
      x.addEventListener("input", () => {
        const c = casillas.find((y) => y.dataset.casilla === k);
        if (c && x.value.trim() && !c.checked) c.checked = true;
        aBorrador();
      });
    }
    selectCaso?.addEventListener("change", aBorrador);

    /** Vacía la lista. «aca»: no se pudo guardar la marca que viaja, así que puede volver. «no»: además había algo que esta página no había visto, y se ve eso. */
    const vaciar = (alGuardar = false): "si" | "aca" | "no" => {
      // Las frases sin casilla no entran en el intento: siguen a la vista hasta que se vacíe la lista.
      const queda: Borrador = { ...VACIO, ...(alGuardar && borrador.sueltas?.length ? { sueltas: borrador.sueltas } : {}) };
      let como: "si" | "aca" | "no" = "si";
      try {
        borrador = suyo.vaciar(borrador, queda, alGuardar ? "intento" : undefined);
      } catch {
        // No hay lugar para la marca que viaja, o no hay localStorage: se vacía solo acá.
        como = suyo.cambio() ? "no" : "aca";
        if (como === "no") borrador = borradorDeHoy(); // Hay algo que esta página no había visto: no se borra, se ve.
        else {
          borrador = queda;
          suyo.vaciarAca(queda);
        }
        suyo.leido();
      }
      ponerBorrador();
      return como;
    };

    // Lo que quedó aparte: cambios que no se habían visto al vaciar o al escribir, de otro dispositivo o de otra pestaña, o lo que había en la lista al recuperarlos. El aviso no dice de dónde vienen: puede leerse en el mismo dispositivo que los hizo. Dice que se vació la lista solo si alguien la vació sin haberlos visto.
    const cajaApartes = lista.querySelector<HTMLElement>("#lista-apartes")!;
    const resolver = (hacer: () => void) => {
      guardado.textContent = "";
      try {
        hacer();
      } catch {
        guardado.textContent = t("guardar.errorSolo");
      }
      borrador = borradorDeHoy();
      suyo.leido();
      ponerBorrador();
      lista.querySelector<HTMLElement>("#lista-titulo")!.focus();
    };
    let dibujado = "";
    mostrarApartes = () => {
      let hay: Aparte[] = [];
      try {
        hay = suyo.apartes();
      } catch {
        // Sin localStorage no hay nada aparte.
      }
      const vacia = sinNada(borrador), como = JSON.stringify([vacia, hay.map((a) => [a.clave, a.vaciada])]);
      if (como === dibujado) return;
      dibujado = como;
      // Si el foco estaba en uno de estos botones, sigue en el mismo o, si ya no está, en el título.
      const con = cajaApartes.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.aparte : undefined;
      cajaApartes.replaceChildren(...hay.map((a, i) => {
        const textos = a.de === "lista" ? "cambiado" : "deOtro", caja = document.createElement("div"), p = document.createElement("p"), botones = document.createElement("p"), ul = document.createElement("ul");
        p.textContent = t(a.de === "lista" ? "evaluarte.lista.aparte.cambiado.texto" : `evaluarte.lista.aparte.${a.vaciada ? "vaciada" : "deOtro"}.${vacia ? "vacia" : "escrita"}`);
        // Las frases y, de lo que no tiene, el caso y las casillas: siempre se ve qué es.
        const { frases: dichas, marcadas, sueltas = [], caso } = a.borrador, rotulo = (n: number) => casillas.find((c) => c.dataset.casilla === String(n))?.closest("label")?.textContent?.trim() ?? "";
        const suyas = [...(caso ? [nombreCaso(caso)] : []), ...marcadas.filter((n) => !dichas[n]?.trim()).map(rotulo), ...Object.values(dichas), ...sueltas].filter((x) => x.trim());
        ul.id = `lista-aparte-${i}`;
        ul.replaceChildren(...suyas.map((x) => Object.assign(document.createElement("li"), { textContent: x })));
        const boton = (que: "poner" | "descartar", hacer: () => void) => {
          const b = Object.assign(document.createElement("button"), { type: "button", className: "gufa-boton gufa-secundario", textContent: t(`evaluarte.lista.aparte.${textos}.${que}`) });
          b.dataset.aparte = `${que} ${a.clave}`;
          b.setAttribute("aria-describedby", ul.id);
          b.addEventListener("click", () => resolver(hacer));
          return b;
        };
        botones.className = "gufa-botones";
        botones.append(boton("poner", () => void suyo.recuperar(a, borrador)), boton("descartar", () => suyo.descartar(a)));
        caja.className = "gufa-aparte";
        caja.append(p, ul, botones);
        return caja;
      }));
      if (con) ([...cajaApartes.querySelectorAll<HTMLElement>("button")].find((b) => b.dataset.aparte === con) ?? lista.querySelector<HTMLElement>("#lista-titulo")!).focus();
    };

    // Si la llave u otra pestaña cambió el borrador, se ve como quedó. Con el foco en la lista espera: no se saca nada de abajo de
    // las manos de quien escribe, y si sigue escribiendo, lo suyo queda en la lista y lo otro, aparte. Al volver a la pestaña no espera.
    const ponerAlDia = (vuelve = false) => {
      if (!suyo.cambio()) return mostrarApartes();
      if (!vuelve && document.activeElement instanceof HTMLElement && document.activeElement.matches("#lista-cotejo :is(input, textarea, select)")) return;
      borrador = borradorDeHoy();
      suyo.leido();
      ponerBorrador();
    };
    // Al pasar a otra parte de la página, y no a un botón de la lista: «Guardar» y «Vaciar» trabajan con lo que se ve.
    lista.addEventListener("focusout", (e) => e.relatedTarget instanceof Node && !lista.contains(e.relatedTarget) && setTimeout(ponerAlDia));
    document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && ponerAlDia(true));
    addEventListener("gufa:avance", () => ponerAlDia());
    addEventListener("storage", (e) => (e.key === null || e.key.startsWith(claveEvaluacion(ambito, materia))) && ponerAlDia());
    lista.querySelector<HTMLButtonElement>("#lista-vaciar")!.addEventListener("click", () => {
      const como = vaciar();
      guardado.textContent = como === "si" ? "" : t(como === "aca" ? "evaluarte.lista.vaciadaSoloAca" : "guardar.errorSolo");
    });

    // El resultado del último intento y la lista de intentos.
    const resultado = lista.querySelector<HTMLElement>("#lista-resultado")!;
    /** El nivel de un criterio en un intento. Si después se le sumaron casillas, lo dice en su lugar; si no se sabe cuántas, una raya. */
    const textoNivel = (i: IntentoLista, c: ReglaEvaluacion["criterios"][number], n: number) => {
      const sumadas = i.cambiados?.[n];
      if (sumadas === undefined) return t(`evaluarte.lista.nivel.${nivelDeCriterio(c, i.casillas)}`);
      return sumadas ? `${sumadas === "nuevo" ? t("evaluarte.lista.criterioNuevo") : t("evaluarte.lista.cambio", { n: sumadas })}${yaAprobo ? ` ${t("evaluarte.lista.cambioAprobado")}` : ""}` : "—";
    };
    /** El aviso de la versión del caso de un intento, o vacío. */
    const textoConsigna = (i: IntentoLista) => {
      const cual = avisoDeConsigna(regla, i);
      return cual ? t(`evaluarte.lista.${cual}`) : "";
    };
    const mostrarResultado = (i: IntentoLista) => {
      refrescarResultado = () => mostrarResultado(i);
      lista.querySelector("#lista-resultado-titulo")!.textContent = t("evaluarte.lista.resultado", { caso: nombreCaso(i.caso), fecha: fecha(i.fecha) });
      const aviso = lista.querySelector<HTMLElement>("#lista-resultado-aviso")!;
      aviso.textContent = textoConsigna(i);
      aviso.hidden = !aviso.textContent;
      const cuerpo = lista.querySelector<HTMLElement>("#lista-niveles")!;
      cuerpo.replaceChildren(
        ...(regla?.criterios ?? []).map((c, n) => {
          const tr = document.createElement("tr");
          const th = document.createElement("th");
          th.scope = "row";
          th.textContent = titulos[n] ?? String(n + 1);
          if (regla!.esenciales.includes(n)) {
            const marca = document.createElement("span");
            marca.className = "gufa-etiqueta gufa-esencial";
            marca.textContent = t("evaluarte.lista.esencial");
            th.append(" ", marca);
          }
          if (regla!.fuera?.includes(n)) {
            const marca = document.createElement("span");
            marca.className = "gufa-etiqueta";
            marca.textContent = t("evaluarte.lista.fuera");
            th.append(" ", marca);
          }
          const nivel = document.createElement("td");
          nivel.textContent = textoNivel(i, c, n);
          const conf = document.createElement("td");
          conf.textContent = i.confianza[n] ? String(i.confianza[n]) : "—";
          tr.append(th, nivel, conf);
          return tr;
        }),
      );
      const veredicto = lista.querySelector<HTMLElement>("#lista-resultado-veredicto")!;
      veredicto.textContent =
        regla && regla.esenciales.length && !regla.esenciales.some((n) => i.cambiados && n in i.cambiados)
          ? intentoSuficiente(regla, i)
            ? t("evaluarte.lista.suficiente")
            : regla.fuera?.length && intentoSuficienteEnLoDado(regla, i)
              ? t("evaluarte.lista.suficienteParcial")
              : t("evaluarte.lista.insuficiente")
          : "";
      resultado.hidden = false;
    };
    const mostrarHistorial = () => {
      const todos = [...new Map(intentosDeHoy(regla, intentosListaLocales(ambito, materia)).map((i) => [i.id, i])).values()].sort((a, b) => a.fecha.localeCompare(b.fecha));
      const ul = lista.querySelector<HTMLElement>("#lista-intentos")!;
      ul.replaceChildren(
        ...[...todos].reverse().map((i) => {
          const li = document.createElement("li");
          // Los que cambiaron después no figuran ni logrados ni en falta.
          const total = regla?.esenciales.filter((e) => !(i.cambiados && e in i.cambiados)).length ?? 0;
          const n = regla ? regla.esenciales.filter((e) => regla.criterios[e] && !(i.cambiados && e in i.cambiados) && nivelDeCriterio(regla.criterios[e], i.casillas) !== "todavia-no").length : 0;
          li.textContent = t("evaluarte.lista.intento", { caso: nombreCaso(i.caso), fecha: fecha(i.fecha), n, total }) + (textoConsigna(i) && ` ${textoConsigna(i)}`);
          return li;
        }),
      );
      lista.querySelector<HTMLElement>("#lista-historial")!.hidden = todos.length === 0;
      return todos;
    };

    lista.querySelector<HTMLButtonElement>("#lista-guardar")!.addEventListener("click", () => {
      const caso = selectCaso?.value ?? "practica";
      if (!caso) {
        guardado.textContent = t("evaluarte.lista.faltaCaso");
        selectCaso?.focus();
        return;
      }
      const marcadasAhora = casillas.filter((c) => c.checked);
      if (!marcadasAhora.some(conFrase)) {
        guardado.textContent = t("evaluarte.lista.nada");
        return;
      }
      const intento: IntentoLista = {
        // Si una parte se escribió con otra evaluación, o no se sabe con cuál, el intento no dice qué midió.
        id: idConVersion(idConConsigna(idConMedida(nuevoId(), midioDe(borrador) === midio ? midio : undefined), consignaPara(caso)), regla),
        caso,
        fecha: new Date().toISOString(),
        casillas: Object.fromEntries(marcadasAhora.map((c) => [c.dataset.casilla!, frases.get(c.dataset.casilla!)?.value.trim() ?? ""])),
        confianza: borrador.caso === caso ? borrador.confianza : [],
        ...(regla ? { cubre: cubreDe(regla) } : {}),
      };
      if (!guardarIntentosLocales(ambito, materia, [intento], regla)) {
        // Cada letra se guarda sola: casi siempre lo escrito ya está a salvo. Si tampoco entró, hay que copiarlo.
        guardado.textContent = t(suyo.aSalvo(borrador) ? "evaluarte.lista.intentoNoGuardado.borradorGuardado" : "evaluarte.lista.intentoNoGuardado.borradorSinGuardar");
        return;
      }
      const como = vaciar(true);
      mostrarResultado(intento);
      mostrarHistorial();
      mostrarEstado();
      resultado.focus();
      guardado.textContent = t(como === "aca" ? "evaluarte.lista.guardadoSinVaciar" : "evaluarte.lista.guardadoLocal");
    });

    ponerBorrador();
    const previos = mostrarHistorial();
    if (previos.length) mostrarResultado(previos.at(-1)!);
    refrescarHistorial = () => void mostrarHistorial();
  }

  // Si la llave trajo algo de otro dispositivo, se vuelve a mirar.
  addEventListener("gufa:avance", () => {
    refrescarHistorial();
    mostrarEstado();
  });
  mostrarEstado();

  // Un enlace a un caso (#caso-A2, desde «Para repasar hoy» en Mi avance) lo abre.
  const abrirCaso = () => {
    const d = location.hash.startsWith("#caso-") ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
    if (d instanceof HTMLDetailsElement && raiz.contains(d)) {
      d.open = true;
      d.scrollIntoView({ block: "start" });
    }
  };
  abrirCaso();
  addEventListener("hashchange", abrirCaso);

  const ultimo = raiz.querySelector<HTMLElement>("#vf-ultimo");
  const intento = intentosLocales(ambito, materia).at(-1);
  if (ultimo && intento) {
    ultimo.textContent = textoIntento(intento, idioma, t);
    ultimo.hidden = false;
  }
}
