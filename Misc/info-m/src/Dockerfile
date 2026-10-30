FROM python:3.11-slim

RUN apt-get update && \
    apt-get install -y socat && \
    rm -rf /var/lib/apt/lists/*

RUN useradd -m ctf
WORKDIR /home/ctf

# Mengambil file server.py milikmu
COPY server.py .

RUN chown -R ctf:ctf /home/ctf && \
    chmod 500 server.py

USER ctf
EXPOSE 1337

# Menjalankan server.py menggunakan socat
CMD ["socat", "TCP-LISTEN:1337,reuseaddr,fork", "EXEC:'python3 -u server.py',pty,stderr,echo=0"]