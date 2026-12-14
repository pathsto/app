# Imagen de GUFA: un solo proceso sirve el sitio y la API.
# El contenido (repo de la carrera) entra como contexto aparte: ver compose.yaml.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY api/package.json api/
COPY site/package.json site/
COPY tools/package.json tools/
RUN npm ci --no-audit --no-fund
COPY . .
COPY --from=contenido . /contenido
RUN node tools/validar.mjs /contenido \
 && CONTENT_DIR=/contenido npm run build -w site \
 && npm run build -w api \
 && npm prune --omit=dev --no-audit --no-fund

FROM node:22-alpine
WORKDIR /app/api
ENV NODE_ENV=production PORT=8080 SITE_DIR=/app/site/dist MIGRATIONS_DIR=/app/api/migrations
COPY --from=build /app/node_modules /app/node_modules
COPY --from=build /app/api/package.json /app/api/package.json
COPY --from=build /app/api/dist /app/api/dist
COPY --from=build /app/api/migrations /app/api/migrations
COPY --from=build /app/site/dist /app/site/dist
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8080/api/salud >/dev/null || exit 1
CMD ["node", "dist/node.js"]
