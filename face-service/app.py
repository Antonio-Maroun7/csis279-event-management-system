"""EventFlow face service: turns a photo into a face embedding.

The service runs two pretrained networks from facenet-pytorch:

* MTCNN finds the faces in the photo and crops / aligns each one to 160x160;
* InceptionResnetV1 with the VGGFace2 weights turns a face into 512 numbers
  (an "embedding"), scaled to length 1.

Two photos of the same person give embeddings that point in almost the same
direction, so the database (pgvector) compares them with the cosine distance.
This service stores nothing: no photo, no embedding. Only the NestJS API calls
it, with the shared secret in the ``X-Face-Service-Key`` header.

Endpoints:

* ``GET /health`` -> ``{"status": "ok", "device": "cpu"}``
* ``POST /embeddings`` (JSON ``{"image": "<base64 or data URL>", "single_face": bool}``)
* ``POST /embeddings/file`` (multipart upload, to try it from ``/docs``)

Both POST endpoints answer ``{"embedding": [512 floats], "faces": int, "probability": float,
"yaw": float, "landmarks": {...}}``. ``yaw`` (how much the head is turned, from the
MTCNN landmarks) is used by the API's "sign in with face" liveness challenge; the
door check-in only uses the embedding.
"""

from __future__ import annotations

import base64
import binascii
import io
import os
import re
import secrets

import torch
from facenet_pytorch import MTCNN, InceptionResnetV1
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import BaseModel, Field

torch.set_grad_enabled(False)  # inference only: no gradients, less memory

DEVICE = torch.device("cuda" if torch.cuda.is_available() else "cpu")

#: shared secret with the API (docker-compose passes it from the root .env)
FACE_SERVICE_KEY = os.environ.get("FACE_SERVICE_KEY", "")

#: faces MTCNN is less sure about are ignored (blurred, side view, not a face)
MIN_FACE_PROBABILITY = float(os.environ.get("MIN_FACE_PROBABILITY", "0.95"))

#: a 6 MB base64 string is about 4.5 MB of image: far more than a webcam photo
MAX_BASE64_LENGTH = 6_000_000

#: big photos are scaled down first: faster detection, same result for a face
MAX_SIDE = 1280

_DATA_URL_PREFIX = re.compile(r"^data:image/[a-zA-Z0-9.+-]+;base64,")

# loaded once at start (the weights are already in the image, see Dockerfile)
mtcnn = MTCNN(image_size=160, margin=20, min_face_size=40, keep_all=True, device=DEVICE)
resnet = InceptionResnetV1(pretrained="vggface2").eval().to(DEVICE)

app = FastAPI(
    title="EventFlow face service",
    description="MTCNN + InceptionResnetV1 (VGGFace2): photo -> 512-d face embedding. Stores nothing.",
    version="1.0.0",
)


class EmbeddingRequest(BaseModel):
    """Body of ``POST /embeddings``."""

    image: str = Field(..., description="The photo: base64, or a data URL (data:image/jpeg;base64,...)")
    single_face: bool = Field(
        False,
        description="True when enrolling: refuse a photo with more than one clear face",
    )


class EmbeddingResponse(BaseModel):
    """Answer of both POST endpoints."""

    embedding: list[float] = Field(..., description="512 numbers, length 1 (L2-normalized)")
    faces: int = Field(..., description="How many clear faces were found")
    probability: float = Field(..., description="MTCNN's confidence for the face that was used")
    yaw: float = Field(
        ...,
        description=(
            "How much the head is turned, from the landmarks: (nose x - middle of the eyes x) / "
            "distance between the eyes, in the photo as taken (not mirrored). About 0 when facing "
            "the camera; > 0 when the person turned to THEIR left, < 0 to their right"
        ),
    )
    landmarks: dict[str, list[float]] = Field(
        ...,
        description="The 5 MTCNN points of that face, [x, y] in pixels: leftEye, rightEye, nose, mouthLeft, mouthRight (left / right as seen in the photo)",
    )


def require_key(x_face_service_key: str | None = Header(default=None)) -> None:
    """Refuses a request without the shared secret.

    Args:
        x_face_service_key: the ``X-Face-Service-Key`` header.

    Raises:
        HTTPException: 401 when the header is missing or wrong (constant-time compare).
    """
    if not FACE_SERVICE_KEY or not secrets.compare_digest(
        (x_face_service_key or "").encode(), FACE_SERVICE_KEY.encode()
    ):
        raise HTTPException(status_code=401, detail="Invalid face service key")


def decode_base64_image(data: str) -> Image.Image:
    """Turns a base64 string (or a data URL) into a PIL image.

    Args:
        data: the photo, base64 or ``data:image/...;base64,...``.

    Returns:
        The decoded image (not yet oriented or converted).

    Raises:
        HTTPException: 422 "The photo is not valid base64" / "This file is not a photo".
    """
    if len(data) > MAX_BASE64_LENGTH:
        raise HTTPException(status_code=422, detail="The photo is too large")
    try:
        raw = base64.b64decode(_DATA_URL_PREFIX.sub("", data.strip()), validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(status_code=422, detail="The photo is not valid base64") from None
    return open_image(raw)


def open_image(raw: bytes) -> Image.Image:
    """Opens image bytes with Pillow.

    Args:
        raw: the bytes of a JPEG / PNG / WebP file.

    Returns:
        The image.

    Raises:
        HTTPException: 422 "This file is not a photo" when Pillow can't read it.
    """
    try:
        image = Image.open(io.BytesIO(raw))
        image.load()
    except (UnidentifiedImageError, OSError):
        raise HTTPException(status_code=422, detail="This file is not a photo") from None
    return image


def estimate_yaw(points: list[list[float]]) -> float:
    """Estimates how much a head is turned, from the 5 MTCNN landmarks.

    When a face turns, the nose moves sideways relative to the eyes, while the
    distance between the eyes shrinks; dividing by that distance makes the
    value independent of the size of the face in the photo.

    Args:
        points: the 5 landmarks [x, y]: eye, eye, nose, mouth corner, mouth corner
            (MTCNN order; the eyes are sorted by x here, as seen in the photo).

    Returns:
        (nose x - middle of the eyes x) / distance between the eyes: about 0
        for a frontal face; positive when the person turned to THEIR left
        (their nose moves to the right of the photo), negative to their right.
        0 when the eyes overlap (a profile view MTCNN should not return).
    """
    left_eye, right_eye = sorted(points[:2], key=lambda p: p[0])
    nose = points[2]
    eye_distance = right_eye[0] - left_eye[0]
    if eye_distance <= 0:
        return 0.0
    middle = (left_eye[0] + right_eye[0]) / 2
    return (nose[0] - middle) / eye_distance


def embed(image: Image.Image, single_face: bool) -> EmbeddingResponse:
    """Finds the faces of a photo and computes the embedding of the largest clear one.

    Args:
        image: the photo.
        single_face: refuse the photo when it holds more than one clear face.

    Returns:
        The 512-d L2-normalized embedding, the number of clear faces, the
        detection probability of the face used, its yaw (see estimate_yaw)
        and its 5 landmarks.

    Raises:
        HTTPException: 422 with "No face found in the photo", "The face is not
            clear enough: face the camera in good light" or "More than one face
            in the photo: only you should be in it".
    """
    # phones store photos sideways with an EXIF "rotate" flag: apply it first
    image = ImageOps.exif_transpose(image).convert("RGB")
    image.thumbnail((MAX_SIDE, MAX_SIDE))

    boxes, probabilities, points = mtcnn.detect(image, landmarks=True)
    if boxes is None or len(boxes) == 0:
        raise HTTPException(status_code=422, detail="No face found in the photo")

    clear = [i for i, p in enumerate(probabilities) if p is not None and p >= MIN_FACE_PROBABILITY]
    if not clear:
        raise HTTPException(
            status_code=422,
            detail="The face is not clear enough: face the camera in good light",
        )
    if single_face and len(clear) > 1:
        raise HTTPException(
            status_code=422,
            detail="More than one face in the photo: only you should be in it",
        )

    # the largest clear face is the one closest to the camera
    def area(i: int) -> float:
        x1, y1, x2, y2 = boxes[i]
        return float((x2 - x1) * (y2 - y1))

    best = max(clear, key=area)
    face = mtcnn.extract(image, boxes[best : best + 1], None)  # 1 x 3 x 160 x 160
    embedding = resnet(face.to(DEVICE))
    # length 1: the database CHECK requires it, and cosine distance assumes it
    embedding = torch.nn.functional.normalize(embedding, p=2, dim=1)[0]

    face_points = [[float(x), float(y)] for x, y in points[best]]
    left_eye, right_eye = sorted(face_points[:2], key=lambda p: p[0])
    mouth_left, mouth_right = sorted(face_points[3:5], key=lambda p: p[0])

    return EmbeddingResponse(
        embedding=[round(float(v), 7) for v in embedding.cpu()],
        faces=len(clear),
        probability=round(float(probabilities[best]), 4),
        yaw=round(estimate_yaw(face_points), 4),
        landmarks={
            "leftEye": [round(v, 1) for v in left_eye],
            "rightEye": [round(v, 1) for v in right_eye],
            "nose": [round(v, 1) for v in face_points[2]],
            "mouthLeft": [round(v, 1) for v in mouth_left],
            "mouthRight": [round(v, 1) for v in mouth_right],
        },
    )


@app.get("/health")
def health() -> dict[str, str]:
    """Liveness check (used by the Docker healthcheck, no key needed).

    Returns:
        ``{"status": "ok", "device": "cpu"}`` (or ``"cuda"``).
    """
    return {"status": "ok", "device": DEVICE.type}


@app.post("/embeddings", response_model=EmbeddingResponse, dependencies=[Depends(require_key)])
def embeddings(body: EmbeddingRequest) -> EmbeddingResponse:
    """Embedding of the face in a base64 photo (what the API calls).

    Args:
        body: the photo and whether only one face is allowed.

    Returns:
        The embedding of the largest clear face.

    Raises:
        HTTPException: 401 (wrong key) or 422 (see ``decode_base64_image`` and ``embed``).
    """
    return embed(decode_base64_image(body.image), body.single_face)


@app.post("/embeddings/file", response_model=EmbeddingResponse, dependencies=[Depends(require_key)])
async def embeddings_file(
    file: UploadFile = File(..., description="A JPEG / PNG / WebP photo"),
    single_face: bool = Form(False),
) -> EmbeddingResponse:
    """Same as ``/embeddings`` with a file upload, to try the service from ``/docs``.

    Args:
        file: the uploaded photo.
        single_face: refuse a photo with more than one clear face.

    Returns:
        The embedding of the largest clear face.

    Raises:
        HTTPException: 401 (wrong key) or 422 (not a photo, no face...).
    """
    raw = await file.read()
    if len(raw) > MAX_BASE64_LENGTH * 3 // 4:
        raise HTTPException(status_code=422, detail="The photo is too large")
    return embed(open_image(raw), single_face)
