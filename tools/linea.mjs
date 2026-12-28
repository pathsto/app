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

/**
 * Lo que una línea no puede traer, con el pedazo que molesta y por qué. Un «<» suelto y un correo valen: se leen como están.
 * Con sinMarkdown, para un texto que se muestra tal cual (un título, una opción), tampoco puede traer marcas de Markdown.
 */
export function problemasDeLinea(texto, { sinMarkdown = false } = {}) {
  const problemas = new Set();
  const tokens = marked.Lexer.lexInline(texto, marked.defaults);
  marked.walkTokens(tokens, (t) => {
    if (t.type === "html") problemas.add(`una etiqueta HTML («${t.raw}»), que no se admite; ${sinMarkdown ? "nombrala sin los signos < y >" : "para mostrarla, va entre comillas invertidas"}`);
    else if (t.type === "image") problemas.add(`una imagen («${t.raw}»), que no se admite`);
    else if (t.type === "link" && !WEB.test(t.href) && t.href !== `mailto:${t.text}`) problemas.add(`un enlace a «${t.href}», y solo se admiten los que empiezan con http:// o https://`);
  });
  // Una dirección o un correo sueltos, que marked convierte en enlace, se muestran igual.
  if (sinMarkdown) for (const t of tokens) if (!["text", "html", "image"].includes(t.type) && t.raw !== t.text) problemas.add(`Markdown («${t.raw}»), y ese texto se muestra tal cual: va sin marcas ni enlaces`);
  return [...problemas];
}
