// El caso en cuatro pasos (Comparacion.astro) en el navegador: Anterior y Siguiente cambian el paso (en el último, Siguiente
// vuelve al primero), y el control, el resultado. No guarda nada. El paso se anuncia porque su rótulo es una región viva; el
// resultado, con el texto de su opción. Al terminar deja data-listo en la tarjeta: sin esa marca, la página la saca.
export function iniciarComparacion(tarjeta: HTMLElement) {
  const raiz = tarjeta.querySelector<HTMLElement>(".comparacion")!;
  const titulos = [...raiz.querySelectorAll<HTMLElement>("[data-titulo]")];
  const vistas = [...raiz.querySelectorAll<HTMLElement>("[data-desde]")];
  const anterior = raiz.querySelector<HTMLButtonElement>("[data-ir='-1']")!;
  const siguiente = raiz.querySelector<HTMLButtonElement>("[data-ir='1']")!;
  const rotulo = siguiente.textContent;
  const anuncio = raiz.querySelector<HTMLElement>("[data-anuncia]")!;
  let paso = 1;
  for (const boton of [anterior, siguiente])
    boton.addEventListener("click", () => {
      paso = boton === anterior ? paso - 1 : (paso % titulos.length) + 1;
      raiz.dataset.paso = String(paso);
      for (const x of vistas) x.hidden = paso < Number(x.dataset.desde) || paso > Number(x.dataset.hasta ?? paso);
      delete raiz.dataset.cambio;
      anuncio.textContent = "";
      for (const [i, x] of titulos.entries()) x.hidden = i + 1 !== paso;
      siguiente.textContent = paso === titulos.length ? siguiente.dataset.volver! : rotulo;
      // En el primero, Anterior se apaga: el foco no puede quedar ahí.
      if (paso === 1 && document.activeElement === anterior) siguiente.focus({ preventScroll: true });
      anterior.disabled = paso === 1;
    });
  for (const opcion of raiz.querySelectorAll<HTMLInputElement>(".comp-control input"))
    opcion.addEventListener("change", () => {
      raiz.dataset.cambio = "";
      for (const x of raiz.querySelectorAll<HTMLElement>("[data-resultado]")) x.hidden = x.dataset.resultado !== opcion.value;
      anuncio.textContent = opcion.dataset.anuncio!;
    });
  tarjeta.dataset.listo = "";
}
