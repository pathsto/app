import { iniciarComparacion } from "../lib/comparacion-cliente";
for (const x of document.querySelectorAll<HTMLElement>("[data-comparacion]")) iniciarComparacion(x);
