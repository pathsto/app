// Los nombres que pone el sistema: de las listas propias, sin nada feo adentro y con número solo si hace falta.
import { test } from "node:test";
import assert from "node:assert/strict";
import { COSAS, RE_NOMBRE, SERES, nombreAlAzar } from "../src/nombres.ts";
import { huellaDeMail, normalizarMail } from "../src/cripto.ts";

// Pedazos que no pueden aparecer en ninguna palabra de las listas, en castellano y en inglés.
const FEAS = [
  "puta", "puto", "pija", "pito", "culo", "concha", "verga", "mierda", "coger", "cogi", "teta", "orto", "forro", "boludo",
  "pelotud", "idiota", "imbecil", "mogolic", "trolo", "marica", "negro", "nazi", "hitler", "gay", "lesb", "sexo", "sex",
  "porn", "fuck", "shit", "cunt", "dick", "cock", "piss", "ass", "tit", "cum", "fag", "nig", "rape", "kill", "muerte",
  "mata", "droga", "nabo", "burro", "vaca", "foca", "rata", "cerdo", "chancho", "gallina", "zorra", "perra",
];

test("las listas: sin repetidas, solo letras sin tildes y sin nada feo adentro", () => {
  for (const lista of [SERES, COSAS]) {
    assert.equal(new Set(lista).size, lista.length, "sin repetidas");
    for (const p of lista) {
      assert.match(p, /^[a-z]{3,12}$/, p);
      for (const f of FEAS) assert.ok(!p.includes(f), `${p} contiene ${f}`);
    }
  }
  assert.ok(SERES.length * COSAS.length >= 2_000, "alcanzan para muchas cuentas sin número");
});

test("nombre al azar: dos palabras, y con número después de chocar unas veces", () => {
  for (let i = 0; i < 200; i++) {
    const sin = nombreAlAzar(0);
    assert.match(sin, /^[a-z]+-[a-z]+$/);
    const [ser, cosa] = sin.split("-");
    assert.ok(SERES.includes(ser) && COSAS.includes(cosa));
    const con = nombreAlAzar(5);
    assert.match(con, /^[a-z]+-[a-z]+-[0-9]{2}$/);
    assert.ok(![13, 14, 18, 28, 69, 88].includes(Number(con.split("-")[2])));
    assert.match(nombreAlAzar(10), /^[a-z]+-[a-z]+-[0-9]{3}$/);
    for (const n of [sin, con, nombreAlAzar(10)]) assert.match(n, RE_NOMBRE);
  }
});

test("huella del mail: misma para el mismo mail escrito distinto, distinta con otra clave, y no contiene el mail", async () => {
  assert.equal(normalizarMail("  Yo@Ejemplo.COM \n"), "yo@ejemplo.com");
  const h = await huellaDeMail("clave", "yo@ejemplo.com");
  assert.match(h, /^[0-9a-f]{64}$/);
  assert.equal(await huellaDeMail("clave", " YO@ejemplo.com "), h);
  assert.notEqual(await huellaDeMail("otra-clave", "yo@ejemplo.com"), h);
  assert.notEqual(await huellaDeMail("clave", "tu@ejemplo.com"), h);
});
