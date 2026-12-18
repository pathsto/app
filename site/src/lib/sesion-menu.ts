// El menú de tu avance, arriba en todas las páginas (Encabezado.astro). Liviano: sin llave no hace nada más que cerrarse
// solo (con Escape, al tocar afuera o al salir con Tab); con llave carga sesion-cliente.ts y sincroniza al abrir la página, cada dos minutos mientras se ve y al irse a
// otra pestaña o cerrarla. El nombre y la variante del menú los pone antes un script en línea, para que no parpadee.
// El nombre es el alias, si la persona puso uno (avisos.ts); si no, con llave, el nombre corto de la llave.
import { CLAVE_LLAVE } from "./local";
import { aliasActual, CLAVE_ALIAS } from "./avisos";

const CADA = 2 * 60_000;

export function iniciarMenuSesion() {
  const menu = document.querySelector<HTMLDetailsElement>("[data-sesion-menu]");
  if (!menu) return;
  const textos = JSON.parse(menu.dataset.textos ?? "{}") as Record<string, string>;
  const estado = menu.querySelector<HTMLElement>("[data-sesion-estado]")!;
  const nombre = menu.querySelector<HTMLElement>("[data-sesion-nombre]")!;
  const deLlave = menu.querySelector<HTMLElement>("[data-sesion-llave]")!;
  const resumen = menu.querySelector("summary")!;

  // Se cierra con Escape o al tocar afuera, como cualquier menú.
  document.addEventListener("click", (e) => {
    if (menu.open && !menu.contains(e.target as Node)) menu.open = false;
  });
  menu.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && menu.open) {
      menu.open = false;
      resumen.focus();
    }
  });
  // Y al salir de él con Tab: el foco no queda detrás de un panel abierto.
  menu.addEventListener("focusout", (e) => {
    const a = e.relatedTarget as Node | null;
    if (menu.open && a && !menu.contains(a)) menu.open = false;
  });

  const conLlave = () => {
    try {
      return !!localStorage.getItem(CLAVE_LLAVE);
    } catch {
      return false;
    }
  };
  const cliente = () => import("./sesion-cliente");

  // Si la llave o el alias cambian (en /avance, en Mi avance, en otra pestaña o al sincronizar), el menú se pone al día.
  const dibujar = async () => {
    const g = conLlave() ? (await cliente()).llaveGuardada() : null;
    const alias = aliasActual();
    const llena = (x: string) => x.replace("{nombre}", g?.nombre ?? "").replace("{alias}", alias);
    if (g) menu.dataset.llave = "";
    else delete menu.dataset.llave;
    if (alias) menu.dataset.alias = "";
    else delete menu.dataset.alias;
    deLlave.hidden = !(g && alias);
    deLlave.textContent = g && alias ? llena(textos.deLlave) : "";
    nombre.textContent = alias || g?.nombre || textos.sinLlave;
    resumen.setAttribute("aria-label", alias ? llena(g ? textos.conAliasLlave : textos.conAlias) : g ? llena(textos.llave) : textos.etiqueta);
  };
  for (const evento of ["gufa:llave", "gufa:alias", "gufa:avance"]) addEventListener(evento, () => void dibujar());
  addEventListener("storage", (e) => {
    if (e.key === CLAVE_LLAVE || e.key === CLAVE_ALIAS || e.key === null) void dibujar();
  });

  let enCurso = false;
  const sincronizar = async (siHaceFalta: boolean, alIrse = false) => {
    if (!conLlave() || enCurso) return;
    enCurso = true;
    try {
      const c = await cliente();
      if (siHaceFalta) await c.sincronizarSiHaceFalta(alIrse);
      else {
        estado.textContent = textos.sincronizando;
        estado.textContent = (await c.sincronizar()) === "subido" ? textos.subido : textos.alDia;
      }
    } catch {
      if (!siHaceFalta) estado.textContent = textos.error;
    } finally {
      enCurso = false;
    }
  };

  menu.querySelector("[data-sesion-accion=sincronizar]")?.addEventListener("click", () => void sincronizar(false));
  menu.querySelector("[data-sesion-accion=bajar]")?.addEventListener("click", async () => {
    (await cliente()).bajarArchivo();
    menu.open = false;
  });

  void sincronizar(true);
  setInterval(() => {
    if (document.visibilityState === "visible") void sincronizar(true);
  }, CADA);
  addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void sincronizar(true, true);
  });
}
