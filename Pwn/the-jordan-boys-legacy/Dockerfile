FROM ubuntu:22.04 AS build

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update \
    && apt-get install -y --no-install-recommends gcc libc6-dev \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /src
COPY src/src.c ./src.c
RUN gcc -std=gnu17 -O0 -fno-omit-frame-pointer -fPIE -pie \
    -Wl,-z,relro,-z,now -Wl,-z,noexecstack \
    -o chall src.c -ldl \
    && strip --strip-all chall

FROM ubuntu:22.04

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 socat \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /opt/challenge
COPY --from=build /lib64/ld-linux-x86-64.so.2 ./ld-linux-x86-64.so.2
COPY --from=build /lib/x86_64-linux-gnu/libc.so.6 ./libc.so.6
COPY --from=build /src/chall ./chall
RUN printf '%s\n' 'RECURSION{M4ybe_1t_vvaz_ezr_2_Fly_thn_t_st4y_on_th3_gr0uNd_i_h0p3_1_4m_m4tter3d}' > ./flag.txt \
    && ln -sf /opt/challenge/flag.txt /flag \
    && chmod 0555 ./chall ./ld-linux-x86-64.so.2 \
    && chmod 0444 ./libc.so.6 ./flag.txt

EXPOSE 1337
HEALTHCHECK --interval=30s --timeout=3s CMD python3 -c \
    "import socket; s=socket.create_connection(('127.0.0.1', 1337), 2); s.close()"
CMD ["socat", "TCP-LISTEN:1337,reuseaddr,fork", "EXEC:/opt/challenge/ld-linux-x86-64.so.2 --library-path /opt/challenge /opt/challenge/chall,pty,rawer,stderr"]
