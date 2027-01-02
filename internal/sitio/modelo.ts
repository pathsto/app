// Los productores sólo preparan valores; cada fragmento se resuelve en Go.
export function vista(n: string, v: Record<string, unknown>) {
  return { n, v };
}

export function elemento(nombre: string) {
  return (_, attrs, slots) =>
    nombre
      ? vista(nombre, {
          contenido: slots.default,
          clase: attrs.class,
          pregunta: attrs["data-pregunta"],
          id: attrs.id,
          tabindex: attrs.tabindex,
        })
      : slots.default;
}
