FROM python:3.12-slim

WORKDIR /app
COPY src/gateway/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY src/gateway/gateway.py .
COPY src/gateway/rules.py .

EXPOSE 3000
CMD ["gunicorn", "--bind", "0.0.0.0:3000", "--workers", "1", "--worker-class", "gthread", "--threads", "8", "gateway:app"]
