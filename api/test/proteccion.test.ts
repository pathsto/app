// La IP de quien pide (proteccion.ts): sin base, con un contexto de Hono mínimo.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Context } from "hono";
import { ipDelPedido, ENCABEZADO_IP_PROXY, ENCABEZADO_SECRETO_PROXY } from "../src/proteccion.ts";

const contexto = (encabezados: Record<string, string>, remota = "10.0.0.9") =>
  ({
    req: { header: (n: string) => encabezados[n.toLowerCase()] },
    env: { incoming: { socket: { remoteAddress: remota } } },
  }) as unknown as Context;

test("sin secreto de proxy, CF-Connecting-IP y si no la del socket", () => {
  assert.equal(ipDelPedido(contexto({ "cf-connecting-ip": "1.2.3.4" })), "1.2.3.4");
  assert.equal(ipDelPedido(contexto({})), "10.0.0.9");
  // x-pathsto-ip no vale nada si la API no tiene el secreto
  assert.equal(ipDelPedido(contexto({ "cf-connecting-ip": "1.2.3.4", [ENCABEZADO_IP_PROXY]: "5.6.7.8", [ENCABEZADO_SECRETO_PROXY]: "" })), "1.2.3.4");
});

test("con el secreto del Worker, la IP que manda el Worker", () => {
  const cf = { "cf-connecting-ip": "2a06:98c0:3600::103" };
  assert.equal(ipDelPedido(contexto({ ...cf, [ENCABEZADO_IP_PROXY]: "5.6.7.8", [ENCABEZADO_SECRETO_PROXY]: "s3creto" }), "s3creto"), "5.6.7.8");
  assert.equal(ipDelPedido(contexto({ ...cf, [ENCABEZADO_IP_PROXY]: "5.6.7.8", [ENCABEZADO_SECRETO_PROXY]: "otro" }), "s3creto"), cf["cf-connecting-ip"], "secreto equivocado: no se cree");
  assert.equal(ipDelPedido(contexto({ ...cf, [ENCABEZADO_IP_PROXY]: "5.6.7.8" }), "s3creto"), cf["cf-connecting-ip"], "sin secreto: no se cree");
  assert.equal(ipDelPedido(contexto({ ...cf, [ENCABEZADO_SECRETO_PROXY]: "s3creto" }), "s3creto"), cf["cf-connecting-ip"], "sin IP: la de siempre");
});
