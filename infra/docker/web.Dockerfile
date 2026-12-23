# Nginx edge with the student/staff PWA (Expo web export) baked in.
# Build from the repository root: docker build -f infra/docker/web.Dockerfile .
FROM node:24-alpine AS mobile
# The app depends on the shared client as file:../../packages/api-client, so keep that layout.
WORKDIR /repo/apps/mobile
COPY packages/api-client /repo/packages/api-client
COPY apps/mobile/package.json apps/mobile/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY apps/mobile ./
# Same origin: Nginx serves the app and sends /api to the API.
ENV EXPO_NO_TELEMETRY=1 EXPO_PUBLIC_API_URL=""
RUN npm run export:web

FROM nginx:1.29-alpine
COPY infra/nginx/nginx.conf /etc/nginx/nginx.conf
COPY infra/nginx/snippets /etc/nginx/snippets
COPY infra/nginx/templates /etc/nginx/templates
COPY --from=mobile /repo/apps/mobile/dist /usr/share/nginx/mobile-web
