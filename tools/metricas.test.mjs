// Las claves y franjas que manda el sitio (site/src/lib/metricas.ts) tienen que ser las que acepta la API.
import { test } from "node:test";
import assert from "node:assert/strict";
import { claveDeVista, claveDePaso, claveDePregunta, valorDeRespuesta, franjaLcp, franjaInp } from "../site/src/lib/metricas.ts";
import { leerEventos } from "../api/src/metricas.ts";

const acepta = (evento) => leerEventos({ eventos: [evento] }).length === 1;

test("lo que arma el sitio, la API lo acepta", () => {
  assert.equal(claveDeVista("/ciberseguridad/materias/redes/03"), "/ciberseguridad/materias/redes/03/");
  assert.equal(claveDeVista("/en/"), "/en/");
  assert.equal(claveDeVista("/no existe/"), null);
  assert.equal(claveDeVista("/Wp-Admin.php"), null);
  assert.equal(claveDePaso("ciberseguridad", "redes/03", 3, "autoevaluacion"), "ciberseguridad/redes/03#04-autoevaluacion");
  assert.ok(acepta(["vista", claveDeVista("/ciberseguridad/materias/redes/03")]));
  assert.ok(acepta(["paso", claveDePaso("base", "logica/01", 0, "previa")]));
  for (const c of [true, false, null]) assert.ok(acepta(["pregunta", claveDePregunta("base", "logica/01", "p1"), valorDeRespuesta(c)]));
  assert.ok(acepta(["pregunta", claveDePregunta("ciberseguridad", "redes/vf", "rec-07"), "no-se"]));
  for (const ms of [100, 2500, 2501, 4000, 9000]) assert.ok(acepta(["lcp", "tactil", franjaLcp(ms)]));
  for (const ms of [16, 200, 201, 500, 900]) assert.ok(acepta(["inp", "puntero", franjaInp(ms)]));
  assert.deepEqual([2500, 2501, 4001].map(franjaLcp), ["hasta-2.5s", "hasta-4s", "mas"]);
  assert.deepEqual([200, 201, 501].map(franjaInp), ["hasta-200ms", "hasta-500ms", "mas"]);
});
