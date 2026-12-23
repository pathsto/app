/**
 * Un valor como JSON para el contenido de un <script type="application/json">. El navegador lee ese contenido como texto
 * hasta el primer «</script», y «<!--» cambia dónde termina: con cada «<» escapado, ningún texto del catálogo puede
 * cerrarlo ni agregar HTML. U+2028 y U+2029 valen en JSON, pero hay herramientas que los toman por saltos de línea. Se
 * lee con JSON.parse, que devuelve el mismo valor. Es texto crudo: va con set:html, sin escapar comillas ni «&».
 */
export const jsonEnScript = (valor: unknown): string => JSON.stringify(valor).replace(/[<\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
