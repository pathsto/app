import { copiar } from "../lib/copiar";

// La consigna para validar el proyecto con el asistente propio: solo se copia, no se manda a ningún lado.
document.querySelector<HTMLButtonElement>("[data-copiar]")?.addEventListener("click", async ({ currentTarget }) => {
  const boton = currentTarget as HTMLButtonElement;
  const area = document.querySelector<HTMLTextAreaElement>("[data-consigna]")!;
  document.querySelector("[data-copiado]")!.textContent = (await copiar(area.value, area)) ? boton.dataset.si! : boton.dataset.no!;
});

// La evaluación estaba en esta página: un enlace viejo a una de sus secciones lleva a la página de la evaluación.
const viejas = /^#(evaluarte|casos|caso-.+|lista-cotejo|examinador)$/;
const destino = document.querySelector<HTMLElement>("[data-evaluarte]")?.dataset.evaluarte;
if (destino && viejas.test(location.hash)) location.replace(destino + (location.hash === "#evaluarte" ? "" : location.hash));
