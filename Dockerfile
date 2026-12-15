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
# Las carreras son las de carreras.json. "carrera_local" es una copia local de una de ellas (docker-compose.yml la pasa
# como contexto adicional, desde CARRERA_LOCAL o CONTENT_DIR): si su carrera.json dice uno de esos repos, se usa esa
# y no se clona nada. Las que no tienen copia local se clonan de GitHub, cada una de su rama.
# CARRERAS_VERSION solo sirve para que Docker vuelva a clonar: pasale un valor nuevo (por ejemplo la fecha) para traer lo último.
FROM deps AS build-web
RUN apk add --no-cache git
COPY carreras.json ./
COPY schemas schemas
COPY tools tools
COPY --from=carrera_local . /carrera-local
ARG CARRERAS_VERSION
RUN node tools/traer-carreras.mjs /carreras --local /carrera-local > /carreras.lista
COPY site site
ARG SITE_URL
ENV SITE_URL=${SITE_URL}
RUN CARRERAS="$(cat /carreras.lista)" npm run build -w site

FROM caddy:2-alpine AS web
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build-web /app/site/dist /srv
EXPOSE 80
