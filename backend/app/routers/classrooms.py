from fastapi import APIRouter, Depends, HTTPException, Header
from sqlalchemy.orm import Session
from .. import schemas, crud
from ..database import get_db
import random
import string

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


def generate_code(n=6):
    return ''.join(random.choices(string.ascii_uppercase + string.digits, k=n))


@router.post("/", response_model=schemas.ClassroomOut)
def create_classroom(payload: schemas.ClassroomCreate, user = Depends(require_user), db: Session = Depends(get_db)):
    if user.role.lower() != "teacher":
        raise HTTPException(status_code=403, detail="Only teachers can create classrooms")
    # generate unique code
    code = generate_code()
    while crud.get_classroom_by_code(db, code):
        code = generate_code()
    c = crud.create_classroom(db, payload.name, user.id, code)
    return c


@router.get("/", response_model=list[schemas.ClassroomOut])
def list_classrooms(user=Depends(require_user), db: Session = Depends(get_db)):
    return crud.list_classrooms_for_user(db, user)


@router.post("/join")
def join_classroom(payload: schemas.ClassroomJoinRequest, user = Depends(require_user), db: Session = Depends(get_db)):
    if user.role.lower() != "student":
        raise HTTPException(status_code=403, detail="Only students can join classrooms")
    cls = crud.get_classroom_by_code(db, payload.code)
    if not cls:
        raise HTTPException(status_code=404, detail="Classroom not found")
    crud.add_student_to_class(db, cls.id, user.id)
    return {"status": "joined", "classroom_id": cls.id}


@router.get("/{classroom_id}", response_model=schemas.ClassroomOut)
def get_classroom(classroom_id: int, user = Depends(require_user), db: Session = Depends(get_db)):
    cls = crud.get_classroom(db, classroom_id)
    if not cls:
        raise HTTPException(status_code=404, detail="Classroom not found")

    role = user.role.lower()
    if role == "teacher" and cls.teacher_id != user.id:
        raise HTTPException(status_code=403, detail="Forbidden")
    if role == "student":
        membership = (
            db.query(crud.models.ClassroomMember)
            .filter(
                crud.models.ClassroomMember.classroom_id == classroom_id,
                crud.models.ClassroomMember.student_id == user.id,
            )
            .first()
        )
        if not membership:
            raise HTTPException(status_code=403, detail="Forbidden")

    return cls


@router.get("/{classroom_id}/students")
def get_students(classroom_id: int, user = Depends(require_user), db: Session = Depends(get_db)):
    cls = crud.get_classroom(db, classroom_id)
    if not cls:
        raise HTTPException(status_code=404, detail="Classroom not found")
    role = user.role.lower()
    # only the classroom teacher or admin may view
    if role == "teacher" and user.id != cls.teacher_id:
        raise HTTPException(status_code=403, detail="Forbidden")
    if role not in ["teacher", "admin"]:
        raise HTTPException(status_code=403, detail="Forbidden")
    students = crud.list_students_in_class(db, classroom_id)
    return [ {"id": s.id, "full_name": s.full_name, "email": s.email} for s in students ]


@router.get("/{classroom_id}/timeline", response_model=list[schemas.ClassroomTimelineEventOut])
def get_classroom_timeline(classroom_id: int, user = Depends(require_user), db: Session = Depends(get_db)):
    cls = crud.get_classroom(db, classroom_id)
    if not cls:
        raise HTTPException(status_code=404, detail="Classroom not found")

    role = user.role.lower()
    if role == "teacher" and cls.teacher_id != user.id:
        raise HTTPException(status_code=403, detail="Forbidden")

    if role == "student":
        membership = (
            db.query(crud.models.ClassroomMember)
            .filter(
                crud.models.ClassroomMember.classroom_id == classroom_id,
                crud.models.ClassroomMember.student_id == user.id,
            )
            .first()
        )
        if not membership:
            raise HTTPException(status_code=403, detail="Forbidden")

    return crud.list_classroom_timeline_events(db, classroom_id)
