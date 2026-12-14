import { defineConfig } from 'astro/config';

// Sitio estático: se arma desde el repo de la carrera (CONTENT_DIR) y no necesita servidor para leer.
// En momo lo sirve el mismo proceso de la API; en producción, Cloudflare Pages.
export default defineConfig({
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory' },
  // El validador lee los esquemas desde su propia carpeta: no se empaqueta.
  vite: { ssr: { external: ['@gufa/tools'] } },
});
