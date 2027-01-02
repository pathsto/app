// Cambia la portada por el reproductor y le pasa el foco, para seguir con teclado.
document.addEventListener("click", (e) => {
  const boton = (e.target as Element).closest?.(".gufa-video-play");
  const portada = boton?.closest<HTMLElement>(".gufa-video-portada");
  if (!portada) return;
  const [base, fragmento] = portada.dataset.src!.split("#");
  const iframe = document.createElement("iframe");
  iframe.className = "gufa-video";
  iframe.src = `${base}${base.includes("?") ? "&" : "?"}autoplay=1${fragmento ? `#${fragmento}` : ""}`;
  iframe.title = portada.dataset.titulo!;
  iframe.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
  iframe.referrerPolicy = "strict-origin-when-cross-origin";
  iframe.allowFullscreen = true;
  portada.replaceWith(iframe);
  iframe.focus();
});
