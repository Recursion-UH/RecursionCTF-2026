FROM python:3.13.15

RUN useradd -U -m -s /bin/bash ctf

RUN apt-get update && \
    apt-get install -y --no-install-recommends socat && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /home/ctf

COPY chall.py flag.txt ./

RUN chown -R root:root /home/ctf && \
    chmod 555 /home/ctf && \
    chmod 555 /home/ctf/chall.py && \
    chmod 444 /home/ctf/flag.txt

USER ctf

EXPOSE 13339

CMD ["socat", "TCP-LISTEN:13339,reuseaddr,fork", "EXEC:python3 -u /home/ctf/chall.py", "stderr"]
