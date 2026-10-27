FROM python:3.12-slim-bookworm@sha256:34386ef0cb081344d7ec1c103ba398e6e9f64e9ab3a1509accc92a4e24a07258

RUN apt-get update \
    && apt-get install -y --no-install-recommends bash coreutils \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /opt/runner/jail-skeleton/bin \
        /opt/runner/jail-skeleton/work/jobs /opt/runner/jail-skeleton/work/press/vault \
    && cp -L /bin/bash /opt/runner/jail-skeleton/bin/bash \
    && for binary in /bin/bash /usr/bin/ls /usr/bin/cat; do ldd "$binary"; done \
        | awk '{ for (i = 1; i <= NF; i++) if ($i ~ /^\//) print $i }' \
        | sort -u | while read -r library; do \
            mkdir -p "/opt/runner/jail-skeleton$(dirname "$library")"; \
            cp -L "$library" "/opt/runner/jail-skeleton$library"; \
        done

WORKDIR /opt/runner
COPY worker.py entrypoint.sh spawn.py ./
COPY jail-bin/ ./jail-bin/
RUN set -eu; \
    python -c 'from pathlib import Path; Path("/opt/runner/jail-skeleton/work/press/vault/.negative-template").write_text("contact sheet negative\n" + "x" * 1024 + "\n")'; \
    chmod 0444 /opt/runner/jail-skeleton/work/press/vault/.negative-template; \
    for command in c0t cBt cot cut xxd awk head tail less more sed od wc; do \
        cp /opt/runner/jail-bin/decoy "/opt/runner/jail-skeleton/bin/$command"; \
    done; \
    cp -L /usr/bin/cat /opt/runner/jail-skeleton/bin/cat; \
    cp -L /usr/bin/ls /opt/runner/jail-skeleton/bin/ls; \
    cp /opt/runner/jail-bin/c-t /opt/runner/jail-skeleton/bin/c-t; \
    cp /opt/runner/jail-bin/c-t /opt/runner/jail-skeleton/bin/aa; \
    cp /opt/runner/jail-bin/cAs /opt/runner/jail-skeleton/bin/cAs; \
    : > /opt/runner/jail-skeleton/bin/tac; \
    chmod 0555 /opt/runner/entrypoint.sh /opt/runner/worker.py /opt/runner/spawn.py \
        /opt/runner/jail-bin/* /opt/runner/jail-skeleton/bin/bash \
        /opt/runner/jail-skeleton/bin/*; \
    find /opt/runner/jail-skeleton -type d -exec chmod 0555 {} +

EXPOSE 8080
ENTRYPOINT ["/opt/runner/entrypoint.sh"]
CMD ["python", "/opt/runner/worker.py"]
