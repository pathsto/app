// Qué pasos pide hoy cada clase, resumidos. La página de una clase lo consulta al completar el último paso, para saber si lo que mostraba seguía
// publicado (lib/clase-suya.ts, confirmarPlan). Es el mismo archivo para todas las personas.
import type { APIRoute } from "astro";
import { planesPublicados } from "../../lib/contenido";

export const GET: APIRoute = () => new Response(JSON.stringify(planesPublicados()), { headers: { "content-type": "application/json; charset=utf-8" } });
