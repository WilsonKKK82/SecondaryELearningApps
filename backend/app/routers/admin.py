from fastapi import APIRouter, Depends, HTTPException, Header
from sqlalchemy.orm import Session
from .. import schemas, crud, models
from ..database import get_db

router = APIRouter()


def _extract_token(token: str | None, authorization: str | None) -> str | None:
    if token:
        return token
    if authorization and authorization.lower().startswith("bearer "):
        return authorization.split(" ", 1)[1]
    return None


def require_admin(
    token: str | None = Header(None),
    authorization: str | None = Header(None),
    db: Session = Depends(get_db),
):
    current_token = _extract_token(token, authorization)
    user = crud.get_user_by_token(db, current_token)
    if not user or user.role.lower() != 'admin':
        raise HTTPException(status_code=401, detail='Admin credentials required')
    return user


@router.post('/teachers', response_model=schemas.UserOut)
def create_teacher(payload: schemas.AdminCreateTeacher, admin=Depends(require_admin), db: Session = Depends(get_db)):
    existing = db.query(models.User).filter(models.User.email == payload.email).first()
    if existing:
        raise HTTPException(status_code=400, detail='Email already registered')
    teacher = crud.create_user(db, payload.full_name, payload.email, payload.password, 'teacher')
    return teacher


@router.post('/promote-to-teacher')
def promote_to_teacher(payload: dict, admin=Depends(require_admin), db: Session = Depends(get_db)):
    email = payload.get('email')
    if not email:
        raise HTTPException(status_code=400, detail='email is required')
    user = db.query(models.User).filter(models.User.email == email).first()
    if not user:
        raise HTTPException(status_code=404, detail='User not found')
    user.role = 'teacher'
    db.add(user)
    db.commit()
    db.refresh(user)
    return {'status': 'promoted', 'email': user.email}


@router.get('/teachers', response_model=list[schemas.UserOut])
def list_teachers(admin=Depends(require_admin), db: Session = Depends(get_db)):
    return db.query(models.User).filter(models.User.role == 'teacher').order_by(models.User.id.desc()).all()


@router.get('/users', response_model=list[schemas.UserOut])
def list_users(admin=Depends(require_admin), db: Session = Depends(get_db)):
    return crud.list_users_for_admin(db)


@router.patch('/users/{user_id}/role', response_model=schemas.UserOut)
def update_user_role(
    user_id: int,
    payload: schemas.AdminUserRoleUpdate,
    admin=Depends(require_admin),
    db: Session = Depends(get_db),
):
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail='User not found')

    try:
        updated = crud.update_user_role(db, user_id=user_id, role=payload.role)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    if not updated:
        raise HTTPException(status_code=404, detail='User not found')
    return updated


@router.get('/classrooms', response_model=list[schemas.AdminClassroomSummaryOut])
def list_classrooms(admin=Depends(require_admin), db: Session = Depends(get_db)):
    return crud.list_classrooms_with_admin_summary(db)


@router.delete('/classrooms/{classroom_id}', response_model=schemas.AdminActionOut)
def delete_classroom(classroom_id: int, admin=Depends(require_admin), db: Session = Depends(get_db)):
    removed = crud.delete_classroom_with_related_records(db, classroom_id)
    if not removed:
        raise HTTPException(status_code=404, detail='Classroom not found')
    return {
        'status': 'deleted',
        'detail': f'Classroom {classroom_id} and related records were removed',
    }


@router.delete('/community/posts/{post_id}', response_model=schemas.AdminActionOut)
def delete_community_post(post_id: int, admin=Depends(require_admin), db: Session = Depends(get_db)):
    removed = crud.delete_community_post(db, post_id)
    if not removed:
        raise HTTPException(status_code=404, detail='Community post not found')
    return {
        'status': 'deleted',
        'detail': f'Community post {post_id} removed',
    }


@router.delete('/community/comments/{comment_id}', response_model=schemas.AdminActionOut)
def delete_community_comment(comment_id: int, admin=Depends(require_admin), db: Session = Depends(get_db)):
    removed = crud.delete_community_comment(db, comment_id)
    if not removed:
        raise HTTPException(status_code=404, detail='Community comment not found')
    return {
        'status': 'deleted',
        'detail': f'Community comment {comment_id} removed',
    }
