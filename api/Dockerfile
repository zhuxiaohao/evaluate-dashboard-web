FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_INDEX_URL=https://mirrors.aliyun.com/pypi/simple

WORKDIR /opt/evaluate-dashboard/api

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY env_loader.py ./
COPY app ./app
COPY scripts ./scripts
COPY sql ./sql

# 容器入口由 docker-compose 指定：api 或 worker
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8100"]
