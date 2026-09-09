from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy.orm import Session
import hmac

from .. import crud, schemas
from ..database import get_db


router = APIRouter()


def _get_authenticated_user(
    db: Session = Depends(get_db),
    token: str | None = Header(None),
    authorization: str | None = Header(None),
):
    token_value = token
    if not token_value and authorization and authorization.lower().startswith("bearer "):
        token_value = authorization.split(" ", 1)[1]

    user = crud.get_user_by_token(db, token_value)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid or missing token")
    if str(user.role or "").lower() not in {"student", "teacher"}:
        raise HTTPException(status_code=403, detail="Only students and teachers can update their profile")
    return user


@router.patch("/students/me/profile", response_model=schemas.StudentProfileOut)
def update_student_profile(
    payload: schemas.StudentProfileUpdate,
    current_user=Depends(_get_authenticated_user),
    db: Session = Depends(get_db),
):
    requested_name = payload.name if payload.name is not None else payload.full_name
    name = str(requested_name or "").strip()
    if not name:
        raise HTTPException(status_code=400, detail="Display name cannot be empty")

    current_user.full_name = name
    db.add(current_user)
    db.commit()
    db.refresh(current_user)

    return {
        "id": current_user.id,
        "name": current_user.full_name,
        "full_name": current_user.full_name,
        "email": current_user.email,
        "role": current_user.role,
    }


@router.patch("/students/me/password", response_model=schemas.MessageOut)
def update_student_password(
    payload: schemas.StudentPasswordUpdate,
    current_user=Depends(_get_authenticated_user),
    db: Session = Depends(get_db),
):
    if not payload.current_password:
        raise HTTPException(status_code=400, detail="Current password cannot be empty")

    current_hash = crud.hash_password(payload.current_password)
    if not hmac.compare_digest(current_hash, str(current_user.password_hash or "")):
        raise HTTPException(status_code=400, detail="Current password is incorrect")

    current_user.password_hash = crud.hash_password(payload.new_password)
    db.add(current_user)
    db.commit()

    return {"message": "Password updated successfully"}
