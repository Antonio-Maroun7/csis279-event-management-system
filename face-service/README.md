# EventFlow face service (`face-service`)

A small Python service that turns a photo into a **face embedding** (512 numbers), for EventFlow's face-recognition check-in. It **stores nothing** (no photo, no embedding): the API saves the embedding in PostgreSQL (pgvector) and the database does the matching.

- **MTCNN** (facenet-pytorch) finds the faces and crops / aligns each one to 160×160; faces with a detection probability below `MIN_FACE_PROBABILITY` (0.95) are ignored.
- **InceptionResnetV1** with the **VGGFace2** weights turns the largest clear face into 512 numbers, normalized to length 1 (cosine distance in the database: same person ≈ 0.03–0.06, different people ≥ 0.45).
- The **head yaw** (how much the head is turned left / right) comes from the MTCNN landmarks: `(nose x − middle of the eyes x) / distance between the eyes`, ≈ 0 looking at the camera, **> 0 when the person turned to their own left** (in the unmirrored photo), < 0 to their right. The API uses it for the liveness challenge of "sign in with face" (frontal: |yaw| ≤ 0.15; turned: ≥ 0.25 the asked way). Measured on the frontal test photos: |yaw| 0.02–0.23, and a mirrored photo flips the sign. The turned threshold (0.25) has not been calibrated on a series of real head turns: adjust `FRONTAL_MAX_YAW` / `TURNED_MIN_YAW` in `api-nest/src/face-recognition/face-login.service.ts` if real users fail it.

Technical docs (pdoc): [../docs/technical/face-service/index.html](../docs/technical/face-service/index.html)

## Endpoints

| Endpoint | Auth | Answer |
|---|---|---|
| `GET /health` | none | `{"status": "ok", "device": "cpu"}` (Docker healthcheck) |
| `POST /embeddings` | header `X-Face-Service-Key` | body `{"image": "<base64 or data URL>", "single_face": false}` → `{"embedding": [512 floats], "faces": 1, "probability": 0.999, "yaw": 0.03, "landmarks": {"leftEye": [x, y], "rightEye": …, "nose": …, "mouthLeft": …, "mouthRight": …}}` |
| `POST /embeddings/file` | header `X-Face-Service-Key` | the same with a multipart file upload (try it at `http://localhost:8000/docs`) |

Errors (HTTP 422, the API passes the message to the user as `BAD_REQUEST`): "The photo is not valid base64", "This file is not a photo", "The photo is too large", "No face found in the photo", "The face is not clear enough: face the camera in good light", "More than one face in the photo: only you should be in it" (`single_face: true`). A wrong key → 401.

## Run

It runs in Docker with the database (root `docker-compose.yml`):

```bash
docker compose up -d --build face     # first build: a few minutes (PyTorch CPU wheels, VGGFace2 weights)
curl http://localhost:8000/health
```

| Variable | Default | |
|---|---|---|
| `FACE_SERVICE_KEY` | – (required) | shared with the API (`api-nest/.env`); from the root `.env` |
| `MIN_FACE_PROBABILITY` | `0.95` | ignore faces MTCNN is less sure about |

The image: `python:3.11-slim`, CPU wheels of torch 2.2.2 / torchvision 0.17.2, `facenet-pytorch==2.6.0` installed with `--no-deps` (it pins an old Pillow with a known security bug; it works with Pillow 11), the VGGFace2 weights downloaded at build time into `/models`, and a non-root user. The port is bound to `127.0.0.1` only.

## Documentation

Every function has a Google-style docstring. Regenerate the HTML with pdoc inside the image:

```bash
docker run --rm -e FACE_SERVICE_KEY=docs -v "$PWD/face-service:/src:ro" -v "$PWD/docs/technical/face-service:/out" \
  --entrypoint sh csis279-event-management-system-face \
  -c "pip install --user -q pdoc==15.0.1 && cd /src && python -m pdoc app -o /out --docformat google"
```
