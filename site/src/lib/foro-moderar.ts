// La página de moderación del foro (pages/moderar.astro). Lo escrito por otros se muestra con textContent.
import { api, ErrorApi } from "./api";
import { cuerpoDe } from "./foro-cliente";
import { tPagina, prefijoPagina } from "./textos";

type Reportado = { id: number; hilo: number; carrera: string; materia: string; clase: number | null; titulo: string; texto: string; estado: string; creado: string; autor: string | null; reportes: number; reportes_que_ocultan: number; por_revisar: boolean; motivos: string[]; suspendido_hasta: string | null };
type Accion = { id: number; mensaje: number | null; accion: string; motivo: string; hecha_por: string; hasta: string | null; creada: string; alumno: string | null };

export async function iniciarModeracion() {
  const t = tPagina();
  const estado = document.getElementById("moderar-estado")!;
  const fecha = (iso: string) => new Date(iso).toLocaleString(t.idioma === "es" ? "es-AR" : t.idioma, { dateStyle: "medium", timeStyle: "short" });
  const nuevo = <K extends keyof HTMLElementTagNameMap>(tag: K, clase = "", texto = "") => {
    const e = document.createElement(tag);
    if (clase) e.className = clase;
    if (texto) e.textContent = texto;
    return e;
  };

  async function cargar() {
    let datos: { mensajes: Reportado[]; registro: Accion[] };
    try {
      datos = await api("/foro/moderacion");
    } catch (e) {
      if (e instanceof ErrorApi && e.estado === 401) document.getElementById("moderar-sin-sesion")!.hidden = false;
      else estado.textContent = t("foro.moderar.sinPermiso");
      return;
    }
    estado.textContent = datos.mensajes.length ? "" : t("foro.moderar.nada");
    document.getElementById("moderar")!.hidden = false;
    document.getElementById("moderar-mensajes")!.replaceChildren(...datos.mensajes.map(fila));
    document.getElementById("moderar-registro")!.replaceChildren(
      ...datos.registro.map((x) => {
        const li = nuevo("li", "", `${fecha(x.creada)} · `);
        const texto =
          x.hecha_por === "reportes"
            ? `#${x.mensaje ?? "—"}: ${t("foro.moderar.auto")}`
            : t("foro.moderar.fila", { quien: x.hecha_por, accion: t(`foro.moderar.accion.${x.accion}`), mensaje: `#${x.mensaje ?? "—"}`, motivo: x.motivo });
        li.append(texto);
        if (x.alumno) li.append(` (${x.alumno}${x.hasta ? `, ${t("foro.moderar.suspendidoHasta", { fecha: fecha(x.hasta) })}` : ""})`);
        return li;
      }),
    );
  }

  function fila(m: Reportado) {
    const li = nuevo("li", `gufa-foro-mensaje${m.estado === "oculto" ? " oculto" : ""}${m.por_revisar ? " por-revisar" : ""}`);
    const partes = [
      `#${m.id}`,
      m.autor ?? t("foro.cuentaBorrada"),
      fecha(m.creado),
      t(`foro.moderar.estado.${m.estado}`),
      m.por_revisar ? t("foro.moderar.porRevisar") : "",
      t("foro.moderar.reportes", { n: m.reportes }),
      m.reportes ? t("foro.moderar.queOcultan", { n: m.reportes_que_ocultan }) : "",
      m.motivos.map((x) => t(`foro.motivos.${x}`)).join(", "),
      m.suspendido_hasta ? t("foro.moderar.suspendidoHasta", { fecha: fecha(m.suspendido_hasta) }) : "",
    ].filter(Boolean);
    li.append(nuevo("p", "gufa-foro-meta", partes.join(" · ")));
    const enlace = nuevo("a", "", `${m.titulo || "—"} (${t("foro.moderar.irHilo")})`);
    enlace.href = `${prefijoPagina()}/${m.carrera}/materias/${m.materia}/#foro`;
    const donde = nuevo("p", "gufa-nota");
    donde.append(enlace);
    li.append(donde);
    const texto = nuevo("div", "gufa-foro-texto");
    texto.append(cuerpoDe(m.texto));
    li.append(texto);

    const form = nuevo("form", "gufa-foro-reporte");
    const motivo = nuevo("input", "gufa-texto");
    motivo.required = true;
    motivo.maxLength = 300;
    motivo.setAttribute("aria-label", t("foro.moderar.motivo"));
    motivo.placeholder = t("foro.moderar.motivo");
    const dias = nuevo("input", "gufa-texto");
    dias.type = "number";
    dias.min = "1";
    dias.max = "365";
    dias.value = "7";
    dias.style.width = "5rem";
    dias.setAttribute("aria-label", t("foro.moderar.dias"));
    const error = nuevo("span", "gufa-error");
    error.setAttribute("role", "alert");
    const boton = (accion: string, texto: string) => {
      const b = nuevo("button", "gufa-foro-accion", texto);
      b.type = "submit";
      b.value = accion;
      return b;
    };
    form.append(motivo, boton(m.estado === "oculto" ? "mostrar" : "ocultar", t(m.estado === "oculto" ? "foro.moderar.mostrar" : "foro.moderar.ocultar")));
    if (m.estado !== "oculto") form.append(boton("mostrar", t("foro.moderar.mostrar")));
    if (m.autor) form.append(dias, boton("suspender", t("foro.moderar.suspender")));
    form.append(error);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const accion = ((e as SubmitEvent).submitter as HTMLButtonElement | null)?.value ?? "ocultar";
      try {
        await api("/foro/moderacion", { body: { mensaje: m.id, accion, motivo: motivo.value, ...(accion === "suspender" ? { dias: Number(dias.value) } : {}) } });
        estado.textContent = t("foro.moderar.hecho");
        await cargar();
      } catch (err) {
        error.textContent = (err as Error).message;
      }
    });
    li.append(form);
    return li;
  }

  await cargar();
}
