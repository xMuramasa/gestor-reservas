# syntax=docker/dockerfile:1
FROM oven/bun:1.4.3-slim AS base
WORKDIR /app
ENV CI=1 DO_NOT_TRACK=1

# Reinstalled only when package.json or the lockfile change.
FROM base AS deps
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# The Prisma client depends on the schema alone, so editing code does not regenerate it.
FROM deps AS source
COPY prisma.config.ts tsconfig.json ./
COPY prisma ./prisma
RUN bunx prisma generate
COPY . .

FROM source AS build
RUN bun run build:web && bun run build:api

# Has the Prisma CLI and the owner's credentials. Runs once and exits.
FROM source AS migrate
USER bun
CMD ["sh", "-c", "bunx prisma migrate deploy && bun scripts/setup-db.ts"]

# Two bundles and the runtime: no source, no node_modules, no CLI, no root.
FROM base AS app
ENV NODE_ENV=production
COPY --from=build /app/dist ./dist
USER bun
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s \
  CMD ["bun", "-e", "process.exit((await fetch('http://localhost:8080/api/health')).ok ? 0 : 1)"]
CMD ["bun", "dist/server/index.js"]
