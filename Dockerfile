# syntax=docker/dockerfile:1

# ---- deps: production dependencies only ------------------------------------------------
FROM node:22-bookworm-slim AS deps
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --prod

# ---- build: compile the web UI and the Node server -------------------------------------
FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile
COPY . .
RUN pnpm build:web && pnpm build:node \
 && mkdir -p /data \
 # don't inherit host file modes: everything the runtime reads must be world-readable
 && chmod -R a+rX dist migrations package.json

# ---- runtime: distroless, non-root, no shell or package manager ------------------------
FROM gcr.io/distroless/nodejs22-debian12:nonroot
WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8787 \
    DATA_DIR=/data \
    WEB_DIR=/app/dist/web \
    MIGRATIONS_DIR=/app/migrations
COPY --from=build /app/package.json ./
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/migrations ./migrations
# /data holds the SQLite database, attachments and the generated secret key
COPY --from=build --chown=65532:65532 /data /data
VOLUME ["/data"]
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["/nodejs/bin/node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||8787)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
# Migrations run automatically on startup.
CMD ["dist/server/server.js"]

LABEL org.opencontainers.image.title="Wren" \
      org.opencontainers.image.description="Small, fast, self-hosted team webmail" \
      org.opencontainers.image.licenses="AGPL-3.0-only" \
      org.opencontainers.image.source="https://github.com/braidenhxyz/wren-mail"
