// Dibuja las correlativas del mapa como curvas entre nodos, al tamaño real del mapa.
export function dibujarMapa(mapa: HTMLElement, svg: SVGSVGElement) {
  const nodos = new Map<string, HTMLElement>();
  mapa.querySelectorAll<HTMLElement>("[data-id]").forEach((n) => nodos.set(n.dataset.id!, n));
  const ns = "http://www.w3.org/2000/svg";

  const dibujar = () => {
    const base = mapa.getBoundingClientRect();
    svg.setAttribute("viewBox", `0 0 ${base.width} ${base.height}`);
    svg.replaceChildren();
    for (const [id, n] of nodos) {
      for (const req of (n.dataset.req ?? "").split(" ").filter(Boolean)) {
        const r = nodos.get(req);
        if (!r) continue;
        const a = r.getBoundingClientRect();
        const b = n.getBoundingClientRect();
        const x1 = a.right - base.left, y1 = a.top + a.height / 2 - base.top;
        const x2 = b.left - base.left, y2 = b.top + b.height / 2 - base.top;
        const dx = Math.max(24, (x2 - x1) / 2);
        const p = document.createElementNS(ns, "path");
        p.setAttribute("d", `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`);
        p.dataset.de = req;
        p.dataset.a = id;
        svg.appendChild(p);
      }
    }
  };

  const foco = (id: string | null) => {
    svg.querySelectorAll("path").forEach((p) => p.classList.toggle("viva", !!id && (p as SVGPathElement).dataset.a === id));
    const reqs = new Set(id ? (nodos.get(id)?.dataset.req ?? "").split(" ") : []);
    for (const [k, n] of nodos) {
      n.classList.toggle("foco", k === id);
      n.classList.toggle("requisito", reqs.has(k));
    }
  };

  for (const [id, n] of nodos) {
    n.addEventListener("mouseenter", () => foco(id));
    n.addEventListener("focus", () => foco(id));
    n.addEventListener("mouseleave", () => foco(null));
    n.addEventListener("blur", () => foco(null));
  }
  const observador = new ResizeObserver(dibujar);
  observador.observe(mapa);
  document.fonts?.ready.then(dibujar);
}
