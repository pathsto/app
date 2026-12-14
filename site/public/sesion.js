// Muestra en la barra si entraste. El resto de los scripts usa window.gufaSesion.
window.gufaSesion = fetch('/api/yo', { credentials: 'same-origin' })
  .then((r) => (r.ok ? r.json() : { entraste: false }))
  .catch(() => ({ entraste: false, sinApi: true }))
  .then((yo) => {
    const nav = document.getElementById('cuenta-nav');
    if (nav && yo.entraste) {
      nav.textContent = '';
      const a = document.createElement('a');
      a.href = '/cuenta/';
      a.textContent = yo.email;
      nav.appendChild(a);
    }
    return yo;
  });

window.gufaApi = async function (metodo, ruta, cuerpo) {
  const r = await fetch('/api' + ruta, {
    method: metodo,
    credentials: 'same-origin',
    headers: cuerpo ? { 'Content-Type': 'application/json' } : {},
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  if (!r.ok) throw new Error('API ' + r.status);
  return r.json();
};
