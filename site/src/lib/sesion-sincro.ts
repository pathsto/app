// Tu avance, arriba en todas las páginas (Encabezado.astro): el enlace a Mi avance, que dice el alias si hay uno
// (avisos.ts), y la sincronización con la llave. Liviano: sin llave no carga nada más; con llave carga sesion-cliente.ts y
// sincroniza al abrir la página, cada dos minutos mientras se ve y al irse a otra pestaña o cerrarla. El alias lo pone
// antes un script en línea, para que no parpadee.
import { CLAVE_LLAVE } from "./local";
import { aliasActual, CLAVE_ALIAS } from "./avisos";

const CADA = 2 * 60_000;

export function iniciarSesion() {
  const enlace = document.querySelector<HTMLAnchorElement>("[data-sesion-enlace]");
  if (!enlace) return;
  const textos = JSON.parse(enlace.dataset.textos ?? "{}") as Record<string, string>;
  const nombre = enlace.querySelector<HTMLElement>("[data-sesion-nombre]")!;

  // Si el alias cambia (en Mi avance, en otra pestaña o al sincronizar), el enlace se pone al día.
  const dibujar = () => {
    const alias = aliasActual();
    if (alias) {
      enlace.dataset.alias = "";
      enlace.setAttribute("aria-label", textos.conAlias.replace("{alias}", alias));
    } else {
      delete enlace.dataset.alias;
      enlace.removeAttribute("aria-label");
    }
    nombre.textContent = alias || textos.sinAlias;
  };
  for (const evento of ["gufa:alias", "gufa:avance"]) addEventListener(evento, dibujar);
  addEventListener("storage", (e) => {
    if (e.key === CLAVE_ALIAS || e.key === null) dibujar();
  });

  const conLlave = () => {
    try {
      return !!localStorage.getItem(CLAVE_LLAVE);
    } catch {
      return false;
    }
  };
  let enCurso = false;
  const sincronizar = async (alIrse = false) => {
    if (!conLlave() || enCurso) return;
    enCurso = true;
    try {
      await (await import("./sesion-cliente")).sincronizarSiHaceFalta(alIrse);
    } catch {
      // Sin conexión: se vuelve a probar más tarde; en Mi avance se puede sincronizar a mano y ver qué pasa.
    } finally {
      enCurso = false;
    }
  };

  void sincronizar();
  setInterval(() => {
    if (document.visibilityState === "visible") void sincronizar();
  }, CADA);
  addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void sincronizar(true);
  });
}
