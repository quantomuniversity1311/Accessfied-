# Build from the repository root: docker build -f infra/docker/admin.Dockerfile .
FROM node:24-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY packages/api-client/package.json packages/api-client/
COPY apps/admin/package.json apps/admin/
RUN npm ci --workspace @quantum-access/admin --workspace @quantum-access/api-client --include-workspace-root=false
COPY packages/api-client packages/api-client
COPY apps/admin apps/admin
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build -w @quantum-access/admin

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S qa && adduser -S -G qa qa
COPY --from=build --chown=qa:qa /repo/apps/admin/.next/standalone ./
COPY --from=build --chown=qa:qa /repo/apps/admin/.next/static ./apps/admin/.next/static
COPY --from=build --chown=qa:qa /repo/apps/admin/public ./apps/admin/public
USER qa
EXPOSE 3000
CMD ["node", "apps/admin/server.js"]
