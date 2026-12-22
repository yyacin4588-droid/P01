# syntax=docker/dockerfile:1
# Production image for the NestJS API. Build from the repository root:
#   docker build -f apps/api/Dockerfile -t p01-api .
FROM node:24-bookworm-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/mobile/package.json apps/mobile/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/ai/package.json packages/ai/package.json
COPY packages/bim/package.json packages/bim/package.json
COPY packages/db/package.json packages/db/package.json
COPY packages/offline/package.json packages/offline/package.json
COPY packages/schemas/package.json packages/schemas/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY packages/ui/package.json packages/ui/package.json
RUN pnpm install --frozen-lockfile
COPY packages packages
COPY apps/api apps/api
RUN pnpm build:packages && pnpm --filter @p01/api build

FROM base AS runtime
ENV NODE_ENV=production
# Keep the Playwright browser outside the application tree so the unprivileged
# runtime user can execute it without owning the dependency directory.
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY packages/ai/package.json packages/ai/package.json
COPY packages/bim/package.json packages/bim/package.json
COPY packages/db/package.json packages/db/package.json
COPY packages/schemas/package.json packages/schemas/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --prod --frozen-lockfile --filter @p01/api...
# PDF exports, DOE and project archives are rendered by Chromium, so the
# runtime image must ship the matching browser build plus Arabic fonts
# (Noto Sans/Naskh Arabic) for ar/fr/en documents. ffmpeg with libx264
# encodes the 4D progress videos (GIF is only a fallback when it is absent).
RUN pnpm --filter @p01/api exec playwright install --with-deps chromium \
 && apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg fonts-noto-core fonts-noto-color-emoji fonts-liberation \
 && apt-get upgrade -y \
 && rm -rf /var/lib/apt/lists/* /root/.cache \
 && chmod -R a+rX /ms-playwright
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
    /root/.cache/node/corepack \
 && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
    /usr/local/bin/pnpm /usr/local/bin/yarn /usr/local/bin/yarnpkg
COPY --from=build /app/apps/api/dist apps/api/dist
COPY --from=build /app/packages/ai/dist packages/ai/dist
COPY --from=build /app/packages/bim/dist packages/bim/dist
COPY --from=build /app/packages/db/dist packages/db/dist
COPY --from=build /app/packages/db/drizzle packages/db/drizzle
COPY --from=build /app/packages/schemas/dist packages/schemas/dist
COPY --from=build /app/packages/shared/dist packages/shared/dist
USER node
EXPOSE 4000
CMD ["node", "apps/api/dist/main.js"]
