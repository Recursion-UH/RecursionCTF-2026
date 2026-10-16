FROM ubuntu:24.04

RUN apt-get update -y && apt-get install -y --no-install-recommends socat vim \
    && rm -rf /var/lib/apt/lists/*

ENV LANG=C.UTF-8
ENV LC_ALL=C.UTF-8

RUN useradd --create-home --shell /bin/bash ctf
COPY ./vim-as-a-service /home/ctf/
COPY ./flag.txt /home/ctf/
WORKDIR /home/ctf

RUN chmod 555 vim-as-a-service \
 && chmod 444 flag.txt \
 && chown root:root /home/ctf /home/ctf/vim-as-a-service /home/ctf/flag.txt \
 && chmod 555 /home/ctf

CMD socat TCP-LISTEN:1337,reuseaddr,fork EXEC:"./vim-as-a-service",pty && fg
