// La página de un desafío que se valida con un asistente, en el navegador: copiar el texto y «Lo logré» (logrado.ts). El
// sitio no manda nada a ningún lado.
import { copiar } from "./copiar";
import { nuevoLogrado, ultimoLogrado, type Logrado } from "./logrado";
import { tPagina } from "./textos";

export function iniciarCopiar(raiz: HTMLElement) {
  const t = tPagina();
  const area = raiz.querySelector("textarea")!, boton = raiz.querySelector("button")!, estado = raiz.querySelector<HTMLElement>("[role=status]")!;
  boton.hidden = false;
  boton.addEventListener("click", async () => {
    const ok = await copiar(area.value, area);
    estado.textContent = t(ok ? "desafio.asistente.validar.copiado" : "desafio.asistente.validar.noCopiado");
  });
}

export function iniciarLogrado(raiz: HTMLElement) {
  const t = tPagina();
  const { ambito, materia } = raiz.dataset as Record<string, string>;
  const desafio = Number(raiz.dataset.desafio);
  const marcar = raiz.querySelector<HTMLButtonElement>("[data-marcar]")!;
  const hecho = raiz.querySelector<HTMLElement>("[data-hecho]")!;
  const cuando = raiz.querySelector<HTMLElement>("[data-cuando]")!;
  const aviso = raiz.querySelector<HTMLElement>("[data-aviso]")!;
  // Si el navegador no deja guardar, vale para esta visita.
  let sinGuardar: Logrado | undefined;
  const actual = () => {
    if (sinGuardar) return sinGuardar;
    try {
      return ultimoLogrado(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)]), ambito, materia, desafio);
    } catch {
      return undefined;
    }
  };
  const mostrar = () => {
    const a = actual();
    marcar.hidden = !!a?.logrado;
    hecho.hidden = !a?.logrado;
    if (a?.logrado) cuando.textContent = t("desafio.asistente.logrado.hecho", { fecha: new Intl.DateTimeFormat(document.documentElement.lang || "es", { dateStyle: "long" }).format(new Date(a.fecha)) });
  };
  const poner = (logrado: boolean) => {
    const [clave, valor] = nuevoLogrado(actual(), ambito, materia, desafio, logrado);
    let guardado = true;
    try {
      localStorage.setItem(clave, valor);
      sinGuardar = undefined;
    } catch {
      guardado = false;
      sinGuardar = { logrado, fecha: new Date().toISOString() };
    }
    mostrar();
    (logrado ? cuando : marcar).focus();
    aviso.textContent = t(`desafio.asistente.logrado.${!guardado ? "noGuardado" : logrado ? "guardado" : "desmarcado"}`);
  };
  marcar.addEventListener("click", () => poner(true));
  raiz.querySelector<HTMLButtonElement>("[data-desmarcar]")!.addEventListener("click", () => poner(false));
  mostrar();
  raiz.hidden = false;
  // Si la llave trajo algo de otro dispositivo, se vuelve a mirar.
  addEventListener("gufa:avance", mostrar);
}
