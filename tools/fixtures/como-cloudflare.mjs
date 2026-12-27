// Sirve un sitio armado como Cloudflare: el motor de `wrangler dev` con sus encabezados (_headers), sin el Worker ni la base.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

/** base: la dirección local. pedir: sin fetch, que normaliza los «..» antes de pedir. */
export async function comoCloudflare(DIST) {
  const dir = mkdtempSync(join(tmpdir(), "descargas-"));
  writeFileSync(join(dir, "wrangler.json"), JSON.stringify({ name: "descargas", compatibility_date: "2026-12-01", send_metrics: false, assets: { directory: DIST, html_handling: "auto-trailing-slash", not_found_handling: "404-page" } }));
  const wrangler = spawn(process.execPath, [resolve(import.meta.dirname, "../../node_modules/wrangler/bin/wrangler.js"), "dev", "--config", join(dir, "wrangler.json"), "--ip", "127.0.0.1", "--port", "0"], { cwd: dir, env: { ...process.env, CI: "1" } });
  let salida = "";
  const base = await new Promise((listo, falla) => {
    const mirar = (x) => {
      salida += x;
      const url = /Ready on (http:\/\/\S+)/.exec(salida)?.[1];
      if (url) listo(url);
    };
    wrangler.stdout.on("data", mirar);
    wrangler.stderr.on("data", mirar);
    wrangler.on("exit", () => falla(new Error(salida)));
    setTimeout(() => falla(new Error(`wrangler no arrancó: ${salida}`)), 60_000).unref();
  });

  const pedir = (path) => new Promise((listo, falla) => {
    request(base, { path }, (r) => {
      const partes = [];
      r.on("data", (x) => partes.push(x)).on("end", () => listo({ status: r.statusCode, headers: r.headers, cuerpo: Buffer.concat(partes) }));
    }).on("error", falla).end();
  });
  const cerrar = () => {
    wrangler.removeAllListeners("exit");
    wrangler.kill();
    rmSync(dir, { recursive: true, force: true });
  };
  return { base, pedir, cerrar };
}
