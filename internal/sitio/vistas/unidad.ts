import { vista, elemento } from "../modelo";

// Una unidad de un curso en cápsulas (docs/capsulas.md): el mazo de cápsulas en orden, una por pantalla, para leer
// deslizando hacia abajo. Arriba, el hilo: el curso, la unidad y cuántas leíste. En un atajo, en su lugar van las migas y
// el recorrido (RecorridoAtajo.html): el plan, las partes de la unidad y sus secciones. Cada cápsula termina con sus preguntas
// de memoria, que se contestan en la misma tarjeta tras «Ya leí, preguntame» (que pliega el texto), y un enlace a la
// siguiente, que aparece al contestar. En una lectura continua, una parte sin preguntas termina con «Marcar como leída».
// El navegador (capsulas-cliente.ts) guarda
// el avance, lleva a la primera sin leer e intercala las tarjetas de repaso de las cápsulas leídas días atrás.
// Sin JS se leen todas en fila, y cada pregunta tiene su respuesta en un plegable.
// Cada tarjeta tiene su tipo (cap-t-<tipo>: portada, idea, ejemplo, diálogo, para llevarte, pregunta), la barra de la
// cápsula arriba y el color de la unidad (cap-u-<color>); los dibujos están una vez por página (CapsulasDibujos.html).
import Pagina from "./Pagina";
import Md from "./Md";
import Dibujos from "./CapsulasDibujos";
import Recorrido, { type ParteAtajo } from "./RecorridoAtajo";
import Seguir from "./Seguir";
import Comparacion from "./Comparacion";
import RecorridoElegido from "./RecorridoElegido";
import Resumen from "./ResumenCierre";

import { idiomas, parametroIdioma, prefijo, mdLinea } from "../../../site/src/lib/contenido";
import {
  textosDe,
  leccionesDe,
  cursos,
  conMaterial,
  escritas,
  capsula,
  recursos,
  urlCurso,
  urlParte,
  ancla,
  idCapsula,
  preguntaHtml,
  catalogoDelCurso,
  repasoDe,
  colorDe,
  iconoDe,
  rotuloDe,
  seccionesDe,
  type CapsulaDelPlan,
  type Curso,
  type Unidad,
} from "../../../site/src/lib/capsulas";
import { claveLocal } from "../../../site/src/lib/local";
import { duracion } from "../../../site/src/lib/recorrido";
import { SUFIJO, type Seccion } from "../../../site/src/lib/lugar";
import { MARCA } from "../../../site/src/lib/marca";
import { enLista } from "../../../site/src/lib/traductor";

export function getStaticPaths() {
  return idiomas().flatMap((idioma) =>
    cursos(idioma).flatMap((curso) =>
      conMaterial(curso).map((unidad) => ({
        params: { idioma: parametroIdioma(idioma), coleccion: curso.coleccion, curso: curso.id, unidad: unidad.id },
        propiedades: { curso, unidad, idioma },
      })),
    ),
  );
}
export default function producir(contexto, propiedades, slots = {}) {
  // Una parte de un grupo de elección, como un cierre, va en su propia página (parte.html, que usa esta con
  // «sola»). En la de la unidad queda una tarjeta corta que lleva ahí.
  const { curso, unidad, idioma, sola } = propiedades as { curso: Curso; unidad: Unidad; idioma: string; sola?: number };
  const t = textosDe(curso, idioma);
  const fichas = recursos(curso, idioma);
  const escritasAca = escritas(unidad).filter((k) => !sola || k.numero === sola);
  const lista = escritasAca.map((k) => capsula(curso, unidad, k, idioma));
  const aparte = (i: number) => !sola && !!escritasAca[i].grupo;
  const total = lista.length;
  const primeraComparacion = lista.findIndex((c) => c.comparacion);
  const lecciones = leccionesDe(curso, unidad, idioma);
  const anterior =
    curso.coleccion === "atajos" && curso.unidades.find((u) => u.numero === unidad.numero - 1 && escritas(u).length);
  const planificadas = unidad.capsulas.filter((k) => !k.carpeta);
  const siguiente = curso.unidades.find((u) => u.numero === unidad.numero + 1);
  const siguienteConMaterial = siguiente && escritas(siguiente).length > 0;
  const alCurso = urlCurso(idioma, curso);
  const hilo = t("capsulas.hilo", { n: unidad.numero, titulo: unidad.titulo });
  const atajo = curso.coleccion === "atajos";
  // Las secciones de cada parte, en el orden de la página: las mismas en el recorrido, en el plan y al seguir.
  const partes: ParteAtajo[] = atajo
    ? lista.map((c, i) => ({
        id: idCapsula(unidad, c),
        numero: c.posicion,
        titulo: c.titulo,
        ancla: ancla(c.numero),
        href: aparte(i) ? urlParte(idioma, curso, unidad, escritasAca[i]) : undefined,
        secciones: seccionesDe(lecciones, c.numero, c.preguntas.length > 0),
      }))
    : [];
  // «Siguiente» va por el recorrido: saltea las optativas y las que son a elección. Después de la última obligatoria, lleva a
  // elegir el cierre en el plan.
  // En el recorrido rápido, por las suyas, y al final al cierre del primer grupo sin hacer, sin elegir si le toca uno solo.
  type Recorrido = "completo" | "rapido";
  const conRapido = curso.unidades.some((u) => u.capsulas.some((k) => k.leccion?.rapida));
  const enRecorrido = (k: CapsulaDelPlan, cual: Recorrido = "completo") =>
    (cual === "rapido" ? !!k.leccion?.rapida : !k.optativa) && !k.grupo;
  const alPlan = { href: alCurso, que: t("atajos.planDe", { titulo: curso.titulo }) };
  const cierre = curso.unidades.flatMap((u) => u.capsulas).find((k) => k.grupo)?.grupo;
  // A dónde se va por el cierre de cada grupo, en orden. Con uno hecho, el navegador pasa al grupo que sigue; con uno de cada
  // uno, cambia «Elegí un cierre» por «Volver al plan».
  const alCierre = (cual: Recorrido) => {
    if (!cierre) return alPlan;
    const suyos = curso.unidades.flatMap((u) =>
      u.capsulas.filter((k) => k.grupo && (cual === "completo" || k.leccion?.rapida)).map((k) => ({ u, k })),
    );
    const grupos = [...Map.groupBy(suyos, ({ k }) => k.grupo!)].map(([grupo, xs]) => ({
      ids: xs.map(({ u, k }) => idCapsula(u, k)),
      ...(xs.length === 1
        ? { href: urlParte(idioma, curso, xs[0].u, xs[0].k), que: xs[0].k.titulo }
        : { href: `${alCurso}#eleccion-${grupo}`, que: t("lecciones.elegir") }),
    }));
    const [{ href, que }] = grupos.length ? grupos : [{ href: `${alCurso}#eleccion-${cierre}`, que: t("lecciones.elegir") }];
    return { href, que, hecho: { grupos, que: t("lecciones.alPlan") } };
  };
  const masAdelante = (cual: Recorrido) =>
    curso.unidades.find((u) => u.numero > unidad.numero && escritas(u).some((k) => enRecorrido(k, cual)));
  const alFin = { href: "#cap-fin", que: sola ? t("lecciones.finCierre") : t("capsulas.fin", { n: unidad.numero }) };
  const despuesDe = (i: number, cual: Recorrido) => {
    if (sola) return alFin;
    const sig = escritas(unidad).findIndex((k, j) => j > i && enRecorrido(k, cual));
    if (sig >= 0) return { href: `#${ancla(lista[sig].numero)}`, que: lista[sig].titulo };
    return curso.etapas && !masAdelante(cual) ? alCierre(cual) : alFin;
  };
  /** A la etapa que sigue: en el rápido, a su primera lección, que puede no ser la primera de la etapa. */
  const aEtapa = (u: Unidad, cual: Recorrido) => ({
    href:
      cual === "rapido"
        ? urlParte(idioma, curso, u, escritas(u).find((k) => enRecorrido(k, cual))!)
        : urlCurso(idioma, curso, u.id),
    que: t("capsulas.hilo", { n: u.numero, titulo: u.titulo }),
  });
  const despuesDelFin = (cual: Recorrido) =>
    curso.etapas
      ? masAdelante(cual)
        ? aEtapa(masAdelante(cual)!, cual)
        : alCierre(cual)
      : siguienteConMaterial
        ? {
            href: urlCurso(idioma, curso, siguiente!.id),
            que: t("capsulas.hilo", { n: siguiente!.numero, titulo: siguiente!.titulo }),
          }
        : alPlan;
  /** Lo que sigue: uno, o uno por recorrido si no coinciden (atajos.css muestra el del activo). */
  const siguientes = (
    de: (cual: Recorrido) => {
      href: string;
      que: string;
      hecho?: { grupos: { ids: string[]; href: string; que: string }[]; que: string };
    },
  ) => {
    const [completo, rapido] = [de("completo"), de("rapido")];
    return !conRapido || JSON.stringify(completo) === JSON.stringify(rapido)
      ? [completo]
      : [
          { ...completo, class: "solo-completo" },
          { ...rapido, class: "solo-rapido" },
        ];
  };
  /** De una lección que el rápido saltea se vuelve a la suya que sigue. */
  const alRecorrido = (i: number): { href: string; hecho?: { grupos: { ids: string[]; href: string; que: string }[] } } => {
    const sigue = despuesDe(i, "rapido");
    return sigue.href === "#cap-fin" ? despuesDelFin("rapido") : sigue;
  };
  const soloCompleto = conRapido ? "solo-completo" : undefined;
  /** La etapa anterior: en el rápido, la última con lecciones suyas; si no hay, ninguna. */
  const antesRapida = conRapido
    ? curso.unidades.findLast((u) => u.numero < unidad.numero && escritas(u).some((k) => enRecorrido(k, "rapido")))
    : undefined;
  const anteriores = [
    ...(anterior ? [{ href: urlCurso(idioma, curso, anterior.id), titulo: anterior.titulo, class: soloCompleto }] : []),
    ...(antesRapida ? [{ href: aEtapa(antesRapida, "rapido").href, titulo: antesRapida.titulo, class: "solo-rapido" }] : []),
  ];
  const deId = (id: string) =>
    curso.unidades.flatMap((u) => u.capsulas.map((k) => ({ u, k }))).find(({ u, k }) => idCapsula(u, k) === id)!;
  // Una optativa lo dice; de las de un grupo, alcanza con una.
  const enElPlan = curso.unidades.flatMap((u) => escritas(u));
  const deNumero = (numero: number) => unidad.capsulas.find((k) => k.numero === numero)!;
  /** Las otras entre las que se elige en vez de esta. En el rápido, solo si esta y otras de su grupo son suyas. */
  const otrasDe = ({ grupo, leccion }: CapsulaDelPlan, cual: Recorrido = "completo") =>
    enElPlan.filter(
      (k) =>
        grupo &&
        k.grupo === grupo &&
        k.leccion !== leccion &&
        (cual === "completo" || (leccion?.rapida && k.leccion?.rapida)),
    );
  const nota = (numero: number, cual: Recorrido = "completo") => {
    const parte = deNumero(numero);
    if (parte.optativa) return t("lecciones.optativaNota");
    const otras = otrasDe(parte, cual).map((k) => t("lecciones.cita", { titulo: k.titulo }));
    return otras.length
      ? t("lecciones.eleccionNota", { otras: new Intl.ListFormat(idioma, { type: "disjunction" }).format(otras) })
      : undefined;
  };
  /** La nota de un cierre en cada recorrido. */
  const notasDeCierre = (numero: number) => [
    { texto: nota(numero), class: soloCompleto },
    ...(otrasDe(deNumero(numero), "rapido").length ? [{ texto: nota(numero, "rapido"), class: "solo-rapido" }] : []),
  ];
  // En la página de un cierre, sus secciones van a la par de «Lectura», que ahí es h2.
  const H = elemento(sola ? "h2" : "h3");
  const nombre = (s: Seccion) => t(`atajos.secciones.${s}`);
  const migas = atajo
    ? [
        { texto: t("atajos.titulo"), href: `${prefijo(idioma)}/atajos/` },
        { texto: curso.titulo, href: alCurso },
        { texto: t("capsulas.unidad", { n: unidad.numero }), href: sola ? urlCurso(idioma, curso, unidad.id) : undefined },
        ...(sola ? [{ texto: lista[0].titulo.split(" · ")[0] }] : []),
      ]
    : undefined;
  const titulo = sola ? lista[0].titulo : unidad.titulo;
  const Cuerpo = elemento(atajo ? "div" : "");
  // El acento y el dibujo de la unidad (capsulas.json, o por su número: tools/capsulas.mjs).
  const color = colorDe(unidad);
  const icono = iconoDe(unidad);
  // Lo que el navegador necesita: el curso, los textos de la interfaz y dónde está cada cápsula del curso (para el repaso).
  const datos = {
    curso: curso.id,
    repaso: repasoDe(curso),
    preguntas: `${alCurso}preguntas.json`,
    entrar: `${idioma === idiomas()[0] ? "" : `/${idioma}`}/mi-avance/#guardar`,
    catalogo: catalogoDelCurso(curso, idioma).map(({ id, version, sinPreguntas }) => ({ id, version, sinPreguntas })),
    textos: Object.fromEntries(
      [
        "bien",
        "mal",
        "laRespuesta",
        "respuestaModelo",
        "elegi",
        "escribiAlgo",
        "anotado",
        "repaso",
        "repasoVolver",
        "progreso",
        "comprobar",
        "verRespuesta",
        "tuRespuesta",
        "comoTeFue",
        "laSabia",
        "noDelTodo",
      ].map((k) => [k, t(`capsulas.${k}`)]),
    ),
    // El rótulo de un repaso, con {titulo} y {n} para que los complete el navegador: en singular y en plural.
    repasoDe: {
      one: t("capsulas.repasoDe", { n: 1, titulo: "{titulo}" }),
      other: t("capsulas.repasoDe", { n: "{n}", titulo: "{titulo}" }),
    },
    progresoAca: {
      one: t("capsulas.progresoAca", { n: 1, aca: "{aca}", total: "{total}" }),
      other: t("capsulas.progresoAca", { n: "{n}", aca: "{aca}", total: "{total}" }),
    },
  };
  // Las fuentes de la unidad reunidas en un solo bloque al cierre (#cap-fin): un enlace por recurso y todas las
  // indicaciones para_que distintas identificando a qué cápsula(s) o parte(s) corresponden (agrupando las idénticas).
  // Solo si ninguna cápsula de la unidad aporta para_que para un recurso, se usa ficha.por_que.
  const fuentesUnidad = (() => {
    type NotaFuente = { partes: { num: string; titulo: string }[]; texto: string };
    const porRef = new Map<string, { ficha: NonNullable<ReturnType<typeof fichas.get>>; notas: Map<string, NotaFuente> }>();
    for (const c of lista) {
      const num = String(c.posicion).padStart(2, "0");
      for (const f of c.fuentes) {
        const ficha = fichas.get(f.ref);
        if (!ficha) continue;
        let entrada = porRef.get(f.ref);
        if (!entrada) {
          entrada = { ficha, notas: new Map() };
          porRef.set(f.ref, entrada);
        }
        const texto = f.para_que?.trim();
        if (!texto) continue;
        let grupo = entrada.notas.get(texto);
        if (!grupo) {
          grupo = { partes: [], texto };
          entrada.notas.set(texto, grupo);
        }
        if (!grupo.partes.some((p) => p.num === num)) grupo.partes.push({ num, titulo: c.titulo });
      }
    }
    return [...porRef.values()].map(({ ficha, notas }) => {
      const listaNotas = [...notas.values()].map(({ partes, texto }) => ({
        etiqueta: partes.length === 1 ? `${partes[0].num} · ${partes[0].titulo}` : partes.map((p) => p.num).join(", "),
        texto,
      }));
      return {
        ficha,
        notas: listaNotas,
        resumen: listaNotas.length === 0 ? ficha.por_que : undefined,
      };
    });
  })();
  return vista("unidad", {
    Pagina: Pagina(
      contexto,
      {
        titulo: `${titulo} · ${curso.titulo}`,
        tituloPestana: `${titulo} · ${curso.titulo} · ${MARCA}`,
        idioma: idioma,
        descripcion: curso.descripcion,
        cabecera: false,
        ancho: atajo ? "sitio" : "lectura",
        migas: migas,
        sinVecinas: true,
      },
      {
        default: vista("unidad-1", {
          // El salto puede interrumpir el análisis del HTML. Se decide antes de abrir la raíz de las cápsulas.
          redireccion:
            lista.some((_, i) => aparte(i)) &&
            vista("unidad-13", {
              valor: {
                aparte: Object.fromEntries(
                  lista.flatMap((c, i) =>
                    aparte(i) ? [[ancla(c.numero), urlParte(idioma, curso, unidad, escritasAca[i])]] : [],
                  ),
                ),
              },
            }),
          clases: ["cap", `cap-u-${color}`],
          dataAtajo: atajo ? true : undefined,
          JSONStringify: JSON.stringify(datos),
          atajo:
            atajo &&
            vista("unidad-2", {
              sola: sola && vista("unidad-3", { href: urlCurso(idioma, curso, unidad.id), hilo: hilo }),
              id: sola && `${ancla(sola)}-titulo`,
              tabindex: sola && -1,
              valor: (sola ? titulo : hilo).replaceAll(" · ", "\u00a0· "),
              sola4: sola && vista("unidad-4", {}),
              sola5:
                sola &&
                vista("unidad-5", {
                  dataUno: t("lecciones.hayRepaso", { n: 1 }),
                  dataVarios: t("lecciones.hayRepaso", { n: "{n}" }),
                  leccionesRepasarAhora: t("lecciones.repasarAhora"),
                }),
              sola6:
                sola &&
                vista("unidad-6", {
                  Resumen: Resumen(
                    contexto,
                    { curso: curso, idioma: idioma, parte: escritasAca[0], notas: notasDeCierre(sola), campo: "requisitos" },
                    {},
                  ),
                }),
              conRapido:
                conRapido &&
                vista("unidad-7", {
                  RecorridoElegido: RecorridoElegido(contexto, { curso: curso.id }, {}),
                  recorridosNombre: t("recorridos.nombre"),
                  href: `${alCurso}#recorridos`,
                  recorridosCambiar: t("recorridos.cambiar"),
                }),
              sola8:
                sola &&
                conRapido &&
                !escritasAca[0].leccion?.rapida &&
                vista("unidad-8", {
                  recorridosAfuera: t("recorridos.afuera"),
                  href: alCurso,
                  recorridosVolver: t("recorridos.volver"),
                }),
            }),
          atajo4: atajo
            ? vista("unidad-9", {
                Recorrido: Recorrido(
                  contexto,
                  {
                    curso: curso,
                    idioma: idioma,
                    titulo: curso.titulo,
                    plan: alCurso,
                    partes: partes,
                    aca: t("capsulas.unidad", { n: unidad.numero }),
                    rotulo: t("atajos.unidadDe", { n: unidad.numero, total: curso.unidades.length }),
                    conAvance: !sola,
                  },
                  {},
                ),
              })
            : vista("unidad-10", {
                ariaLabel: hilo,
                href: alCurso,
                cursoTitulo: curso.titulo,
                hilo: hilo,
                max: total,
                ariaLabel5: t("capsulas.progresoNombre"),
                capsulasProgreso: t("capsulas.progreso", { n: 0, total }),
              }),
          valor: !atajo && vista("unidad-11", { hilo: hilo, cursoTitulo: curso.titulo }),
          Cuerpo: Cuerpo(
            contexto,
            { class: "cap-cuerpo" },
            {
              default: vista("unidad-12", {
                capsulasSesion: t("capsulas.sesion"),
                href: datos.entrar,
                capsulasEntrar: t("capsulas.entrar"),
                Dibujos: Dibujos(contexto, { lecciones: !!lecciones }, {}),
                class: lecciones ? "cap-continua" : "cap-mazo",
                dataMazo: lecciones ? undefined : true,
                dataContinua: lecciones ? true : undefined,
                listaMap: lista.map((c, i) => {
                  const id = idCapsula(unidad, c);
                  const a = ancla(c.numero);
                  if (aparte(i))
                    return vista("unidad-14", {
                      clases: ["cap-capsula", "cap-aparte", `cap-u-${color}`],
                      id: a,
                      dataId: id,
                      ariaLabelledby: `${a}-titulo`,
                      id4: `${a}-titulo`,
                      cPosicion: c.posicion,
                      cTitulo: c.titulo,
                      Resumen: Resumen(
                        contexto,
                        {
                          curso: curso,
                          idioma: idioma,
                          parte: escritasAca[i],
                          notas: notasDeCierre(c.numero),
                          campo: "elegilo_si",
                        },
                        {},
                      ),
                      conRapido:
                        conRapido &&
                        !escritasAca[i].leccion?.rapida &&
                        vista("unidad-15", { recorridosFuera: t("recorridos.fuera") }),
                      href: urlParte(idioma, curso, unidad, escritasAca[i]),
                      ariaDescribedby: `${a}-titulo`,
                      leccionesAbrirCierre: t("lecciones.abrirCierre"),
                    });
                  const extra = lecciones?.de(c.numero);
                  const { rapida, preparacion } = escritasAca[i].leccion ?? {};
                  const sig = lista[i + 1];
                  const preguntas = c.preguntas.map(preguntaHtml);
                  const cuantas = c.partes.length + preguntas.length;
                  // La barra de la cápsula: en qué tarjeta estás de todas las suyas (las de texto y una por pregunta). Los segmentos
                  // y el «2/5» los dibuja el CSS con --n y --i; el lector de pantalla lee «Tarjeta 2 de 5».
                  // Con el caso en cuatro pasos (comparacion.json) hay una más, que aparece solo con JS: data-con trae la cuenta con ella.
                  const caso = lecciones ? undefined : c.comparacion;
                  const conCaso = (n: number) => ({ n: caso && n > caso.lugar + 1 ? n + 1 : n, total: cuantas + 1 });
                  const pasos = (n: number) =>
                    vista("unidad-16", {
                      style: `--n:${cuantas};--i:${n}`,
                      dataCon: caso && `--n:${cuantas + 1};--i:${conCaso(n).n}`,
                      dataCon2: caso && t("capsulas.tarjetas", conCaso(n)),
                      capsulasTarjetas: t("capsulas.tarjetas", { n, total: cuantas }),
                    });
                  const sigue = vista("unidad-17", { cTitulo: c.titulo });
                  // Cierra la parte: va con la última pregunta o, si no tiene, con «Marcar como leída».
                  const pie = vista("unidad-18", {
                    atajo: atajo
                      ? siguientes((cual) => despuesDe(i, cual)).map((s) =>
                          vista("unidad-19", {
                            Seguir: Seguir(
                              contexto,
                              {
                                idioma: idioma,
                                ...s,
                                class: ["cap-siguiente", "class" in s && s.class].filter(Boolean).join(" "),
                              },
                              {},
                            ),
                          }),
                        )
                      : vista("unidad-20", {
                          href: sig ? `#${ancla(sig.numero)}` : "#cap-fin",
                          capsulasSiguiente: t("capsulas.siguiente"),
                          sig: sig && `: ${sig.titulo}`,
                        }),
                  });
                  return vista("unidad-21", {
                    clases: ["cap-capsula", `cap-u-${color}`, { "cap-integracion": c.tipo === "integracion" }],
                    id: a,
                    dataId: id,
                    dataVersion: c.version,
                    dataRapida: rapida && !escritasAca[i].grupo ? "" : undefined,
                    dataLibre: nota(c.numero) && "",
                    dataNumero: c.numero,
                    dataPreguntas: c.preguntas.map((q) => q.id).join(" "),
                    ariaLabelledby: `${a}-titulo`,
                    lecciones:
                      lecciones && extra
                        ? vista("unidad-22", {
                            sola: sola
                              ? vista("unidad-23", { nombre: nombre("lectura") })
                              : vista("unidad-24", { id: `${a}-titulo`, cPosicion: c.posicion, cTitulo: c.titulo }),
                            valor:
                              !sola &&
                              nota(c.numero) &&
                              vista("unidad-25", { clases: ["gufa-nota", soloCompleto], nota: nota(c.numero) }),
                            valor2:
                              !sola &&
                              conRapido &&
                              !escritasAca[i].leccion?.rapida &&
                              vista("unidad-26", {
                                recorridosAfuera: t("recorridos.afuera"),
                                href: alRecorrido(i).href,
                                dataCierres: alRecorrido(i).hecho && JSON.stringify(alRecorrido(i).hecho!.grupos),
                                recorridosVolver: t("recorridos.volver"),
                              }),
                            preparacion:
                              preparacion &&
                              extra.preparacion &&
                              vista("unidad-27", {
                                recorridosAntes: t("recorridos.antes", { min: duracion(preparacion.minutos) }),
                                recorridosVieneDe: t("recorridos.vieneDe"),
                                href: urlParte(idioma, curso, deId(preparacion.de).u, deId(preparacion.de).k),
                                deId: deId(preparacion.de).k.titulo,
                                Md: Md(contexto, { html: extra.preparacion, idioma: lecciones.idioma, pagina: idioma }, {}),
                                valor: { clave: claveLocal(curso.id, preparacion.de) },
                              }),
                            extraLectura: extra.lectura
                              ? vista("unidad-28", {
                                  Md: Md(contexto, { html: extra.lectura, idioma: lecciones.idioma, pagina: idioma }, {}),
                                })
                              : c.partes.map((parte) =>
                                  vista("unidad-29", {
                                    parteTitulo: parte.titulo && vista("unidad-30", { mdLinea: mdLinea(parte.titulo) }),
                                    Md: Md(contexto, { html: parte.html, idioma: c.idiomaTexto, pagina: idioma }, {}),
                                  }),
                                ),
                            extraPractica:
                              extra.practica &&
                              vista("unidad-31", {
                                Seguir: Seguir(
                                  contexto,
                                  { idioma: idioma, href: `#${a}${SUFIJO.practica}`, que: nombre("practica") },
                                  {},
                                ),
                                id: `${a}${SUFIJO.practica}`,
                                ariaLabelledby: `${a}-practica-titulo`,
                                H: H(
                                  contexto,
                                  { id: `${a}-practica-titulo` },
                                  { default: vista("unidad-32", { capsulasPractica: t("capsulas.practica") }) },
                                ),
                                Md: Md(contexto, { html: extra.practica, idioma: lecciones.idioma, pagina: idioma }, {}),
                                extraSolucion:
                                  extra.solucion &&
                                  vista("unidad-33", {
                                    id: `${a}${SUFIJO.solucion}`,
                                    capsulasSolucion: t("capsulas.solucion"),
                                    Md: Md(contexto, { html: extra.solucion, idioma: lecciones.idioma, pagina: idioma }, {}),
                                  }),
                              }),
                            preguntasLength:
                              preguntas.length > 0
                                ? vista("unidad-34", {
                                    Seguir: Seguir(
                                      contexto,
                                      { idioma: idioma, href: `#${a}${SUFIJO.memoria}`, que: nombre("memoria") },
                                      {},
                                    ),
                                  })
                                : vista("unidad-35", {
                                    ariaDescribedby: `${a}-titulo`,
                                    atajosMarcar: t("atajos.marcar"),
                                    dataTextoMarcada: t("atajos.marcada"),
                                    pie: pie,
                                  }),
                          })
                        : c.partes.map((parte, j) => [
                            vista("unidad-36", {
                              clases: ["cap-tarjeta", "cap-parte", `cap-t-${j === 0 ? "portada" : parte.tipo}`],
                              ariaLabel: j === 0 ? undefined : `${c.titulo}: ${parte.titulo}`,
                              pasos: pasos(j + 1),
                              j:
                                j === 0
                                  ? vista("unidad-37", {
                                      cTipo:
                                        c.tipo === "integracion"
                                          ? t("capsulas.integracion")
                                          : t("capsulas.unidad", { n: unidad.numero }),
                                      capsulasPosicion: t("capsulas.posicion", {
                                        n: c.numero,
                                        total: unidad.capsulas.length,
                                      }),
                                      capsulasMinutos: t("capsulas.minutos", { n: c.minutos }),
                                      href: `#cap-d-${c.tipo === "integracion" ? "pieza" : icono}`,
                                      String: String(c.numero).padStart(2, "0"),
                                      id: `${a}-titulo`,
                                      cTitulo: c.titulo,
                                      parteTitulo: parte.titulo && vista("unidad-38", { mdLinea: mdLinea(parte.titulo) }),
                                    })
                                  : parte.tipo === "llevarte"
                                    ? vista("unidad-39", { sigue: sigue, mdLinea: mdLinea(parte.titulo!) })
                                    : vista("unidad-40", {
                                        sigue: sigue,
                                        valor:
                                          (parte.tipo === "ejemplo" || parte.tipo === "dialogo") &&
                                          vista("unidad-41", {
                                            href: `#cap-i-${rotuloDe(parte)}`,
                                            t: t(`capsulas.${rotuloDe(parte)}`),
                                          }),
                                        mdLinea: mdLinea(parte.titulo!),
                                      }),
                              Md: Md(
                                contexto,
                                { html: parte.html, idioma: c.idiomaTexto, pagina: idioma, class: "cap-texto" },
                                {},
                              ),
                              j5:
                                j === c.partes.length - 1 &&
                                vista("unidad-42", {
                                  capsulasYaLei: t("capsulas.yaLei"),
                                  capsulasYaLeiBajada: t("capsulas.yaLeiBajada"),
                                }),
                            }),
                            caso &&
                              j === caso.lugar &&
                              vista("unidad-43", {
                                ariaLabel: `${c.titulo}: ${caso.titulo}`,
                                style: `--n:${cuantas + 1};--i:${j + 2}`,
                                capsulasTarjetas: t("capsulas.tarjetas", { n: j + 2, total: cuantas + 1 }),
                                sigue: sigue,
                                casoTitulo: caso.titulo,
                                Comparacion: Comparacion(
                                  contexto,
                                  {
                                    datos: caso,
                                    id: `${a}-comparacion`,
                                    idioma: idioma,
                                    conEstilo: i === primeraComparacion,
                                  },
                                  {},
                                ),
                              }),
                          ]),
                    preguntasMap: preguntas.map((q, k) =>
                      vista("unidad-44", {
                        id: `${a}-pregunta-${k + 1}`,
                        class: lecciones ? "cap-preguntas" : "cap-tarjeta cap-preguntas",
                        ariaLabelledby: `${a}-memoria-${k}`,
                        class3: lecciones ? undefined : "cap-panel",
                        valor: !lecciones && pasos(c.partes.length + k + 1),
                        valor5: !lecciones && k === 0 && vista("unidad-45", { capsulasPlegado: t("capsulas.plegado") }),
                        valor6: !lecciones && vista("unidad-46", {}),
                        capsulasDeMemoria: t("capsulas.deMemoria"),
                        preguntasLength:
                          preguntas.length > 1 &&
                          vista("unidad-47", {
                            capsulasPosicion: t("capsulas.posicion", { n: k + 1, total: preguntas.length }),
                          }),
                        H: H(
                          contexto,
                          { id: `${a}-memoria-${k}`, class: "sr-only", tabindex: "-1" },
                          {
                            default: vista("unidad-48", {
                              preguntasLength:
                                preguntas.length > 1
                                  ? t("capsulas.deMemoriaDeN", { titulo: c.titulo, n: k + 1, total: preguntas.length })
                                  : t("capsulas.deMemoriaDe", { titulo: c.titulo }),
                            }),
                          },
                        ),
                        dataPregunta: q.id,
                        dataTipo: q.tipo,
                        dataCorrecta: q.correcta,
                        qEnunciado: q.enunciado,
                        qTipo:
                          q.tipo === "opcion"
                            ? vista("unidad-49", {
                                valor: q.opciones!.map((o, j) =>
                                  vista("unidad-50", { name: `${id}-${q.id}`, value: j, o: o }),
                                ),
                              })
                            : vista("unidad-51", { capsulasTuRespuesta: t("capsulas.tuRespuesta"), name: `${id}-${q.id}` }),
                        capsulasVerRespuesta: t("capsulas.verRespuesta"),
                        qTipo16: q.tipo === "opcion" ? t("capsulas.laRespuesta") : t("capsulas.respuestaModelo"),
                        qRespuesta: q.respuesta,
                        qExplicacion: q.explicacion,
                        k: k === preguntas.length - 1 && pie,
                      }),
                    ),
                    caso: caso && vista("unidad-52", {}),
                  });
                }),
                clases: [{ "cap-tarjeta": !lecciones && !fuentesUnidad.length }, "cap-fin", `cap-u-${color}`],
                alFinQue: alFin.que,
                listaSome11:
                  lista.some((c) => c.preguntas.length > 0) &&
                  vista("unidad-53", { capsulasFinBajada: t("capsulas.finBajada") }),
                planificadasLength:
                  planificadas.length > 0 &&
                  vista("unidad-54", {
                    capsulasVienen: t("capsulas.vienen"),
                    enLista: enLista(
                      idioma,
                      planificadas.map((k) => `«${k.titulo}»`),
                    ),
                  }),
                sola:
                  sola &&
                  vista("unidad-55", {
                    href: alCurso,
                    leccionesAlPlan: t("lecciones.alPlan"),
                    valor: (["completo", "rapido"] as const)
                      .map((cual) => ({
                        n: otrasDe(escritasAca[0], cual).length,
                        class: cual === "rapido" ? "solo-rapido" : soloCompleto,
                      }))
                      .filter(({ n }) => n > 0)
                      .map(({ n, class: clase }) =>
                        vista("unidad-56", {
                          clases: ["btn secundario", clase],
                          href: `${alCurso}#eleccion-${escritasAca[0].grupo}`,
                          leccionesOtras: t("lecciones.otras", { n }),
                        }),
                      ),
                  }),
                atajo:
                  atajo &&
                  !sola &&
                  siguientes(despuesDelFin).map((s) =>
                    vista("unidad-57", { Seguir: Seguir(contexto, { idioma: idioma, ...s }, {}) }),
                  ),
                valor:
                  !sola &&
                  (!atajo || anterior || siguienteConMaterial) &&
                  vista("unidad-58", {
                    anterioresMap: anteriores.map((a) =>
                      vista("unidad-59", {
                        clases: ["btn secundario", a.class],
                        href: a.href,
                        sitioAnterior: t("sitio.anterior"),
                        aTitulo: a.titulo,
                      }),
                    ),
                    valor:
                      !atajo &&
                      siguiente &&
                      siguienteConMaterial &&
                      vista("unidad-60", {
                        href: urlCurso(idioma, curso, siguiente.id),
                        capsulasSeguirUnidad: t("capsulas.seguirUnidad", { n: siguiente.numero, titulo: siguiente.titulo }),
                      }),
                    valor2:
                      (!atajo || siguienteConMaterial) &&
                      vista("unidad-61", {
                        clases: ["btn", { secundario: siguienteConMaterial }],
                        href: alCurso,
                        atajo: atajo ? t("atajos.planDe", { titulo: curso.titulo }) : t("capsulas.alCurso"),
                      }),
                  }),
                siguiente:
                  siguiente &&
                  !siguienteConMaterial &&
                  vista("unidad-62", {
                    capsulasEnPreparacion: t("capsulas.enPreparacion", { n: siguiente.numero, titulo: siguiente.titulo }),
                  }),
                fuentesUnidadLength:
                  fuentesUnidad.length > 0 &&
                  vista("unidad-63", {
                    capsulasFuentes: t("capsulas.fuentes"),
                    fuentesUnidadMap: fuentesUnidad.map(({ ficha, notas, resumen }) =>
                      vista("unidad-64", {
                        href: ficha.url,
                        hreflang: ficha.idioma,
                        fichaTitulo: ficha.titulo ?? ficha.url,
                        fichaAutor: ficha.autor,
                        resumen: resumen && vista("unidad-65", { mdLinea: mdLinea(resumen) }),
                        notasLength:
                          notas.length > 0 &&
                          vista("unidad-66", {
                            notasMap: notas.map(({ etiqueta, texto }) =>
                              vista("unidad-67", { etiqueta: etiqueta, mdLinea: mdLinea(texto) }),
                            ),
                          }),
                      }),
                    ),
                  }),
                sola18:
                  sola &&
                  vista("unidad-68", { href: `#${ancla(sola)}-titulo`, leccionesAlComienzo: t("lecciones.alComienzo") }),
              }),
            },
          ),
          clases7: [{ "cap-tarjeta": !lecciones }, "cap-repaso"],
          capsulasRepaso: t("capsulas.repaso"),
          capsulasRepasoVolver: t("capsulas.repasoVolver"),
        }),
      },
    ),
  });
}
