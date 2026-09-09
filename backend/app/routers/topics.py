from fastapi import APIRouter, Depends, Header, HTTPException, Query
from sqlalchemy.orm import Session

from .. import crud, schemas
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


@router.get("/topics", response_model=list[schemas.TopicOut])
def list_topics(
    form_level: int | str | None = Query(None),
    category_key: str | None = Query(None),
    subject_name: str | None = Query(None),
    active_only: bool = Query(True),
    user=Depends(require_user),
    db: Session = Depends(get_db),
):
    # Any authenticated user may browse available syllabus topics.
    _ = user
    return crud.list_topics(
        db,
        form_level=form_level,
        category_key=category_key,
        subject_name=subject_name,
        active_only=active_only,
    )


@router.get("/topics/{topic_id}", response_model=schemas.TopicOut)
def get_topic(topic_id: int, user=Depends(require_user), db: Session = Depends(get_db)):
    _ = user
    topic = crud.get_topic(db, topic_id)
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found")
    return topic


@router.get("/topics/{topic_id}/content", response_model=schemas.TopicContentOut)
def get_topic_content(topic_id: int, user=Depends(require_user), db: Session = Depends(get_db)):
    _ = user
    topic = crud.get_topic(db, topic_id)
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found")

    content = crud.get_topic_content(db, topic_id)
    if content:
        return content

    seeded = crud.ensure_topic_content_seeded(db, topic_id)
    if not seeded:
        raise HTTPException(status_code=404, detail="Topic content unavailable")

    return seeded
