FROM python:3.12-slim

WORKDIR /app
COPY src/web/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY src/web/app.py .
COPY src/web/review_client.py .
COPY src/extension /opt/reference-desk/extension
COPY src/package_extension.py .
RUN python package_extension.py /opt/reference-desk/extension /app/reference-desk.xpi

EXPOSE 3000
CMD ["gunicorn", "--bind", "0.0.0.0:3000", "--workers", "1", "--worker-class", "gthread", "--threads", "8", "app:app"]
