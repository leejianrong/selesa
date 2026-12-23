# syntax=docker/dockerfile:1
# The app with accounts. Data lives in /data.
# The full image has a compiler, in case better-sqlite3 has no prebuilt binary.
FROM node:22 AS build
WORKDIR /app
COPY package.json package-lock.json ./
# The `ca` secret is only needed behind a proxy that signs its own certificates.
RUN --mount=type=secret,id=ca \
  if [ -f /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca; fi; npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 DATA_DIR=/data
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/dist dist
COPY --from=build /app/server server
# The server checks saved bodies with the browser's own decoder.
COPY --from=build /app/src/model src/model
RUN mkdir /data && chown node:node /data
USER 1000
EXPOSE 3000
CMD ["node", "server/main.ts"]
