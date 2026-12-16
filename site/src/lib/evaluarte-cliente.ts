// La sección «Evaluarte» de la página de una materia, en el navegador: los casos (con «Para comparar» oculto hasta que
// quien estudia dice que respondió y la confianza anotada antes), la lista que se guarda por intento (caso, fecha, la
// frase de cada casilla y la confianza), el último intento del verdadero o falso, copiar el examinador y si la materia ya
// cuenta como aprobada para vos (con las pruebas de los desafíos que marcó en la página de cada uno).
// Todo queda en este navegador; con sesión, cada intento de la lista va también a la cuenta (POST /api/intentos). Lo que
// se guardó sin cuenta se suma al entrar (avance-cliente.ts).
import { api, ErrorApi, yo } from "./api";
import { tPagina, prefijoPagina } from "./textos";
import { faltaParaAprobar, intentoSuficiente, intentoSuficienteEnLoDado, leerIntento, leerPruebaDesafio, nivelDeCriterio, textoTramo, usaEvaluacion, type IntentoLista, type PruebaDesafio, type ReglaEvaluacion } from "./aprobacion";
import { pruebasLocales, type PruebaDeCuenta } from "./desafio-cliente";

/** Dónde guarda este navegador lo de la evaluación de una materia: gufa:<ámbito>:<materia>/evaluacion[:parte]. */
export const claveEvaluacion = (ambito: string, materia: string, parte?: string) => `gufa:${ambito}:${materia}/evaluacion${parte ? `:${parte}` : ""}`;

export interface Intento {
  fecha: string;
  puntaje: number;
  total: number;
  aprueba: number;
  aprobado: boolean;
  /** Si fue una prueba de lo enseñado hasta ahora, sin todos los criterios: no aprueba. */
  parcial?: boolean;
}

/** Cuántos intentos de la lista guarda este navegador por materia. */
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

/** Si este navegador tiene algún intento aprobado del verdadero o falso. */
export const vfAprobadoLocal = (ambito: string, materia: string) => intentosLocales(ambito, materia).some((i) => i.aprobado);

/** Los intentos de la lista guardados en este navegador, del más viejo al último. */
export function intentosListaLocales(ambito: string, materia: string): IntentoLista[] {
  const v = leerJson(claveEvaluacion(ambito, materia, "intentos")) as { intentos?: unknown } | null;
  return Array.isArray(v?.intentos) ? v.intentos.map(leerIntento).filter((i): i is IntentoLista => i !== null) : [];
}

/** Suma intentos a los de este navegador, sin repetir ids. */
export function guardarIntentosLocales(ambito: string, materia: string, nuevos: IntentoLista[]) {
  const todos = new Map(intentosListaLocales(ambito, materia).map((i) => [i.id, i]));
  for (const i of nuevos) if (!todos.has(i.id)) todos.set(i.id, i);
  const lista = [...todos.values()].sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(-INTENTOS_LISTA);
  escribir(claveEvaluacion(ambito, materia, "intentos"), { intentos: lista });
}

/** El texto de un intento: «Tu último intento, el 15 de diciembre: 17 de 20, aprobado.» */
export function textoIntento(i: Intento, idioma: string, t = tPagina()): string {
  const fecha = new Intl.DateTimeFormat(idioma, { dateStyle: "long" }).format(new Date(i.fecha));
  return t(i.parcial ? "vf.ultimo.parcial" : i.aprobado ? "vf.ultimo.aprobado" : "vf.ultimo.todaviaNo", { fecha, puntaje: i.puntaje, total: i.total });
}

/** Un id para un intento, que no se repita entre navegadores. */
const nuevoId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);

async function copiar(texto: string, area: HTMLTextAreaElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    // Sin permiso para el portapapeles: se selecciona el texto y se prueba a la vieja usanza.
    area.focus();
    area.select();
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    }
  }
}

/** Lo que va armando quien estudia antes de guardar el intento: el caso, la confianza y las casillas con su frase. */
interface Borrador {
  caso: string;
  confianza: (number | null)[];
  marcadas: number[];
  frases: Record<string, string>;
}

export function iniciarEvaluarte(raiz: HTMLElement) {
  const t = tPagina();
  const idioma = document.documentElement.lang || "es";
  const { ambito, materia, version } = raiz.dataset as Record<string, string>;
  const regla: ReglaEvaluacion | undefined = raiz.dataset.regla ? JSON.parse(raiz.dataset.regla) : undefined;
  const casos: { id: string; preguntas: number; de?: string }[] = JSON.parse(raiz.dataset.casos ?? "[]");
  const titulos: string[] = JSON.parse(raiz.dataset.criterios ?? "[]");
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
  const claveBorrador = claveEvaluacion(ambito, materia, "borrador");
  const leerBorrador = (): Borrador => {
    const v = leerJson(claveBorrador) as Partial<Borrador> | null;
    const b: Borrador = {
      caso: typeof v?.caso === "string" ? v.caso : "",
      confianza: Array.isArray(v?.confianza) ? v.confianza.map((c) => (Number.isInteger(c) ? (c as number) : null)) : [],
      marcadas: Array.isArray(v?.marcadas) ? v.marcadas.filter((x) => Number.isInteger(x)) : [],
      frases: v?.frases && typeof v.frases === "object" ? (v.frases as Record<string, string>) : {},
    };
    const vieja = leerJson(claveEvaluacion(ambito, materia, "lista"));
    if (Array.isArray(vieja)) {
      b.marcadas = [...new Set([...b.marcadas, ...vieja.filter((x) => Number.isInteger(x))])];
      escribir(claveBorrador, b);
      escribir(claveEvaluacion(ambito, materia, "lista"), null);
    }
    return b;
  };
  let borrador = leerBorrador();
  const guardarBorrador = () => {
    const vacio = !borrador.caso && !borrador.marcadas.length && !Object.values(borrador.frases).some((f) => f.trim());
    escribir(claveBorrador, vacio ? null : borrador);
  };

  // --- Si ya cuenta como aprobada para vos: con lo de este navegador y, con sesión, lo de la cuenta.
  const estado = raiz.querySelector<HTMLElement>("#evaluarte-estado");
  let deCuenta: { vf: boolean; intentos: IntentoLista[]; desafios: PruebaDesafio[] } = { vf: false, intentos: [], desafios: [] };
  const mostrarEstado = () => {
    if (!estado || !usaEvaluacion(regla)) return;
    const intentos = [...intentosListaLocales(ambito, materia), ...deCuenta.intentos];
    const desafios = [...pruebasLocales(ambito, materia), ...deCuenta.desafios];
    const falta = faltaParaAprobar(regla, { verdaderoFalso: vfAprobadoLocal(ambito, materia) || deCuenta.vf, intentos, desafios });
    // Con un tramo, cumplir la regla aprueba esas clases y no la materia entera.
    const aprobada = regla.clases?.length ? textoTramo(t, "evaluarte.tramo.aprobada", regla.clases) : t("evaluarte.regla.aprobada");
    if (!falta.length) estado.textContent = aprobada;
    else {
      // «Para aprobar esta materia te falta:» y una lista con un link a cada cosa.
      const links: Record<string, { texto: string; href: string }> = JSON.parse(raiz.dataset.falta ?? "{}");
      const p = document.createElement("p");
      p.textContent = raiz.dataset.faltaTitulo ?? "";
      const ul = document.createElement("ul");
      // Los desafíos: un enlace a cada uno que todavía no tiene las pruebas marcadas.
      const paginas: { numero: number; texto: string; href: string }[] = JSON.parse(raiz.dataset.desafios ?? "[]");
      const pendientes = paginas.filter((d) => !desafios.some((p) => p.desafio === d.numero));
      for (const f of falta) {
        const li = document.createElement("li");
        if (f === "desafios" && pendientes.length) {
          li.append(`${links[f]?.texto ?? f}: `);
          pendientes.forEach((d, i) => {
            const a = document.createElement("a");
            a.href = d.href;
            a.textContent = d.texto;
            li.append(...(i ? [", ", a] : [a]));
          });
        } else {
          const a = document.createElement("a");
          a.href = links[f]?.href ?? "#";
          a.textContent = links[f]?.texto ?? f;
          li.append(a);
        }
        ul.append(li);
      }
      estado.replaceChildren(p, ul);
    }
    estado.classList.toggle("ok", falta.length === 0);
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
    const elegidas = () => Array.from({ length: info?.preguntas ?? 0 }, (_, q) => {
      const r = radios.find((x) => Number(x.dataset.pregunta) === q && x.checked);
      return r ? Number(r.value) : null;
    });
    // Si el borrador es de este caso, se ve como quedó.
    if (borrador.caso === id) {
      for (const r of radios) r.checked = borrador.confianza[Number(r.dataset.pregunta)] === Number(r.value);
      if (borrador.confianza.length && borrador.confianza.every((c) => c !== null)) comparar.hidden = false;
    }
    fieldset.addEventListener("change", () => fieldset.removeAttribute("aria-invalid"));
    detalles.querySelector<HTMLButtonElement>("[data-revelar]")!.addEventListener("click", () => {
      const confianza = elegidas();
      const faltan = confianza.filter((c) => c === null).length;
      if (faltan) {
        fieldset.setAttribute("aria-invalid", "true");
        aviso.textContent = t("evaluarte.casos.faltaConfianza", { n: faltan });
        radios.find((r) => confianza[Number(r.dataset.pregunta)] === null)?.focus();
        return;
      }
      borrador = { ...borrador, caso: id, confianza };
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
    const contar = () => {
      const n = casillas.filter(conFrase).length;
      const sin = casillas.filter((c) => c.checked && !conFrase(c)).length;
      for (const c of casillas) c.closest("li")?.classList.toggle("sin-frase", c.checked && !conFrase(c));
      cuenta.textContent = t("evaluarte.lista.marcadas", { n, total: casillas.length }) + (sin ? ` ${t("evaluarte.lista.sinFrase", { n: sin })}` : "");
    };
    const aBorrador = () => {
      borrador.marcadas = casillas.filter((c) => c.checked).map((c) => Number(c.dataset.casilla));
      borrador.frases = Object.fromEntries([...frases].map(([k, x]) => [k, x.value]).filter(([, v]) => v.trim()));
      if (selectCaso) borrador.caso = selectCaso.value;
      guardarBorrador();
      contar();
    };
    const marcadas = new Set(borrador.marcadas);
    for (const c of casillas) {
      c.checked = marcadas.has(Number(c.dataset.casilla));
      c.addEventListener("change", aBorrador);
    }
    for (const [k, x] of frases) {
      x.value = borrador.frases[k] ?? "";
      // Escribir la frase marca la casilla: es la evidencia de que se cumple.
      x.addEventListener("input", () => {
        const c = casillas.find((y) => y.dataset.casilla === k);
        if (c && x.value.trim() && !c.checked) c.checked = true;
        aBorrador();
      });
    }
    if (selectCaso) {
      if ([...selectCaso.options].some((o) => o.value === borrador.caso)) selectCaso.value = borrador.caso;
      selectCaso.addEventListener("change", aBorrador);
    }

    const vaciar = () => {
      for (const c of casillas) c.checked = false;
      for (const x of frases.values()) x.value = "";
      borrador = { caso: "", confianza: [], marcadas: [], frases: {} };
      if (selectCaso) selectCaso.value = selectCaso.options[0]?.value ?? "";
      guardarBorrador();
      contar();
    };
    lista.querySelector<HTMLButtonElement>("#lista-vaciar")!.addEventListener("click", () => {
      vaciar();
      guardado.textContent = "";
    });

    // El resultado del último intento y la lista de intentos.
    const resultado = lista.querySelector<HTMLElement>("#lista-resultado")!;
    const mostrarResultado = (i: IntentoLista) => {
      lista.querySelector("#lista-resultado-titulo")!.textContent = t("evaluarte.lista.resultado", { caso: nombreCaso(i.caso), fecha: fecha(i.fecha) });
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
          nivel.textContent = t(`evaluarte.lista.nivel.${nivelDeCriterio(c, i.casillas)}`);
          const conf = document.createElement("td");
          conf.textContent = i.confianza[n] ? String(i.confianza[n]) : "—";
          tr.append(th, nivel, conf);
          return tr;
        }),
      );
      const veredicto = lista.querySelector<HTMLElement>("#lista-resultado-veredicto")!;
      veredicto.textContent =
        regla && regla.esenciales.length
          ? intentoSuficiente(regla, i)
            ? t("evaluarte.lista.suficiente")
            : regla.fuera?.length && intentoSuficienteEnLoDado(regla, i)
              ? t("evaluarte.lista.suficienteParcial")
              : t("evaluarte.lista.insuficiente")
          : "";
      resultado.hidden = false;
    };
    const mostrarHistorial = () => {
      const todos = [...new Map([...deCuenta.intentos, ...intentosListaLocales(ambito, materia)].map((i) => [i.id, i])).values()].sort((a, b) => a.fecha.localeCompare(b.fecha));
      const ul = lista.querySelector<HTMLElement>("#lista-intentos")!;
      const total = regla?.esenciales.length ?? 0;
      ul.replaceChildren(
        ...[...todos].reverse().map((i) => {
          const li = document.createElement("li");
          const n = regla ? regla.esenciales.filter((e) => regla.criterios[e] && nivelDeCriterio(regla.criterios[e], i.casillas) !== "todavia-no").length : 0;
          li.textContent = t("evaluarte.lista.intento", { caso: nombreCaso(i.caso), fecha: fecha(i.fecha), n, total });
          return li;
        }),
      );
      lista.querySelector<HTMLElement>("#lista-historial")!.hidden = todos.length === 0;
      return todos;
    };

    lista.querySelector<HTMLButtonElement>("#lista-guardar")!.addEventListener("click", async () => {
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
        id: nuevoId(),
        caso,
        fecha: new Date().toISOString(),
        casillas: Object.fromEntries(marcadasAhora.map((c) => [c.dataset.casilla!, frases.get(c.dataset.casilla!)?.value.trim() ?? ""])),
        confianza: borrador.caso === caso ? borrador.confianza : [],
      };
      guardarIntentosLocales(ambito, materia, [intento]);
      vaciar();
      mostrarResultado(intento);
      mostrarHistorial();
      mostrarEstado();
      resultado.focus();
      const alumno = await yo();
      if (!alumno) {
        guardado.innerHTML = t("evaluarte.lista.guardadoLocal", { href: `${prefijoPagina()}/entrar/?volver=${encodeURIComponent(location.pathname)}` });
        return;
      }
      try {
        await api("/intentos", { body: { carrera: ambito, materia, version, ...intento } });
        guardado.textContent = t("evaluarte.lista.guardadoCuenta");
      } catch (e) {
        guardado.textContent = t("evaluarte.lista.noGuardado", { msg: e instanceof ErrorApi || e instanceof Error ? e.message : String(e) });
      }
    });

    contar();
    const previos = mostrarHistorial();
    if (previos.length) mostrarResultado(previos.at(-1)!);
    refrescarHistorial = () => void mostrarHistorial();
  }

  // Con sesión, también los intentos y el verdadero o falso de la cuenta.
  if (usaEvaluacion(regla))
    void (async () => {
      if (!(await yo())) return;
      try {
        const ev = await api<{ verdaderoFalso: { carrera: string; materia: string }[]; intentos: (IntentoLista & { carrera: string; materia: string })[]; desafios?: PruebaDeCuenta[] }>(
          "/evaluaciones",
        );
        deCuenta = {
          vf: ev.verdaderoFalso.some((x) => x.carrera === ambito && x.materia === materia),
          intentos: ev.intentos.filter((x) => x.carrera === ambito && x.materia === materia).map(leerIntento).filter((x): x is IntentoLista => x !== null),
          desafios: (ev.desafios ?? []).filter((x) => x.carrera === ambito && x.materia === materia).map(leerPruebaDesafio).filter((x): x is PruebaDesafio => x !== null),
        };
        refrescarHistorial();
        mostrarEstado();
      } catch {
        // Sin la cuenta se ve lo de este navegador.
      }
    })();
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
