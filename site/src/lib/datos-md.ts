// El Markdown de los textos que vienen en un JSON: enunciados, explicaciones y respuestas modelo de los chequeos, el
// verdadero o falso, las preguntas de las cápsulas y las de un desafío con asistente. Es el Markdown de siempre (párrafos,
// listas, tablas, código, fórmulas, diagramas, enlaces), sin HTML: «Manguera <reforzada>» y «&lt;» se leen como están
// escritos. En las lecturas y los demás archivos .md el HTML sigue andando (html(), en contenido.ts). Para un texto que va
// adentro de un botón, un enlace o un título está enLinea (en-linea.ts), que además no deja enlaces.
// No importa nada de Vite: node --test la importa.
import { Marked, type MarkedExtension, type Token, type Tokens } from "marked";
import { extensionesMedios } from "../../../tools/medios.mjs";

const escapar = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Lo que se lee de unos tokens, sin formato: para el texto alternativo de una imagen. */
const plano = (tokens: Token[]): string => tokens.map((x) => ("tokens" in x && x.tokens ? plano(x.tokens) : x.type !== "text" && "text" in x ? x.text : x.raw)).join("");

const sinHtml = {
  tokenizer: {
    // Sin bloques de HTML, un renglón que empieza con una etiqueta es un párrafo.
    html: () => undefined,
    // Una etiqueta es texto, entera: si no, marked haría un enlace con la dirección de su href o su src.
    tag(src) {
      const raw = this.rules.inline.tag.exec(src)?.[0];
      return raw ? ({ type: "text", raw, text: raw } as unknown as Tokens.Tag) : undefined;
    },
  },
  renderer: {
    // marked, en «text», ya convirtió entidades como «&#39;»: lo escrito está en raw. En un escape («\*»), el carácter solo.
    text(token: Tokens.Text | Tokens.Escape) {
      return "tokens" in token && token.tokens ? this.parser.parseInline(token.tokens) : escapar(token.type === "escape" ? token.text : token.raw);
    },
    // El alt, ya escapado y sin tokens: marked lo usa como viene, sin volver a leer una entidad escrita como «&lt;».
    image(token: Tokens.Image) {
      Object.assign(token, { text: escapar(plano(token.tokens)), tokens: undefined });
      return false;
    },
  },
} satisfies MarkedExtension;
const completo = new Marked(extensionesMedios, sinHtml);
// Sin enlaces: de «[texto](dirección)» queda el texto, y una dirección suelta se lee como está escrita.
const sinEnlaces = new Marked(extensionesMedios, sinHtml, {
  tokenizer: { autolink: () => undefined, url: () => undefined },
  renderer: {
    link(token: Tokens.Link) {
      return this.parser.parseInline(token.tokens);
    },
  },
});

/** El HTML de un texto con párrafos, listas o código, para set:html. */
export const md = (s: string): string => completo.parse(s, { async: false });

/** Lo mismo en una línea, sin párrafo alrededor: para un texto que va dentro de un <legend>. */
export const mdLinea = (s: string): string => completo.parseInline(s, { async: false });

/** Una opción de una cápsula: lo mismo que mdLinea, sin enlaces, porque va dentro de un <label> con su botón de opción. */
export const mdOpcion = (s: string): string => sinEnlaces.parseInline(s, { async: false });
