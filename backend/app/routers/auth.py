from fastapi import APIRouter, Depends, HTTPException, Header
from sqlalchemy.orm import Session
from .. import schemas, crud
from ..database import get_db

router = APIRouter()


def _get_user_from_headers(db: Session = Depends(get_db), token: str | None = Header(None), authorization: str | None = Header(None)):
    # support either custom `token` header or standard `Authorization: Bearer <token>`
    if not token and authorization:
        if authorization.lower().startswith("bearer "):
            token = authorization.split(" ", 1)[1]
    user = crud.get_user_by_token(db, token)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid or missing token")
    return user


def _auth_response(user):
    """Return the same safe token response for self-registered accounts."""
    return {
        "access_token": user.token,
        "token_type": "bearer",
        "role": user.role,
        "user_id": user.id,
    }


def _create_self_registered_user(payload: schemas.UserRegister, role: str, db: Session):
    full_name = str(payload.full_name or "").strip()
    if not full_name:
        raise HTTPException(status_code=400, detail="Full name cannot be empty")
    if not str(payload.password or ""):
        raise HTTPException(status_code=400, detail="Password cannot be empty")

    existing = db.query(crud.models.User).filter(crud.models.User.email == payload.email).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    return crud.create_user(db, full_name, payload.email, payload.password, role)


@router.post("/register/student", response_model=schemas.AuthOut)
def register_student(payload: schemas.UserRegister, db: Session = Depends(get_db)):
    referral_classroom = None
    if payload.referral_code:
        referral_classroom = crud.get_classroom_by_code(db, payload.referral_code)
        if not referral_classroom:
            raise HTTPException(status_code=404, detail="Referral classroom not found")

    user = _create_self_registered_user(payload, "student", db)
    if referral_classroom:
        crud.add_student_to_class(db, referral_classroom.id, user.id)

    return _auth_response(user)


@router.post("/register/teacher", response_model=schemas.AuthOut)
def register_teacher(payload: schemas.UserRegister, db: Session = Depends(get_db)):
    """Allow a teacher to create and immediately use their own account.

    The role is fixed by this route instead of being accepted from the client,
    so a public signup request cannot create an admin account.
    """
    teacher = _create_self_registered_user(payload, "teacher", db)
    return _auth_response(teacher)


@router.post("/login", response_model=schemas.AuthOut)
def login(payload: schemas.UserLogin, db: Session = Depends(get_db)):
    # authenticate using only email + password
    user = crud.authenticate_user(db, payload.email, payload.password)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    return _auth_response(user)


@router.post("/complete-profile", response_model=schemas.UserOut)
def complete_profile(payload: schemas.ProfileUpdate, current_user: crud.models.User = Depends(_get_user_from_headers), db: Session = Depends(get_db)):
    current_user.full_name = payload.full_name
    db.add(current_user)
    db.commit()
    db.refresh(current_user)
    return current_user


@router.post("/join-by-referral")
def join_by_referral(
    payload: schemas.ReferralJoinRequest,
    current_user: crud.models.User = Depends(_get_user_from_headers),
    db: Session = Depends(get_db),
):
    if (current_user.role or "").lower() != "student":
        raise HTTPException(status_code=403, detail="Only students can join by referral code")

    classroom = crud.get_classroom_by_code(db, payload.referral_code)
    if not classroom:
        raise HTTPException(status_code=404, detail="Classroom not found")

    crud.add_student_to_class(db, classroom.id, current_user.id)
    return {"status": "joined", "classroom_id": classroom.id}


@router.get("/me", response_model=schemas.UserOut)
def me(current_user: crud.models.User = Depends(_get_user_from_headers)):
    """Return the currently authenticated user based on token header."""
    return current_user
