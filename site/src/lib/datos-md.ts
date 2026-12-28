// El Markdown de los textos que vienen en un JSON: enunciados, explicaciones y respuestas modelo de los chequeos, el
// verdadero o falso, las preguntas de las cápsulas y las de un desafío con asistente. Es el Markdown de siempre (párrafos,
// listas, tablas, código, fórmulas, diagramas, enlaces), sin HTML: «Manguera <reforzada>» y «&lt;» se leen como están
// escritos. En las lecturas y los demás archivos .md el HTML sigue andando (html(), en contenido.ts). Para un texto que va
// adentro de un botón, un enlace o un título está enLinea (en-linea.ts), que además no deja enlaces.
// No importa nada de Vite: node --test la importa.
import { Marked, type Tokens } from "marked";
import { extensionesMedios } from "../../../tools/medios.mjs";

const escapar = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const sinHtml = new Marked(extensionesMedios, {
  // Sin reconocer etiquetas, «<» queda en el texto: marked lo toma como parte del párrafo o del renglón.
  tokenizer: { html: () => undefined, tag: () => undefined },
  renderer: {
    // marked, en «text», ya convirtió entidades como «&#39;»: lo escrito está en raw. En un escape («\*»), el carácter solo.
    text(token: Tokens.Text | Tokens.Escape) {
      return "tokens" in token && token.tokens ? this.parser.parseInline(token.tokens) : escapar(token.type === "escape" ? token.text : token.raw);
    },
  },
});

/** El HTML de un texto con párrafos, listas o código, para set:html. */
export const md = (s: string): string => sinHtml.parse(s, { async: false });

/** Lo mismo en una línea, sin párrafo alrededor: para un texto que va dentro de un <legend> o un <label>. */
export const mdLinea = (s: string): string => sinHtml.parseInline(s, { async: false });
