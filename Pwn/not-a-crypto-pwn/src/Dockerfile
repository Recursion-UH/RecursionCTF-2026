FROM ubuntu:24.04

RUN apt-get update -y && apt-get install -y --no-install-recommends socat libglib2.0-dev \
    && rm -rf /var/lib/apt/lists/*

ENV LANG=C.UTF-8
ENV LC_ALL=C.UTF-8

RUN useradd --create-home --shell /bin/bash ctf
COPY deploy /home/ctf/deploy
WORKDIR /home/ctf/deploy

RUN chmod 555 run.sh \
 && chmod 444 flag.txt \
 && chmod 555 /home/ctf

CMD socat TCP-LISTEN:1337,reuseaddr,fork EXEC:"./run.sh",stderr
