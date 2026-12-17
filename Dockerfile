# One Dockerfile for every service; compose.yaml (production) and
# compose.dev.yaml (dev) pick a stage with `target`.
#   deps       both workspaces' dependencies (npm ci at the root, one lockfile)
#   db-tunnel  the Cloudflare tunnel to the database (scripts/db-tunnel.ts)
#   dev        deps, for running `npm run dev` style servers with the source mounted
#   api        the compiled NestJS API
#   web        the built frontend, served by nginx

FROM node:24-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY umpisa-test-fe/package.json umpisa-test-fe/
COPY umpisa-test-be/package.json umpisa-test-be/
RUN npm ci

# The tunnel. cloudflared (a devDependency of the API) downloads its program
# here, at build time, so the container doesn't fetch it on every start.
FROM deps AS db-tunnel
# node:24-slim has no CA certificates; cloudflared needs them to verify Cloudflare's TLS.
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY umpisa-test-be/scripts umpisa-test-be/scripts
WORKDIR /app/umpisa-test-be
RUN node --input-type=module -e "import { bin, install } from 'cloudflared'; await install(bin);"
ENV DB_TUNNEL_LISTEN_HOST=0.0.0.0
CMD ["node", "scripts/db-tunnel.ts"]

FROM deps AS dev
# `nest start --watch` stops the old server with `ps` before restarting;
# node:24-slim has no ps, so without procps the old one keeps the port.
RUN apt-get update && apt-get install -y --no-install-recommends procps \
  && rm -rf /var/lib/apt/lists/*

FROM deps AS build-api
COPY umpisa-test-be umpisa-test-be
RUN npm run build -w umpisa-test-be

FROM deps AS build-web
COPY umpisa-test-fe umpisa-test-fe
# The browser calls the API at this address; Vite puts it into the build.
ARG VITE_API_URL=http://localhost:3001
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build -w umpisa-test-fe

FROM node:24-slim AS api
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY umpisa-test-fe/package.json umpisa-test-fe/
COPY umpisa-test-be/package.json umpisa-test-be/
# Only the API's runtime dependencies.
RUN npm ci --omit=dev -w umpisa-test-be
COPY --from=build-api /app/umpisa-test-be/dist umpisa-test-be/dist
WORKDIR /app/umpisa-test-be
EXPOSE 3001
CMD ["node", "dist/main.js"]

FROM nginx:1.29-alpine AS web
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build-web /app/umpisa-test-fe/dist /usr/share/nginx/html
EXPOSE 80
