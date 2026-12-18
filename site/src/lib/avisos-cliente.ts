// En el navegador: la pregunta del alias y el aviso para guardar (PreguntaAlias.astro, AvisoGuardar.astro; las reglas en
// avisos.ts). Lo que se ve al cargar ya lo decidieron sus scripts en línea; esto atiende los botones y lo pone al día
// cuando llega un logro (clase.ts, capsulas-cliente.ts, verdadero-falso-cliente.ts), cuando cambia la llave o cuando la
// sincronización trae un alias de otro dispositivo.
import { aliasActual, avisosGuardados, CLAVE_ALIAS, CLAVE_AVISOS, descartarAviso, guardarAlias, saltearAlias, tocaGuardar } from "./avisos";
import { CLAVE_LLAVE, hayLlave } from "./local";

let iniciado = false;

/** Con llave, el alias nuevo sube enseguida (el menú y los otros dispositivos lo ven al sincronizar). */
const subir = () => {
  if (hayLlave()) void import("./sesion-cliente").then((c) => c.sincronizar()).catch(() => {});
};

/**
 * Pone al día los avisos para guardar. Uno al final de una clase (alTerminar) aparece al terminarla (clase.ts le pone
 * data-terminada), justo debajo de lo que se acaba de hacer. Los de arriba de la página solo se van (al descartarlos o al
 * crear la llave): aparecer en medio de la página correría lo que se está leyendo; lo decide al cargar su script en
 * línea. Si la pregunta del alias se ve o se contestó en esta página, el aviso espera: ahí ya se ofreció la llave.
 */
export function actualizarAvisos() {
  const toca = tocaGuardar(avisosGuardados(), hayLlave());
  const conAlias = !!document.querySelector("[data-pregunta-alias]:not([hidden]), [data-pregunta-alias][data-respondida]");
  for (const el of document.querySelectorAll<HTMLElement>("[data-aviso-guardar]")) {
    const alTerminar = "alTerminar" in el.dataset;
    const ver = toca && !conAlias && (!alTerminar || "terminada" in el.dataset);
    if (!ver) el.hidden = true;
    else if (alTerminar) el.hidden = false;
  }
}

function prepararPregunta(el: HTMLElement) {
  const textos = JSON.parse(el.dataset.textos ?? "{}") as Record<string, string>;
  const form = el.querySelector<HTMLFormElement>("[data-alias-form]")!;
  const campo = el.querySelector<HTMLInputElement>("[data-alias-campo]")!;
  const estado = el.querySelector<HTMLElement>("[data-alias-estado]");
  const editar = "editarAlias" in el.dataset;

  if (editar) {
    // Si la sincronización trae otro alias, el campo se pone al día (salvo que se esté escribiendo).
    const alDia = () => {
      if (document.activeElement !== campo) campo.value = aliasActual();
    };
    addEventListener("gufa:avance", alDia);
    addEventListener("storage", (e) => e.key === CLAVE_ALIAS && alDia());
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (editar) {
      campo.value = guardarAlias(campo.value);
      if (estado) estado.textContent = campo.value ? textos.guardado : textos.borrado;
      subir();
      return;
    }
    const alias = campo.value.trim() ? guardarAlias(campo.value) : "";
    el.dataset.respondida = "";
    if (!alias) {
      // Guardar sin escribir nada es saltear.
      saltearAlias();
      el.hidden = true;
      actualizarAvisos();
      return;
    }
    subir();
    // Listo: dice cómo la vamos a llamar y, sin llave, ofrece crearla ahí mismo.
    const listo = el.querySelector<HTMLElement>("[data-alias-listo]")!;
    const conLlave = hayLlave();
    const texto = listo.querySelector<HTMLElement>("[data-alias-listo-texto]")!;
    texto.textContent = (conLlave ? textos.listoConLlave : textos.listo).replace("{alias}", alias);
    listo.querySelector<HTMLElement>("[data-alias-ofrecer]")!.hidden = conLlave;
    listo.querySelector<HTMLElement>("[data-alias-crear]")!.hidden = conLlave;
    form.hidden = true;
    listo.hidden = false;
    // El foco estaba en el formulario, que ya no se ve: pasa al botón que sigue.
    listo.querySelector<HTMLElement>(conLlave ? "[data-alias-cerrar]" : "[data-alias-crear]")!.focus();
  });

  el.querySelector("[data-alias-saltear]")?.addEventListener("click", () => {
    saltearAlias();
    el.dataset.respondida = "";
    el.hidden = true;
    actualizarAvisos();
  });
  el.querySelector("[data-alias-cerrar]")?.addEventListener("click", () => {
    el.hidden = true;
  });
  el.querySelector("[data-alias-borrar]")?.addEventListener("click", () => {
    campo.value = guardarAlias("");
    if (estado) estado.textContent = textos.borrado;
    subir();
    campo.focus();
  });
}

export function iniciarAvisos() {
  if (iniciado) return;
  iniciado = true;
  for (const el of document.querySelectorAll<HTMLElement>("[data-pregunta-alias], [data-editar-alias]")) prepararPregunta(el);
  for (const boton of document.querySelectorAll<HTMLButtonElement>("[data-aviso-ahora-no]")) {
    boton.addEventListener("click", () => {
      descartarAviso();
      actualizarAvisos();
    });
  }
  addEventListener("gufa:logro", actualizarAvisos);
  addEventListener("gufa:llave", actualizarAvisos);
  addEventListener("storage", (e) => {
    if (e.key === CLAVE_AVISOS || e.key === CLAVE_LLAVE || e.key === null) actualizarAvisos();
  });
}
