window.gufaSesion.then((yo) => {
  if (!yo.entraste) return location.replace('/entrar/');
  document.getElementById('quien').textContent = 'Entraste como ' + yo.email + '.';
});
document.getElementById('salir').addEventListener('click', async () => {
  await window.gufaApi('POST', '/auth/salir');
  location.replace('/');
});
document.getElementById('borrar').addEventListener('click', async () => {
  if (!confirm('Se borra tu cuenta con todo tu progreso y tus entregas. No se puede deshacer. ¿Seguro?')) return;
  await window.gufaApi('DELETE', '/cuenta');
  for (const k of Object.keys(localStorage)) if (k.startsWith('gufa:')) localStorage.removeItem(k);
  location.replace('/');
});
