// Las pruebas de los desafíos, en el navegador: quien estudia corre el desafío en su máquina y marca en la página del
// desafío que pasó las pruebas, con la salida de la prueba si quiere. El sitio no corre ni comprueba nada.
// Se guarda en este navegador (gufa:<ámbito>:<materia>/desafios) y viaja con la llave de «Llevar mi avance» si hay una
// (llevar.ts). Mi avance lo muestra; no cuenta para «aprobada para vos» (aprobacion.ts).
import { tPagina } from "./textos";
import { leerPruebaDesafio, MAX_SALIDA, type PruebaDesafio } from "./aprobacion";

/** Dónde guarda este navegador las pruebas de los desafíos de una materia. */
export const claveDesafios = (ambito: string, materia: string) => `gufa:${ambito}:${materia}/desafios`;

interface Guardado {
  pasadas: PruebaDesafio[];
  /** Los desafíos que se desmarcaron y cuándo: así el desmarcado viaja con la llave y le gana a una prueba más vieja (llevar.ts). */
  desmarcadas: { desafio: number; fecha: string }[];
}

function leer(ambito: string, materia: string): Guardado {
  try {
    const v = JSON.parse(localStorage.getItem(claveDesafios(ambito, materia)) ?? "null") as { pasadas?: unknown; desmarcadas?: unknown } | null;
    const leidas = Array.isArray(v?.pasadas) ? v.pasadas.map(leerPruebaDesafio).filter((p): p is PruebaDesafio => p !== null) : [];
    const desmarcadas = Array.isArray(v?.desmarcadas)
      ? v.desmarcadas.filter((d): d is { desafio: number; fecha: string } => !!d && Number.isInteger(d.desafio) && typeof d.fecha === "string").map(({ desafio, fecha }) => ({ desafio, fecha }))
      : [];
    return { pasadas: [...new Map(leidas.map((p) => [p.desafio, p])).values()], desmarcadas };
  } catch {
    return { pasadas: [], desmarcadas: [] };
  }
}

/** Las pruebas pasadas guardadas en este navegador, una por desafío. */
export const pruebasLocales = (ambito: string, materia: string): PruebaDesafio[] => leer(ambito, materia).pasadas;

function escribir(ambito: string, materia: string, { pasadas, desmarcadas }: Guardado) {
  try {
    const clave = claveDesafios(ambito, materia);
    const orden = <T extends { desafio: number }>(xs: T[]) => [...xs].sort((a, b) => a.desafio - b.desafio);
    if (pasadas.length || desmarcadas.length) localStorage.setItem(clave, JSON.stringify({ pasadas: orden(pasadas), ...(desmarcadas.length ? { desmarcadas: orden(desmarcadas) } : {}) }));
    else localStorage.removeItem(clave);
  } catch {
    // Sin localStorage la página anda igual, solo que no queda guardado.
  }
}

/** Marca un desafío como pasado en este navegador (si ya estaba, le pone la fecha y la salida nuevas). */
export function guardarPruebaLocal(ambito: string, materia: string, p: PruebaDesafio) {
  const g = leer(ambito, materia);
  escribir(ambito, materia, { pasadas: [...g.pasadas.filter((x) => x.desafio !== p.desafio), p], desmarcadas: g.desmarcadas.filter((x) => x.desafio !== p.desafio) });
}

/** Desmarca un desafío en este navegador, con la fecha, para que el desmarcado llegue a los otros dispositivos. */
export function borrarPruebaLocal(ambito: string, materia: string, desafio: number, ahora = new Date()) {
  const g = leer(ambito, materia);
  escribir(ambito, materia, {
    pasadas: g.pasadas.filter((x) => x.desafio !== desafio),
    desmarcadas: [...g.desmarcadas.filter((x) => x.desafio !== desafio), { desafio, fecha: ahora.toISOString() }],
  });
}

/** El control «Pasé las pruebas» de la página de un desafío. */
export function iniciarPruebasDesafio(raiz: HTMLElement) {
  const t = tPagina();
  const idioma = document.documentElement.lang || "es";
  const { ambito, materia } = raiz.dataset as Record<string, string>;
  const desafio = Number(raiz.dataset.desafio);
  const formulario = raiz.querySelector<HTMLFormElement>("[data-marcar]")!;
  const salida = raiz.querySelector<HTMLTextAreaElement>("#prueba-salida")!;
  const hecho = raiz.querySelector<HTMLElement>("[data-hecho]")!;
  const cuando = raiz.querySelector<HTMLElement>("[data-cuando]")!;
  const evidencia = raiz.querySelector<HTMLElement>("[data-evidencia]")!;
  const evidenciaTexto = evidencia.querySelector<HTMLElement>("pre")!;
  const aviso = raiz.querySelector<HTMLElement>("[data-aviso]")!;
  const fecha = (iso: string) => new Intl.DateTimeFormat(idioma, { dateStyle: "long" }).format(new Date(iso));
  salida.maxLength = MAX_SALIDA;

  const actual = () => pruebasLocales(ambito, materia).find((p) => p.desafio === desafio);
  const mostrar = () => {
    const p = actual();
    formulario.hidden = !!p;
    hecho.hidden = !p;
    if (!p) return;
    cuando.textContent = t("desafio.pruebas.hecho", { fecha: fecha(p.fecha) });
    evidencia.hidden = !p.salida.trim();
    evidenciaTexto.textContent = p.salida;
  };

  formulario.addEventListener("submit", (e) => {
    e.preventDefault();
    const p: PruebaDesafio = { desafio, fecha: new Date().toISOString(), salida: salida.value.trim().slice(0, MAX_SALIDA) };
    guardarPruebaLocal(ambito, materia, p);
    salida.value = "";
    mostrar();
    raiz.querySelector<HTMLElement>("[data-cuando]")?.focus();
    aviso.textContent = t("desafio.pruebas.guardadoLocal");
  });

  raiz.querySelector<HTMLButtonElement>("[data-desmarcar]")!.addEventListener("click", () => {
    borrarPruebaLocal(ambito, materia, desafio);
    mostrar();
    salida.focus();
    aviso.textContent = t("desafio.pruebas.desmarcado");
  });

  mostrar();
  // Si la llave trajo algo de otro dispositivo, se vuelve a mirar.
  addEventListener("gufa:avance", mostrar);
}
