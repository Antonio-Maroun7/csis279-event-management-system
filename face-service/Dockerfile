# EventFlow face service: FastAPI + facenet-pytorch (MTCNN + InceptionResnetV1, VGGFace2).
FROM python:3.11-slim

# the pretrained weights are downloaded here at build time, not at the first request
ENV TORCH_HOME=/models \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

COPY requirements.txt .
RUN pip install -r requirements.txt \
    # --no-deps: facenet-pytorch pins Pillow < 10.3 (security bug); it works with 11.x
    && pip install --no-deps facenet-pytorch==2.6.0

# download the VGGFace2 weights once, into the image
RUN python -c "from facenet_pytorch import InceptionResnetV1; InceptionResnetV1(pretrained='vggface2')"

COPY app.py .

# never run as root
RUN useradd --create-home --uid 10001 face \
    && chown -R face:face /models /app
USER face

EXPOSE 8000
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]
