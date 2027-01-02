// Con lo leído en este navegador: «Seguir» lleva a la primera sin leer y cada unidad dice cuántas leíste.
import { claveLocal } from "../lib/local";
import { SUFIJO, apartadas, apartar, elegirRecorrido, enRapido, lugarGuardado, rapidoGuardado, type Lugar, type Seccion } from "../lib/lugar";
import { cuenta, cuentanEnLaEtapa, enElRapido, seguirEnElPlan, terminado, type ParteDelPlan, type Paso } from "../lib/plan-atajo";
import { empezada, leerEstado, leida, pendientes, retomar, type EstadoCapsula } from "../lib/capsulas-repaso";

function destinoSeguro(ruta: string): string | null {
  const segmento = /^[A-Za-z0-9._-]+$/;
  const u = new URL("/", location.origin);
  if (ruta.startsWith("#")) {
    const ancla = ruta.slice(1);
    if (!segmento.test(ancla)) return null;
    u.hash = "#" + encodeURIComponent(ancla);
    return u.hash;
  }

  const [camino, ancla = ""] = ruta.split("#", 2);
  const partes = camino.split("/").filter(Boolean);
  if (!partes.length || !partes.every((p) => segmento.test(p))) return null;
  if (ancla && !segmento.test(ancla)) return null;
  u.pathname = "/" + partes.map(encodeURIComponent).join("/") + (camino.endsWith("/") ? "/" : "");
  if (ancla) u.hash = "#" + encodeURIComponent(ancla);
  if (u.origin !== location.origin || !u.pathname.startsWith("/") || u.pathname.startsWith("//")) return null;
  return `${u.pathname}${u.hash}`;
}

const el = document.querySelector("[data-curso-datos]");
if (el) {
  const d = JSON.parse(el.textContent ?? "{}") as {
    secciones: Record<Seccion, string>;
    curso: string;
    repaso: number[];
    repasar: { one: string; other: string };
    /** Solo si tiene recorrido rápido. */
    faltan?: { one: string; other: string };
    masHechas?: { one: string; other: string };
    delRapido?: string;
    catalogo: (ParteDelPlan & { titulo: string; href: string; sinPreguntas?: true })[];
    /** Solo en un atajo con lecciones. */
    elegir?: string;
    seguir: string;
    terminado: string;
    leidas: string;
  };
  const estados = new Map<string, EstadoCapsula>(
    d.catalogo.map((c) => {
      try {
        return [c.id, leerEstado(localStorage.getItem(claveLocal(d.curso, c.id)))];
      } catch {
        return [c.id, leerEstado(null)];
      }
    }),
  );
  const cuales = (si: (e: EstadoCapsula) => boolean) => new Set(d.catalogo.filter((c) => si(estados.get(c.id)!)).map((c) => c.id));
  const leidas = cuales(leida);
  /** Las partes como cuentan en el recorrido activo. */
  const partes = () => (d.faltan && enRapido() ? enElRapido(d.catalogo) : d.catalogo);
  const conNumero = (texto: { one: string; other: string }, n: number) => (n === 1 ? texto.one : texto.other).replace("{n}", String(n));
  // Cuántas van en cada etapa, de las que cuentan en el recorrido activo. Con las demás a la vista, se aclara que son las del rápido.
  const contarEtapas = () => {
    const texto = document.querySelector(".atajo-plan[data-todas]") ? d.delRapido! : d.leidas;
    for (const s of document.querySelectorAll<HTMLElement>("[data-unidad-leidas]")) {
      const ids = cuentanEnLaEtapa(partes().filter((c) => c.id.startsWith(`${s.dataset.unidadLeidas}/`) && (c.rapida || !enRapido())), leidas);
      if (d.faltan) s.textContent = "";
      if (ids.length) s.textContent = texto.replace("{n}", String(ids.filter((c) => leidas.has(c.id)).length)).replace("{total}", String(ids.length));
    }
  };
  const dibujar = () => {
    // Los repasos de hoy, con lo que se sabe en este navegador.
    const n = pendientes(d.catalogo.map((c) => ({ id: c.id, estado: estados.get(c.id)!, preguntas: c.sinPreguntas ? [] : ["?"] })), d.repaso, new Date()).length;
    const repasar = document.querySelector<HTMLAnchorElement>("[data-repasar]");
    if (repasar && n) {
      repasar.textContent = `${conNumero(d.repasar, n)} →`;
      repasar.hidden = false;
    }
    const plan = document.querySelector<HTMLElement>(".atajo-plan");
    if (plan) seguirAtajo(plan);
    if (!leidas.size && !d.faltan) return;
    const sigue = retomar(d.catalogo, (id) => leidas.has(id));
    const boton = document.querySelector<HTMLAnchorElement>("[data-seguir]");
    if (boton && sigue && !plan) {
      const href = destinoSeguro(sigue.href);
      if (href) boton.setAttribute("href", href);
      boton.textContent = `${d.seguir.replace("{titulo}", sigue.titulo)} →`;
    } else if (boton && !d.elegir && terminado(d.catalogo, leidas) && !document.querySelector("[data-terminado]")) {
      const p = document.createElement("p");
      p.className = "gufa-nota";
      p.dataset.terminado = "";
      p.textContent = d.terminado;
      boton.after(p);
    }
    for (const li of document.querySelectorAll<HTMLElement>(".cap-unidad-lista li[data-id]")) li.querySelector<HTMLElement>("[data-leida]")!.hidden = !leidas.has(li.dataset.id!);
    contarEtapas();
  };
  // En un atajo se sigue en la sección donde quedó: lo dicen el botón de arriba y la fila de esa parte.
  const seguirAtajo = (plan: HTMLElement) => {
    for (const li of plan.querySelectorAll<HTMLElement>(".fila[data-id]")) {
      const hecha = leidas.has(li.dataset.id!);
      li.querySelector<HTMLElement>("[data-leida]")!.hidden = !hecha;
      if (hecha) {
        const num = li.querySelector<HTMLElement>(".num")!;
        num.classList.add("ok");
        num.textContent = "✓";
      }
    }
    const lugar = lugarGuardado(d.curso);
    const paso = seguirEnElPlan(partes(), { leidas, empezadas: cuales(empezada), apartadas: apartadas(d.curso) }, lugar);
    const boton = document.querySelector<HTMLAnchorElement>("[data-seguir]");
    if (!boton) return;
    const cierre = (p: Paso) => ("elegir" in p ? `#eleccion-${p.elegir[0].grupo}` : null);
    if (d.elegir && terminado(partes(), leidas)) {
      const fin = document.querySelector<HTMLElement>("[data-terminado]")!;
      fin.hidden = false;
      for (const li of fin.querySelectorAll<HTMLElement>("[data-quedan]")) li.hidden = partes() !== d.catalogo || d.catalogo.every((c) => leidas.has(c.id) || (li.dataset.quedan ? c.grupo !== li.dataset.quedan : !c.optativa));
      fin.querySelector<HTMLElement>("[data-si-queres]")!.hidden = !fin.querySelector("[data-quedan]:not([hidden])");
      // Con todo hecho, «Empezar» sobra.
      boton.hidden = !paso;
    }
    const aElegir = (p: Paso) => {
      const hash = destinoSeguro(cierre(p)!);
      if (hash) boton.setAttribute("href", hash);
      boton.textContent = `${d.elegir} ↓`;
    };
    if (paso && "elegir" in paso) aElegir(paso);
    if (!paso || !("lugar" in paso) ) return;
    const { lugar: sigue, volver, otras } = paso;
    const fila = filaDe(plan, sigue.id);
    if (!fila) return;
    const { href, seccion } = destinoDe(fila, sigue);
    boton.href = href;
    if (!leidas.size && !lugar) return;
    boton.textContent = `${d.seguir.replace("{titulo}", () => fila.querySelector(".fila-titulo")!.textContent!).replace("{seccion}", d.secciones[seccion])} →`;
    fila.setAttribute("aria-current", "step");
    fila.querySelector(".num")!.classList.add("sol");
    const aca = fila.querySelector<HTMLElement>("[data-aca]")!;
    aca.textContent = `${aca.textContent!.split(":")[0]}: ${d.secciones[seccion]}`;
    aca.hidden = false;
    const otra = otras && document.querySelector<HTMLElement>(`[data-otras="${otras[0].grupo}"]`)!;
    if (otra) otra.hidden = false;
    if (!volver) return;
    // «Volver al recorrido» deja esta para después, sin borrar lo hecho.
    const vuelta = document.querySelector<HTMLAnchorElement>("[data-volver]")!;
    vuelta.hidden = false;
    vuelta.href = cierre(volver) ?? destinoDe(filaDe(plan, (volver as { lugar: Lugar }).lugar.id)!, (volver as { lugar: Lugar }).lugar).href;
    vuelta.onclick = () => {
      apartar(d.curso, sigue.id, true);
      // La elección está en esta misma página: queda como si recién se abriera, sin recargar, para no perder el foco del salto.
      if (!cierre(volver)) return;
      aElegir(volver);
      vuelta.hidden = aca.hidden = true;
      if (otra) otra.hidden = true;
      fila.removeAttribute("aria-current");
      fila.querySelector(".num")!.classList.remove("sol");
    };
  };
  // Los dos recorridos: elegir uno cambia qué se muestra y por dónde se sigue, en el momento. No toca lo hecho.
  const prepararRecorridos = (elegir: HTMLElement) => {
    const de = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
    const radio = (valor: string) => elegir.querySelector<HTMLInputElement>(`[value="${valor}"]`)!;
    const aviso = elegir.querySelector<HTMLElement>("[data-aviso]")!;
    const boton = de<HTMLAnchorElement>("[data-seguir]");
    const empezar = boton.textContent!;
    const verTodas = de("[data-ver-todas]");
    const plan = de(".atajo-plan");
    const textoTodas = verTodas.textContent!;
    const mostrarTodas = (si: boolean) => {
      plan.toggleAttribute("data-todas", si);
      verTodas.textContent = si ? verTodas.dataset.soloRapido! : textoTodas;
      contarEtapas();
    };
    const resumir = () => {
      const { hechas, total } = cuenta(d.catalogo, leidas);
      const listo = terminado(partes(), leidas);
      const mas = d.catalogo.filter((c) => !c.rapida && leidas.has(c.id)).length;
      de("[data-despues-del-rapido]").hidden = !listo && hechas < total;
      de("[data-ya-completo]").hidden = hechas < total;
      de("[data-faltan]").hidden = !listo || hechas === total;
      de("[data-faltan]").textContent = conNumero(d.faltan!, total - hechas);
      // Al ocultar las de afuera, que no parezca que lo hecho se perdió.
      de("[data-mas-hechas]").hidden = !mas;
      de("[data-mas-hechas]").textContent = conNumero(d.masHechas!, mas);
    };
    const cambiar = (rapido: boolean) => {
      elegirRecorrido(d.curso, rapido);
      radio(rapido ? "rapido" : "completo").checked = true;
      mostrarTodas(false);
      // Como recién abierta, y de nuevo con lo hecho.
      for (const x of document.querySelectorAll<HTMLElement>("[data-terminado], [data-volver], [data-otras], [data-aca]")) x.hidden = true;
      plan.querySelector(".fila[aria-current]")?.removeAttribute("aria-current");
      plan.querySelector(".num.sol")?.classList.remove("sol");
      boton.hidden = false;
      boton.textContent = empezar;
      dibujar();
      resumir();
      aviso.textContent = (JSON.parse(aviso.dataset.aviso!) as Record<string, string>)[rapido ? "rapido" : "completo"];
    };
    // Lo marcado y lo que se ve siguen a lo guardado, también al volver con el botón atrás: pudo cambiar en otra página, o al salir.
    const alDia = () => {
      const rapido = rapidoGuardado(d.curso);
      if (rapido !== enRapido()) cambiar(rapido);
      radio(rapido ? "rapido" : "completo").checked = true;
    };
    alDia();
    resumir();
    addEventListener("pageshow", alDia);
    // La opción que se tocó queda donde estaba: no todos los navegadores compensan lo que cambia arriba.
    elegir.addEventListener("change", () => {
      const antes = elegir.getBoundingClientRect().top;
      cambiar(radio("rapido").checked);
      scrollBy({ top: elegir.getBoundingClientRect().top - antes, behavior: "instant" });
    });
    verTodas.addEventListener("click", () => mostrarTodas(!plan.hasAttribute("data-todas")));
    de("[data-al-completo]").addEventListener("click", () => {
      cambiar(false);
      radio("completo").focus();
    });
  };
  const filaDe = (plan: HTMLElement, id: string) => plan.querySelector<HTMLElement>(`.fila[data-id="${CSS.escape(id)}"]`);
  // La solución va con la práctica (el plan no la enlaza). Si la parte ya no tiene esa sección, desde el comienzo.
  const destinoDe = (fila: HTMLElement, x: Lugar) => {
    const enlace = fila.querySelector<HTMLAnchorElement>(`[data-seccion="${x.seccion === "solucion" ? "practica" : x.seccion}"]`);
    if (!enlace) return { seccion: "lectura" as Seccion, href: fila.querySelector<HTMLAnchorElement>(".fila-titulo")!.href };
    return { seccion: x.seccion, href: x.seccion === "solucion" ? enlace.href.replace(SUFIJO.practica, SUFIJO.solucion) : enlace.href };
  };
  dibujar();
  const elegir = document.querySelector<HTMLElement>("[data-recorridos]");
  if (elegir) prepararRecorridos(elegir);
  // Al volver con el botón atrás, el navegador puede mostrar la página como estaba: se rearma con lo hecho desde entonces.
  if (d.elegir) addEventListener("pageshow", (e) => e.persisted && location.reload());
}
