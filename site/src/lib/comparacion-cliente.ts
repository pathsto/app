// El caso en cuatro pasos (Comparacion.astro) en el navegador: Anterior y Siguiente cambian el paso (en el último,
// Siguiente vuelve al primero), y el control, el resultado. No guarda nada. El paso se anuncia porque su rótulo es una región viva; el resultado, con el texto de su opción.
export function iniciarComparacion(raiz: HTMLElement) {
  const titulos = [...raiz.querySelectorAll<HTMLElement>("[data-titulo]")];
  const anterior = raiz.querySelector<HTMLButtonElement>("[data-ir='-1']")!;
  const siguiente = raiz.querySelector<HTMLButtonElement>("[data-ir='1']")!;
  const rotulo = siguiente.textContent;
  const opciones = [...raiz.querySelectorAll<HTMLInputElement>(".comp-control input")];
  const anuncio = raiz.querySelector<HTMLElement>("[data-anuncia]")!;
  let paso = 1;
  for (const boton of [anterior, siguiente])
    boton.addEventListener("click", () => {
      paso = boton === anterior ? paso - 1 : (paso % titulos.length) + 1;
      raiz.dataset.paso = String(paso);
      delete raiz.dataset.cambio;
      anuncio.textContent = "";
      for (const [i, x] of titulos.entries()) x.hidden = i + 1 !== paso;
      siguiente.textContent = paso === titulos.length ? siguiente.dataset.volver! : rotulo;
      // En el primero, Anterior se apaga: el foco no puede quedar ahí.
      if (paso === 1 && document.activeElement === anterior) siguiente.focus({ preventScroll: true });
      anterior.disabled = paso === 1;
    });
  for (const opcion of opciones)
    opcion.addEventListener("change", () => {
      raiz.dataset.cambio = "";
      for (const x of raiz.querySelectorAll<HTMLElement>("[data-resultado]")) x.toggleAttribute("data-fuera", x.dataset.resultado !== opcion.value);
      anuncio.textContent = opcion.dataset.anuncio!;
    });
}

/** Las devoluciones de la variación: aparecen al contestar su pregunta (que abre la respuesta) y se lee la de la opción elegida. */
export function iniciarDevoluciones(raiz: HTMLElement) {
  const respuesta = raiz.previousElementSibling!.querySelector<HTMLDetailsElement>(".cap-respuesta")!;
  const mostrar = () => (raiz.hidden = !respuesta.open);
  respuesta.addEventListener("toggle", mostrar);
  mostrar();
  raiz.addEventListener("change", (ev) => {
    const { value } = ev.target as HTMLInputElement;
    for (const x of raiz.querySelectorAll<HTMLElement>("[data-devuelve]")) x.hidden = x.dataset.devuelve !== value;
  });
}
