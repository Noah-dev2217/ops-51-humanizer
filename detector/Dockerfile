# OPS-51 detector service - for later Hostinger VPS deploy.
FROM python:3.12-slim

WORKDIR /app

# Install deps first for layer caching.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# App code + configs.
COPY app ./app

EXPOSE 8000

# Configs are read from app/config on every request, so they're baked into the
# image. To hot-edit on the VPS, mount a volume over /app/app/config.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
