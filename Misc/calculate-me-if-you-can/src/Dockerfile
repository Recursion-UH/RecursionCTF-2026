FROM python:3.11-slim

# Install system dependencies required for matplotlib and pillow
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
        libfreetype6 \
        libpng16-16 \
        curl && \
    rm -rf /var/lib/apt/lists/*

# Create dedicated non-root ctf user
RUN useradd -U -m -s /bin/bash ctf

WORKDIR /home/ctf/app

# Install python dependencies
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# Copy challenge application source
COPY . .

# Set permissions: ctf user can read/execute app, home directory accessible
RUN chmod 755 /home/ctf && \
    chown -R root:ctf /home/ctf/app && \
    chmod -R 555 /home/ctf/app && \
    chmod 444 /home/ctf/app/flag.txt && \
    mkdir -p /tmp/matplotlib && \
    chown -R ctf:ctf /tmp/matplotlib

USER ctf

ENV PORT=5000
ENV TIMEOUT_SECONDS=10.0
ENV ROUNDS=3
ENV PYTHONUNBUFFERED=1
ENV MPLCONFIGDIR=/tmp/matplotlib

EXPOSE 5000

HEALTHCHECK --interval=3s --timeout=3s --retries=10 --start-period=5s \
    CMD curl -f http://127.0.0.1:5000/api/health || exit 1

CMD ["gunicorn", "--bind", "0.0.0.0:5000", "--workers", "1", "--threads", "8", "--timeout", "30", "app:app"]
