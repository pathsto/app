// Recorrido de una clase en el navegador. Un paso se abre cuando se completa el anterior.
// Con sesión, el progreso se guarda en la API; sin sesión, solo en este navegador.
import { api, ErrorApi, yo } from "./api";
import { borrarLocal, escribirLocal, leerLocal } from "./local";

interface Estado {
  completos: string[];
  entregas: Record<string, string>;
  autoev: Record<string, { respuesta: string; correcta: boolean | null }>;
}

const vacio = (): Estado => ({ completos: [], entregas: {}, autoev: {} });

export async function iniciarClase(raiz: HTMLElement) {
  const clase = raiz.dataset.clase!;
  const version = raiz.dataset.version!;
  const claveLocal = `gufa:${clase}`;
  const pasos = [...raiz.querySelectorAll<HTMLLIElement>(".gufa-paso")];

  const local = (): Estado => {
    try {
      return { ...vacio(), ...JSON.parse(leerLocal(claveLocal) ?? "{}") };
    } catch {
      return vacio();
    }
  };
  const guardarLocal = () => escribirLocal(claveLocal, JSON.stringify(estado));
  const preview = document.documentElement.dataset.preview === "1";

  const alumno = preview ? null : await yo();
  let estado: Estado = local();

  if (!alumno) {
    raiz.querySelector<HTMLElement>("#aviso-sesion")!.hidden = false;
    const link = raiz.querySelector<HTMLAnchorElement>("#link-entrar");
    if (link) link.href = `/entrar/?volver=${encodeURIComponent(location.pathname)}`;
  } else {
    const p = await api<{
      pasos: { paso: string }[];
      entregas: { paso: string; contenido: string }[];
      autoevaluaciones: { pregunta: string; respuesta: string; correcta: boolean | null }[];
    }>(`/progreso?clase=${encodeURIComponent(clase)}`);
    const remoto: Estado = {
      completos: p.pasos.map((x) => x.paso),
      entregas: Object.fromEntries(p.entregas.map((e) => [e.paso, e.contenido])),
      autoev: Object.fromEntries(p.autoevaluaciones.map((a) => [a.pregunta, { respuesta: a.respuesta, correcta: a.correcta }])),
    };
    // Si estudió sin sesión en este navegador, sube lo que la cuenta todavía no tiene.
    for (const [id, contenido] of Object.entries(estado.entregas)) {
      if (!(id in remoto.entregas)) {
        await api("/entregas", { body: { clase, paso: id, version, contenido } }).catch(() => {});
        remoto.entregas[id] = contenido;
      }
    }
    for (const [id, a] of Object.entries(estado.autoev)) {
      if (!(id in remoto.autoev)) {
        await api("/autoevaluaciones", { body: { clase, pregunta: id, version, ...a } }).catch(() => {});
        remoto.autoev[id] = a;
      }
    }
    for (const id of estado.completos) {
      if (!remoto.completos.includes(id)) {
        await api("/pasos", { body: { clase, paso: id, version } }).catch(() => {});
        remoto.completos.push(id);
      }
    }
    estado = remoto;
    guardarLocal();
  }

  // --- Guardado: primero la API (si hay sesión), después el espejo local.
  async function guardarEntrega(paso: string, contenido: string) {
    if (alumno) await api("/entregas", { body: { clase, paso, version, contenido } });
    estado.entregas[paso] = contenido;
    guardarLocal();
  }
  async function completar(paso: string) {
    if (alumno) await api("/pasos", { body: { clase, paso, version } });
    if (!estado.completos.includes(paso)) estado.completos.push(paso);
    guardarLocal();
  }
  async function guardarRespuesta(pregunta: string, respuesta: string, correcta: boolean | null) {
    if (alumno) await api("/autoevaluaciones", { body: { clase, pregunta, version, respuesta, correcta } });
    estado.autoev[pregunta] = { respuesta, correcta };
    guardarLocal();
  }

  // --- Dibujo: completos plegados, el actual abierto, los siguientes bloqueados.
  function abrir(li: HTMLLIElement, abierto: boolean) {
    li.querySelector<HTMLElement>(".gufa-paso-cuerpo")!.hidden = !abierto;
    li.querySelector(".gufa-paso-cabecera")!.setAttribute("aria-expanded", String(abierto));
  }

  function dibujar(enfocar = false) {
    const actual = pasos.findIndex((li) => !estado.completos.includes(li.dataset.paso!));
    pasos.forEach((li, i) => {
      const completo = estado.completos.includes(li.dataset.paso!);
      const bloqueado = actual !== -1 && i > actual;
      li.classList.toggle("completo", completo);
      li.classList.toggle("actual", i === actual);
      li.classList.toggle("bloqueado", bloqueado);
      li.querySelector(".gufa-paso-estado")!.textContent = completo ? "✓ completo" : bloqueado ? "se abre al terminar el anterior" : "";
      if (bloqueado) abrir(li, false);
      else if (i === actual) abrir(li, true);
    });
    raiz.querySelector<HTMLElement>("#fin")!.hidden = actual !== -1;
    // Riel y barra de avance
    const hechos = pasos.filter((li) => estado.completos.includes(li.dataset.paso!)).length;
    raiz.querySelector<HTMLElement>("#relleno")!.style.width = `${(hechos / pasos.length) * 100}%`;
    raiz.querySelector<HTMLElement>("#avance-texto")!.textContent = `${hechos} de ${pasos.length}`;
    pasos.forEach((li, i) => {
      const r = raiz.querySelector<HTMLElement>(`[data-riel="${li.dataset.paso}"]`);
      if (!r) return;
      r.className = estado.completos.includes(li.dataset.paso!) ? "completo" : i === actual ? "actual" : actual !== -1 && i > actual ? "bloqueado" : "";
      r.querySelector(".dot")!.textContent = estado.completos.includes(li.dataset.paso!) ? "✓" : String(i + 1);
    });
    if (enfocar && actual !== -1) pasos[actual].scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const mostrarError = (li: HTMLElement, e: unknown) => {
    const el = li.querySelector<HTMLElement>(".gufa-error")!;
    if (e instanceof ErrorApi && e.estado === 401) {
      el.innerHTML = `Tu sesión venció. <a href="/entrar/?volver=${encodeURIComponent(location.pathname)}">Entrá de nuevo</a>; lo que escribiste queda guardado en este navegador.`;
    } else {
      el.textContent = e instanceof Error ? `No se pudo guardar: ${e.message}` : "No se pudo guardar.";
    }
    el.hidden = false;
  };

  // --- Cada paso
  for (const li of pasos) {
    const paso = li.dataset.paso!;
    const tipo = li.dataset.tipo!;
    const cabecera = li.querySelector<HTMLButtonElement>(".gufa-paso-cabecera")!;
    cabecera.addEventListener("click", () => {
      if (li.classList.contains("bloqueado")) return;
      abrir(li, li.querySelector<HTMLElement>(".gufa-paso-cuerpo")!.hidden);
    });

    // Textos: recuperar lo guardado o el borrador, y guardar borrador mientras escribe.
    const area = li.querySelector<HTMLTextAreaElement>(".gufa-texto");
    if (area) {
      const claveBorrador = `gufa:borrador:${clase}:${paso}`;
      area.value = estado.entregas[paso] ?? leerLocal(claveBorrador) ?? area.value;
      area.addEventListener("input", () => escribirLocal(claveBorrador, area.value));
    }

    const solucion = li.querySelector<HTMLElement>(".gufa-solucion");
    if (solucion && estado.completos.includes(paso)) solucion.hidden = false;

    li.querySelector<HTMLButtonElement>("[data-accion=completar]")?.addEventListener("click", async (e) => {
      const b = e.currentTarget as HTMLButtonElement;
      b.disabled = true;
      try {
        await completar(paso);
        abrir(li, false);
        dibujar(true);
      } catch (err) {
        mostrarError(li, err);
      } finally {
        b.disabled = false;
      }
    });

    li.querySelector<HTMLButtonElement>("[data-accion=entregar]")?.addEventListener("click", async (e) => {
      const b = e.currentTarget as HTMLButtonElement;
      const valor = area!.value.trim();
      const min = Number(area!.dataset.min ?? 1);
      const err = li.querySelector<HTMLElement>(".gufa-error")!;
      if (valor.length < min) {
        err.textContent = `Escribí un poco más (al menos ${min} caracteres). Lo que importa es que lo pienses vos.`;
        err.hidden = false;
        return;
      }
      err.hidden = true;
      b.disabled = true;
      try {
        await guardarEntrega(paso, valor);
        await completar(paso);
        borrarLocal(`gufa:borrador:${clase}:${paso}`);
        if (solucion) {
          solucion.hidden = false; // el error plantado muestra la solución y queda abierto para leerla
          dibujar(false);
        } else {
          abrir(li, false);
          dibujar(true);
        }
        if (tipo === "entrega") li.querySelector(".gufa-paso-estado")!.textContent = "✓ entregada";
      } catch (er) {
        mostrarError(li, er);
      } finally {
        b.disabled = false;
      }
    });

    if (tipo === "autoevaluacion") iniciarAutoevaluacion(li, paso);
  }

  function iniciarAutoevaluacion(li: HTMLLIElement, paso: string) {
    const items = [...li.querySelectorAll<HTMLLIElement>(".gufa-pregunta")];

    const revisarFin = async () => {
      if (items.every((q) => q.dataset.pregunta! in estado.autoev) && !estado.completos.includes(paso)) {
        await completar(paso);
        dibujar(true);
      }
    };

    const mostrarDevolucion = (q: HTMLLIElement, respuesta: string, correcta: boolean | null, autocorregida: boolean) => {
      q.classList.add("respondida");
      q.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLButtonElement>("input, textarea, .gufa-responder").forEach((el) => (el.disabled = true));
      const dev = q.querySelector<HTMLElement>(".gufa-devolucion")!;
      dev.hidden = false;
      const res = q.querySelector<HTMLElement>(".gufa-resultado")!;
      if (q.dataset.tipo === "opcion") {
        const radio = q.querySelector<HTMLInputElement>(`input[value="${CSS.escape(respuesta)}"]`);
        if (radio) radio.checked = true;
        q.querySelector<HTMLInputElement>(`input[value="${q.dataset.correcta}"]`)?.parentElement?.classList.add("correcta");
        res.textContent = correcta ? "Bien." : "No era esa.";
        res.className = `gufa-resultado ${correcta ? "ok" : "mal"}`;
      } else {
        q.querySelector<HTMLTextAreaElement>("textarea")!.value = respuesta;
        const auto = q.querySelector<HTMLElement>(".gufa-autocorreccion")!;
        auto.hidden = autocorregida;
        res.textContent = autocorregida ? `Te pusiste: ${correcta === true ? "bien" : correcta === false ? "mal" : "a medias"}.` : "";
      }
    };

    for (const q of items) {
      const id = q.dataset.pregunta!;
      const guardada = estado.autoev[id];
      if (guardada) mostrarDevolucion(q, guardada.respuesta, guardada.correcta, true);

      q.querySelector<HTMLButtonElement>(".gufa-responder")!.addEventListener("click", async () => {
        try {
          if (q.dataset.tipo === "opcion") {
            const elegida = q.querySelector<HTMLInputElement>("input:checked");
            if (!elegida) return;
            const correcta = elegida.value === q.dataset.correcta;
            await guardarRespuesta(id, elegida.value, correcta);
            mostrarDevolucion(q, elegida.value, correcta, true);
            await revisarFin();
          } else {
            const t = q.querySelector<HTMLTextAreaElement>("textarea")!.value.trim();
            if (t.length < 5) return;
            // Primero muestra la respuesta modelo; se guarda cuando el alumno se autocorrige.
            mostrarDevolucion(q, t, null, false);
          }
        } catch (e) {
          mostrarError(li, e);
        }
      });

      q.querySelectorAll<HTMLButtonElement>(".gufa-autocorreccion button").forEach((b) =>
        b.addEventListener("click", async () => {
          const correcta = b.dataset.correcta === "true" ? true : b.dataset.correcta === "false" ? false : null;
          const t = q.querySelector<HTMLTextAreaElement>("textarea")!.value.trim();
          try {
            await guardarRespuesta(id, t, correcta);
            mostrarDevolucion(q, t, correcta, true);
            await revisarFin();
          } catch (e) {
            mostrarError(li, e);
          }
        }),
      );
    }
  }

  // El riel lleva a cada paso abierto.
  raiz.querySelectorAll<HTMLButtonElement>("[data-ir]").forEach((b) =>
    b.addEventListener("click", () => {
      const li = pasos.find((x) => x.dataset.paso === b.dataset.ir)!;
      if (li.classList.contains("bloqueado")) return;
      abrir(li, true);
      li.scrollIntoView({ behavior: "smooth", block: "start" });
    }),
  );

  dibujar(false);
}
