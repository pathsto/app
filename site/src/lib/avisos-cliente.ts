// En el navegador: la pregunta del alias y el aviso para guardar (PreguntaAlias.astro, AvisoGuardar.astro; las reglas en
// avisos.ts). Lo que se ve al cargar ya lo decidieron sus scripts en línea; esto atiende los botones y lo pone al día
// cuando llega un logro (clase.ts, capsulas-cliente.ts, verdadero-falso-cliente.ts), cuando cambia la llave o cuando la
// sincronización trae un alias de otro dispositivo.
//
// El foco nunca se pierde ni se lo lleva un aviso: al aparecer, el aviso no toma el foco (lo anuncia una región viva); al
// irse uno que lo tenía («Ahora no», «Saltear», «Cerrar», Esc), pasa a lo que sigue en la página, como con Tab.
import { aliasActual, avisosGuardados, CLAVE_ALIAS, CLAVE_AVISOS, descartarAviso, guardarAlias, saltearAlias, tocaGuardar } from "./avisos";
import { CLAVE_LLAVE, hayLlave } from "./local";

let iniciado = false;

/** La tarjeta del alias ofreciendo crear la llave, a la vista: mientras esté, el aviso para guardar espera. */
const OFERTA = "[data-pregunta-alias]:not([hidden]) [data-alias-listo]:not([hidden]) [data-alias-crear]:not([hidden])";
const ENFOCABLES = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/** Con llave, el alias nuevo sube enseguida (el menú y los otros dispositivos lo ven al sincronizar). */
const subir = () => {
  if (hayLlave()) void import("./sesion-cliente").then((c) => c.sincronizar()).catch(() => {});
};

const visible = (el: Element) => el.getClientRects().length > 0;

/**
 * Esconde una tarjeta. Si tenía el foco, lo pasa a lo que sigue en la página (lo que daría Tab), así no cae al principio
 * de la página.
 */
function ocultar(el: HTMLElement) {
  const tenia = el.contains(document.activeElement);
  const siguiente = tenia
    ? [...document.querySelectorAll<HTMLElement>(ENFOCABLES)].find((x) => !el.contains(x) && el.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING && visible(x))
    : undefined;
  el.hidden = true;
  if (tenia) siguiente?.focus();
}

/** La región viva del aviso: dice el texto cuando aparece sin recargar (se ve abajo de lo que se está haciendo). */
const voz = (el: HTMLElement) => el.parentElement?.querySelector<HTMLElement>(`[data-aviso-voz="${el.id}"]`);

function mostrarAviso(el: HTMLElement) {
  el.hidden = false;
  const v = voz(el);
  if (v) v.textContent = el.querySelector(".aviso-avance-texto")?.textContent?.trim() ?? "";
}

function ocultarAviso(el: HTMLElement) {
  ocultar(el);
  const v = voz(el);
  if (v) v.textContent = "";
}

/**
 * Pone al día los avisos para guardar. Los de arriba de la página los decide al cargar su script en línea; acá solo se
 * van (al descartarlos, al crear la llave): aparecer en medio de la lectura correría lo que se está leyendo. Los que la
 * página deja aparecer después (data-puede: en una clase, el de entre pasos al pasar a otra pantalla y el del final al
 * terminarla en esta visita) aparecen cuando tocan, de a uno. Mientras la tarjeta del alias ofrece la llave, esperan.
 */
export function actualizarAvisos() {
  const toca = tocaGuardar(avisosGuardados(), hayLlave()) && !document.querySelector(OFERTA);
  const avisos = [...document.querySelectorAll<HTMLElement>("[data-aviso-guardar]")];
  for (const el of avisos) if (!toca && !el.hidden) ocultarAviso(el);
  if (!toca || avisos.some((el) => !el.hidden)) return;
  const nuevo = avisos.find((el) => "puede" in el.dataset);
  if (nuevo) mostrarAviso(nuevo);
}

/**
 * La pausa entre dos pasos de una clase (clase.ts, al pasar a otra pantalla después de completar un paso en esta visita):
 * el momento para el aviso para guardar, arriba de la pantalla que viene. La pregunta del alias, si nadie la contestó, se
 * va: es para el principio.
 */
export function pausaEntrePasos() {
  for (const el of document.querySelectorAll<HTMLElement>("[data-pregunta-alias]:not([hidden]):not([data-respondida])")) ocultar(el);
  for (const el of document.querySelectorAll<HTMLElement>("[data-aviso-guardar][data-entre-pasos]")) el.dataset.puede = "";
  actualizarAvisos();
}

/** El final de una clase terminada en esta visita: el aviso de abajo puede aparecer (si no hay otro a la vista). */
export function claseTerminada(raiz: HTMLElement) {
  for (const el of raiz.querySelectorAll<HTMLElement>("[data-aviso-guardar][data-al-terminar]")) el.dataset.puede = "";
  actualizarAvisos();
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

  const saltear = () => {
    saltearAlias();
    el.dataset.respondida = "";
    ocultar(el);
    actualizarAvisos();
  };

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (editar) {
      campo.value = guardarAlias(campo.value);
      if (estado) estado.textContent = campo.value ? textos.guardado : textos.borrado;
      subir();
      return;
    }
    const alias = campo.value.trim() ? guardarAlias(campo.value) : "";
    // Guardar sin escribir nada es saltear.
    if (!alias) return saltear();
    el.dataset.respondida = "";
    subir();
    // Listo: dice cómo la vamos a llamar. Ofrece crear la llave solo si ya hay algo que guardar (un logro) y no hay llave:
    // antes de aprender nada, no.
    const listo = el.querySelector<HTMLElement>("[data-alias-listo]")!;
    const conLlave = hayLlave();
    const ofrecer = tocaGuardar(avisosGuardados(), conLlave);
    const texto = listo.querySelector<HTMLElement>("[data-alias-listo-texto]")!;
    texto.textContent = (conLlave ? textos.listoConLlave : textos.listo).replace("{alias}", alias);
    listo.querySelector<HTMLElement>("[data-alias-ofrecer]")!.hidden = !ofrecer;
    listo.querySelector<HTMLElement>("[data-alias-crear]")!.hidden = !ofrecer;
    form.hidden = true;
    listo.hidden = false;
    // El foco estaba en el formulario, que ya no se ve: pasa al texto de «Listo» (no a un botón: un Enter de más no hace
    // nada).
    texto.focus();
    actualizarAvisos();
  });

  el.querySelector("[data-alias-saltear]")?.addEventListener("click", saltear);
  el.querySelector("[data-alias-cerrar]")?.addEventListener("click", () => {
    ocultar(el);
    actualizarAvisos();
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
  for (const aviso of document.querySelectorAll<HTMLElement>("[data-aviso-guardar]")) {
    const ahoraNo = () => {
      descartarAviso();
      actualizarAvisos();
    };
    aviso.querySelector("[data-aviso-ahora-no]")?.addEventListener("click", ahoraNo);
    // Esc, con el foco en el aviso, es «Ahora no».
    aviso.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      ahoraNo();
    });
  }
  addEventListener("gufa:logro", actualizarAvisos);
  addEventListener("gufa:llave", actualizarAvisos);
  addEventListener("storage", (e) => {
    if (e.key === CLAVE_AVISOS || e.key === CLAVE_LLAVE || e.key === null) actualizarAvisos();
  });
}
