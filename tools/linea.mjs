// Markdown de una línea que nunca deja pasar HTML: para textos que llegan de un JSON y se muestran con set:html. Lo usan el
// validador, que rechaza lo que acá no se dibuja, y el sitio (Comparacion.astro).
import { Marked } from "marked";

const WEB = /^https?:\/\//i;
// Una entidad ya escrita (&amp;) queda como está, igual que en marked.
const escapar = (s) => s.replace(/&(?!(?:#\d{1,7}|#x[\da-f]{1,6}|\w+);)/gi, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const marked = new Marked({
  gfm: true,
  renderer: {
    // Una etiqueta y una imagen se leen como están escritas; de un enlace que no es a la web queda su texto.
    html: ({ raw }) => escapar(raw),
    // Después de un <script> sin cerrar, marked da el texto por escapado y no lo toca: acá se escapa siempre.
    text: ({ text }) => escapar(text),
    image: ({ raw }) => escapar(raw),
    link({ href, tokens }) {
      return WEB.test(href) ? false : this.parser.parseInline(tokens);
    },
  },
});

/** El HTML de una línea: negrita, cursiva, código y enlaces a la web. Lo demás sale escapado. */
export const lineaSegura = (texto) => marked.parseInline(texto, { async: false });

/** Lo que una línea no puede traer: ["una etiqueta HTML", …]. */
export function problemasDeLinea(texto) {
  const problemas = new Set();
  marked.walkTokens(marked.Lexer.lexInline(texto, marked.defaults), (t) => {
    // La segunda, para una etiqueta mal escrita, que marked da por texto.
    if (t.type === "html" || (t.type === "text" && !t.tokens && /<[a-z/!?]/i.test(t.raw))) problemas.add("una etiqueta HTML");
    else if (t.type === "image") problemas.add("una imagen");
    else if (t.type === "link" && !WEB.test(t.href)) problemas.add("un enlace que no empieza con https://");
  });
  return [...problemas];
}
