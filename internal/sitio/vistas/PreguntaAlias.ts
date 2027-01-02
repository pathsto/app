import { vista } from "../modelo";

// El alias (lib/avisos.ts, docs/llevar-avance.md): el apodo que elige la persona que estudia, opcional.
// - «empezar» (en la página de un camino y arriba de una clase): una pregunta chica que se puede saltear. Aparece si nunca
//   se escribió un alias (ni se borró), no se salteó en este dispositivo y todavía no hay logros: es para el principio; si
//   nadie la contesta hasta el primer paso completo, se va. Al guardarlo, si ya hay un logro y no hay llave, ofrece ahí
//   mismo crear la llave (un botón que lleva a crearla en Mi avance, no se crea sola); antes de aprender nada, no.
// - «editar» (en Mi avance, la tarjeta «Tu apodo»): cambiarlo o borrarlo.
// Qué se ve lo decide un script en línea antes de pintar, así la página no se corre. Sin JS no se ve: sin JS no hay avance.
import { prefijo } from "../../../site/src/lib/contenido";
import { traductor } from "../traductor";
import { LARGO_ALIAS } from "../../../site/src/lib/avisos";

interface Props {
  idioma: string;
  modo: "empezar" | "editar";
}
export default function producir(contexto, propiedades, slots = {}) {
  const { idioma, modo } = propiedades;
  const t = traductor(idioma);
  const crear = `${prefijo(idioma)}/mi-avance/#guardar`;
  const campo = `alias-${modo}`;
  const nota = `${campo}-nota`;
  const textos = Object.fromEntries(
    ["listo", "listoConLlave", "guardado", "borrado"].map((k) => [k, t(`avisos.alias.${k}`)]),
  );
  return vista("PreguntaAlias", {
    modo:
      modo === "editar"
        ? vista("PreguntaAlias-1", {
            dataTextos: JSON.stringify(textos),
            avisosAliasTitulo: t("avisos.alias.titulo"),
            for: campo,
            avisosAliasCampo: t("avisos.alias.campo"),
            avisosAliasOpcional: t("avisos.alias.opcional"),
            id: campo,
            maxlength: LARGO_ALIAS,
            ariaDescribedby: nota,
            id8: nota,
            avisosAliasNota: t("avisos.alias.nota"),
            avisosAliasGuardar: t("avisos.alias.guardar"),
            avisosAliasBorrar: t("avisos.alias.borrar"),
          })
        : vista("PreguntaAlias-2", {
            dataTextos: JSON.stringify(textos),
            ariaLabel: t("avisos.alias.rotulo"),
            for: campo,
            avisosAliasPregunta: t("avisos.alias.pregunta"),
            avisosAliasOpcional: t("avisos.alias.opcional"),
            id: nota,
            avisosAliasNota: t("avisos.alias.nota"),
            id7: campo,
            maxlength: LARGO_ALIAS,
            ariaDescribedby: nota,
            avisosAliasGuardar: t("avisos.alias.guardar"),
            avisosAliasSaltear: t("avisos.alias.saltear"),
            avisosAliasOfrecer: t("avisos.alias.ofrecer"),
            href: crear,
            avisosAliasCrear: t("avisos.alias.crear"),
            avisosAliasCerrar: t("avisos.alias.cerrar"),
          }),
  });
}
