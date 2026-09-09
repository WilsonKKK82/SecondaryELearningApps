from fastapi import APIRouter, Depends, File, Header, HTTPException, Query, UploadFile
from sqlalchemy.orm import Session

from .. import crud, resource_storage, schemas
from ..database import get_db

router = APIRouter()


def _extract_token(token: str | None, authorization: str | None) -> str | None:
    if token:
        return token
    if authorization and authorization.lower().startswith("bearer "):
        return authorization.split(" ", 1)[1]
    return None


def require_user(
    token: str | None = Header(None),
    authorization: str | None = Header(None),
    db: Session = Depends(get_db),
):
    current_token = _extract_token(token, authorization)
    user = crud.get_user_by_token(db, current_token)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid or missing token")
    return user


@router.get("/teachers/resources", response_model=list[schemas.TeacherResourceOut])
def list_teacher_resources(
    topic_id: int | None = Query(None),
    classroom_id: int | None = Query(None),
    user=Depends(require_user),
    db: Session = Depends(get_db),
):
    role = (user.role or "").lower()
    if role not in ["teacher", "admin"]:
        raise HTTPException(status_code=403, detail="Only teacher/admin accounts can view resources")

    return crud.list_teacher_resources(
        db,
        teacher_id=user.id,
        topic_id=topic_id,
        classroom_id=classroom_id,
        include_all=role == "admin",
    )


@router.get("/students/resources", response_model=list[schemas.TeacherResourceOut])
def list_student_resources(
    topic_id: int | None = Query(None),
    user=Depends(require_user),
    db: Session = Depends(get_db),
):
    role = (user.role or "").lower()
    if role == "student":
        return crud.list_student_visible_resources(db, student_id=user.id, topic_id=topic_id)

    if role == "admin":
        return crud.list_teacher_resources(
            db,
            teacher_id=user.id,
            topic_id=topic_id,
            include_all=True,
        )

    raise HTTPException(status_code=403, detail="Only students/admin accounts can view student resource feed")


@router.post("/teachers/resources/upload", response_model=schemas.TeacherResourceFileUploadOut)
def upload_teacher_resource_file(
    file: UploadFile = File(...),
    user=Depends(require_user),
):
    role = (user.role or "").lower()
    if role not in ["teacher", "admin"]:
        raise HTTPException(status_code=403, detail="Only teacher/admin accounts can upload resources")

    try:
        return resource_storage.save_upload_file(file)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/teachers/resources", response_model=schemas.TeacherResourceOut)
def create_teacher_resource(
    payload: schemas.TeacherResourceCreate,
    user=Depends(require_user),
    db: Session = Depends(get_db),
):
    role = (user.role or "").lower()
    if role not in ["teacher", "admin"]:
        raise HTTPException(status_code=403, detail="Only teacher/admin accounts can create resources")

    title = str(payload.title or "").strip()
    if not title:
        raise HTTPException(status_code=400, detail="Resource title is required")

    if not payload.classroom_id:
        raise HTTPException(
            status_code=400,
            detail="Teacher resources must be linked to a classroom",
        )

    if payload.topic_id is not None:
        topic = crud.get_topic(db, payload.topic_id)
        if not topic:
            raise HTTPException(status_code=404, detail="Topic not found")
        if not topic.is_active:
            raise HTTPException(status_code=400, detail="Topic is inactive")

    classroom = crud.get_classroom(db, payload.classroom_id)
    if not classroom:
        raise HTTPException(status_code=404, detail="Classroom not found")
    if role == "teacher" and classroom.teacher_id != user.id:
        raise HTTPException(status_code=403, detail="You can only attach resources to your own classrooms")

    file_path = str(payload.file_path or "").strip()
    original_filename = str(payload.original_filename or "").strip()
    mime_type = str(payload.mime_type or "").split(";", 1)[0].strip().lower()
    file_size = int(payload.file_size)

    if not file_path.startswith("/resource-files/"):
        raise HTTPException(status_code=400, detail="Invalid uploaded file path")

    if (
        not original_filename
        or not original_filename.lower().endswith(".pdf")
        or mime_type != "application/pdf"
        or file_size <= 0
    ):
        raise HTTPException(status_code=400, detail="A valid non-empty PDF upload is required")

    return crud.create_teacher_resource(
        db,
        teacher_id=user.id,
        title=title,
        description=str(payload.description or "").strip() or None,
        resource_type=payload.resource_type,
        classroom_id=payload.classroom_id,
        topic_id=payload.topic_id,
        url=None,
        file_path=file_path,
        original_filename=original_filename,
        mime_type=mime_type,
        file_size=file_size,
    )


@router.delete("/teachers/resources/{resource_id}", response_model=schemas.AdminActionOut)
def delete_teacher_resource(resource_id: int, user=Depends(require_user), db: Session = Depends(get_db)):
    role = (user.role or "").lower()
    if role not in ["teacher", "admin"]:
        raise HTTPException(status_code=403, detail="Only teacher/admin accounts can delete resources")

    resource = crud.get_teacher_resource(db, resource_id)
    if not resource:
        raise HTTPException(status_code=404, detail="Resource not found")

    if role == "teacher" and resource.teacher_id != user.id:
        raise HTTPException(status_code=403, detail="You can only delete your own resources")

    resource_storage.delete_stored_file(resource.file_path)
    crud.delete_teacher_resource(db, resource_id)
    return {"status": "deleted", "detail": "Resource deleted"}
