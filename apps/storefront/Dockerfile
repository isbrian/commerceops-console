# CommerceOps Storefront — 多階段容器化（build context 為 repo 根目錄）
# docker build -f apps/storefront/Dockerfile -t commerceops-storefront .
FROM node:24.22.2-alpine@sha256:a34ab6d7f6f4813f4d0c5469d74685604b962fbdbf5793a7bc7b4998ecb867c8 AS base

FROM base AS prune
RUN apk add --no-cache libc6-compat
WORKDIR /app
RUN npm install -g turbo@2.11.18
COPY . .
RUN turbo prune @commerceops/storefront --docker

FROM base AS deps
RUN apk add --no-cache libc6-compat
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@10.15.0 --activate
WORKDIR /app
COPY --from=prune /app/out/json/ .
COPY --from=prune /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
RUN pnpm install --frozen-lockfile

FROM deps AS builder
COPY --from=prune /app/out/full/ .
ENV NEXT_TELEMETRY_DISABLED=1
ENV NEXT_OUTPUT=standalone
RUN pnpm --filter @commerceops/storefront build

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3001

# ISR 與 next/image 最佳化會寫入 .next/cache，預先建立並授權給 node（uid 1000）
RUN mkdir -p /app/apps/storefront/.next/cache && chown -R node:node /app/apps

COPY --from=builder --chown=node:node /app/apps/storefront/.next/standalone ./
COPY --from=builder --chown=node:node /app/apps/storefront/.next/static ./apps/storefront/.next/static
COPY --from=builder --chown=node:node /app/apps/storefront/public ./apps/storefront/public

USER node
EXPOSE 3001
CMD ["node", "apps/storefront/server.js"]
