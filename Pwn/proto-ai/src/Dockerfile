FROM ubuntu:24.04

RUN apt-get update -y && apt-get install -y --no-install-recommends socat vim \
    && rm -rf /var/lib/apt/lists/*

ENV LANG=C.UTF-8
ENV LC_ALL=C.UTF-8

RUN useradd --create-home --shell /bin/bash ctf
COPY ./server /home/ctf/
COPY ./flag.txt /home/ctf/
WORKDIR /home/ctf

RUN chmod 555 server \
 && chmod 444 flag.txt \
 && chown root:root /home/ctf /home/ctf/server /home/ctf/flag.txt \
 && chmod 555 /home/ctf

EXPOSE 8888

CMD ["/home/ctf/server"]
