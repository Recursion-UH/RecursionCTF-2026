FROM oven/bun:1.4-alpine AS build

WORKDIR /app

RUN apk update \
    && apk add --no-cache nodejs python3 make g++ \
    && rm -rf /var/cache/apk/*

COPY package.json bun.lock ./

RUN bun install --frozen-lockfile --ignore-scripts

COPY src/server/binding.gyp ./src/server/binding.gyp
COPY src/server/native ./src/server/native
COPY src/lib/enet ./src/lib/enet

RUN bun run build:native

FROM oven/bun:1.4-alpine

WORKDIR /app

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/src/server/build/Release/enet_addon.node ./src/server/build/Release/enet_addon.node

COPY src/server/src ./src/server/src
COPY src/gen ./src/gen

ENV NODE_ENV=production
ENV TSWWAPM_PORT=9101

EXPOSE 9101/udp

CMD ["bun", "src/server/src/main.ts"]
