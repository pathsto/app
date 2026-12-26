// El buscador de /explorar/ en el navegador. No baja nada del índice hasta que alguien lo usa: al enfocar el campo se trae
// Pagefind y su tabla de contenido, y con cada búsqueda, solo los trozos de esas palabras y los resultados que se ven.
import { encontroLoPedido, escribirBusqueda, esTipo, leerBusqueda, palabrasDe, type Busqueda, type Tipo } from "./explorar-registro.ts";

interface Datos {
  url: string;
  excerpt: string;
  content: string;
  /** Qué palabras de content coincidieron, por su posición. */
  locations: number[];
  meta: Record<string, string | undefined>;
}
interface Resultado {
  results: { data: () => Promise<Datos> }[];
  totalFilters: { tipo?: Record<string, number> };
}
interface Buscador {
  init: () => Promise<void>;
  filters: () => Promise<unknown>;
  search: (q: string | null, opciones: { filters: Record<string, string>; sort?: Record<string, string> }) => Promise<Resultado>;
}

/** Cuántos resultados se ven por vez: cada uno es un archivo que se baja. */
const TANDA = 10;
/** Más peso a la palabra pedida que a las que solo empiezan igual («probar» y «probabilidad»). */
const RANKING = { termSimilarity: 3 };
const ESPERA_AL_ESCRIBIR = 250;
const ESPERA_MAXIMA = 20_000;

export function iniciarExplorar(raiz: HTMLElement) {
  const uno = <E extends HTMLElement>(s: string) => raiz.querySelector<E>(s)!;
  const textos = JSON.parse(raiz.dataset.textos!) as { tipos: Record<string, string>; buscando: string; encontrados: Record<string, string>; original: string; borrador: string };
  const form = uno<HTMLFormElement>("form");
  const campo = uno<HTMLInputElement>("input[type=search]");
  const estado = uno("[data-estado]");
  const lista = uno("[data-lista]");
  const mas = uno<HTMLButtonElement>("[data-mas]");
  const cajas = { resultados: uno("[data-resultados]"), nada: uno("[data-nada]"), error: uno("[data-error]"), recorrer: uno("[data-recorrer]") };
  const plantilla = uno<HTMLTemplateElement>("[data-plantilla]");
  const cuantos = [...raiz.querySelectorAll<HTMLElement>("[data-cuantos]")];
  const totales = new Map(cuantos.map((x) => [x, x.textContent]));
  const reglas = new Intl.PluralRules(document.documentElement.lang);

  let buscador: Promise<Buscador> | undefined;
  let intentos = 0;
  /** Trae Pagefind una vez. Si falla, la próxima lo pide de nuevo, con otra dirección: el navegador recuerda la que falló. */
  function traer(): Promise<Buscador> {
    return (buscador ??= (async () => {
      const url = `${raiz.dataset.indice}pagefind.js${intentos ? `?r=${intentos}` : ""}`;
      const pagefind = (await import(/* @vite-ignore */ url)) as { createInstance: (o: object) => Buscador };
      // Sin su worker: es otro archivo con el mismo código, y con este índice buscar lleva milésimas (docs/explorar.md).
      const nuevo = pagefind.createInstance({ noWorker: true, baseUrl: "/", excerptLength: 24, ranking: RANKING });
      await nuevo.init();
      await nuevo.filters(); // sin esto, las cuentas por tipo no vienen hasta elegir uno
      return nuevo;
    })().catch((e) => {
      olvidar();
      throw e;
    }));
  }
  const olvidar = () => {
    buscador = undefined;
    intentos++;
  };
  const conTope = <X>(p: Promise<X>) =>
    new Promise<X>((si, no) => {
      const reloj = setTimeout(() => no(new Error("el buscador no contestó")), ESPERA_MAXIMA);
      p.then(si, no).finally(() => clearTimeout(reloj));
    });

  const mostrar = (cual: keyof typeof cajas) => {
    for (const [k, caja] of Object.entries(cajas)) caja.hidden = k !== cual;
  };
  const pedida = (): Busqueda => {
    const tipo = new FormData(form).get("tipo");
    return { q: campo.value.trim(), tipo: esTipo(tipo) ? tipo : null };
  };

  function dibujar(d: Datos, conExtracto: boolean): HTMLElement {
    const li = (plantilla.content.cloneNode(true) as DocumentFragment).firstElementChild as HTMLElement;
    const poner = (s: string, texto?: string) => {
      const el = li.querySelector<HTMLElement>(s)!;
      el.textContent = texto ?? "";
      el.hidden = !texto;
    };
    const enlace = li.querySelector<HTMLAnchorElement>("[data-titulo]")!;
    enlace.href = d.url;
    enlace.textContent = d.meta.title ?? d.url;
    poner("[data-tipo]", textos.tipos[d.meta.tipo ?? ""]);
    poner("[data-lugar]", d.meta.lugar);
    poner("[data-borrador]", d.meta.borrador && textos.borrador);
    if (d.meta.capacidad) {
      // El objetivo de un camino es una frase entera; en lo demás es una lista de verbos, que pide su rótulo.
      li.querySelector<HTMLElement>("[data-capacidad] strong")!.hidden = d.meta.tipo === "camino";
      poner("[data-capacidad] span", d.meta.capacidad);
      li.querySelector<HTMLElement>("[data-capacidad]")!.hidden = false;
    }
    if (d.meta.lengua) {
      poner("[data-original]", textos.original);
      for (const el of li.querySelectorAll<HTMLElement>("[data-titulo], [data-capacidad] span, [data-extracto]")) el.lang = d.meta.lengua;
    }
    if (conExtracto) {
      const extracto = li.querySelector<HTMLElement>("[data-extracto]")!;
      extracto.innerHTML = d.excerpt; // Pagefind escapa el texto y solo agrega <mark>
      const texto = extracto.textContent!.replace(/^…|…$/g, "").trim();
      const repetido = !!d.meta.capacidad && (texto.startsWith(d.meta.capacidad.slice(0, 60)) || d.meta.capacidad.includes(texto));
      extracto.hidden = repetido || !extracto.querySelector("mark");
    }
    return li;
  }

  let turno = 0;
  let pendientes: Resultado["results"] = [];
  const bajarTanda = () => conTope(Promise.all(pendientes.slice(0, TANDA).map((r) => r.data())));
  function agregar(datos: Datos[], conExtracto: boolean): HTMLElement | undefined {
    pendientes = pendientes.slice(TANDA);
    const filas = datos.map((d) => dibujar(d, conExtracto));
    lista.append(...filas);
    mas.hidden = !pendientes.length;
    return filas[0];
  }
  /** Las palabras que coincidieron en un resultado, más las de sus datos, que también se buscan. */
  const halladas = (d: Datos) => {
    const palabras = d.content.split(/\s+/);
    return [...d.locations.map((i) => palabras[i] ?? ""), d.meta.title ?? "", d.meta.lugar ?? "", d.meta.capacidad ?? ""];
  };

  function fallo(mio: number) {
    if (mio !== turno) return;
    olvidar();
    estado.textContent = "";
    mostrar("error");
  }

  async function buscar() {
    const mio = ++turno;
    const { q, tipo } = pedida();
    history.replaceState(history.state, "", escribirBusqueda({ q, tipo }) || location.pathname + location.search);
    if (!q && !tipo) {
      estado.textContent = "";
      for (const [x, n] of totales) x.textContent = n;
      return mostrar("recorrer");
    }
    estado.textContent = textos.buscando;
    try {
      const pagefind = await conTope(traer());
      if (mio !== turno) return;
      const palabras = q && palabrasDe(q, document.documentElement.lang);
      // Sin palabras, todo lo de ese tipo en el orden de los planes.
      const r = await conTope(pagefind.search(palabras || null, { filters: tipo ? { tipo } : {}, ...(q ? {} : { sort: { orden: "asc" } }) }));
      if (mio !== turno) return;
      pendientes = r.results;
      const datos = await bajarTanda();
      if (mio !== turno) return;
      const sirve = datos.length > 0 && (!q || encontroLoPedido(palabras, datos.flatMap(halladas)));
      // Pagefind no avisa si no pudo bajar un trozo del índice: da cero resultados. Antes de decir que no hay, se comprueba.
      if (!datos.length && !(await fetch(`${raiz.dataset.indice}pagefind-entry.json`, { cache: "no-store" })).ok) throw new Error("sin índice");
      if (mio !== turno) return;
      const n = sirve ? r.results.length : 0;
      const porTipo = q ? (sirve || !datos.length ? (r.totalFilters.tipo ?? {}) : {}) : null;
      const total = porTipo && Object.values(porTipo).reduce((a, b) => a + b, 0);
      for (const x of cuantos) x.textContent = porTipo ? String(x.dataset.cuantos ? (porTipo[x.dataset.cuantos] ?? 0) : total) : totales.get(x)!;
      lista.replaceChildren();
      if (n) agregar(datos, !!q);
      else {
        const enOtros = !!tipo && !!total;
        uno("[data-nada-ayuda]").hidden = enOtros;
        uno("[data-nada-tipo]").hidden = uno("[data-todos]").hidden = !enOtros;
      }
      mostrar(n ? "resultados" : "nada");
      estado.textContent = (textos.encontrados[reglas.select(n)] ?? textos.encontrados.other).replace("{n}", String(n));
    } catch {
      fallo(mio);
    }
  }

  const elegir = (tipo: Tipo | null) => (form.elements.namedItem("tipo") as RadioNodeList).value = tipo ?? "";
  let reloj: ReturnType<typeof setTimeout> | undefined;
  const yaMismo = () => {
    clearTimeout(reloj);
    void buscar();
  };
  campo.addEventListener("focus", () => void traer().catch(() => {}), { once: true });
  campo.addEventListener("input", () => {
    clearTimeout(reloj);
    reloj = setTimeout(buscar, ESPERA_AL_ESCRIBIR);
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    clearTimeout(reloj);
    // Con el teclado del celu abierto, lo encontrado queda tapado: al buscar se cierra y se muestra desde la cuenta.
    void buscar().then(() => {
      if (estado.getBoundingClientRect().bottom < innerHeight * 0.75) return;
      campo.blur();
      estado.scrollIntoView({ block: "start" });
    });
  });
  for (const radio of form.querySelectorAll("input[type=radio]")) radio.addEventListener("change", yaMismo);
  uno("[data-reintentar]").addEventListener("click", () => {
    campo.focus(); // el botón se esconde: que el foco no se pierda
    yaMismo();
  });
  uno("[data-todos]").addEventListener("click", () => {
    elegir(null);
    campo.focus();
    yaMismo();
  });
  mas.addEventListener("click", async () => {
    const mio = turno;
    try {
      const datos = await bajarTanda();
      if (mio !== turno) return;
      // El foco va al primero de los nuevos: el botón queda más abajo o desaparece.
      agregar(datos, !!campo.value.trim())?.querySelector("a")?.focus();
    } catch {
      fallo(mio);
    }
  });

  const desdeLaDireccion = () => {
    const { q, tipo } = leerBusqueda(location.hash);
    campo.value = q;
    elegir(tipo);
    yaMismo();
  };
  // Un ancla de la página («Ir al contenido») no es una búsqueda vacía.
  const esBusqueda = () => /^#(q|tipo)=/.test(location.hash);
  addEventListener("hashchange", () => (esBusqueda() || !location.hash) && desdeLaDireccion());
  if (esBusqueda()) desdeLaDireccion();
}
