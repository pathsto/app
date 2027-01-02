#!/usr/bin/env node
// Las imágenes de la marca que no pueden ser SVG, dibujadas con Chromium a partir de los SVG de docs/marca/:
//   site/public/apple-touch-icon.png  180 × 180: el ícono de la pantalla de inicio en iPhone y iPad, el símbolo sobre blanco
//                                     (iOS pinta de negro lo transparente)
//   site/public/og.png               1200 × 630: la vista previa al compartir un enlace (og:image en internal/sitio/plantillas/Pagina.html),
//                                     la marca completa sobre el panel claro, sin texto de un idioma, de 562 px: entra
//                                     entera en el cuadrado del medio (630 × 630) que recortan algunas redes
//   site/public/favicon.ico           32 × 32: el favicon de respaldo para los navegadores que no leen SVG, el símbolo
//                                     sobre transparente (un ICO con un PNG adentro)
// El favicon (site/public/favicon.svg) y el encabezado (internal/sitio/plantillas/Encabezado.html) usan el SVG directo. Si cambia
// la marca, cambian esos dos a mano y estas imágenes con: npm run marca
// Necesita Chromium para Playwright: npx playwright install --only-shell chromium
import { readFileSync, writeFileSync } from "node:fs";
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
      <div style="width:562px;height:120px">${lleno(svg("marca"))}</div></div>`,
  },
  {
    archivo: "site/public/favicon.ico",
    ancho: 32,
    alto: 32,
    transparente: true,
    html: `<div style="width:32px;height:32px">${lleno(svg("simbolo"))}</div>`,
  },
];

/** Un ICO con una sola imagen PNG adentro (lo leen todos los navegadores desde hace años). */
function ico(png, ancho, alto) {
  const cabeza = Buffer.alloc(22);
  cabeza.writeUInt16LE(0, 0); // reservado
  cabeza.writeUInt16LE(1, 2); // 1: ícono
  cabeza.writeUInt16LE(1, 4); // una imagen
  cabeza.writeUInt8(ancho % 256, 6);
  cabeza.writeUInt8(alto % 256, 7);
  cabeza.writeUInt8(0, 8); // sin paleta
  cabeza.writeUInt8(0, 9);
  cabeza.writeUInt16LE(1, 10); // planos
  cabeza.writeUInt16LE(32, 12); // bits por píxel
  cabeza.writeUInt32LE(png.length, 14);
  cabeza.writeUInt32LE(22, 18); // dónde empieza la imagen
  return Buffer.concat([cabeza, png]);
}

const navegador = await chromium.launch();
try {
  for (const { archivo, ancho, alto, html, transparente } of IMAGENES) {
    const pagina = await navegador.newPage({ viewport: { width: ancho, height: alto } });
    await pagina.setContent(`<!doctype html><body style="margin:0;background:transparent">${html}</body>`);
    const png = await pagina.screenshot({ clip: { x: 0, y: 0, width: ancho, height: alto }, omitBackground: !!transparente });
    writeFileSync(join(raiz, archivo), archivo.endsWith(".ico") ? ico(png, ancho, alto) : png);
    await pagina.close();
    console.log(`${archivo} (${ancho} × ${alto})`);
  }
} finally {
  await navegador.close();
}
