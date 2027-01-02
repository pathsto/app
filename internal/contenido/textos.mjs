// Regenerar con go generate ./internal/contenido. El orden forma parte de la huella.
import { TEXTOS } from "../../tools/idiomas.mjs";
import { writeFileSync } from "node:fs";
const campos = forma => Object.entries(forma).map(([nombre, f]) => ({
  nombre, ...(typeof f === "string" ? {tipo:f} : {por:f.porId, campos:campos(f.forma ?? f)})
}));
writeFileSync("textos.json", JSON.stringify(Object.fromEntries(Object.entries(TEXTOS).map(([k,f])=>[k,campos(f)])),null,2)+"\n");
