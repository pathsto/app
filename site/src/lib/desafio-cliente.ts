// Las pruebas de los desafíos, en el navegador: quien estudia corre el desafío en su máquina y marca en la página del
// desafío que pasó las pruebas, con la salida de la prueba si quiere. El sitio no corre ni comprueba nada.
// Se guarda en este navegador (gufa:<ámbito>:<materia>/desafios) y, con sesión, en la cuenta (POST /api/desafios). Lo que
// se marcó sin cuenta se suma al entrar (avance-cliente.ts). Mi avance lo usa para «aprobada para vos» (aprobacion.ts).
import { api, ErrorApi, yo } from "./api";
import { tPagina, prefijoPagina } from "./textos";
import { leerPruebaDesafio, MAX_SALIDA, type PruebaDesafio } from "./aprobacion";

/** Dónde guarda este navegador las pruebas de los desafíos de una materia. */
export const claveDesafios = (ambito: string, materia: string) => `gufa:${ambito}:${materia}/desafios`;

/** Las pruebas pasadas guardadas en este navegador, una por desafío. */
export function pruebasLocales(ambito: string, materia: string): PruebaDesafio[] {
  try {
    const v = JSON.parse(localStorage.getItem(claveDesafios(ambito, materia)) ?? "null") as { pasadas?: unknown } | null;
    const leidas = Array.isArray(v?.pasadas) ? v.pasadas.map(leerPruebaDesafio).filter((p): p is PruebaDesafio => p !== null) : [];
    return [...new Map(leidas.map((p) => [p.desafio, p])).values()];
  } catch {
    return [];
  }
}

function escribir(ambito: string, materia: string, pasadas: PruebaDesafio[]) {
  try {
    const clave = claveDesafios(ambito, materia);
    if (pasadas.length) localStorage.setItem(clave, JSON.stringify({ pasadas: [...pasadas].sort((a, b) => a.desafio - b.desafio) }));
    else localStorage.removeItem(clave);
  } catch {
    // Sin localStorage la página anda igual, solo que no queda guardado.
  }
}

/** Marca un desafío como pasado en este navegador (si ya estaba, le pone la fecha y la salida nuevas). */
export function guardarPruebaLocal(ambito: string, materia: string, p: PruebaDesafio) {
  escribir(ambito, materia, [...pruebasLocales(ambito, materia).filter((x) => x.desafio !== p.desafio), p]);
}

/** Desmarca un desafío en este navegador. */
export function borrarPruebaLocal(ambito: string, materia: string, desafio: number) {
  escribir(ambito, materia, pruebasLocales(ambito, materia).filter((x) => x.desafio !== desafio));
}

/** Las pruebas de la cuenta, como las devuelve GET /api/evaluaciones. */
export type PruebaDeCuenta = PruebaDesafio & { carrera: string; materia: string };

/** El control «Pasé las pruebas» de la página de un desafío. */
export function iniciarPruebasDesafio(raiz: HTMLElement) {
  const t = tPagina();
  const idioma = document.documentElement.lang || "es";
  const { ambito, materia, version } = raiz.dataset as Record<string, string>;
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

  let deCuenta: PruebaDesafio | null = null;
  const actual = () => pruebasLocales(ambito, materia).find((p) => p.desafio === desafio) ?? deCuenta;
  const mostrar = () => {
    const p = actual();
    formulario.hidden = !!p;
    hecho.hidden = !p;
    if (!p) return;
    cuando.textContent = t("desafio.pruebas.hecho", { fecha: fecha(p.fecha) });
    evidencia.hidden = !p.salida.trim();
    evidenciaTexto.textContent = p.salida;
  };

  formulario.addEventListener("submit", async (e) => {
    e.preventDefault();
    const p: PruebaDesafio = { desafio, fecha: new Date().toISOString(), salida: salida.value.trim().slice(0, MAX_SALIDA) };
    guardarPruebaLocal(ambito, materia, p);
    salida.value = "";
    mostrar();
    raiz.querySelector<HTMLElement>("[data-cuando]")?.focus();
    const alumno = await yo();
    if (!alumno) {
      aviso.innerHTML = t("desafio.pruebas.guardadoLocal", { href: `${prefijoPagina()}/entrar/?volver=${encodeURIComponent(location.pathname)}` });
      return;
    }
    try {
      await api("/desafios", { body: { carrera: ambito, materia, version, ...p } });
      deCuenta = p;
      aviso.textContent = t("desafio.pruebas.guardadoCuenta");
    } catch (err) {
      aviso.textContent = t("desafio.pruebas.noGuardado", { msg: err instanceof ErrorApi || err instanceof Error ? err.message : String(err) });
    }
  });

  raiz.querySelector<HTMLButtonElement>("[data-desmarcar]")!.addEventListener("click", async () => {
    borrarPruebaLocal(ambito, materia, desafio);
    const habia = deCuenta;
    deCuenta = null;
    mostrar();
    salida.focus();
    aviso.textContent = t("desafio.pruebas.desmarcado");
    if (!habia && !(await yo())) return;
    try {
      await api(`/desafios?${new URLSearchParams({ carrera: ambito, materia, desafio: String(desafio) })}`, { metodo: "DELETE" });
    } catch (err) {
      if (!(err instanceof ErrorApi && err.estado === 401)) aviso.textContent = t("desafio.pruebas.noGuardado", { msg: err instanceof Error ? err.message : String(err) });
    }
  });

  mostrar();
  // Con sesión, también lo de la cuenta (puede haberlo marcado en otro navegador).
  void (async () => {
    if (!(await yo())) return;
    try {
      const ev = await api<{ desafios?: PruebaDeCuenta[] }>("/evaluaciones");
      const p = (ev.desafios ?? []).find((x) => x.carrera === ambito && x.materia === materia && x.desafio === desafio);
      deCuenta = p ? leerPruebaDesafio(p) : null;
      mostrar();
    } catch {
      // Sin la cuenta se ve lo de este navegador.
    }
  })();
}
