FROM oven/bun:1.4-alpine AS deps

WORKDIR /app

COPY package.json bun.lock ./

RUN bun install --frozen-lockfile

FROM oven/bun:1.4-alpine

RUN apk add --no-cache chromium

ENV CHROMIUM_PATH=/usr/bin/chromium

WORKDIR /app

COPY --from=deps /app/node_modules node_modules/
COPY bot.js limits.js ./

ENV APP_URL=http://backend:3000
ENV PORT=3001

EXPOSE 3001

CMD ["bun", "bot.js"]
