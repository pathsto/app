# Dos imágenes desde el mismo repo:
#   --target api  → la API en Node
#   --target web  → el sitio estático servido por Caddy, que además pasa /api a la API

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY api/package.json api/
COPY site/package.json site/
RUN npm ci --no-audit --no-fund

# ---- API
FROM node:22-alpine AS api
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY api/package.json api/
COPY site/package.json site/
RUN npm ci --no-audit --no-fund --omit=dev --workspace api --include-workspace-root=false
COPY api/src api/src
COPY api/migrations api/migrations
USER node
EXPOSE 3000
CMD ["node", "api/src/node.ts"]

# ---- Sitio: se valida el contenido y se arma. Si una clase no es válida, el build falla.
# "carrera" es el repo de la carrera: docker-compose.yml lo pasa como contexto adicional.
FROM deps AS build-web
COPY schemas schemas
COPY tools tools
COPY --from=carrera . /gufa_ciberseguridad
COPY site site
ARG SITE_URL
ENV SITE_URL=${SITE_URL} CONTENT_DIR=/gufa_ciberseguridad
RUN npm run build -w site

FROM caddy:2-alpine AS web
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build-web /app/site/dist /srv
EXPOSE 80
