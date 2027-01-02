import { iniciarCopiar, iniciarLogrado } from "../lib/desafio-asistente-cliente";
const copia = document.querySelector<HTMLElement>("[data-copiar]");
if (copia) iniciarCopiar(copia);
const logrado = document.querySelector<HTMLElement>("#lograste");
if (logrado) iniciarLogrado(logrado);
