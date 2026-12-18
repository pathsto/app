// El nombre corto de una llave (site/src/lib/nombres.ts): de las listas propias, sin nada feo adentro, y siempre el mismo
// para los mismos bytes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { COSAS, RE_NOMBRE, SERES, nombreDeBytes } from "../site/src/lib/nombres.ts";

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
});

test("nombre de unos bytes: dos palabras y un número de dos cifras, siempre el mismo", () => {
  for (let i = 0; i < 500; i++) {
    const b = crypto.getRandomValues(new Uint8Array(16));
    const n = nombreDeBytes(b);
    assert.match(n, RE_NOMBRE);
    const [ser, cosa, numero] = n.split("-");
    assert.ok(SERES.includes(ser) && COSAS.includes(cosa), n);
    assert.ok(![13, 14, 18, 28, 69, 88].includes(Number(numero)), n);
    assert.equal(nombreDeBytes(b), n);
  }
  assert.equal(nombreDeBytes(new Uint8Array(16)), `${SERES[0]}-${COSAS[0]}-10`);
});
