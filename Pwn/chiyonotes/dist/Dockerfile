# Chiyonotes - pwn (format string)
FROM ubuntu:22.04

RUN apt-get update && \
    apt-get install -y --no-install-recommends socat && \
    rm -rf /var/lib/apt/lists/*

RUN useradd -m -d /home/chiyonotes -s /usr/sbin/nologin chiyonotes

WORKDIR /home/chiyonotes
COPY chiyonotes ./chiyonotes
COPY flag.txt ./flag.txt

# Binary dieksekusi sbg user non-root; flag cuma kebaca sama user itu sendiri
# (bukan privesc chall, exploit-nya emang dalam proses yg sama).
RUN chown -R chiyonotes:chiyonotes /home/chiyonotes && \
    chmod 500 ./chiyonotes && \
    chmod 400 ./flag.txt

USER chiyonotes

EXPOSE 1337

# fork: satu proses baru per koneksi. -T30 = auto-putus kalau nganggur >30s,
# biar koneksi iseng ga numpuk ngabisin resource server.
CMD ["socat", "-T30", "TCP-LISTEN:1337,reuseaddr,fork", "EXEC:/home/chiyonotes/chiyonotes,stderr"]
