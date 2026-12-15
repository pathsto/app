// La licencia de una ficha de recursos.json, en palabras: qué es y qué se puede hacer con el material.
// En las fichas va un identificador ("CC-BY-SA-4.0", "sin-licencia-abierta-verificada"…); en la página, nunca.
// Sin dependencias, para poder probarlo con node --test.

const FIJAS: Record<string, string> = {
  "sin-licencia-abierta": "Sin licencia abierta conocida: solo se enlaza",
  "sin-licencia-abierta-verificada": "Sin licencia abierta: solo se enlaza",
  "youtube-estandar": "Licencia estándar de YouTube: se enlaza o se mira con el reproductor de YouTube",
  "dominio-publico": "Dominio público: se puede copiar y adaptar",
  "dominio-publico-eeuu": "Dominio público en Estados Unidos: se puede copiar y adaptar",
  cc0: "CC0, dominio público: se puede copiar y adaptar",
  opencontent: "Licencia OpenContent: se puede copiar y adaptar citando la fuente",
  "psf-2.0": "Licencia de la Python Software Foundation (PSF 2.0): se puede copiar y adaptar citando la fuente",
};

// Qué permite cada combinación de Creative Commons, según la sección 4 de COMO-ARMAR-UNA-CLASE.md.
const CC: Record<string, string> = {
  BY: "se puede copiar y adaptar citando la fuente",
  "BY-SA": "se puede copiar y adaptar citando la fuente y con la misma licencia",
  "BY-ND": "sin cambios, solo se enlaza",
  "BY-NC": "uso no comercial, solo se enlaza",
  "BY-NC-SA": "uso no comercial, solo se enlaza",
  "BY-NC-ND": "uso no comercial y sin cambios, solo se enlaza",
};

const GPL = /^(A|L)?GPL-(\d(?:\.\d)?)(-only|-or-later|\+)?/i;

/** "CC-BY-SA-4.0" → "CC BY-SA 4.0: se puede copiar y adaptar…". Lo que no conoce lo dice sin mostrar el identificador. */
export function licenciaEnPalabras(id: string | undefined | null): string {
  const crudo = (id ?? "").trim();
  if (!crudo) return "Licencia sin indicar: solo se enlaza";
  const fija = FIJAS[crudo.toLowerCase()];
  if (fija) return fija;

  const cc = crudo.match(/^CC[- ](BY(?:-NC)?(?:-SA|-ND)?)[- ](\d\.\d)(-or-later)?$/i);
  if (cc) {
    const tipo = cc[1].toUpperCase();
    return `CC ${tipo} ${cc[2]}${cc[3] ? " o posterior" : ""}: ${CC[tipo]}`;
  }

  // GPL y familia, con o sin un comentario entre paréntesis ("GPL-3.0-or-later (aviso de la ficha; solo enlace)").
  const gpl = crudo.match(GPL);
  if (gpl) {
    const nombre = `${(gpl[1] ?? "").toUpperCase()}GPL ${gpl[2]}${/later|\+/i.test(gpl[3] ?? "") ? " o posterior" : ""}`;
    return `Licencia libre ${nombre}: solo se enlaza`;
  }

  return "Otra licencia: solo se enlaza";
}
