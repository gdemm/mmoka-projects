# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY frontend ./frontend
COPY shared ./shared
COPY scripts ./scripts
COPY public ./public
COPY LICENSE THIRD_PARTY_NOTICES.md ASSET_LICENSE.md ./
COPY licenses ./licenses
RUN npm run build

FROM node:24-bookworm-slim AS backend
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && mkdir public
COPY backend ./backend
COPY shared ./shared
COPY server.mjs ./
COPY LICENSE THIRD_PARTY_NOTICES.md ASSET_LICENSE.md ./
COPY licenses ./licenses
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s CMD node -e "fetch('http://127.0.0.1:3000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.mjs"]

FROM nginx:stable-alpine AS web
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/public /usr/share/nginx/html
COPY --from=build /app/LICENSE /app/THIRD_PARTY_NOTICES.md /app/ASSET_LICENSE.md /usr/share/licenses/aram-classic-eight/
COPY --from=build /app/licenses /usr/share/licenses/aram-classic-eight/dependencies/
EXPOSE 8080
