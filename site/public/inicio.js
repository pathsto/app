// Marca en la lista qué clases empezaste o terminaste (desde la API o desde este navegador).
(async () => {
  const yo = await window.gufaSesion;
  let remotos = {};
  if (yo.entraste) {
    try {
      const r = await window.gufaApi('GET', '/progreso');
      for (const c of r.clases) remotos[c.clase_id] = c.pasos;
    } catch {}
  }
  for (const el of document.querySelectorAll('[data-estado]')) {
    const id = el.dataset.estado;
    const total = Number(el.dataset.pasos);
    let hechos = remotos[id];
    if (hechos === undefined) {
      try { hechos = Object.keys(JSON.parse(localStorage.getItem('gufa:' + id) || '{}').pasos || {}).length; } catch { hechos = 0; }
    }
    if (hechos >= total) el.textContent = '✓ terminada';
    else if (hechos > 0) el.textContent = `· ${hechos} de ${total} pasos`;
  }
})();
