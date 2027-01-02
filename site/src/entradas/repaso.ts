import { iniciarCapsulas } from "../lib/capsulas-cliente";
const raiz = document.querySelector<HTMLElement>("[data-capsulas]");
if (raiz) iniciarCapsulas(raiz);
