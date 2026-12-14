const f = document.getElementById('form-entrar');
const msg = document.getElementById('msg');
if (new URLSearchParams(location.search).get('error') === 'link') document.getElementById('error-link').hidden = false;
f.addEventListener('submit', async (e) => {
  e.preventDefault();
  const boton = f.querySelector('button');
  boton.disabled = true;
  try {
    const r = await window.gufaApi('POST', '/auth/link', { email: f.email.value });
    msg.textContent = r.mensaje;
  } catch {
    msg.textContent = 'No pude pedir el link. Probá de nuevo en un rato.';
  }
  msg.hidden = false;
  boton.disabled = false;
});
