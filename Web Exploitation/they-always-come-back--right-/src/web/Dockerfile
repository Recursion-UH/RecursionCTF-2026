FROM oven/bun:1.4-alpine AS deps

WORKDIR /app

COPY package.json bun.lock ./

RUN bun install --frozen-lockfile

FROM oven/bun:1.4-alpine

WORKDIR /app

RUN apk update \
    && apk add --no-cache openssl \
    && rm -rf /var/cache/apk/*

COPY --from=deps /app/node_modules ./node_modules

COPY prisma.config.ts ./
COPY prisma ./prisma

ENV DATABASE_URL="postgresql://placeholder:placeholder@localhost:5432/placeholder"

RUN bunx prisma generate

COPY src ./src
COPY entrypoint.sh ./

RUN chmod +x entrypoint.sh

ENV NODE_ENV=development
ENV PORT=3000

EXPOSE 3000

CMD ["./entrypoint.sh"]
