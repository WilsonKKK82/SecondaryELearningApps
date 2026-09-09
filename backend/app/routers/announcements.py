from fastapi import APIRouter, Depends, HTTPException, Header
from sqlalchemy.orm import Session
from .. import schemas, crud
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


@router.post("/classrooms/{classroom_id}", response_model=schemas.AnnouncementOut)
def create_announcement(classroom_id: int, payload: schemas.AnnouncementCreate, user = Depends(require_user), db: Session = Depends(get_db)):
    if user.role.lower() != "teacher":
        raise HTTPException(status_code=403, detail="Only teachers can post announcements")
    cls = crud.get_classroom(db, classroom_id)
    if not cls:
        raise HTTPException(status_code=404, detail="Classroom not found")
    if cls.teacher_id != user.id and user.role.lower() != "admin":
        raise HTTPException(status_code=403, detail="Not the teacher of this class")
    ann = crud.create_announcement(db, classroom_id, user.id, payload.title, payload.content)
    return crud.serialize_announcement(ann)


@router.get("/classrooms/{classroom_id}", response_model=list[schemas.AnnouncementOut])
def list_announcements(classroom_id: int, user = Depends(require_user), db: Session = Depends(get_db)):
    cls = crud.get_classroom(db, classroom_id)
    if not cls:
        raise HTTPException(status_code=404, detail="Classroom not found")
    anns = crud.list_announcements(db, classroom_id)
    return [crud.serialize_announcement(item) for item in anns]
