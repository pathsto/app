// La IP de quien pide (proteccion.ts): sin base, con un contexto de Hono mínimo.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Context } from "hono";
import { ipDelPedido } from "../src/proteccion.ts";

const contexto = (encabezados: Record<string, string>) => ({ req: { header: (n: string) => encabezados[n.toLowerCase()] } }) as unknown as Context;

test("la IP es la de CF-Connecting-IP, y lo que mande el cliente en otros encabezados no cuenta", () => {
  assert.equal(ipDelPedido(contexto({ "cf-connecting-ip": "1.2.3.4" })), "1.2.3.4");
  assert.equal(ipDelPedido(contexto({ "x-forwarded-for": "5.6.7.8", "x-pathsto-ip": "9.9.9.9" })), "desconocida");
  assert.equal(ipDelPedido(contexto({ "cf-connecting-ip": "x".repeat(100) })).length, 64);
});
