// "Seguí donde quedaste": con sesión lo dice la API; sin sesión (o en la vista previa), este navegador.
import { api, yo } from "./api";
import { clavesLocales, leerLocal } from "./local";

const raiz = document.documentElement.dataset.raiz ?? "/";
const preview = document.documentElement.dataset.preview === "1";
const linkClase = (id: string) => {
  const [materia, num] = id.split("/");
  return preview ? `${raiz}materias/${materia}/${num}/index.html` : `/materias/${materia}/${num}/`;
};

export async function estadoPortada() {
  const estado = document.getElementById("estado")!;
  const cta = document.getElementById("cta") as HTMLAnchorElement;
  let ultima: { clase: string; pasos: number } | null = null;
  const alumno = preview ? null : await yo();
  if (alumno) {
    const { clases } = await api<{ clases: { clase: string; pasos: number; ultimo: string }[] }>("/progreso");
    const u = [...clases].sort((a, b) => b.ultimo.localeCompare(a.ultimo))[0];
    if (u) ultima = u;
  } else {
    for (const k of clavesLocales("gufa:")) {
      if (k.startsWith("gufa:borrador:")) continue;
      try {
        const e = JSON.parse(leerLocal(k) ?? "{}");
        if (e.completos?.length) ultima = { clase: k.slice(5), pasos: e.completos.length };
      } catch {}
    }
  }
  if (ultima) {
    cta.textContent = "Seguir donde quedaste ";
    cta.href = linkClase(ultima.clase);
    estado.textContent = `Vas por la clase ${ultima.clase.split("/")[1]}: ${ultima.pasos} pasos completos.`;
    estado.hidden = false;
  } else if (!alumno && !preview) {
    estado.innerHTML = `Podés leer sin cuenta. <a href="/entrar/">Entrá con tu mail</a> para guardar tu progreso.`;
    estado.hidden = false;
  }
}
