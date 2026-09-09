from fastapi import APIRouter, Depends, Header, HTTPException, Query
from sqlalchemy.orm import Session

from ..database import get_db
from .. import crud, image_storage, schemas
from ..practice_constants import DAILY_PRACTICE_COUNT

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


def _ensure_teacher_or_admin(user):
    role = (user.role or "").lower()
    if role not in ["teacher", "admin"]:
        raise HTTPException(status_code=403, detail="Only teacher/admin accounts are allowed")
    return role


@router.post("/questions", response_model=schemas.QuestionOut)
def create_question(
    payload: schemas.QuestionCreate,
    user=Depends(require_user),
    db: Session = Depends(get_db),
):
    _ensure_teacher_or_admin(user)

    if payload.topic_id is not None:
        topic = crud.get_topic(db, payload.topic_id)
        if not topic:
            raise HTTPException(status_code=404, detail="Topic not found")
        if not topic.is_active:
            raise HTTPException(status_code=400, detail="Topic is inactive")

    question_text = str(payload.question_text or "").strip()
    if not question_text:
        raise HTTPException(status_code=400, detail="Question text is required")
    if payload.question_type != "multiple_choice":
        raise HTTPException(status_code=400, detail="Only multiple-choice questions are supported")

    options = payload.options or []
    option_texts = [str(item.get("text") if isinstance(item, dict) else item or "").strip() for item in options]
    if len(option_texts) != 4 or any(not item for item in option_texts):
        raise HTTPException(status_code=400, detail="Multiple-choice questions need four non-empty options")
    answer_key = (payload.correct_option_id or payload.answer_key or "").strip().upper()
    if answer_key not in {"A", "B", "C", "D"}:
        raise HTTPException(status_code=400, detail="A correct option (A, B, C, or D) is required")

    try:
        image_url = image_storage.normalize_image_reference(payload.image_url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return crud.create_question(
        db,
        created_by_id=user.id,
        question_text=question_text,
        question_type=payload.question_type,
        answer_key=answer_key,
        explanation=payload.explanation,
        topic_id=payload.topic_id,
        options=options,
        image_url=image_url,
        difficulty=payload.difficulty,
        usage_type=payload.type,
        is_active=True,
    )


@router.get("/questions", response_model=list[schemas.QuestionOut])
def list_questions(
    type: str | None = Query(default=None),
    topic_id: int | None = Query(default=None),
    creator_id: int | None = Query(default=None),
    include_inactive: bool = Query(default=False),
    limit: int = Query(default=100, ge=1, le=300),
    user=Depends(require_user),
    db: Session = Depends(get_db),
):
    role = _ensure_teacher_or_admin(user)

    normalized_type = type.strip().lower() if type else None
    if normalized_type and normalized_type not in ["practice", "quiz"]:
        raise HTTPException(status_code=400, detail="type must be either practice or quiz")

    if role != "admin":
        include_inactive = False

    return crud.list_questions(
        db,
        topic_id=topic_id,
        usage_type=normalized_type,
        created_by_id=creator_id,
        include_inactive=include_inactive,
        limit=limit,
    )


@router.patch("/questions/{question_id}", response_model=schemas.QuestionOut)
def update_question(
    question_id: int,
    payload: schemas.QuestionUpdate,
    user=Depends(require_user),
    db: Session = Depends(get_db),
):
    role = _ensure_teacher_or_admin(user)

    existing = crud.get_question(db, question_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Question not found")

    if role == "teacher" and existing.created_by_id != user.id:
        raise HTTPException(status_code=403, detail="You can only edit your own questions")

    if payload.topic_id is not None:
        topic = crud.get_topic(db, payload.topic_id)
        if not topic:
            raise HTTPException(status_code=404, detail="Topic not found")
        if not topic.is_active:
            raise HTTPException(status_code=400, detail="Topic is inactive")

    normalized_type = payload.type.strip().lower() if payload.type else None
    if normalized_type and normalized_type not in ["practice", "quiz"]:
        raise HTTPException(status_code=400, detail="type must be either practice or quiz")

    try:
        image_url = image_storage.normalize_image_reference(payload.image_url) if payload.image_url is not None else None
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    updated = crud.update_question(
        db,
        question_id=question_id,
        question_text=payload.question_text,
        question_type=payload.question_type,
        answer_key=payload.answer_key,
        topic_id=payload.topic_id,
        options=payload.options,
        image_url=image_url,
        difficulty=payload.difficulty,
        usage_type=normalized_type,
        is_active=payload.is_active,
    )

    if not updated:
        raise HTTPException(status_code=404, detail="Question not found")

    return updated


@router.delete("/questions/{question_id}", response_model=schemas.AdminActionOut)
def delete_question(
    question_id: int,
    user=Depends(require_user),
    db: Session = Depends(get_db),
):
    role = _ensure_teacher_or_admin(user)

    existing = crud.get_question(db, question_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Question not found")

    if role == "teacher" and existing.created_by_id != user.id:
        raise HTTPException(status_code=403, detail="You can only delete your own questions")

    updated = crud.deactivate_question(db, question_id)
    if not updated:
        raise HTTPException(status_code=404, detail="Question not found")

    return {
        "status": "ok",
        "detail": "Question deactivated",
    }


@router.get("/practice/questions", response_model=list[schemas.PracticeQuestionOut])
def list_practice_questions(
    topic_id: int | None = Query(default=None),
    difficulty: str | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=80),
    user=Depends(require_user),
    db: Session = Depends(get_db),
):
    role = (user.role or "").lower()
    if role not in ["student", "teacher", "admin"]:
        raise HTTPException(status_code=403, detail="Only authenticated users can access practice questions")

    normalized_difficulty = difficulty.strip().lower() if difficulty else None
    if normalized_difficulty and normalized_difficulty not in ["easy", "medium", "hard"]:
        raise HTTPException(status_code=400, detail="difficulty must be easy, medium, or hard")

    return crud.list_practice_questions(
        db,
        topic_id=topic_id,
        difficulty=normalized_difficulty,
        limit=limit,
    )


@router.get("/practice/questions/daily", response_model=list[schemas.PracticeQuestionOut])
def list_daily_practice_questions(
    limit: int = Query(default=DAILY_PRACTICE_COUNT, ge=1, le=DAILY_PRACTICE_COUNT),
    user=Depends(require_user),
    db: Session = Depends(get_db),
):
    role = (user.role or "").lower()
    if role not in ["student", "teacher", "admin"]:
        raise HTTPException(status_code=403, detail="Only authenticated users can access practice questions")

    return crud.list_daily_practice_questions(db, limit=limit)


@router.get("/practice/questions/mixed", response_model=list[schemas.PracticeQuestionOut])
def list_mixed_revision_questions(
    limit: int = Query(default=12, ge=4, le=40),
    user=Depends(require_user),
    db: Session = Depends(get_db),
):
    role = (user.role or "").lower()
    if role not in ["student", "teacher", "admin"]:
        raise HTTPException(status_code=403, detail="Only authenticated users can access practice questions")

    return crud.list_mixed_revision_questions(db, limit=limit)


@router.post("/practice/questions/{question_id}/attempt", response_model=schemas.PracticeAttemptFeedbackOut)
def submit_practice_answer(
    question_id: int,
    payload: schemas.PracticeAttemptCreate,
    user=Depends(require_user),
    db: Session = Depends(get_db),
):
    if (user.role or "").lower() != "student":
        raise HTTPException(status_code=403, detail="Only students can submit practice answers")

    question = crud.get_question(db, question_id)
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")
    if not question.is_active:
        raise HTTPException(status_code=400, detail="Question is inactive")
    if (question.usage_type or "").lower() != "practice":
        raise HTTPException(status_code=400, detail="Only practice questions are accepted here")

    options = crud._normalize_question_options(crud._decode_question_options(question.options_json))
    correct_option_id = crud.resolve_correct_option_id(options, question.answer_key)
    correct_option = next((item for item in options if item["id"] == correct_option_id), None)
    is_correct = crud.evaluate_practice_answer(question, payload.selected_answer)
    attempt = crud.record_practice_attempt(
        db,
        student_id=user.id,
        question_id=question.id,
        selected_answer=payload.selected_answer,
        is_correct=is_correct,
    )

    topic_data = {
        "topic_id": question.topic.id if question.topic else None,
        "topic_code": question.topic.code if question.topic else None,
        "topic_name": question.topic.name if question.topic else None,
    }

    return {
        "question_id": question.id,
        "is_correct": is_correct,
        "selected_answer": payload.selected_answer,
        "correct_option_id": correct_option_id,
        "correct_answer": correct_option["text"] if correct_option else question.answer_key,
        "explanation": question.explanation,
        "topic_id": topic_data["topic_id"],
        "topic_code": topic_data["topic_code"],
        "topic_name": topic_data["topic_name"],
        "attempted_at": attempt.attempted_at,
    }


@router.get("/practice/summary", response_model=schemas.PracticeSummaryOut)
def get_practice_summary(
    user=Depends(require_user),
    db: Session = Depends(get_db),
):
    if (user.role or "").lower() != "student":
        raise HTTPException(status_code=403, detail="Only students can access practice summary")

    return crud.get_practice_summary_for_student(db, user.id)
