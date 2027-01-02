import { vista } from "../modelo";

// El aviso para guardar el avance (lib/avisos.ts, docs/llevar-avance.md): sin llave y después del primer logro, una línea
// discreta en el flujo de la página (no tapa nada) con «Guardar mi avance» (lleva a crear la llave) y «Ahora no» (o Esc).
// Si se descarta, vuelve recién con más logros. Mientras la tarjeta del alias ofrece la llave, espera.
// Al cargar, qué se ve lo decide un script en línea antes de pintar, así la página no se corre. En una clase hay dos:
// - entrePasos, arriba de los pasos: se decide al cargar como los demás y además puede aparecer en la pausa entre dos
//   pasos (clase.ts, al pasar a otra pantalla después de completar un paso).
// - alTerminar, al final: no aparece al cargar; lo muestra clase.ts al terminar la clase en esta visita, debajo de
//   «Terminaste la clase», si el de arriba no está a la vista.
// Cuando aparece sin recargar, lo dice una región viva (role="status"); no toma el foco.
import { prefijo } from "../../../site/src/lib/contenido";
import { traductor } from "../traductor";
import { CADA } from "../../../site/src/lib/avisos";

interface Props {
  idioma: string;
  alTerminar?: boolean;
  entrePasos?: boolean;
}
export default function producir(contexto, propiedades, slots = {}) {
  const { idioma, alTerminar = false, entrePasos = false } = propiedades;
  const t = traductor(idioma);
  const crear = `${prefijo(idioma)}/mi-avance/#guardar`;
  const id = `aviso-guardar${alTerminar ? "-fin" : entrePasos ? "-pasos" : ""}`;
  return vista("AvisoGuardar", {
    id: id,
    dataAlTerminar: alTerminar ? "" : undefined,
    dataEntrePasos: entrePasos ? "" : undefined,
    ariaLabel: t("avisos.guardar.rotulo"),
    avisosGuardarTexto: t("avisos.guardar.texto"),
    href: crear,
    avisosGuardarBoton: t("avisos.guardar.boton"),
    avisosGuardarAhoraNo: t("avisos.guardar.ahoraNo"),
    valor: { cada: CADA },
    dataAvisoVoz: id,
  });
}
