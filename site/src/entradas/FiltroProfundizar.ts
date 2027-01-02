import { iniciarFiltro } from "../lib/niveles-cliente";
for (const caja of document.querySelectorAll<HTMLElement>(".gufa-filtro")) iniciarFiltro(caja);
