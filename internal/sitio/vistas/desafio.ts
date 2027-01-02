import { vista } from "../modelo";

import Pagina from "./Pagina";
import {
  idiomas,
  parametroIdioma,
  urlEn,
  carrera as leerCarrera,
  materias,
  todasLasMaterias,
  desafios,
  numeroDesafio,
  htmlDesafio,
  linkRepo,
  linkError,
  estadoTraduccion,
  archivosDeDesafio,
  type Desafio,
  type Materia,
} from "../../../site/src/lib/contenido";
import { enLinea, sinFormato } from "../../../site/src/lib/en-linea";
import { alrededor } from "../../../site/src/lib/recorrido";
import { traductor } from "../traductor";
import Md from "./Md";
import DesafioConAsistente from "./DesafioConAsistente";
import AvisoIdioma from "./AvisoIdioma";
import { conAsistente } from "../../../tools/desafios.mjs";

export function getStaticPaths() {
  return idiomas().flatMap((idioma) =>
    todasLasMaterias(idioma).flatMap((m) =>
      desafios(m, idioma).map((d) => ({
        params: { idioma: parametroIdioma(idioma), carrera: m.carrera, materia: m.id, desafio: numeroDesafio(d) },
        propiedades: { materia: m, desafio: d },
      })),
    ),
  );
}
export default function producir(contexto, propiedades, slots = {}) {
  const { materia, desafio } = propiedades as { materia: Materia; desafio: Desafio };
  const idioma = desafio.idioma;
  const t = traductor(idioma);
  const ir = urlEn(idioma);

  // Título de cada clase que cubre, buscado en la materia a la que pertenece.
  const carrera = leerCarrera(materia.carrera);
  const clasesDeCarrera = new Map(
    materias(carrera, idioma).flatMap((m) =>
      m.clases.map((c) => [`${m.id}/${String(c.numero).padStart(2, "0")}`, { titulo: c.titulo, materia: m.id }]),
    ),
  );
  const cubre = desafio.clases.map((id) => ({ id, ...clasesDeCarrera.get(id) }));

  const ruta = `${materia.ruta}/desafios/${desafio.carpeta}`;
  // El desafío se genera desde el repo donde está su material: el de la carrera o, en una materia común, el de su base.
  const { repo } = materia;
  const asistente = conAsistente(desafio);
  const carpetaRepo = repo?.split("/")[1];
  const comandos = [
    ...(repo ? [`git clone https://github.com/${repo}`, `cd ${carpetaRepo}`] : []),
    `bash desafiar.sh ${ruta}`,
    t("desafio.comentario"),
    "bash desafiar.sh --verificar",
  ].join("\n");
  const linkCarpeta = linkRepo(materia, `desafios/${desafio.carpeta}`);
  const avisar = linkError(
    materia,
    desafio.titulo,
    contexto.site ? new URL(contexto.url.pathname, contexto.site).href : contexto.url.pathname,
    `${ruta}/`,
  );
  const linkSolucion = linkRepo(materia, `desafios/${desafio.carpeta}/solucion`);
  const estado = estadoTraduccion(desafio.dir, archivosDeDesafio(desafio), idioma);
  // El número del desafío en materia.json: con él se guarda que pasó las pruebas.
  const numero = Number(numeroDesafio(desafio));
  const escapar = (x: string) =>
    x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const rotulo = `<a href="${escapar(ir(carrera, "tramos", materia.id))}">${escapar(materia.titulo)}</a> · ${escapar(t("desafio.meta", { n: numeroDesafio(desafio) }))}`;
  return vista("desafio", {
    Pagina: Pagina(
      contexto,
      {
        titulo: desafio.titulo,
        idioma: idioma,
        rotulo: rotulo,
        ancho: "lectura",
        descripcion: `${desafio.titulo}: ${desafio.objetivos.map(sinFormato).join("; ")}`,
      },
      {
        bajada: desafio.estado !== "publicada" && vista("desafio-2", { t: t(`estado.${desafio.estado ?? "borrador"}`) }),
        default: vista("desafio-1", {
          AvisoIdioma: AvisoIdioma(contexto, { estado: estado, idioma: idioma }, {}),
          desafioObjetivos: t("desafio.objetivos"),
          desafioObjetivosMap: desafio.objetivos.map((o) => vista("desafio-3", { enLinea: enLinea(o) })),
          desafioTitulo: t("desafio.titulo"),
          alrededor: alrededor(desafio.minutos, t),
          desafioCubre: t("desafio.cubre", { n: cubre.length }),
          valor:
            !asistente &&
            `· ${t(desafio.red ? "desafio.conRed" : "desafio.sinRed")} · ${t("desafio.escrita", { n: desafio.escrita!.palabras_max })}`,
          t: t(asistente ? "desafio.asistente.nota" : "desafio.aprobar"),
          desafioClases: t("desafio.clases"),
          desafioFloja: t("desafio.floja"),
          cubreMap: cubre.map((c) =>
            vista("desafio-4", {
              href: ir(carrera, "tramos", ...c.id.split("/")),
              cTitulo: c.titulo ?? c.id,
              cMateria: c.materia !== materia.id && vista("desafio-5", { desafioOtraMateria: t("desafio.otraMateria") }),
            }),
          ),
          asistente: asistente
            ? vista("desafio-6", {
                DesafioConAsistente: DesafioConAsistente(contexto, { materia: materia, desafio: desafio }, {}),
              })
            : vista("desafio-7", {
                desafioConsigna: t("desafio.consigna"),
                Md: Md(contexto, { ...htmlDesafio(desafio, "consigna.md"), pagina: idioma }, {}),
                desafioPracticar: t("desafio.practicar"),
                desafioNecesitas: t("desafio.necesitas", { sinRed: desafio.red ? "" : t("desafio.entornoSinRed") }),
                comandos: comandos,
                desafioNoCuenta: t("desafio.noCuenta"),
                dataAmbito: materia.ambito,
                dataMateria: materia.id,
                dataVersion: desafio.version,
                dataDesafio: numero,
                desafioPruebasTitulo: t("desafio.pruebas.titulo"),
                desafioPruebasIntro: t("desafio.pruebas.intro"),
                desafioPruebasSalida: t("desafio.pruebas.salida"),
                desafioPruebasSalidaAyuda: t("desafio.pruebas.salidaAyuda"),
                desafioPruebasMarcar: t("desafio.pruebas.marcar"),
                desafioPruebasVerSalida: t("desafio.pruebas.verSalida"),
                desafioPruebasDesmarcar: t("desafio.pruebas.desmarcar"),
                desafioParteEscrita: t("desafio.parteEscrita"),
                desafioEscritaIntro: t("desafio.escritaIntro", { n: desafio.escrita!.palabras_max }),
                Md19: Md(contexto, { ...htmlDesafio(desafio, desafio.escrita!.rubrica), pagina: idioma }, {}),
                linkSolucion:
                  linkSolucion &&
                  vista("desafio-8", {
                    desafioSolucion: t("desafio.solucion"),
                    desafioSolucionAviso: t("desafio.solucionAviso"),
                    href: linkSolucion,
                    desafioVerSolucion: t("desafio.verSolucion"),
                  }),
                linkCarpeta:
                  linkCarpeta &&
                  vista("desafio-9", {
                    href: linkCarpeta,
                    desafioVerCarpeta: t("desafio.verCarpeta"),
                    desafioCarpetaResto: t("desafio.carpetaResto"),
                  }),
              }),
          avisar: avisar && vista("desafio-10", { href: avisar, errorLink: t("error.link") }),
        }),
      },
    ),
  });
}
