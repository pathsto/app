#!/usr/bin/env node
// Las imágenes de la marca que no pueden ser SVG, dibujadas con Chromium a partir de los SVG de docs/marca/:
//   site/public/apple-touch-icon.png  180 × 180: el ícono de la pantalla de inicio en iPhone y iPad, el símbolo sobre blanco
//                                     (iOS pinta de negro lo transparente)
//   site/public/og.png               1200 × 630: la vista previa al compartir un enlace (og:image en src/layouts/Pagina.astro),
//                                     la marca completa sobre el panel claro, sin texto de un idioma
// El favicon (site/public/favicon.svg) y el encabezado (src/components/Encabezado.astro) usan el SVG directo. Si cambia
// la marca, cambian esos dos a mano y estas imágenes con: npm run marca
// Necesita Chromium para Playwright: npx playwright install --only-shell chromium
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { raiz } from "./carrera.mjs";

const svg = (nombre) => readFileSync(join(raiz, "docs/marca", `${nombre}.svg`), "utf8");
// Un SVG que ocupa todo su contenedor.
const lleno = (s) => s.replace(/\swidth="\d+"\s+height="\d+"/, ' width="100%" height="100%"');

const IMAGENES = [
  {
    archivo: "site/public/apple-touch-icon.png",
    ancho: 180,
    alto: 180,
    html: `<div style="width:180px;height:180px;background:#fff;display:grid;place-items:center">
      <div style="width:128px;height:128px">${lleno(svg("simbolo"))}</div></div>`,
  },
  {
    archivo: "site/public/og.png",
    ancho: 1200,
    alto: 630,
    html: `<div style="width:1200px;height:630px;background:#edf3ff;display:grid;place-items:center">
      <div style="width:900px;height:192px">${lleno(svg("marca"))}</div></div>`,
  },
];

const navegador = await chromium.launch();
try {
  for (const { archivo, ancho, alto, html } of IMAGENES) {
    const pagina = await navegador.newPage({ viewport: { width: ancho, height: alto } });
    await pagina.setContent(`<!doctype html><body style="margin:0">${html}</body>`);
    await pagina.screenshot({ path: join(raiz, archivo), clip: { x: 0, y: 0, width: ancho, height: alto } });
    await pagina.close();
    console.log(`${archivo} (${ancho} × ${alto})`);
  }
} finally {
  await navegador.close();
}
