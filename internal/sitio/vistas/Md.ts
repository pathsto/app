import { vista } from "../modelo";

// Un Markdown ya convertido a HTML, con las tablas envueltas para que se desplacen en celu. Si quedó en otro idioma que la página porque falta su traducción, lo marca con lang
// (para el lector de pantalla y para que «Escuchar» use una voz de ese idioma) y lo dice arriba, en el idioma de la página.
interface Props {
  html: string;
  /** En qué idioma quedó el texto. */
  idioma: string;
  /** El idioma de la página. */
  pagina: string;
  class?: string;
  hidden?: boolean;
}
export default function producir(contexto, propiedades, slots = {}) {
  const { html, idioma, pagina, class: clase, hidden } = propiedades;
  const otro = idioma !== pagina;
  return vista("Md", {
    clases: ["gufa-md", clase],
    lang: otro ? idioma : undefined,
    hidden: hidden,
    contextoMarkdown: contexto.markdown(html, idioma, pagina),
  });
}
