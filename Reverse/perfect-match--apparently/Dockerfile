FROM oven/bun:1.4.0 AS bun

FROM ubuntu:24.04 AS build

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        build-essential ca-certificates curl file libnode-dev libsodium-dev pkg-config python3 python3-venv \
    && rm -rf /var/lib/apt/lists/*

ENV PATH="/opt/venv/bin:${PATH}"

COPY requirements.txt ./

RUN python3 -m venv /opt/venv \
    && pip install --no-cache-dir -r requirements.txt

COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun

RUN curl -fsSL https://github.com/casey/just/releases/download/1.58.0/just-1.58.0-x86_64-unknown-linux-musl.tar.gz -o /just.tar.gz \
    && tar -xzf /just.tar.gz -C /usr/local/bin just \
    && rm /just.tar.gz

WORKDIR /challenge

COPY package.json bun.lock ./

RUN bun install --frozen-lockfile

COPY tsconfig.json Justfile ./
COPY src/ src/

RUN just build

FROM scratch AS release

COPY --from=build /challenge/dist/ /
