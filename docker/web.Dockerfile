# syntax=docker/dockerfile:1
FROM oven/bun:1.3.10 AS build
# Bun can't run Next 16's build; real Node does.
COPY --from=node:24-bookworm-slim /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
COPY package.json bun.lock tsconfig.base.json ./
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY packages/db/package.json ./packages/db/
# The web build type-checks against the API's router types, so the whole workspace is installed.
# A damaged download can make Bun hang instead of failing, so stop it after 5 minutes and try again.
RUN --mount=type=cache,target=/root/.bun/install/cache \
	for try in 1 2 3; do timeout -k 5 300 bun install --frozen-lockfile && exit 0; done; exit 1
COPY packages/db ./packages/db
COPY apps/api ./apps/api
COPY apps/web ./apps/web
# NEXT_PUBLIC_* are baked into the browser bundle at build time.
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_POSTHOG_KEY=""
ARG NEXT_PUBLIC_POSTHOG_HOST=""
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_PUBLIC_POSTHOG_KEY=$NEXT_PUBLIC_POSTHOG_KEY \
    NEXT_PUBLIC_POSTHOG_HOST=$NEXT_PUBLIC_POSTHOG_HOST
RUN bun run --cwd apps/web build

FROM node:24.22.1-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=build /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build /app/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
