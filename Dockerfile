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

# Vitest runs on Node: jsdom, which the component tests need, does not start on Bun.
FROM node:26-slim AS tests
WORKDIR /app
COPY --from=base /usr/local/bin/bun /usr/local/bin/bun
RUN ln -s bun /usr/local/bin/bunx
COPY --from=source --chown=node /app ./
USER node
CMD ["sh", "-c", "bun run test && bun run test:integration"]

# Playwright runs on Node. Only Chromium without a window is installed, a fraction of the official image.
FROM node:26-slim AS e2e
WORKDIR /app
ENV CI=1 PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
COPY --from=deps /app/node_modules ./node_modules
RUN node_modules/.bin/playwright install --with-deps --only-shell chromium
COPY package.json tsconfig.json playwright.config.ts ./
COPY tests/e2e ./tests/e2e
USER node
CMD ["node_modules/.bin/playwright", "test", "--output", "/tmp/test-results"]

# Two bundles and the runtime: no source, no node_modules, no CLI, no root.
FROM base AS app
ENV NODE_ENV=production
COPY --from=build /app/dist ./dist
USER bun
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s \
  CMD ["bun", "-e", "process.exit((await fetch('http://localhost:8080/api/health')).ok ? 0 : 1)"]
CMD ["bun", "dist/server/index.js"]
