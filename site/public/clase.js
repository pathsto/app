// Recorre la clase paso a paso. No deja seguir sin escribir lo propio, y no muestra
// soluciones ni explicaciones hasta que contestaste. Guarda en la API si entraste,
// y siempre en este navegador.
(async () => {
  const raiz = document.getElementById('clase');
  const clase = JSON.parse(raiz.dataset.clase);
  const clave = 'gufa:' + clase.id;
  const secciones = [...raiz.querySelectorAll('section.paso')];
  const fin = raiz.querySelector('section.fin');
  const MIN = 20;

  let estado = { pasos: {}, textos: {}, auto: {} };
  try { estado = Object.assign(estado, JSON.parse(localStorage.getItem(clave) || '{}')); } catch {}
  const guardarLocal = () => localStorage.setItem(clave, JSON.stringify(estado));

  const yo = await window.gufaSesion;
  const enLinea = !!yo.entraste;
  if (enLinea) {
    try {
      const p = await window.gufaApi('GET', '/progreso?clase=' + encodeURIComponent(clase.id));
      for (const x of p.pasos) estado.pasos[x.paso] = true;
      for (const x of p.entregas) estado.textos[x.paso] = x.texto;
      for (const x of p.autoevaluaciones) estado.auto[x.pregunta] = { respuesta: x.respuesta, correcta: x.correcta };
      guardarLocal();
    } catch {}
  }
  const base = { clase_id: clase.id, clase_version: clase.version };
  async function remoto(ruta, datos) {
    if (!enLinea) return;
    try { await window.gufaApi('POST', ruta, Object.assign({}, base, datos)); } catch (e) { console.warn('No se pudo guardar en la API', e); }
  }

  // Textos: restaurar, guardar localmente mientras escribís, y destrabar soluciones al escribir lo propio
  secciones.forEach((sec, i) => {
    const ta = sec.querySelector('textarea[data-escribe]');
    if (!ta) return;
    if (estado.textos[i] !== undefined) ta.value = estado.textos[i];
    const sol = sec.querySelectorAll('[data-tras-escribir]');
    const revisar = () => sol.forEach((d) => (d.hidden = ta.value.trim().length < MIN));
    revisar();
    ta.addEventListener('input', () => {
      estado.textos[i] = ta.value;
      guardarLocal();
      revisar();
    });
  });

  // Autoevaluación
  for (const preg of raiz.querySelectorAll('.preg')) {
    const id = preg.dataset.preg;
    const boton = preg.querySelector('.contestar');
    const mostrar = (correcta) => {
      preg.querySelector('.explicacion').hidden = false;
      boton.disabled = true;
      preg.querySelectorAll('input, textarea').forEach((x) => (x.disabled = true));
      if (correcta === true) preg.classList.add('bien');
      if (correcta === false) preg.classList.add('mal');
      if (preg.dataset.tipo === 'opcion') {
        const ok = preg.querySelector(`input[value="${preg.dataset.correcta}"]`);
        if (ok) ok.closest('label').classList.add('correcta');
      }
    };
    const previa = estado.auto[id];
    if (previa) {
      if (preg.dataset.tipo === 'opcion') {
        const r = preg.querySelector(`input[value="${previa.respuesta}"]`);
        if (r) r.checked = true;
      } else preg.querySelector('textarea').value = previa.respuesta || '';
      mostrar(previa.correcta);
    }
    boton.addEventListener('click', () => {
      let respuesta, correcta = null;
      if (preg.dataset.tipo === 'opcion') {
        const r = preg.querySelector('input:checked');
        if (!r) return alert('Elegí una opción.');
        respuesta = Number(r.value);
        correcta = respuesta === Number(preg.dataset.correcta);
      } else {
        respuesta = preg.querySelector('textarea').value.trim();
        if (respuesta.length < 10) return alert('Escribí tu respuesta antes de ver la explicación.');
      }
      estado.auto[id] = { respuesta, correcta };
      guardarLocal();
      remoto('/autoevaluaciones', { pregunta: id, respuesta, correcta });
      mostrar(correcta);
    });
  }

  function primeroPendiente() {
    for (let i = 0; i < secciones.length; i++) if (!estado.pasos[i]) return i;
    return secciones.length;
  }
  function pintar() {
    const p = primeroPendiente();
    secciones.forEach((s, i) => {
      s.hidden = i > p;
      s.classList.toggle('hecho', !!estado.pasos[i]);
    });
    fin.hidden = p < secciones.length;
    const hechos = Object.keys(estado.pasos).length;
    document.getElementById('barra').style.width = (100 * hechos) / secciones.length + '%';
    document.getElementById('donde').textContent = `${hechos} de ${secciones.length} pasos` + (enLinea ? '' : ' · guardado en este navegador');
  }

  secciones.forEach((sec, i) => {
    sec.querySelector('.seguir').addEventListener('click', async () => {
      const ta = sec.querySelector('textarea[data-escribe]');
      if (ta) {
        const t = ta.value.trim();
        if (t.length < MIN) return alert('Escribí lo tuyo antes de seguir. Es la parte que más enseña.');
        if (ta.dataset.plantilla !== undefined && t === ta.defaultValue.trim()) return alert('Completá la plantilla con lo tuyo antes de entregar.');
        estado.textos[i] = ta.value;
        await remoto('/entregas', { paso: i, texto: ta.value });
      }
      if (sec.dataset.tipo === 'autoevaluacion') {
        const faltan = [...sec.querySelectorAll('.preg')].filter((q) => !estado.auto[q.dataset.preg]).length;
        if (faltan) return alert(`Te faltan ${faltan} pregunta(s).`);
      }
      estado.pasos[i] = true;
      guardarLocal();
      await remoto('/pasos', { paso: i });
      const g = sec.querySelector('.guardado');
      g.hidden = false;
      pintar();
      const sig = secciones[i + 1] || fin;
      sig.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
  pintar();
})();
