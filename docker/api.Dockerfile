# syntax=docker/dockerfile:1
# The API runs its TypeScript directly on Node 24, as in development. Bun only installs packages.
FROM oven/bun:1.3.10 AS deps
WORKDIR /app
COPY package.json bun.lock ./
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY packages/db/package.json ./packages/db/
RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile --production --filter @nzd/api

FROM node:24.22.1-bookworm-slim
WORKDIR /app
COPY --from=deps /app ./
COPY packages/db ./packages/db
COPY apps/api ./apps/api
USER node
WORKDIR /app/apps/api
ENV NODE_ENV=production PORT=4100
EXPOSE 4100
CMD ["node", "src/index.ts"]
