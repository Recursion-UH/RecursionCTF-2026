FROM alpine:3.24 AS build

RUN apk update \
    && apk add --no-cache build-base cmake ninja python3 py3-pip \
        openssl-dev linux-headers \
    && rm -rf /var/cache/apk/*

RUN python3 -m venv /opt/conan-venv && /opt/conan-venv/bin/pip install --no-cache-dir conan==2.*

WORKDIR /app

COPY conanfile.txt CMakeLists.txt ./
COPY src/ src/

RUN export PATH=/opt/conan-venv/bin:$PATH \
    && conan profile detect --force \
    && conan install . --output-folder=build --build=missing -s build_type=Release \
    && cmake -S . -B build -G Ninja \
        -DCMAKE_TOOLCHAIN_FILE=build/conan_toolchain.cmake \
        -DCMAKE_BUILD_TYPE=Release \
    && cmake --build build -j

FROM alpine:3.24

RUN apk update \
    && apk add --no-cache ca-certificates curl libstdc++ libgcc libssl3 libcrypto3 \
    && rm -rf /var/cache/apk/*

WORKDIR /app

COPY --from=build /app/build/elola ./elola
COPY static ./static
COPY templates ./templates

ENV PORT=3000

EXPOSE 3000

CMD ["./elola"]
