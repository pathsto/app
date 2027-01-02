const foro = document.querySelector<HTMLDetailsElement>("[data-foro]");
if (foro) {
  let abierto = false;
  const abrir = () => {
    if (!foro.open || abierto) return;
    abierto = true;
    import("../lib/foro-cliente").then((m) => m.abrirForo(foro));
  };
  foro.addEventListener("toggle", abrir);
  if (location.hash === "#foro") {
    foro.open = true;
    abrir();
  }
}
