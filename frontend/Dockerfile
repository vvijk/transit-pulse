# Web tier: build the Vue app, then serve the static files with Caddy.
# Caddy also terminates TLS and reverse-proxies /ws to the backend (see Caddyfile).

# --- build stage -------------------------------------------------------------
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# No VITE_WS_URL needed: the app derives wss://<host>/ws at runtime in production.
RUN npm run build

# --- serve stage -------------------------------------------------------------
FROM caddy:2-alpine
# Built static assets Caddy will serve.
COPY --from=build /app/dist /srv
# Reverse-proxy + TLS config (templated by env vars at container start).
COPY Caddyfile /etc/caddy/Caddyfile
