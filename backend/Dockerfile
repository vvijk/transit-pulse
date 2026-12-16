FROM node:22-slim

WORKDIR /app
COPY package.json package-lock.json ./
# The server runs via tsx, which is a dev dependency.
RUN npm ci

COPY src ./src
COPY tsconfig.json docker-entrypoint.sh ./
RUN chmod +x docker-entrypoint.sh

EXPOSE 8080
ENTRYPOINT ["./docker-entrypoint.sh"]
