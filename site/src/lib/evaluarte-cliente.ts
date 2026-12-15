// La sección «Evaluarte» de la página de una materia, en el navegador: copiar el examinador, las casillas de la lista
// (guardadas solo en este navegador) y el último intento del verdadero o falso. No se manda nada al servidor.
import { tPagina } from "./textos";

/** Dónde guarda este navegador lo de la evaluación de una materia: gufa:<ámbito>:<materia>/evaluacion[:lista]. */
export const claveEvaluacion = (ambito: string, materia: string, parte?: string) => `gufa:${ambito}:${materia}/evaluacion${parte ? `:${parte}` : ""}`;

export interface Intento {
  fecha: string;
  puntaje: number;
  total: number;
  aprueba: number;
  aprobado: boolean;
}

/** Los intentos del verdadero o falso guardados en este navegador, del más viejo al último. */
export function intentosLocales(ambito: string, materia: string): Intento[] {
  try {
    const v = JSON.parse(localStorage.getItem(claveEvaluacion(ambito, materia)) ?? "{}");
    return Array.isArray(v.intentos) ? v.intentos : [];
  } catch {
    return [];
  }
}

/** El texto de un intento: «Tu último intento, el 15 de diciembre: 17 de 20, aprobado.» */
export function textoIntento(i: Intento, idioma: string, t = tPagina()): string {
  const fecha = new Intl.DateTimeFormat(idioma, { dateStyle: "long" }).format(new Date(i.fecha));
  return t(i.aprobado ? "vf.ultimo.aprobado" : "vf.ultimo.todaviaNo", { fecha, puntaje: i.puntaje, total: i.total });
}

async function copiar(texto: string, area: HTMLTextAreaElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    // Sin permiso para el portapapeles: se selecciona el texto y se prueba a la vieja usanza.
    area.focus();
    area.select();
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    }
  }
}

export function iniciarEvaluarte(raiz: HTMLElement) {
  const t = tPagina();
  const idioma = document.documentElement.lang || "es";
  const ambito = raiz.dataset.ambito!;
  const materia = raiz.dataset.materia!;

  const area = raiz.querySelector<HTMLTextAreaElement>("#examinador-texto");
  const boton = raiz.querySelector<HTMLButtonElement>("#examinador-copiar");
  const estado = raiz.querySelector<HTMLElement>("#examinador-estado");
  if (area && boton && estado) {
    boton.addEventListener("click", async () => {
      const ok = await copiar(area.value, area);
      estado.textContent = t(ok ? "evaluarte.examinador.copiado" : "evaluarte.examinador.noCopiado");
    });
  }

  const lista = raiz.querySelector<HTMLElement>("#lista-cotejo");
  if (lista) {
    const clave = claveEvaluacion(ambito, materia, "lista");
    const casillas = [...lista.querySelectorAll<HTMLInputElement>("input[data-casilla]")];
    const cuenta = lista.querySelector<HTMLElement>("#lista-cuenta")!;
    const leer = (): number[] => {
      try {
        const v = JSON.parse(localStorage.getItem(clave) ?? "[]");
        return Array.isArray(v) ? v : [];
      } catch {
        return [];
      }
    };
    const contar = () => {
      const n = casillas.filter((c) => c.checked).length;
      cuenta.textContent = t("evaluarte.lista.marcadas", { n, total: casillas.length });
    };
    const marcadas = new Set(leer());
    for (const c of casillas) {
      c.checked = marcadas.has(Number(c.dataset.casilla));
      c.addEventListener("change", () => {
        const ahora = casillas.filter((x) => x.checked).map((x) => Number(x.dataset.casilla));
        try {
          if (ahora.length) localStorage.setItem(clave, JSON.stringify(ahora));
          else localStorage.removeItem(clave);
        } catch {
          // Sin localStorage las casillas andan igual, solo que no quedan guardadas.
        }
        contar();
      });
    }
    lista.querySelector<HTMLButtonElement>("#lista-vaciar")!.addEventListener("click", () => {
      for (const c of casillas) c.checked = false;
      try {
        localStorage.removeItem(clave);
      } catch {
        // Nada que borrar.
      }
      contar();
    });
    contar();
  }

  const ultimo = raiz.querySelector<HTMLElement>("#vf-ultimo");
  const intento = intentosLocales(ambito, materia).at(-1);
  if (ultimo && intento) {
    ultimo.textContent = textoIntento(intento, idioma, t);
    ultimo.hidden = false;
  }
}
