# syntax=docker/dockerfile:1
FROM node:24.22.3-alpine@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5 AS web-build
WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM node:24.22.3-alpine@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src/ ./src/
RUN npm run build

# Dependências de produção (sem dev) — instaladas num estágio separado para
# a imagem final não precisar do npm em runtime.
FROM node:24.22.3-alpine@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5 AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM node:24.22.3-alpine@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5 AS runtime
WORKDIR /app
ENV NODE_ENV=production
# Segurança da imagem (baseline A2/A24):
# - apk upgrade: aplica os patches do Alpine (busybox, OpenSSL) que o
#   Trivy apontou na imagem base node:24.22.3-alpine;
# - o npm (e o corepack) é REMOVIDO da imagem final: o Trivy encontrou
#   26 HIGH no npm que vem embutido na imagem base (tar, brace-expansion e
#   undici em /usr/local/lib/node_modules/npm) — o runtime só precisa do
#   `node` para rodar o servidor, nunca do npm. Sem gerenciador de pacotes
#   na imagem, essa superfície inteira some — e a imagem fica menor.
RUN addgroup -S estoquezero && adduser -S estoquezero -G estoquezero \
  && apk upgrade --no-cache \
  && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
     /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=web-build /app/web/dist ./web/dist
USER estoquezero
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/health || exit 1
CMD ["node", "dist/index.js"]
