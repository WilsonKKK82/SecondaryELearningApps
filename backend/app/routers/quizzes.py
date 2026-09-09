from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, Header, HTTPException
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


@router.post("/quizzes", response_model=schemas.QuizOut)
def create_quiz(payload: schemas.QuizCreate, user=Depends(require_user), db: Session = Depends(get_db)):
    if user.role.lower() != "teacher":
        raise HTTPException(status_code=403, detail="Only teachers can create quizzes")

    classroom = crud.get_classroom(db, payload.classroom_id)
    if not classroom:
        raise HTTPException(status_code=404, detail="Classroom not found")
    if classroom.teacher_id != user.id:
        raise HTTPException(status_code=403, detail="Not the teacher of this classroom")

    if payload.topic_id is not None:
        topic = crud.get_topic(db, payload.topic_id)
        if not topic:
            raise HTTPException(status_code=404, detail="Topic not found")
        if not topic.is_active:
            raise HTTPException(status_code=400, detail="Topic is inactive")

    return crud.create_quiz(
        db,
        classroom_id=payload.classroom_id,
        teacher_id=user.id,
        title=payload.title,
        description=payload.description,
        topic_id=payload.topic_id,
        due_date=payload.due_date,
        time_limit_minutes=payload.time_limit_minutes,
    )


@router.post("/quizzes/{quiz_id}/questions", response_model=schemas.QuizQuestionOut)
def add_quiz_question(
    quiz_id: int,
    payload: schemas.QuizQuestionCreate,
    user=Depends(require_user),
    db: Session = Depends(get_db),
):
    role = user.role.lower()
    if role not in ["teacher", "admin"]:
        raise HTTPException(status_code=403, detail="Only teacher/admin accounts can add quiz questions")

    quiz = crud.get_quiz(db, quiz_id)
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found")
    if role == "teacher" and quiz.teacher_id != user.id:
        raise HTTPException(status_code=403, detail="Not the teacher of this quiz")

    linked_question = None
    if payload.question_id is not None:
        linked_question = crud.get_question(db, payload.question_id)
        if not linked_question:
            raise HTTPException(status_code=404, detail="Question not found")
        if not linked_question.is_active:
            raise HTTPException(status_code=400, detail="Question is inactive")
        if linked_question.question_type != "multiple_choice":
            raise HTTPException(status_code=400, detail="Only multiple-choice questions can be added to quizzes")

    if payload.question_id is None and not str(payload.question_text or "").strip():
        raise HTTPException(status_code=400, detail="Question text is required")

    if payload.question_type != "multiple_choice":
        raise HTTPException(status_code=400, detail="Only multiple-choice questions are supported")

    if payload.question_id is None:
        options = payload.options or []
        option_texts = [str(item.get("text") if isinstance(item, dict) else item or "").strip() for item in options]
        if len(option_texts) != 4 or any(not item for item in option_texts):
            raise HTTPException(status_code=400, detail="Multiple-choice questions need four non-empty options")
        correct_option_id = (payload.correct_option_id or payload.answer_key or "").strip().upper()
        if correct_option_id not in {"A", "B", "C", "D"}:
            raise HTTPException(status_code=400, detail="A correct option (A, B, C, or D) is required")
        payload.answer_key = correct_option_id

    if payload.topic_id is not None:
        topic = crud.get_topic(db, payload.topic_id)
        if not topic:
            raise HTTPException(status_code=404, detail="Topic not found")
        if not topic.is_active:
            raise HTTPException(status_code=400, detail="Topic is inactive")

    try:
        stored_image_url = image_storage.normalize_image_reference(payload.image_url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    created = crud.create_quiz_question(
        db,
        quiz_id=quiz_id,
        created_by_id=user.id,
        question_id=payload.question_id,
        topic_id=payload.topic_id,
        question_text=payload.question_text,
        question_type=payload.question_type,
        options=payload.options,
        image_url=stored_image_url,
        answer_key=payload.answer_key,
        explanation=payload.explanation,
        marks=payload.marks,
        difficulty=payload.difficulty,
    )

    if not created:
        raise HTTPException(status_code=404, detail="Question not found")

    return created


@router.get("/quizzes/{quiz_id}/questions", response_model=list[schemas.QuizQuestionOut])
def list_quiz_questions(
    quiz_id: int,
    user=Depends(require_user),
    db: Session = Depends(get_db),
):
    quiz = crud.get_quiz(db, quiz_id)
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found")

    role = user.role.lower()
    if role in ["teacher", "admin"]:
        if role == "teacher" and quiz.teacher_id != user.id:
            raise HTTPException(status_code=403, detail="Not the teacher of this quiz")
    elif role == "student":
        assignment = crud.get_quiz_assignment(db, quiz_id, user.id)
        if not assignment:
            raise HTTPException(status_code=403, detail="Quiz is not assigned to this student")
    else:
        raise HTTPException(status_code=403, detail="Role is not allowed to access quiz questions")

    return crud.list_quiz_questions(db, quiz_id)


@router.post("/quizzes/{quiz_id}/assign", response_model=schemas.QuizAssignOut)
def assign_quiz(
    quiz_id: int,
    payload: schemas.QuizAssignRequest,
    user=Depends(require_user),
    db: Session = Depends(get_db),
):
    if user.role.lower() != "teacher":
        raise HTTPException(status_code=403, detail="Only teachers can assign quizzes")

    quiz = crud.get_quiz(db, quiz_id)
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found")
    if quiz.teacher_id != user.id:
        raise HTTPException(status_code=403, detail="Not the teacher of this quiz")

    classroom_id = payload.classroom_id or quiz.classroom_id
    if classroom_id != quiz.classroom_id:
        raise HTTPException(status_code=400, detail="Quiz can only be assigned to its original classroom")

    assigned_count = crud.assign_quiz_to_classroom(db, quiz_id, classroom_id)
    return {
        "status": "assigned",
        "quiz_id": quiz_id,
        "classroom_id": classroom_id,
        "assigned_count": assigned_count,
    }


@router.get("/students/me/quizzes", response_model=list[schemas.StudentQuizOut])
def list_my_assigned_quizzes(user=Depends(require_user), db: Session = Depends(get_db)):
    if user.role.lower() != "student":
        raise HTTPException(status_code=403, detail="Only students can access assigned quizzes")
    return crud.list_assigned_quizzes_for_student(db, user.id)


@router.get("/teachers/me/quizzes", response_model=list[schemas.TeacherQuizSummaryOut])
def list_teacher_quizzes(user=Depends(require_user), db: Session = Depends(get_db)):
    role = user.role.lower()
    if role not in ["teacher", "admin"]:
        raise HTTPException(status_code=403, detail="Only teachers can access quiz summaries")

    return crud.list_teacher_quizzes(db, teacher_id=user.id, include_all=role == "admin")


@router.get("/students/me/quizzes/{quiz_id}/attempt", response_model=schemas.QuizAttemptOut)
def get_student_quiz_attempt(
    quiz_id: int,
    user=Depends(require_user),
    db: Session = Depends(get_db),
):
    if user.role.lower() != "student":
        raise HTTPException(status_code=403, detail="Only students can start quiz attempts")

    attempt = crud.build_student_quiz_attempt(db, quiz_id, user.id)
    if not attempt:
        raise HTTPException(status_code=404, detail="Quiz not found or not assigned to this student")

    return attempt


@router.get("/students/me/quizzes/{quiz_id}/review", response_model=schemas.StudentQuizReviewOut)
def get_student_quiz_review(
    quiz_id: int,
    user=Depends(require_user),
    db: Session = Depends(get_db),
):
    if user.role.lower() != "student":
        raise HTTPException(status_code=403, detail="Only students can review completed quiz submissions")

    review = crud.get_student_quiz_review(db, quiz_id, user.id)
    if not review:
        raise HTTPException(status_code=404, detail="Completed quiz submission not found")

    return review


@router.post("/quizzes/{quiz_id}/submit", response_model=schemas.QuizSubmissionOut)
def submit_quiz(
    quiz_id: int,
    payload: schemas.QuizSubmissionCreate,
    user=Depends(require_user),
    db: Session = Depends(get_db),
):
    if user.role.lower() != "student":
        raise HTTPException(status_code=403, detail="Only students can submit quizzes")

    quiz = crud.get_quiz(db, quiz_id)
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found")

    assignment = crud.get_quiz_assignment(db, quiz_id, user.id)
    if not assignment:
        raise HTTPException(status_code=403, detail="Quiz is not assigned to this student")

    if quiz.time_limit_minutes and quiz.time_limit_minutes > 0:
        if not assignment.attempt_started_at:
            raise HTTPException(status_code=400, detail="Quiz attempt has not started. Open the quiz attempt first.")

        expires_at = assignment.attempt_started_at + timedelta(minutes=quiz.time_limit_minutes)
        if datetime.utcnow() > expires_at:
            raise HTTPException(status_code=400, detail="Time limit exceeded for this quiz attempt")

    return crud.create_or_update_quiz_submission(
        db,
        quiz_id=quiz_id,
        student_id=user.id,
        answers=payload.answers,
    )


@router.get("/teachers/quizzes/{quiz_id}/submissions", response_model=list[schemas.TeacherQuizSubmissionOut])
def list_quiz_submissions_for_teacher(
    quiz_id: int,
    user=Depends(require_user),
    db: Session = Depends(get_db),
):
    if user.role.lower() not in ["teacher", "admin"]:
        raise HTTPException(status_code=403, detail="Only teachers can view submissions")

    quiz = crud.get_quiz(db, quiz_id)
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found")
    if user.role.lower() == "teacher" and quiz.teacher_id != user.id:
        raise HTTPException(status_code=403, detail="Not the teacher of this quiz")

    return crud.list_teacher_quiz_submissions(db, quiz_id)


@router.get("/teachers/quizzes/{quiz_id}/detail", response_model=schemas.TeacherQuizDetailOut)
def get_teacher_quiz_detail(
    quiz_id: int,
    user=Depends(require_user),
    db: Session = Depends(get_db),
):
    if user.role.lower() not in ["teacher", "admin"]:
        raise HTTPException(status_code=403, detail="Only teachers can view quiz detail")

    quiz = crud.get_quiz(db, quiz_id)
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found")
    if user.role.lower() == "teacher" and quiz.teacher_id != user.id:
        raise HTTPException(status_code=403, detail="Not the teacher of this quiz")

    detail = crud.get_teacher_quiz_detail(db, quiz_id)
    if not detail:
        raise HTTPException(status_code=404, detail="Quiz detail unavailable")
    return detail


@router.get("/teachers/quizzes/{quiz_id}/students/{student_id}/review", response_model=schemas.TeacherStudentQuizReviewOut)
def get_teacher_student_quiz_review(
    quiz_id: int,
    student_id: int,
    user=Depends(require_user),
    db: Session = Depends(get_db),
):
    if user.role.lower() not in ["teacher", "admin"]:
        raise HTTPException(status_code=403, detail="Only teachers can review student quiz submissions")

    quiz = crud.get_quiz(db, quiz_id)
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found")
    if user.role.lower() == "teacher" and quiz.teacher_id != user.id:
        raise HTTPException(status_code=403, detail="Not the teacher of this quiz")

    review = crud.get_teacher_student_quiz_review(db, quiz_id, student_id)
    if not review:
        raise HTTPException(status_code=404, detail="Student submission review not found")

    return review
