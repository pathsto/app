/** Textos que romperían un <script> con JSON mal escapado: lo cierran, abren un comentario o alteran las comillas. */
export const HOSTILES = [
  "</script><img src=x onerror=\"window.inyectado = 1\">",
  "</SCRIPT\t><script>window.inyectado = 1</script>",
  "</script",
  "<!--",
  "<!-- <script>",
  "<!--<script></script>-->",
  "]]><![CDATA[",
  "antes\u2028medio\u2029después",
  "\"comillas\" 'simples' `invertidas`",
  "\\\"},{\\\\u003c \\u003c/script\\u003e \\",
  "&lt;/script&gt; &quot; &amp; <b>negrita</b>",
  "\u0000\u001f\n\r\t",
];
