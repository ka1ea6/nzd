# syntax=docker/dockerfile:1
# The API runs its TypeScript directly on Node 24, as in development. Bun only installs packages.
FROM oven/bun:1.3.10 AS deps
WORKDIR /app
COPY package.json bun.lock ./
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY packages/db/package.json ./packages/db/
# A damaged download can make Bun hang instead of failing, so stop it after 5 minutes and try again.
RUN --mount=type=cache,target=/root/.bun/install/cache \
	for try in 1 2 3; do timeout -k 5 300 bun install --frozen-lockfile --production --filter @nzd/api && exit 0; done; exit 1

FROM node:24.22.1-bookworm-slim
WORKDIR /app
COPY --from=deps /app ./
COPY packages/db ./packages/db
COPY apps/api ./apps/api
# A new volume mounted here takes this owner.
RUN mkdir -p apps/api/uploads && chown node:node apps/api/uploads
USER node
WORKDIR /app/apps/api
ENV NODE_ENV=production PORT=4100
EXPOSE 4100
CMD ["node", "src/index.ts"]
