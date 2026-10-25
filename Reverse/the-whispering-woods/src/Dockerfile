FROM ubuntu:24.04 AS build
RUN apt-get update && apt-get install -y --no-install-recommends gcc libc6-dev python3 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /src
COPY chall.c gen_blobs.py ./
RUN python3 gen_blobs.py \
    && gcc -O2 -s -fno-ident -fvisibility=hidden -o chall chall.c

FROM ubuntu:24.04
RUN apt-get update && apt-get install -y --no-install-recommends socat \
    && rm -rf /var/lib/apt/lists/* && useradd -M ctf
WORKDIR /app
COPY --from=build /src/chall /app/chall
# flag.txt is mounted at runtime (see docker-compose.yml), never baked into the image
EXPOSE 1337
CMD ["socat", "TCP-LISTEN:1337,reuseaddr,fork,su=ctf", "EXEC:/app/chall,stderr"]
