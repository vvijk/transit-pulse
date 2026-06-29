# Backend: Node WS server + GTFS-RT poller. Run with `tsx` (no build step).
FROM node:22-alpine

WORKDIR /app

# Install deps first so this layer is cached when only source changes.
# tsx lives in devDependencies, so we need a full install (not --omit=dev).
COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# The 749 MB static GTFS zip is NOT in the image — it's downloaded on first boot
# into a mounted volume (see entrypoint + docker-compose). Keep it out of the image.
RUN chmod +x docker-entrypoint.sh

# WS server port (internal only — Caddy reverse-proxies to it; not published).
EXPOSE 8080

ENTRYPOINT ["./docker-entrypoint.sh"]
