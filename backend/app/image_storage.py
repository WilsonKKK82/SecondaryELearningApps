import base64
import binascii
import re
import shutil
import uuid
from pathlib import Path

from fastapi import UploadFile


BASE_DIR = Path(__file__).resolve().parents[1]
UPLOADS_DIR = BASE_DIR / "uploaded_images"

_DATA_URL_PATTERN = re.compile(r"^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$", re.DOTALL)

_MIME_TO_EXTENSION = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "image/bmp": ".bmp",
    "image/heic": ".heic",
    "image/heif": ".heif",
}


def ensure_upload_dir():
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)


def _extension_for_mime(mime_type: str | None):
    if not mime_type:
        return ".jpg"
    return _MIME_TO_EXTENSION.get(mime_type.lower(), ".jpg")


def _persist_binary_image(content: bytes, mime_type: str | None = None, extension_hint: str | None = None):
    ensure_upload_dir()

    extension = (extension_hint or "").strip().lower()
    if not extension.startswith("."):
        extension = ""

    if not extension:
        extension = _extension_for_mime(mime_type)

    filename = f"{uuid.uuid4().hex}{extension}"
    destination = UPLOADS_DIR / filename
    destination.write_bytes(content)
    return f"/uploads/{filename}"


def save_upload_file(file: UploadFile):
    mime_type = (file.content_type or "").lower()
    if not mime_type.startswith("image/"):
        raise ValueError("Only image uploads are supported")

    extension_hint = Path(file.filename or "").suffix
    ensure_upload_dir()

    filename = f"{uuid.uuid4().hex}{extension_hint.lower() if extension_hint else _extension_for_mime(mime_type)}"
    destination = UPLOADS_DIR / filename

    with destination.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    return f"/uploads/{filename}"


def save_data_url_image(data_url: str):
    match = _DATA_URL_PATTERN.match(data_url.strip())
    if not match:
        raise ValueError("Invalid image data payload")

    mime_type = match.group(1).lower()
    encoded = match.group(2)

    try:
        content = base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise ValueError("Invalid base64 image payload") from exc

    if not mime_type.startswith("image/"):
        raise ValueError("Only image data payloads are supported")

    return _persist_binary_image(content, mime_type=mime_type)


def normalize_image_reference(image_url: str | None):
    if image_url is None:
        return None

    value = str(image_url).strip()
    if not value:
        return None

    lower_value = value.lower()

    if lower_value.startswith("/uploads/"):
        return value

    if lower_value.startswith("uploads/"):
        return f"/{value}"

    if lower_value.startswith("data:image/"):
        return save_data_url_image(value)

    if lower_value.startswith("file://") or lower_value.startswith("content://"):
        raise ValueError("Local device image URI is not valid for shared storage. Upload the image first.")

    if lower_value.startswith("http://") or lower_value.startswith("https://"):
        return value

    return value
