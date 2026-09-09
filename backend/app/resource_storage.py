import shutil
import uuid
from pathlib import Path

from fastapi import UploadFile


BASE_DIR = Path(__file__).resolve().parents[1]
UPLOADS_DIR = BASE_DIR / "uploaded_resources"

_ALLOWED_MIME_TYPES = {"application/pdf"}
_ALLOWED_EXTENSIONS = {".pdf"}


def ensure_upload_dir():
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)


def _normalize_filename(filename: str | None):
    name = Path(filename or "resource.pdf").name
    return name or "resource.pdf"


def _is_allowed_pdf_file(content_type: str | None, filename: str | None):
    extension = Path(filename or "").suffix.lower()
    normalized_type = (content_type or "").split(";", 1)[0].strip().lower()

    if extension in _ALLOWED_EXTENSIONS:
        return True
    if normalized_type in _ALLOWED_MIME_TYPES:
        return True
    if normalized_type == "application/octet-stream" and extension in _ALLOWED_EXTENSIONS:
        return True

    return False


def save_upload_file(file: UploadFile):
    ensure_upload_dir()

    original_filename = _normalize_filename(file.filename)
    normalized_type = (file.content_type or "").split(";", 1)[0].strip().lower() or "application/octet-stream"

    if not _is_allowed_pdf_file(normalized_type, original_filename):
        raise ValueError("Only PDF files are supported for resources in the current MVP")

    extension = Path(original_filename).suffix.lower() or ".pdf"
    generated_name = f"{uuid.uuid4().hex}{extension}"
    destination = UPLOADS_DIR / generated_name

    with destination.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    file_size = int(destination.stat().st_size)
    if file_size <= 0:
        if destination.exists():
            destination.unlink()
        raise ValueError("Uploaded file is empty")

    return {
        "file_path": f"/resource-files/{generated_name}",
        "original_filename": original_filename,
        "mime_type": "application/pdf",
        "file_size": file_size,
    }


def delete_stored_file(file_path: str | None):
    value = str(file_path or "").strip()
    if not value.startswith("/resource-files/"):
        return

    filename = Path(value).name
    if not filename:
        return

    candidate = UPLOADS_DIR / filename
    try:
        if candidate.exists():
            candidate.unlink()
    except OSError:
        return
