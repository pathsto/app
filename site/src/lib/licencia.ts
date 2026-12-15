// La licencia de una ficha de recursos.json, en palabras: qué es y qué se puede hacer con el material.
// En las fichas va un identificador ("CC-BY-SA-4.0", "sin-licencia-abierta-verificada"…); en la página, nunca.
// En castellano y en inglés; otro idioma usa el castellano hasta que se sume acá.
// Sin dependencias, para poder probarlo con node --test.

const FIJAS_ES: Record<string, string> = {
  "sin-licencia-abierta": "Sin licencia abierta conocida: solo se enlaza",
  "sin-licencia-abierta-verificada": "Sin licencia abierta: solo se enlaza",
  "youtube-estandar": "Licencia estándar de YouTube: se enlaza o se mira con el reproductor de YouTube",
  "dominio-publico": "Dominio público: se puede copiar y adaptar",
  "dominio-publico-eeuu": "Dominio público en Estados Unidos: se puede copiar y adaptar",
  cc0: "CC0, dominio público: se puede copiar y adaptar",
  opencontent: "Licencia OpenContent: se puede copiar y adaptar citando la fuente",
  "psf-2.0": "Licencia de la Python Software Foundation (PSF 2.0): se puede copiar y adaptar citando la fuente",
};

const FIJAS_EN: Record<string, string> = {
  "sin-licencia-abierta": "No known open license: linked only",
  "sin-licencia-abierta-verificada": "No open license: linked only",
  "youtube-estandar": "Standard YouTube license: linked or watched with YouTube's player",
  "dominio-publico": "Public domain: can be copied and adapted",
  "dominio-publico-eeuu": "Public domain in the United States: can be copied and adapted",
  cc0: "CC0, public domain: can be copied and adapted",
  opencontent: "OpenContent license: can be copied and adapted with attribution",
  "psf-2.0": "Python Software Foundation license (PSF 2.0): can be copied and adapted with attribution",
};

// Qué permite cada combinación de Creative Commons, según la sección 4 de COMO-ARMAR-UNA-CLASE.md.
const CC_ES: Record<string, string> = {
  BY: "se puede copiar y adaptar citando la fuente",
  "BY-SA": "se puede copiar y adaptar citando la fuente y con la misma licencia",
  "BY-ND": "sin cambios, solo se enlaza",
  "BY-NC": "uso no comercial, solo se enlaza",
  "BY-NC-SA": "uso no comercial, solo se enlaza",
  "BY-NC-ND": "uso no comercial y sin cambios, solo se enlaza",
};

const CC_EN: Record<string, string> = {
  BY: "can be copied and adapted with attribution",
  "BY-SA": "can be copied and adapted with attribution and under the same license",
  "BY-ND": "no changes, linked only",
  "BY-NC": "non-commercial use, linked only",
  "BY-NC-SA": "non-commercial use, linked only",
  "BY-NC-ND": "non-commercial use and no changes, linked only",
};

const TEXTOS = {
  es: { fijas: FIJAS_ES, cc: CC_ES, sin: "Licencia sin indicar: solo se enlaza", posterior: " o posterior", libre: (n: string) => `Licencia libre ${n}: solo se enlaza`, otra: "Otra licencia: solo se enlaza" },
  en: { fijas: FIJAS_EN, cc: CC_EN, sin: "License not stated: linked only", posterior: " or later", libre: (n: string) => `Free license ${n}: linked only`, otra: "Other license: linked only" },
};

const GPL = /^(A|L)?GPL-(\d(?:\.\d)?)(-only|-or-later|\+)?/i;

/** "CC-BY-SA-4.0" → "CC BY-SA 4.0: se puede copiar y adaptar…". Lo que no conoce lo dice sin mostrar el identificador. */
export function licenciaEnPalabras(id: string | undefined | null, idioma = "es"): string {
  const x = TEXTOS[idioma as keyof typeof TEXTOS] ?? TEXTOS.es;
  const crudo = (id ?? "").trim();
  if (!crudo) return x.sin;
  const fija = x.fijas[crudo.toLowerCase()];
  if (fija) return fija;

  const cc = crudo.match(/^CC[- ](BY(?:-NC)?(?:-SA|-ND)?)[- ](\d\.\d)(-or-later)?$/i);
  if (cc) {
    const tipo = cc[1].toUpperCase();
    return `CC ${tipo} ${cc[2]}${cc[3] ? x.posterior : ""}: ${x.cc[tipo]}`;
  }

  // GPL y familia, con o sin un comentario entre paréntesis ("GPL-3.0-or-later (aviso de la ficha; solo enlace)").
  const gpl = crudo.match(GPL);
  if (gpl) {
    const nombre = `${(gpl[1] ?? "").toUpperCase()}GPL ${gpl[2]}${/later|\+/i.test(gpl[3] ?? "") ? x.posterior : ""}`;
    return x.libre(nombre);
  }

  return x.otra;
}
