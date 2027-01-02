import * as pagina404 from "./404";
import * as paginaCorrelatividades from "./correlatividades";
import * as paginaCamino from "./Camino";
import * as paginaClase from "./clase";
import * as paginaPaso from "./paso";
import * as paginaBibliografia from "./bibliografia";
import * as paginaDesafio from "./desafio";
import * as paginaEvaluacion from "./evaluacion";
import * as paginaEvaluarte from "./evaluarte";
import * as paginaTramo from "./Tramo";
import * as paginaUnidad from "./unidad";
import * as paginaParte from "./parte";
import * as paginaCurso from "./Curso";
import * as paginaRepaso from "./repaso";
import * as paginaAcerca from "./acerca";
import * as paginaAtajos from "./atajos";
import * as paginaExplorar from "./explorar";
import * as paginaInicio from "./Inicio";
import * as paginaMiAvance from "./mi-avance";
export const paginas = [
  ["404", pagina404],
  ["[...idioma]/[carrera]/correlatividades", paginaCorrelatividades],
  ["[...idioma]/[carrera]/index", paginaCamino],
  ["[...idioma]/[carrera]/tramos/[materia]/[clase]", paginaClase],
  ["[...idioma]/[carrera]/tramos/[materia]/[clase]/solucion/[paso]", paginaPaso],
  ["[...idioma]/[carrera]/tramos/[materia]/bibliografia", paginaBibliografia],
  ["[...idioma]/[carrera]/tramos/[materia]/desafios/[desafio]", paginaDesafio],
  ["[...idioma]/[carrera]/tramos/[materia]/evaluacion", paginaEvaluacion],
  ["[...idioma]/[carrera]/tramos/[materia]/evaluarte", paginaEvaluarte],
  ["[...idioma]/[carrera]/tramos/[materia]/index", paginaTramo],
  ["[...idioma]/[coleccion]/[curso]/[unidad]", paginaUnidad],
  ["[...idioma]/[coleccion]/[curso]/[unidad]/[parte]", paginaParte],
  ["[...idioma]/[coleccion]/[curso]/index", paginaCurso],
  ["[...idioma]/[coleccion]/[curso]/repaso", paginaRepaso],
  ["[...idioma]/acerca", paginaAcerca],
  ["[...idioma]/atajos", paginaAtajos],
  ["[...idioma]/explorar", paginaExplorar],
  ["[...idioma]/index", paginaInicio],
  ["[...idioma]/mi-avance", paginaMiAvance],
];
