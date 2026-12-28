// El Markdown de un campo de un renglón o de un párrafo corto: la opción de una pregunta, la pregunta previa, el título de
// un paso, «Antes de empezar»… Es el mismo de los enunciados (marked, con las fórmulas de tools/medios.mjs), más cerrado,
// porque estos textos van dentro de un <label>, de un enlace o de un título:
//   - sin HTML: «<b>», «/proc/<PID>» o «&amp;» se leen como están escritos;
//   - sin enlaces: de «[texto](dirección)» queda el texto, y una dirección suelta se lee como está escrita;
//   - las barras y las entidades quedan escritas: «C:\*.txt» y «&#39;» no pierden nada (solo «\$» es un signo de pesos, como en
//     tools/medios.mjs);
//   - lo tachado va con dos «~»: «~5 y ~8» queda igual;
//   - la cursiva y la negrita van con asteriscos y separadas de la palabra: «256*1024*1024» y «__pycache__» quedan igual.
// Lo que se guarda y las huellas salen del texto original, no de acá. No importa nada de Vite: node --test la importa.
import { Lexer, Marked, type Token, type Tokens } from "marked";
import { extensionesMedios } from "../../../tools/medios.mjs";

const escapar = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Lo que se lee de un pedazo sin formato: tal cual está escrito. marked, en «text», ya sacó la barra y convirtió «&#39;». */
const literal = (token: Tokens.Text | Tokens.Escape) => (token.raw === "\\$" ? "$" : token.raw);

const cerrado = new Marked(extensionesMedios, {
  // Sin reconocer etiquetas ni direcciones, «<» y «https://…» quedan en el texto.
  tokenizer: {
    tag: () => undefined,
    autolink: () => undefined,
    url: () => undefined,
    br: (src) => (src[0] === "\\" ? undefined : false), // false: como siempre
    del: (src) => (src.startsWith("~~") ? false : undefined),
    emStrong: (src, _, anterior = "") => (src[0] === "_" || /[\p{L}\p{N}*]/u.test(anterior) ? undefined : false),
  },
  renderer: {
    text(token: Tokens.Text | Tokens.Escape) {
      return "tokens" in token && token.tokens ? this.parser.parseInline(token.tokens) : escapar(literal(token));
    },
    link(token: Tokens.Link) {
      return this.parser.parseInline(token.tokens);
    },
    image(token: Tokens.Image) {
      return this.parser.parseInline(token.tokens);
    },
  },
});

/** El HTML de un campo de texto, para set:html: código, negrita, cursiva y fórmulas; nunca HTML del texto ni enlaces. */
export const enLinea = (s: string): string => cerrado.parseInline(s, { async: false });

const leido = (tokens: Token[]): string =>
  tokens.map((x) => ("tokens" in x && x.tokens ? leido(x.tokens) : x.type === "formula" ? x.raw : x.type === "br" ? "\n" : x.type === "text" || x.type === "escape" ? literal(x as Tokens.Text) : "text" in x ? x.text : x.raw)).join("");

/** Lo mismo que se lee en enLinea, sin formato: para un atributo, una descripción o un texto que arma el navegador. */
export const sinFormato = (s: string): string => leido(Lexer.lexInline(s, cerrado.defaults));
