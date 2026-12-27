// El caso en cuatro pasos (Comparacion.astro) en el navegador: Anterior y Siguiente cambian el paso, y el control, el
// resultado. No guarda nada. El paso se anuncia porque su rótulo es una región viva; el resultado, con el texto de su opción.
export function iniciarComparacion(raiz: HTMLElement) {
  const titulos = [...raiz.querySelectorAll<HTMLElement>("[data-titulo]")];
  const botones = [...raiz.querySelectorAll<HTMLButtonElement>("[data-ir]")];
  const opciones = [...raiz.querySelectorAll<HTMLInputElement>(".comp-control input")];
  const anuncio = raiz.querySelector<HTMLElement>("[data-anuncia]")!;
  let paso = 1;
  const enRango = (n: number) => n >= 1 && n <= titulos.length;
  for (const boton of botones)
    boton.addEventListener("click", () => {
      const n = paso + Number(boton.dataset.ir);
      if (!enRango(n)) return;
      paso = n;
      raiz.dataset.paso = String(paso);
      delete raiz.dataset.cambio;
      anuncio.textContent = "";
      for (const [i, x] of titulos.entries()) x.hidden = i + 1 !== paso;
      // aria-disabled y no disabled: al llegar a la punta, el botón apretado conserva el foco.
      for (const b of botones) b.setAttribute("aria-disabled", String(!enRango(paso + Number(b.dataset.ir))));
    });
  for (const opcion of opciones)
    opcion.addEventListener("change", () => {
      raiz.dataset.cambio = "";
      for (const x of raiz.querySelectorAll<HTMLElement>("[data-resultado]")) x.toggleAttribute("data-fuera", x.dataset.resultado !== opcion.value);
      anuncio.textContent = opcion.dataset.anuncio!;
    });
}

/** Las devoluciones de la variación: se lee la de la opción elegida. */
export function iniciarDevoluciones(raiz: HTMLElement) {
  raiz.addEventListener("change", (ev) => {
    const { value } = ev.target as HTMLInputElement;
    for (const x of raiz.querySelectorAll<HTMLElement>("[data-devuelve]")) x.hidden = x.dataset.devuelve !== value;
  });
}
