from fastapi import APIRouter, Depends, Header, HTTPException, Query
from sqlalchemy.orm import Session
from ..database import get_db
from .. import crud, image_storage, schemas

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


@router.post("/community/posts", response_model=schemas.CommunityPostOut)
def create_post(payload: schemas.CommunityPostCreate, user=Depends(require_user), db: Session = Depends(get_db)):
    if user.role.lower() != "student":
        raise HTTPException(status_code=403, detail="Only students can create community posts")

    try:
        stored_image_url = image_storage.normalize_image_reference(payload.image_url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return crud.create_community_post(
        db,
        student_id=user.id,
        topic_id=payload.topic_id,
        title=payload.title,
        content=payload.content,
        image_url=stored_image_url,
    )


@router.get("/community/posts", response_model=list[schemas.CommunityPostOut])
def list_posts(topic_id: int | None = Query(None), user=Depends(require_user), db: Session = Depends(get_db)):
    # Any authenticated user may browse feed.
    return crud.list_community_posts(db, topic_id=topic_id)


@router.get("/community/posts/{post_id}", response_model=schemas.CommunityPostOut)
def get_post_detail(post_id: int, user=Depends(require_user), db: Session = Depends(get_db)):
    post = crud.get_community_post(db, post_id)
    if not post:
        raise HTTPException(status_code=404, detail="Community post not found")
    return crud.serialize_community_post(post)


@router.get("/community/posts/{post_id}/comments", response_model=list[schemas.CommunityCommentOut])
def list_post_comments(post_id: int, user=Depends(require_user), db: Session = Depends(get_db)):
    post = crud.get_community_post(db, post_id)
    if not post:
        raise HTTPException(status_code=404, detail="Community post not found")
    return crud.list_community_comments(db, post_id)


@router.get("/community/posts/search", response_model=list[schemas.CommunityPostOut])
def search_posts(q: str = Query(..., min_length=1), user=Depends(require_user), db: Session = Depends(get_db)):
    return crud.search_community_posts(db, q)


@router.post("/community/posts/{post_id}/comments", response_model=schemas.CommunityCommentOut)
def create_comment(
    post_id: int,
    payload: schemas.CommunityCommentCreate,
    user=Depends(require_user),
    db: Session = Depends(get_db),
):
    post = crud.get_community_post(db, post_id)
    if not post:
        raise HTTPException(status_code=404, detail="Community post not found")

    return crud.create_community_comment(db, post_id=post_id, user_id=user.id, content=payload.content)


@router.post("/community/posts/{post_id}/mark-solved", response_model=schemas.CommunityPostOut)
def mark_post_solved(
    post_id: int,
    payload: schemas.MarkSolvedRequest,
    user=Depends(require_user),
    db: Session = Depends(get_db),
):
    post = crud.get_community_post(db, post_id)
    if not post:
        raise HTTPException(status_code=404, detail="Community post not found")

    if post.solved_comment_id is not None:
        raise HTTPException(
            status_code=409,
            detail="This post already has a solved answer and cannot be changed.",
        )

    comment = crud.get_community_comment(db, payload.comment_id)
    if not comment or comment.post_id != post_id:
        raise HTTPException(status_code=400, detail="Comment does not belong to this post")

    role = str(user.role or "").lower()
    if user.id != post.student_id and role not in {"teacher", "admin"}:
        raise HTTPException(status_code=403, detail="Only the post owner, a teacher, or an admin can mark solved")

    try:
        updated = crud.mark_community_post_solved(db, post_id=post_id, comment_id=payload.comment_id)
    except crud.CommunityPostAlreadySolvedError:
        raise HTTPException(
            status_code=409,
            detail="This post already has a solved answer and cannot be changed.",
        )
    if not updated:
        raise HTTPException(status_code=404, detail="Community post not found")
    return updated


@router.post("/community/comments/{comment_id}/verify", response_model=schemas.CommunityCommentOut)
def verify_comment(comment_id: int, user=Depends(require_user), db: Session = Depends(get_db)):
    if user.role.lower() not in ["teacher", "admin"]:
        raise HTTPException(status_code=403, detail="Only teacher can verify comments")

    updated = crud.verify_community_comment(db, comment_id)
    if not updated:
        raise HTTPException(status_code=404, detail="Comment not found")
    return updated
