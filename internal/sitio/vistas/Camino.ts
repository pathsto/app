import { vista } from "../modelo";

// Inicio de un camino, en el estilo Taller: arriba el objetivo del camino; abajo sus tramos en orden, numerados, con el
// siguiente destacado («Seguí por acá»), y después su presentación (INICIO.md del repo, o INICIO.en.md). Un camino es uno
// solo, en orden: la página no ofrece rutas para elegir. Nada se bloquea: cualquier tramo con material se puede abrir.
import Pagina from "./Pagina";
import PreguntaAlias from "./PreguntaAlias";
import AvisoIdioma from "./AvisoIdioma";
import Md from "./Md";
import {
  idiomas,
  parametroIdioma,
  urlEn,
  inicio,
  planConAvance,
  estadoCarrera,
  materias,
  clasesSinTitulo,
  carrera as leerCarrera,
} from "../../../site/src/lib/contenido";
import {
  planesDeCarreras,
  clasesDelPlan,
  enOrden,
  conClases as tieneClases,
  type PlanDeCarrera,
} from "../../../site/src/lib/indice";
import { esProfunda, visibles } from "../../../site/src/lib/niveles";
import FiltroProfundizar from "./FiltroProfundizar";
import { traductor } from "../traductor";
import { jsonEnScript } from "../../../site/src/lib/json-en-script";

export function getStaticPaths() {
  return idiomas().flatMap((idioma) =>
    planesDeCarreras(idioma).map((c) => ({
      params: { idioma: parametroIdioma(idioma), carrera: c.id },
      propiedades: { carrera: c, idioma },
    })),
  );
}
export default function producir(contexto, propiedades, slots = {}) {
  const { carrera, idioma } = propiedades as { carrera: PlanDeCarrera; idioma: string };
  const t = traductor(idioma);
  const ir = urlEn(idioma);
  // El objetivo del camino (camino.json → objetivo); si no lo dice, su descripción.
  const objetivo = leerCarrera(carrera.id, idioma).objetivo ?? carrera.descripcion;
  const escritas = new Map(carrera.materias.filter((m) => m.conMaterial).map((m) => [m.id, m]));
  // Los tramos en el orden del camino: por paso del plan y, dentro del paso, en el orden del archivo. Se numeran de 1 en adelante.
  const tramos = enOrden(carrera.materias);
  // Las clases para cursar, en el orden del camino.
  const clases = clasesDelPlan(carrera, idioma);
  const conClases = (id: string) => !!escritas.get(id) && tieneClases(escritas.get(id)!);
  const publicadas = (id: string) => escritas.get(id)?.clases.filter((x) => x.carpeta) ?? [];
  // El siguiente, hasta saber el avance (lo ajusta el script de abajo): el primer tramo con clases que no son para profundizar.
  const siguiente = tramos.find((m) => conClases(m.id) && visibles(publicadas(m.id)).length)?.id;
  const material = materias(leerCarrera(carrera.id, idioma), idioma);
  const objetivos = new Map(material.map((m) => [m.id, m.objetivo]));
  const titulos = new Map(tramos.map((m) => [m.id, m.titulo]));
  const requisitos = (m: (typeof tramos)[number], i: number) => {
    if (!m.requiere.length) return " · " + t("recorridoTramo.entrada");
    if (i > 1 && m.requiere.length === i && tramos.slice(0, i).every((x) => m.requiere.includes(x.id)))
      return t("inicio.necesitaTodas");
    return t("inicio.necesita", { lista: m.requiere.map((id) => titulos.get(id) ?? id).join(", ") });
  };
  // Para el script: de cada tramo, lo que hace falta para saber si está aprobado, con la misma cuenta que Mi avance (avance.ts).
  const plan = new Map(planConAvance(leerCarrera(carrera.id, idioma), idioma).map((m) => [m.id, m]));
  const paraElAvance = (id: string) => {
    const { ambito, clasesEnPrograma, clases, profundizar, conNiveles, evaluacion, anteriores, terminados, revertidas } =
      plan.get(id)!;
    return {
      ambito,
      clasesEnPrograma,
      clases: clases.map((c) => [c.numero, c.pasos]),
      profundizar,
      conNiveles,
      evaluacion,
      anteriores,
      terminados,
      revertidas,
    };
  };
  // Cómo se nombra una clase en «Seguí donde quedaste»: por su título o, si no lo tiene en este idioma, por su tramo y su número.
  const sinTitulo = new Map(material.map((m) => [m.id, clasesSinTitulo(m, idioma)]));
  const nombreDeClase = (c: (typeof clases)[number]) => {
    const n = Number(c.id.split("/")[1]);
    return sinTitulo.get(c.materia)?.has(n)
      ? t("inicio.claseDelTramo", { tramo: escritas.get(c.materia)!.titulo, n })
      : c.titulo;
  };
  // Lo que leen los dos scripts de abajo: "<ámbito> <id de la clase>" → su nombre, y cada tramo. La dirección de una clase es
  // tramosEn + su id: no se repite en cada una. Va en un <script> de datos: en un atributo, cada comilla se escribe &quot; y la
  // página pesaba 40 KB más. jsonEnScript evita que algún texto lo cierre.
  const datosJson = jsonEnScript({
    tramosEn: ir(carrera, "tramos"),
    clases: Object.fromEntries(clases.map((c) => [`${c.ambito} ${c.id}`, nombreDeClase(c)])),
    tramos: Object.fromEntries(tramos.map((m) => [m.id, paraElAvance(m.id)])),
  });
  const presentacion = inicio(carrera, idioma);
  // Lo que cambia si las clases para profundizar están ocultas (lib/niveles.ts) va en las dos versiones.
  const aLaVista = visibles(clases);
  // Por dónde empezar: la primera que no es para profundizar, se vean o no. Si lo son todas, la primera, cuando se ven.
  const primera = aLaVista[0] ?? clases[0];
  const versiones =
    aLaVista.length === clases.length
      ? [{ clase: undefined, clases }]
      : [
          { clase: "con-profundizar", clases },
          { clase: "sin-profundizar", clases: aLaVista },
        ];
  const resumen = (n: number, clase?: string) =>
    t("inicio.tramos", { n: tramos.length }) +
    " " +
    (n ? t("inicio.clases", { n }) : t(clase ? "profundizar.caminoOculto" : "inicio.clases0"));
  const profundas = carrera.materias.flatMap((m) => m.clases).filter(esProfunda).length;
  return vista("Camino", {
    Pagina: Pagina(
      contexto,
      { titulo: carrera.titulo, idioma: idioma, descripcion: objetivo, ancho: "lectura", rotulo: t("inicio.rotulo") },
      {
        bajada: vista("Camino-1", {
          objetivo: objetivo && vista("Camino-2", { inicioObjetivo: t("inicio.objetivo") }),
          objetivo1: objetivo && vista("Camino-3", { objetivo: objetivo }),
          versionesMap: versiones.map((v) =>
            vista("Camino-4", { clases: ["gufa-camino-resumen", v.clase], resumen: resumen(v.clases.length, v.clase) }),
          ),
          primera:
            primera &&
            vista("Camino-5", {
              clases: ["btn", { "con-profundizar": !aLaVista.length }],
              href: primera.href,
              portadaEmpezar: t("portada.empezar"),
            }),
        }),
        default: vista("Camino-6", {
          AvisoIdioma: AvisoIdioma(contexto, { estado: estadoCarrera(carrera, idioma), idioma: idioma }, {}),
          dataProfundas: JSON.stringify(clases.filter(esProfunda).map((c) => `${c.ambito} ${c.id}`)),
          datosJson: datosJson,
          valor: { formas: t.formas("inicio.seguiDonde") },
          inicioTramosTitulo: t("inicio.tramosTitulo"),
          href: ir(carrera, "correlatividades"),
          inicioMapaLink: t("inicio.mapa.link"),
          profundas:
            profundas > 0 &&
            vista("Camino-7", {
              FiltroProfundizar: FiltroProfundizar(
                contexto,
                { idioma: idioma, camino: carrera.id, n: profundas, donde: "camino" },
                {},
              ),
            }),
          dataCamino: carrera.id,
          tramosMap: tramos.map((m, i) =>
            vista("Camino-8", {
              clases: [
                "fila",
                "gufa-camino-tramo",
                escritas.has(m.id) ? "disponible" : "planificada",
                { siguiente: m.id === siguiente },
              ],
              dataTramo: m.id,
              ariaCurrent: m.id === siguiente ? "step" : undefined,
              clases3: ["num", { sol: conClases(m.id) }],
              i: i + 1,
              inicioTramoN: t("inicio.tramoN", { n: i + 1 }),
              escritasHas: escritas.has(m.id)
                ? vista("Camino-9", { href: ir(carrera, "tramos", m.id), mTitulo: m.titulo })
                : vista("Camino-10", { mTitulo: m.titulo }),
              inicioSeguiPorAca: t("inicio.seguiPorAca"),
              inicioTramoHecho: t("inicio.tramoHecho"),
              valor: !escritas.has(m.id) && vista("Camino-11", { etiquetaPlanificada: t("etiqueta.planificada") }),
              escritasHas10:
                escritas.has(m.id) && !conClases(m.id) && vista("Camino-12", { inicioSinClases: t("inicio.sinClases") }),
              objetivosGet: objetivos.get(m.id) && vista("Camino-13", { objetivosGet: objetivos.get(m.id) }),
              publicadas: publicadas(m.id).some(esProfunda)
                ? vista("Camino-14", {
                    inicioClasesDeMateria: t("inicio.clasesDeMateria", { n: publicadas(m.id).length }),
                    visibles: visibles(publicadas(m.id)).length
                      ? t("inicio.clasesDeMateria", { n: visibles(publicadas(m.id)).length })
                      : t("profundizar.tramoCorto"),
                  })
                : conClases(m.id) && t("inicio.clasesDeMateria", { n: publicadas(m.id).length }),
              conClases: conClases(m.id) ? requisitos(m, i) : requisitos(m, i).replace(/^ · /, ""),
              mJunto_con: m.junto_con && t("inicio.juntoCon", { m: titulos.get(m.junto_con) ?? m.junto_con }),
            }),
          ),
          PreguntaAlias: PreguntaAlias(contexto, { idioma: idioma, modo: "empezar" }, {}),
          presentacion: presentacion
            ? vista("Camino-15", {
                Md: Md(
                  contexto,
                  { html: presentacion.html, idioma: presentacion.idioma, pagina: idioma, class: "gufa-inicio seccion" },
                  {},
                ),
              })
            : null,
          carreraRepo:
            carrera.repo &&
            vista("Camino-16", {
              inicioRepo: t("inicio.repo"),
              href: `https://github.com/${carrera.repo}`,
              carreraRepo: carrera.repo,
            }),
        }),
      },
    ),
  });
}
