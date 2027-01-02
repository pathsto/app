// El tema elegido queda en este navegador (gufa-tema); «Automático» sigue al del sistema. La cabeza de cada página lo
// aplica antes de dibujar (internal/sitio/plantillas/Pagina.html).
const CLAVE = "gufa-tema";
const sistema = () => (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
const aplicar = (v: string) => (document.documentElement.dataset.theme = v === "light" || v === "dark" ? v : sistema());
for (const select of document.querySelectorAll<HTMLSelectElement>("select[data-tema]")) {
  const guardado = localStorage.getItem(CLAVE) ?? localStorage.getItem("starlight-theme");
  select.value = guardado === "light" || guardado === "dark" ? guardado : "auto";
  select.addEventListener("change", () => {
    if (select.value === "auto") localStorage.removeItem(CLAVE);
    else localStorage.setItem(CLAVE, select.value);
    localStorage.removeItem("starlight-theme");
    aplicar(select.value);
  });
}
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  if (!localStorage.getItem(CLAVE)) aplicar("auto");
});
