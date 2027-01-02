import { vista } from "../modelo";

export default function producir(contexto, propiedades, slots = {}) {
  // Los dibujos de las tarjetas de un curso en cápsulas (docs/capsulas.md): una sola vez por página, como símbolos que cada
  // tarjeta usa con <use href="#…">. Íconos de 24 (cap-i-*: el cierre, el ejemplo, el diálogo, la pregunta, el repaso) y
  // dibujos de 96 en el trazo de las ilustraciones del sitio (cap-d-*: uno por ícono de unidad, la integración y el fin).
  // Toman el color de la página: el trazo es currentColor, el relleno principal el acento de la unidad (--u) y el detalle,
  // el coral; así andan en claro y en oscuro sin otra versión. Son decorativos: cada <svg> que los usa lleva aria-hidden.
  // Una lectura continua (lecciones) usa solo dos, el repaso y el fin: el resto no viaja.
  const { lecciones = false } = propiedades as { lecciones?: boolean };
  return vista("CapsulasDibujos", {
    valor: !lecciones && vista("CapsulasDibujos-1", {}),
    valor1: !lecciones && vista("CapsulasDibujos-2", {}),
  });
}
