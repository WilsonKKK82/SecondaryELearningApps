from sqlalchemy.orm import Session
from sqlalchemy import or_, func, case
from . import models
from .topic_catalog import (
    CATEGORY_LABELS,
    normalize_form_level,
    resolve_topic_category,
    resolve_topic_sort_order,
)
from .practice_constants import DAILY_PRACTICE_COUNT
import hashlib
import uuid
import json
import random
from datetime import datetime, timedelta


def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode("utf-8")).hexdigest()


def _decode_question_options(raw: str | None):
    if not raw:
        return None
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return parsed
    except Exception:
        return None
    return None


def _decode_json_list(raw: str | None):
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return parsed
    except Exception:
        return []
    return []


def _normalize_category_key(category_key: str | None):
    normalized = str(category_key or "").strip().lower()
    if normalized in CATEGORY_LABELS:
        return normalized
    return None


def _serialize_topic(topic: models.Topic | None):
    if not topic:
        return {
            "topic_id": None,
            "topic_code": None,
            "topic_name": None,
        }

    return {
        "topic_id": topic.id,
        "topic_code": topic.code,
        "topic_name": topic.name,
    }


def _display_user_name(user: models.User | None):
    if not user:
        return None

    full_name = (user.full_name or "").strip()
    if full_name:
        return full_name

    email = (user.email or "").strip()
    if email:
        return email.split("@", 1)[0]

    return f"User #{user.id}"


def _serialize_quiz(quiz: models.Quiz):
    topic_data = _serialize_topic(quiz.topic)
    return {
        "id": quiz.id,
        "classroom_id": quiz.classroom_id,
        "teacher_id": quiz.teacher_id,
        "title": quiz.title,
        "description": quiz.description,
        "topic_id": topic_data["topic_id"],
        "topic_code": topic_data["topic_code"],
        "topic_name": topic_data["topic_name"],
        "due_date": quiz.due_date,
        "time_limit_minutes": quiz.time_limit_minutes,
        "created_at": quiz.created_at,
    }


def _serialize_community_post(post: models.CommunityPost):
    topic_data = _serialize_topic(post.topic)
    return {
        "id": post.id,
        "student_id": post.student_id,
        "student_name": _display_user_name(post.student),
        "topic_id": topic_data["topic_id"],
        "topic_code": topic_data["topic_code"],
        "topic_name": topic_data["topic_name"],
        "title": post.title,
        "content": post.content,
        "image_url": post.image_url,
        "solved_comment_id": post.solved_comment_id,
        "created_at": post.created_at,
    }


def _normalize_question_options(raw_options):
    options = []
    for index, option in enumerate(raw_options or []):
        if isinstance(option, dict):
            option_id = str(option.get("id") or chr(65 + index)).strip().upper()
            option_text = str(option.get("text") or "").strip()
        else:
            option_id = chr(65 + index)
            option_text = str(option or "").strip()
        options.append({"id": option_id, "text": option_text})
    return options


def _normalize_option_answer(value):
    return (
        str(value or "")
        .strip()
        .lower()
        .replace(" ", "")
        .replace("°", "")
        .replace("degree", "")
        .replace("π", "pi")
    )


def resolve_correct_option_id(options, answer_key):
    normalized_answer = str(answer_key or "").strip().upper()
    if normalized_answer in {"A", "B", "C", "D"}:
        return normalized_answer
    normalized_options = _normalize_question_options(options)

    matched = next(
        (
            item["id"]
            for item in normalized_options
            if _normalize_option_answer(item["text"]) == _normalize_option_answer(answer_key)
        ),
        None,
    )
    return matched


def _serialize_question_pool_item(question: models.Question, include_answer_key: bool = True):
    topic_data = _serialize_topic(question.topic)
    options = _normalize_question_options(_decode_question_options(question.options_json))
    payload = {
        "id": question.id,
        "question_text": question.question_text,
        "question_type": question.question_type,
        "topic_id": topic_data["topic_id"],
        "topic_code": topic_data["topic_code"],
        "topic_name": topic_data["topic_name"],
        "options": options,
        "explanation": question.explanation or "Review the rule, substitute the given values, and check the result against the question conditions.",
        "skill": question.skill,
        "correct_option_id": resolve_correct_option_id(options, question.answer_key),
        "image_url": question.image_url,
        "difficulty": question.difficulty,
        "type": question.usage_type,
        "created_by_id": question.created_by_id,
        "created_by_name": _display_user_name(question.created_by),
        "is_active": bool(question.is_active),
        "created_at": question.created_at,
        "updated_at": question.updated_at,
    }

    if include_answer_key:
        payload["answer_key"] = question.answer_key

    return payload


def _serialize_quiz_question(question: models.QuizQuestion):
    source_question = question.question
    source_topic = source_question.topic if source_question else None
    fallback_topic = question.topic if not source_topic else source_topic
    topic_data = _serialize_topic(fallback_topic)

    if source_question:
        source_options = _decode_question_options(source_question.options_json)
        return {
            "id": question.id,
            "quiz_id": question.quiz_id,
            "question_id": source_question.id,
            "topic_id": topic_data["topic_id"],
            "topic_code": topic_data["topic_code"],
            "topic_name": topic_data["topic_name"],
            "question_text": source_question.question_text,
            "question_type": source_question.question_type,
            "options": _normalize_question_options(source_options),
            "image_url": source_question.image_url,
            "answer_key": source_question.answer_key,
            "correct_option_id": resolve_correct_option_id(source_options, source_question.answer_key),
            "explanation": source_question.explanation,
            "marks": float(question.marks or 0),
            "difficulty": source_question.difficulty,
            "type": source_question.usage_type,
        }

    return {
        "id": question.id,
        "quiz_id": question.quiz_id,
        "question_id": None,
        "topic_id": topic_data["topic_id"],
        "topic_code": topic_data["topic_code"],
        "topic_name": topic_data["topic_name"],
        "question_text": question.question_text,
        "question_type": question.question_type,
        "options": _normalize_question_options(_decode_question_options(question.options_json)),
        "image_url": question.image_url,
        "answer_key": question.answer_key,
        "correct_option_id": resolve_correct_option_id(_decode_question_options(question.options_json), question.answer_key),
        "explanation": None,
        "marks": float(question.marks or 0),
        "difficulty": "medium",
        "type": "quiz",
    }


def _serialize_community_comment(comment: models.CommunityComment):
    return {
        "id": comment.id,
        "post_id": comment.post_id,
        "user_id": comment.user_id,
        "user_name": _display_user_name(comment.user),
        "user_role": comment.user.role if comment.user else None,
        "content": comment.content,
        "is_teacher_verified": comment.is_teacher_verified,
        "created_at": comment.created_at,
    }


def _serialize_announcement(announcement: models.Announcement):
    return {
        "id": announcement.id,
        "classroom_id": announcement.classroom_id,
        "teacher_id": announcement.teacher_id,
        "teacher_name": _display_user_name(announcement.teacher),
        "title": announcement.title,
        "content": announcement.content,
        "created_at": announcement.created_at,
    }


def _serialize_teacher_resource(resource: models.TeacherResource):
    topic_data = _serialize_topic(resource.topic)
    return {
        "id": resource.id,
        "teacher_id": resource.teacher_id,
        "classroom_id": resource.classroom_id,
        "classroom_name": resource.classroom.name if resource.classroom else None,
        "topic_id": topic_data["topic_id"],
        "topic_code": topic_data["topic_code"],
        "topic_name": topic_data["topic_name"],
        "title": resource.title,
        "description": resource.description,
        "resource_type": resource.resource_type,
        "url": resource.url,
        "file_path": resource.file_path,
        "original_filename": resource.original_filename,
        "mime_type": resource.mime_type,
        "file_size": resource.file_size,
        "created_at": resource.created_at,
    }


def _serialize_topic_content(content: models.TopicContent):
    topic = content.topic
    resources = _decode_json_list(content.seeded_resources_json)
    normalized_resources = []
    for item in resources:
        if not isinstance(item, dict):
            continue
        title = str(item.get("title") or "").strip()
        if not title:
            continue
        normalized_resources.append(
            {
                "title": title,
                "description": str(item.get("description") or "").strip() or None,
                "resource_type": str(item.get("resource_type") or "notes").strip() or "notes",
                "url": str(item.get("url") or "").strip() or None,
            }
        )

    return {
        "topic_id": topic.id,
        "topic_code": topic.code,
        "topic_name": topic.name,
        "chapter_number": topic.chapter_number,
        "form_level": topic.form_level,
        "category_key": topic.category_key,
        "category_label": topic.category_label,
        "sort_order": topic.sort_order,
        "subject_name": topic.subject_name,
        "concept_explanation": content.concept_explanation,
        "key_formulas": [str(item) for item in _decode_json_list(content.key_formulas_json)],
        "worked_example_title": content.worked_example_title,
        "worked_example_problem": content.worked_example_problem,
        "worked_example_steps": [str(item) for item in _decode_json_list(content.worked_example_steps_json)],
        "seeded_resources": normalized_resources,
    }


def _build_default_topic_content_seed(topic: models.Topic):
    source = f"{topic.code} {topic.name}".lower()

    if "quadratic" in source:
        return {
            "concept_explanation": "Quadratic expressions include the term x^2 and create parabolic graphs.\\nSolve quadratics by factoring, completing the square, or the quadratic formula.\\nUse the discriminant to predict the number and type of roots.",
            "key_formulas": [
                "ax^2 + bx + c = 0",
                "x = (-b ± \\sqrt{b^2 - 4ac}) / (2a)",
                "Discriminant: b^2 - 4ac",
            ],
            "worked_example_title": "Solve a quadratic by factoring",
            "worked_example_problem": "Solve x^2 - 5x + 6 = 0.",
            "worked_example_steps": [
                "Rewrite as (x - 2)(x - 3) = 0.",
                "Set each factor to zero: x - 2 = 0 or x - 3 = 0.",
                "So the roots are x = 2 and x = 3.",
            ],
            "seeded_resources": [
                {
                    "title": "Quadratic Formula Card",
                    "description": "Quick reminder for when factoring is not straightforward.",
                    "resource_type": "formula_sheet",
                },
                {
                    "title": "Parabola Features Checklist",
                    "description": "Vertex, axis of symmetry, and intercept review.",
                    "resource_type": "notes",
                },
            ],
        }

    if "differentiation" in source:
        return {
            "concept_explanation": "Differentiation measures how quickly a function changes at a point.\\nPower, product, and chain rules help differentiate most exam expressions.\\nDerivatives are used for gradients, turning points, and optimization.",
            "key_formulas": [
                "d/dx (x^n) = nx^(n-1)",
                "d/dx (sin x) = cos x",
                "d/dx (e^x) = e^x",
            ],
            "worked_example_title": "Differentiate a polynomial",
            "worked_example_problem": "Find d/dx (3x^2 + 2x - 7).",
            "worked_example_steps": [
                "Differentiate 3x^2 to get 6x.",
                "Differentiate 2x to get 2, and constant -7 to get 0.",
                "Combine terms: derivative = 6x + 2.",
            ],
            "seeded_resources": [
                {
                    "title": "Derivative Rules One-Pager",
                    "description": "Core rules and common derivative patterns.",
                    "resource_type": "notes",
                },
                {
                    "title": "Gradient Practice Starter",
                    "description": "Short mixed set for derivative fluency.",
                    "resource_type": "worksheet",
                },
            ],
        }

    if "integration" in source:
        return {
            "concept_explanation": "Integration reverses differentiation and accumulates quantities.\\nIndefinite integrals include + C, while definite integrals give exact area values.\\nAlways check by differentiating your final expression.",
            "key_formulas": [
                "\\int x^n dx = x^(n+1)/(n+1) + C, n != -1",
                "\\int a\\,dx = ax + C",
                "Area = \\int_a^b f(x)\\,dx",
            ],
            "worked_example_title": "Integrate a polynomial",
            "worked_example_problem": "Find \\int (6x + 2) dx.",
            "worked_example_steps": [
                "Integrate 6x as 3x^2.",
                "Integrate 2 as 2x.",
                "Add the constant: 3x^2 + 2x + C.",
            ],
            "seeded_resources": [
                {
                    "title": "Integration Rules Quick Sheet",
                    "description": "Power rule and constant handling with examples.",
                    "resource_type": "formula_sheet",
                },
                {
                    "title": "Area Under Curve Mini Guide",
                    "description": "Connect definite integrals to geometry.",
                    "resource_type": "notes",
                },
            ],
        }

    if "trigon" in source or "triangle" in source or "circular" in source:
        return {
            "concept_explanation": "Trigonometry links angles and side ratios, then extends to unit-circle functions.\\nKnow when to use sin, cos, tan and when to apply sine or cosine rule.\\nKeep angle mode consistent when using a calculator.",
            "key_formulas": [
                "sin^2(theta) + cos^2(theta) = 1",
                "sin(theta) = opposite / hypotenuse",
                "a/sin A = b/sin B = c/sin C",
            ],
            "worked_example_title": "Find a missing side with sine ratio",
            "worked_example_problem": "In a right triangle, if sin(theta) = 3/5 and hypotenuse = 10, find the opposite side.",
            "worked_example_steps": [
                "Use sin(theta) = opposite/hypotenuse.",
                "So opposite/10 = 3/5.",
                "Multiply both sides by 10 to get opposite = 6.",
            ],
            "seeded_resources": [
                {
                    "title": "Trigonometry Identities Starter",
                    "description": "Essential identities for rearrangement and simplification.",
                    "resource_type": "notes",
                },
                {
                    "title": "Right-Triangle Drill Set",
                    "description": "Quick side-angle practice with increasing difficulty.",
                    "resource_type": "worksheet",
                },
            ],
        }

    if (
        "probability" in source
        or "permutation" in source
        or "combination" in source
        or "distribution" in source
        or "index number" in source
    ):
        return {
            "concept_explanation": "Probability and counting methods model uncertain outcomes.\\nUse permutations when order matters and combinations when it does not.\\nKeep events and sample space definitions clear before calculating.",
            "key_formulas": [
                "P(A) = n(A) / n(S)",
                "nPr = n! / (n-r)!",
                "nCr = n! / (r!(n-r)!)",
            ],
            "worked_example_title": "Choose a counting method",
            "worked_example_problem": "How many ways can 3 students be chosen from 8?",
            "worked_example_steps": [
                "Order does not matter, so use combinations.",
                "Compute 8C3 = 8! / (3!5!).",
                "8C3 = 56 ways.",
            ],
            "seeded_resources": [
                {
                    "title": "Counting Methods Decision Map",
                    "description": "Quick guide: permutation vs combination.",
                    "resource_type": "notes",
                },
                {
                    "title": "Probability Warm-Up Set",
                    "description": "Short exercises on events and sample spaces.",
                    "resource_type": "worksheet",
                },
            ],
        }

    if (
        "vector" in source
        or "coordinate" in source
        or "linear programming" in source
        or "kinematics" in source
        or "linear law" in source
    ):
        return {
            "concept_explanation": "This topic models real situations using algebraic relationships and graphs.\\nTranslate words into equations, then solve and interpret units carefully.\\nCheck if your answer is valid in the original context.",
            "key_formulas": [
                "Gradient m = (y2 - y1) / (x2 - x1)",
                "Straight line: y = mx + c",
                "Velocity v = s/t",
            ],
            "worked_example_title": "Build and solve from a linear model",
            "worked_example_problem": "A distance-time model is s = 4t + 2. Find s when t = 5.",
            "worked_example_steps": [
                "Substitute t = 5 into s = 4t + 2.",
                "s = 4(5) + 2 = 20 + 2.",
                "So s = 22 units.",
            ],
            "seeded_resources": [
                {
                    "title": "Model-to-Equation Notes",
                    "description": "Converting situations into algebraic form.",
                    "resource_type": "notes",
                },
                {
                    "title": "Graph Interpretation Worksheet",
                    "description": "Practice reading slope and intercept meaning.",
                    "resource_type": "worksheet",
                },
            ],
        }

    return {
        "concept_explanation": "This topic builds core Additional Mathematics understanding through short concept blocks.\\nFocus on meaning first, then apply formulas in structured steps.\\nUse practice right after studying to lock in the method.",
        "key_formulas": [
            "General form: ax^2 + bx + c",
            "Fraction form: \\frac{a}{b}",
            "Root form: \\sqrt{x}",
        ],
        "worked_example_title": f"Worked example: {topic.name}",
        "worked_example_problem": f"Use a standard method to solve a basic {topic.name.lower()} question.",
        "worked_example_steps": [
            "Identify the known values and what is required.",
            "Choose the formula or rule that matches the question.",
            "Substitute carefully and simplify to the final answer.",
        ],
        "seeded_resources": [
            {
                "title": f"{topic.name} Concept Summary",
                "description": "Short notes that prepare you before practice.",
                "resource_type": "notes",
            },
            {
                "title": f"{topic.name} Starter Worksheet",
                "description": "A minimal practice set for reinforcement.",
                "resource_type": "worksheet",
            },
        ],
    }


def _decode_answers_json(raw: str | None):
    if not raw:
        return None
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, dict):
            return parsed
    except Exception:
        return None
    return None


def _normalize_answer(value: str | None):
    if value is None:
        return ""
    return " ".join(str(value).strip().lower().split())


def _stringify_answer(value):
    if value is None:
        return None
    if isinstance(value, (dict, list)):
        try:
            return json.dumps(value, ensure_ascii=False)
        except Exception:
            return str(value)
    return str(value)


def _resolve_selected_option_id(selected_answer, options):
    normalized_selected = _normalize_answer(selected_answer)
    if not normalized_selected:
        return ""

    normalized_options = options or []
    for index, option in enumerate(normalized_options):
        if isinstance(option, dict):
            option_id = str(option.get("id") or chr(65 + index)).strip().upper()
            option_text = option.get("text") or option.get("label") or ""
        else:
            option_id = chr(65 + index)
            option_text = option

        if normalized_selected.upper() == option_id:
            return option_id
        if normalized_selected == _normalize_answer(option_text):
            return option_id

    return normalized_selected.upper()


def _build_submission_question_reviews(questions: list[dict], answers: dict | None):
    answer_map = answers if isinstance(answers, dict) else {}

    question_reviews = []
    correct_count = 0

    for question in questions:
        question_id = question.get("id")

        selected_raw = answer_map.get(str(question_id))
        if selected_raw is None:
            selected_raw = answer_map.get(question_id)

        selected_answer = _stringify_answer(selected_raw)
        correct_option_id = str(question.get("correct_option_id") or "").strip().upper()
        correct_answer = next(
            (
                option.get("text")
                for option in (question.get("options") or [])
                if isinstance(option, dict) and option.get("id") == correct_option_id
            ),
            _stringify_answer(question.get("answer_key")),
        )

        is_answered = bool(selected_answer and selected_answer.strip())
        selected_option_id = _resolve_selected_option_id(selected_answer, question.get("options"))
        is_correct = bool(
            is_answered
            and correct_answer is not None
            and selected_option_id == correct_option_id
        )

        if is_correct:
            correct_count += 1

        question_reviews.append(
            {
                "id": question_id,
                "topic_id": question.get("topic_id"),
                "topic_code": question.get("topic_code"),
                "topic_name": question.get("topic_name"),
                "question_text": question.get("question_text"),
                "question_type": question.get("question_type"),
                "options": question.get("options"),
                "image_url": question.get("image_url"),
                "marks": float(question.get("marks") or 0),
                "selected_answer": selected_answer,
                "correct_answer": correct_answer,
                "correct_option_id": correct_option_id,
                "explanation": question.get("explanation"),
                "is_answered": is_answered,
                "is_correct": is_correct,
            }
        )

    return question_reviews, correct_count


def _compute_time_used_seconds(started_at: datetime | None, submitted_at: datetime | None):
    if not started_at or not submitted_at:
        return None
    seconds = int((submitted_at - started_at).total_seconds())
    return max(0, seconds)


def _calculate_submission_score(db: Session, quiz_id: int, answers: dict | None):
    if answers is None:
        return None

    questions = list_quiz_questions(db, quiz_id)
    if not questions:
        return None

    total_questions = len(questions)
    correct_count = 0

    for question in questions:
        expected = str(question.get("correct_option_id") or "").strip().upper()
        if not expected:
            continue

        question_id = question.get("id")

        given = answers.get(str(question_id))
        if given is None:
            given = answers.get(question_id)

        selected_option_id = _resolve_selected_option_id(given, question.get("options"))
        if selected_option_id == expected:
            correct_count += 1

    if total_questions <= 0:
        return None

    return round((correct_count / total_questions) * 100, 2)


def repair_quiz_submission_scores(db: Session):
    """Recalculate stored scores for submissions created before MCQ grading fixes."""
    repaired_count = 0
    submissions = db.query(models.QuizSubmission).all()
    for submission in submissions:
        answers = _decode_answers_json(submission.answers_json)
        recalculated_score = _calculate_submission_score(db, submission.quiz_id, answers)
        if recalculated_score is not None and submission.score != recalculated_score:
            submission.score = recalculated_score
            db.add(submission)
            repaired_count += 1

    if repaired_count:
        db.commit()
    return repaired_count


def create_user(db: Session, full_name: str, email: str, password: str, role: str):
    pw = hash_password(password)
    token = str(uuid.uuid4())
    user = models.User(full_name=full_name, email=email, password_hash=pw, role=role, token=token)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def authenticate_user(db: Session, email: str, password: str):
    pw = hash_password(password)
    user = db.query(models.User).filter(models.User.email == email, models.User.password_hash == pw).first()
    if user:
        # refresh token
        user.token = str(uuid.uuid4())
        db.add(user)
        db.commit()
        db.refresh(user)
        return user
    return None


def get_user_by_token(db: Session, token: str):
    if not token:
        return None
    return db.query(models.User).filter(models.User.token == token).first()


def list_users_for_admin(db: Session):
    return (
        db.query(models.User)
        .order_by(func.lower(models.User.role).asc(), models.User.id.asc())
        .all()
    )


def update_user_role(db: Session, user_id: int, role: str):
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        return None

    next_role = (role or "").strip().lower()
    if not next_role:
        raise ValueError("Role is required")

    current_role = (user.role or "").strip().lower()
    if current_role == "admin" and next_role != "admin":
        admin_count = (
            db.query(func.count(models.User.id))
            .filter(func.lower(models.User.role) == "admin")
            .scalar()
            or 0
        )
        if admin_count <= 1:
            raise ValueError("Cannot demote the last admin account")

    user.role = next_role
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def get_topic(db: Session, topic_id: int):
    return db.query(models.Topic).filter(models.Topic.id == topic_id).first()


def get_topic_by_code(db: Session, code: str):
    return db.query(models.Topic).filter(models.Topic.code == code).first()


def list_topics(
    db: Session,
    form_level: int | str | None = None,
    category_key: str | None = None,
    subject_name: str | None = None,
    active_only: bool = True,
):
    query = db.query(models.Topic)

    if active_only:
        query = query.filter(models.Topic.is_active == True)  # noqa: E712

    normalized_form_level = normalize_form_level(form_level)
    if normalized_form_level is not None:
        query = query.filter(models.Topic.form_level == normalized_form_level)

    normalized_category_key = _normalize_category_key(category_key)
    if normalized_category_key:
        query = query.filter(func.lower(models.Topic.category_key) == normalized_category_key)

    if subject_name:
        query = query.filter(func.lower(models.Topic.subject_name) == subject_name.strip().lower())

    return (
        query
        .order_by(
            models.Topic.sort_order.asc(),
            models.Topic.form_level.asc(),
            models.Topic.chapter_number.asc(),
            models.Topic.name.asc(),
        )
        .all()
    )


def create_topic(
    db: Session,
    code: str,
    name: str,
    chapter_number: int,
    form_level: int | str,
    subject_name: str,
    category_key: str | None = None,
    category_label: str | None = None,
    sort_order: int | None = None,
    is_active: bool = True,
):
    normalized_form_level = normalize_form_level(form_level)
    if normalized_form_level is None:
        raise ValueError("form_level must be a number")

    normalized_chapter_number = int(chapter_number)
    inferred_category_key, inferred_category_label = resolve_topic_category(
        form_level=normalized_form_level,
        chapter_number=normalized_chapter_number,
        code=code,
        name=name,
    )

    resolved_category_key = _normalize_category_key(category_key) or inferred_category_key
    resolved_category_label = str(category_label or "").strip() or CATEGORY_LABELS[resolved_category_key]
    resolved_sort_order = int(sort_order) if sort_order is not None else resolve_topic_sort_order(
        form_level=normalized_form_level,
        chapter_number=normalized_chapter_number,
        code=code,
    )

    topic = models.Topic(
        code=code,
        name=name,
        chapter_number=normalized_chapter_number,
        form_level=normalized_form_level,
        category_key=resolved_category_key,
        category_label=resolved_category_label,
        sort_order=resolved_sort_order,
        subject_name=subject_name,
        is_active=is_active,
    )
    db.add(topic)
    db.commit()
    db.refresh(topic)
    return topic


def _get_topic_content_row(db: Session, topic_id: int):
    return db.query(models.TopicContent).filter(models.TopicContent.topic_id == topic_id).first()


def get_topic_content(db: Session, topic_id: int):
    row = _get_topic_content_row(db, topic_id)
    if not row:
        return None
    return _serialize_topic_content(row)


def create_topic_content(
    db: Session,
    topic_id: int,
    concept_explanation: str,
    key_formulas: list[str],
    worked_example_title: str,
    worked_example_problem: str,
    worked_example_steps: list[str],
    seeded_resources: list[dict] | None = None,
):
    row = models.TopicContent(
        topic_id=topic_id,
        concept_explanation=concept_explanation,
        key_formulas_json=json.dumps([str(item) for item in (key_formulas or [])]),
        worked_example_title=worked_example_title,
        worked_example_problem=worked_example_problem,
        worked_example_steps_json=json.dumps([str(item) for item in (worked_example_steps or [])]),
        seeded_resources_json=json.dumps(seeded_resources or []),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _serialize_topic_content(row)


def ensure_topic_content_seeded(db: Session, topic_id: int):
    topic = get_topic(db, topic_id)
    if not topic:
        return None

    existing = _get_topic_content_row(db, topic_id)
    if existing:
        return _serialize_topic_content(existing)

    seed = _build_default_topic_content_seed(topic)
    return create_topic_content(
        db,
        topic_id=topic.id,
        concept_explanation=seed["concept_explanation"],
        key_formulas=seed["key_formulas"],
        worked_example_title=seed["worked_example_title"],
        worked_example_problem=seed["worked_example_problem"],
        worked_example_steps=seed["worked_example_steps"],
        seeded_resources=seed["seeded_resources"],
    )


def seed_default_topic_contents(db: Session):
    topics = db.query(models.Topic).order_by(models.Topic.id.asc()).all()
    created_count = 0

    for topic in topics:
        if _get_topic_content_row(db, topic.id):
            continue

        seed = _build_default_topic_content_seed(topic)
        db.add(
            models.TopicContent(
                topic_id=topic.id,
                concept_explanation=seed["concept_explanation"],
                key_formulas_json=json.dumps(seed["key_formulas"]),
                worked_example_title=seed["worked_example_title"],
                worked_example_problem=seed["worked_example_problem"],
                worked_example_steps_json=json.dumps(seed["worked_example_steps"]),
                seeded_resources_json=json.dumps(seed["seeded_resources"]),
            )
        )
        created_count += 1

    if created_count > 0:
        db.commit()

    return created_count


def get_question(db: Session, question_id: int):
    return db.query(models.Question).filter(models.Question.id == question_id).first()


def list_questions(
    db: Session,
    topic_id: int | None = None,
    usage_type: str | None = None,
    created_by_id: int | None = None,
    include_inactive: bool = False,
    limit: int = 100,
):
    safe_limit = max(1, min(int(limit or 100), 300))
    query = db.query(models.Question)

    if not include_inactive:
        query = query.filter(models.Question.is_active == True)  # noqa: E712

    if topic_id is not None:
        query = query.filter(models.Question.topic_id == topic_id)

    if usage_type:
        query = query.filter(func.lower(models.Question.usage_type) == usage_type.strip().lower())
        if usage_type.strip().lower() in {"practice", "quiz"}:
            query = query.filter(func.lower(models.Question.question_type) == "multiple_choice")

    if created_by_id is not None:
        query = query.filter(models.Question.created_by_id == created_by_id)

    rows = query.order_by(models.Question.created_at.desc()).limit(safe_limit).all()
    return [_serialize_question_pool_item(row, include_answer_key=True) for row in rows]


def create_question(
    db: Session,
    created_by_id: int,
    question_text: str,
    question_type: str,
    answer_key: str,
    explanation: str | None = None,
    skill: str | None = None,
    topic_id: int | None = None,
    options: list[str] | None = None,
    image_url: str | None = None,
    difficulty: str = "medium",
    usage_type: str = "practice",
    is_active: bool = True,
):
    options_json = None
    if options:
        options_json = json.dumps(_normalize_question_options(options))

    question = models.Question(
        question_text=question_text,
        question_type=question_type,
        options_json=options_json,
        image_url=image_url,
        answer_key=answer_key,
        explanation=explanation,
        skill=skill,
        topic_id=topic_id,
        difficulty=difficulty,
        usage_type=usage_type,
        created_by_id=created_by_id,
        is_active=is_active,
    )
    db.add(question)
    db.commit()
    db.refresh(question)
    return _serialize_question_pool_item(question, include_answer_key=True)


def update_question(
    db: Session,
    question_id: int,
    question_text: str | None = None,
    question_type: str | None = None,
    answer_key: str | None = None,
    topic_id: int | None = None,
    options: list[str] | None = None,
    image_url: str | None = None,
    difficulty: str | None = None,
    usage_type: str | None = None,
    is_active: bool | None = None,
):
    question = get_question(db, question_id)
    if not question:
        return None

    if question_text is not None:
        question.question_text = question_text
    if question_type is not None:
        question.question_type = question_type
    if answer_key is not None:
        question.answer_key = answer_key
    if topic_id is not None:
        question.topic_id = topic_id
    if options is not None:
        question.options_json = json.dumps(_normalize_question_options(options)) if options else None
    if image_url is not None:
        question.image_url = image_url
    if difficulty is not None:
        question.difficulty = difficulty
    if usage_type is not None:
        question.usage_type = usage_type
    if is_active is not None:
        question.is_active = is_active

    db.add(question)
    db.commit()
    db.refresh(question)
    return _serialize_question_pool_item(question, include_answer_key=True)


def deactivate_question(db: Session, question_id: int):
    question = get_question(db, question_id)
    if not question:
        return None

    question.is_active = False
    db.add(question)
    db.commit()
    db.refresh(question)
    return _serialize_question_pool_item(question, include_answer_key=True)


def list_practice_questions(
    db: Session,
    topic_id: int | None = None,
    difficulty: str | None = None,
    limit: int = 20,
):
    safe_limit = max(1, min(int(limit or 20), 80))

    query = (
        db.query(models.Question)
        .filter(func.lower(models.Question.usage_type) == "practice")
        .filter(func.lower(models.Question.question_type) == "multiple_choice")
        .filter(models.Question.is_active == True)  # noqa: E712
    )

    if topic_id is not None:
        query = query.filter(models.Question.topic_id == topic_id)

    if difficulty:
        query = query.filter(func.lower(models.Question.difficulty) == difficulty.strip().lower())

    rows = query.order_by(models.Question.created_at.desc()).limit(safe_limit).all()
    return [_serialize_question_pool_item(row, include_answer_key=False) for row in rows]


def list_daily_practice_questions(db: Session, limit: int = DAILY_PRACTICE_COUNT):
    safe_limit = max(1, min(int(limit or DAILY_PRACTICE_COUNT), DAILY_PRACTICE_COUNT))

    active_questions = (
        db.query(models.Question)
        .filter(func.lower(models.Question.usage_type) == "practice")
        .filter(func.lower(models.Question.question_type) == "multiple_choice")
        .filter(models.Question.is_active == True)  # noqa: E712
        .all()
    )
    selected = random.sample(active_questions, min(safe_limit, len(active_questions)))
    print("Daily practice selected question ids:", [row.id for row in selected])
    return [_serialize_question_pool_item(row, include_answer_key=False) for row in selected]


def list_mixed_revision_questions(db: Session, limit: int = 12):
    safe_limit = max(4, min(int(limit or 12), 40))

    rows = (
        db.query(models.Question)
        .filter(func.lower(models.Question.usage_type) == "practice")
        .filter(func.lower(models.Question.question_type) == "multiple_choice")
        .filter(models.Question.is_active == True)  # noqa: E712
        .order_by(func.random())
        .limit(max(safe_limit * 6, safe_limit))
        .all()
    )

    if not rows:
        return []

    by_topic: dict[int | None, list[models.Question]] = {}
    for row in rows:
        topic_key = row.topic_id
        if topic_key not in by_topic:
            by_topic[topic_key] = []
        by_topic[topic_key].append(row)

    selected: list[models.Question] = []
    selected_ids: set[int] = set()

    # Pass 1: cover as many topics as possible.
    for topic_rows in by_topic.values():
        candidate = next((item for item in topic_rows if item.id not in selected_ids), None)
        if not candidate:
            continue
        selected.append(candidate)
        selected_ids.add(candidate.id)
        if len(selected) >= safe_limit:
            return [_serialize_question_pool_item(row, include_answer_key=False) for row in selected]

    # Pass 2: ensure difficulty variety (easy/medium/hard where possible).
    for difficulty in ["easy", "medium", "hard"]:
        candidate = next(
            (
                row
                for row in rows
                if row.id not in selected_ids and str(row.difficulty or "").strip().lower() == difficulty
            ),
            None,
        )
        if not candidate:
            continue
        selected.append(candidate)
        selected_ids.add(candidate.id)
        if len(selected) >= safe_limit:
            return [_serialize_question_pool_item(row, include_answer_key=False) for row in selected]

    # Pass 3: fill remaining slots randomly from the pool.
    for row in rows:
        if row.id in selected_ids:
            continue
        selected.append(row)
        selected_ids.add(row.id)
        if len(selected) >= safe_limit:
            break

    return [_serialize_question_pool_item(row, include_answer_key=False) for row in selected]


def evaluate_practice_answer(question: models.Question, selected_answer: str | None):
    options = _decode_question_options(getattr(question, "options_json", None))
    expected = resolve_correct_option_id(options, question.answer_key)
    received = str(selected_answer or "").strip().upper()
    if not options and expected in {"A", "B", "C", "D"}:
        return received == expected
    return bool(expected and received == expected)


def record_practice_attempt(
    db: Session,
    student_id: int,
    question_id: int,
    selected_answer: str | None,
    is_correct: bool,
):
    row = models.PracticeAttempt(
        student_id=student_id,
        question_id=question_id,
        selected_answer=_stringify_answer(selected_answer),
        is_correct=bool(is_correct),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def get_practice_summary_for_student(db: Session, student_id: int):
    attempts = (
        db.query(models.PracticeAttempt)
        .filter(models.PracticeAttempt.student_id == student_id)
        .all()
    )

    attempted_count = len(attempts)
    correct_count = sum(1 for attempt in attempts if attempt.is_correct)
    accuracy_percent = round((correct_count / attempted_count) * 100, 2) if attempted_count > 0 else 0.0

    topic_rows = (
        db.query(
            models.Question.topic_id,
            func.count(models.PracticeAttempt.id).label("attempted_count"),
            func.sum(case((models.PracticeAttempt.is_correct == True, 1), else_=0)).label("correct_count"),
        )
        .join(models.Question, models.Question.id == models.PracticeAttempt.question_id)
        .filter(models.PracticeAttempt.student_id == student_id)
        .group_by(models.Question.topic_id)
        .all()
    )

    topic_ids = [row.topic_id for row in topic_rows if row.topic_id is not None]
    topics_by_id = {}
    if topic_ids:
        topic_rows_full = db.query(models.Topic).filter(models.Topic.id.in_(topic_ids)).all()
        topics_by_id = {topic.id: topic for topic in topic_rows_full}

    topic_breakdown = []
    for row in topic_rows:
        attempted = int(row.attempted_count or 0)
        correct = int(row.correct_count or 0)
        topic = topics_by_id.get(row.topic_id)
        topic_data = _serialize_topic(topic)

        topic_breakdown.append(
            {
                "topic_id": topic_data["topic_id"],
                "topic_code": topic_data["topic_code"],
                "topic_name": topic_data["topic_name"],
                "attempted_count": attempted,
                "correct_count": correct,
                "accuracy_percent": round((correct / attempted) * 100, 2) if attempted > 0 else 0.0,
            }
        )

    topic_breakdown.sort(key=lambda item: item["attempted_count"], reverse=True)
    activity_dates = sorted({attempt.attempted_at for attempt in attempts if attempt.attempted_at})

    return {
        "attempted_count": attempted_count,
        "correct_count": correct_count,
        "accuracy_percent": accuracy_percent,
        "topic_breakdown": topic_breakdown,
        "activity_dates": activity_dates,
    }


def create_classroom(db: Session, name: str, teacher_id: int, class_code: str):
    c = models.Classroom(name=name, teacher_id=teacher_id, class_code=class_code)
    db.add(c)
    db.commit()
    db.refresh(c)
    return c


def list_classrooms_for_user(db: Session, user: models.User):
    role = (user.role or "").lower()

    if role == "teacher":
        rows = (
            db.query(models.Classroom, models.User)
            .outerjoin(models.User, models.User.id == models.Classroom.teacher_id)
            .filter(models.Classroom.teacher_id == user.id)
            .order_by(models.Classroom.created_at.desc())
            .all()
        )
        return [
            {
                "id": classroom.id,
                "name": classroom.name,
                "teacher_id": classroom.teacher_id,
                "teacher_name": _display_user_name(teacher),
                "class_code": classroom.class_code,
                "created_at": classroom.created_at,
            }
            for classroom, teacher in rows
        ]

    if role == "student":
        rows = (
            db.query(models.Classroom, models.ClassroomMember, models.User)
            .join(models.ClassroomMember, models.ClassroomMember.classroom_id == models.Classroom.id)
            .outerjoin(models.User, models.User.id == models.Classroom.teacher_id)
            .filter(models.ClassroomMember.student_id == user.id)
            .order_by(models.Classroom.created_at.desc())
            .all()
        )
        return [
            {
                "id": classroom.id,
                "name": classroom.name,
                "teacher_id": classroom.teacher_id,
                "teacher_name": _display_user_name(teacher),
                "class_code": classroom.class_code,
                "joined_at": membership.joined_at,
                "created_at": classroom.created_at,
            }
            for classroom, membership, teacher in rows
        ]

    # admins can inspect all classrooms
    rows = (
        db.query(models.Classroom, models.User)
        .outerjoin(models.User, models.User.id == models.Classroom.teacher_id)
        .order_by(models.Classroom.created_at.desc())
        .all()
    )
    return [
        {
            "id": classroom.id,
            "name": classroom.name,
            "teacher_id": classroom.teacher_id,
            "teacher_name": _display_user_name(teacher),
            "class_code": classroom.class_code,
            "created_at": classroom.created_at,
        }
        for classroom, teacher in rows
    ]


def list_classrooms_with_admin_summary(db: Session):
    rows = (
        db.query(
            models.Classroom,
            models.User,
            func.count(func.distinct(models.ClassroomMember.student_id)).label("student_count"),
            func.count(func.distinct(models.Quiz.id)).label("quiz_count"),
        )
        .join(models.User, models.User.id == models.Classroom.teacher_id)
        .outerjoin(models.ClassroomMember, models.ClassroomMember.classroom_id == models.Classroom.id)
        .outerjoin(models.Quiz, models.Quiz.classroom_id == models.Classroom.id)
        .group_by(models.Classroom.id, models.User.id)
        .order_by(models.Classroom.created_at.desc())
        .all()
    )

    result = []
    for classroom, teacher, student_count, quiz_count in rows:
        result.append(
            {
                "id": classroom.id,
                "name": classroom.name,
                "teacher_id": classroom.teacher_id,
                "teacher_name": _display_user_name(teacher),
                "class_code": classroom.class_code,
                "student_count": int(student_count or 0),
                "quiz_count": int(quiz_count or 0),
            }
        )

    return result


def delete_classroom_with_related_records(db: Session, classroom_id: int):
    classroom = get_classroom(db, classroom_id)
    if not classroom:
        return False

    quiz_ids = [quiz_id for (quiz_id,) in db.query(models.Quiz.id).filter(models.Quiz.classroom_id == classroom_id).all()]
    if quiz_ids:
        db.query(models.QuizSubmission).filter(models.QuizSubmission.quiz_id.in_(quiz_ids)).delete(synchronize_session=False)
        db.query(models.QuizAssignment).filter(models.QuizAssignment.quiz_id.in_(quiz_ids)).delete(synchronize_session=False)
        db.query(models.QuizQuestion).filter(models.QuizQuestion.quiz_id.in_(quiz_ids)).delete(synchronize_session=False)
        db.query(models.Quiz).filter(models.Quiz.id.in_(quiz_ids)).delete(synchronize_session=False)

    db.query(models.Announcement).filter(models.Announcement.classroom_id == classroom_id).delete(synchronize_session=False)
    db.query(models.ClassroomMember).filter(models.ClassroomMember.classroom_id == classroom_id).delete(synchronize_session=False)
    db.query(models.Classroom).filter(models.Classroom.id == classroom_id).delete(synchronize_session=False)
    db.commit()
    return True


def get_classroom(db: Session, classroom_id: int):
    return db.query(models.Classroom).filter(models.Classroom.id == classroom_id).first()


def get_classroom_by_code(db: Session, code: str):
    return db.query(models.Classroom).filter(models.Classroom.class_code == code).first()


def add_student_to_class(db: Session, classroom_id: int, student_id: int):
    exists = db.query(models.ClassroomMember).filter(models.ClassroomMember.classroom_id == classroom_id, models.ClassroomMember.student_id == student_id).first()
    if exists:
        return exists
    m = models.ClassroomMember(classroom_id=classroom_id, student_id=student_id)
    db.add(m)
    db.commit()
    db.refresh(m)
    return m


def list_students_in_class(db: Session, classroom_id: int):
    members = db.query(models.ClassroomMember).filter(models.ClassroomMember.classroom_id == classroom_id).all()
    student_ids = [m.student_id for m in members]
    return db.query(models.User).filter(models.User.id.in_(student_ids)).all()


def create_announcement(db: Session, classroom_id: int, teacher_id: int, title: str, content: str):
    a = models.Announcement(classroom_id=classroom_id, teacher_id=teacher_id, title=title, content=content)
    db.add(a)
    db.commit()
    db.refresh(a)
    return a


def list_announcements(db: Session, classroom_id: int):
    # Late-joining students should still see class-level announcements. Visibility is
    # based on the classroom membership, not the student's joined_at timestamp.
    return db.query(models.Announcement).filter(models.Announcement.classroom_id == classroom_id).order_by(models.Announcement.created_at.desc()).all()


def serialize_announcement(announcement: models.Announcement):
    return _serialize_announcement(announcement)


def create_quiz(
    db: Session,
    classroom_id: int,
    teacher_id: int,
    title: str,
    description: str | None = None,
    topic_id: int | None = None,
    due_date=None,
    time_limit_minutes: int | None = None,
):
    quiz = models.Quiz(
        classroom_id=classroom_id,
        teacher_id=teacher_id,
        title=title,
        description=description,
        topic_id=topic_id,
        due_date=due_date,
        time_limit_minutes=time_limit_minutes,
    )
    db.add(quiz)
    db.commit()
    db.refresh(quiz)
    return _serialize_quiz(quiz)


def get_quiz(db: Session, quiz_id: int):
    return db.query(models.Quiz).filter(models.Quiz.id == quiz_id).first()


def create_quiz_question(
    db: Session,
    quiz_id: int,
    question_text: str,
    created_by_id: int,
    question_id: int | None = None,
    topic_id: int | None = None,
    question_type: str = "text",
    options: list[str] | None = None,
    image_url: str | None = None,
    answer_key: str | None = None,
    explanation: str | None = None,
    marks: float = 1.0,
    difficulty: str = "medium",
):
    linked_question = None

    if question_id is not None:
        linked_question = get_question(db, question_id)
        if not linked_question:
            return None
    else:
        created_question = create_question(
            db,
            created_by_id=created_by_id,
            question_text=question_text,
            question_type=question_type,
            answer_key=answer_key or "",
            explanation=explanation,
            topic_id=topic_id,
            options=options,
            image_url=image_url,
            difficulty=difficulty,
            usage_type="quiz",
            is_active=True,
        )
        linked_question = get_question(db, created_question["id"])

    if not linked_question:
        return None

    selected_topic_id = topic_id if topic_id is not None else linked_question.topic_id
    options_json = linked_question.options_json

    q = models.QuizQuestion(
        quiz_id=quiz_id,
        question_id=linked_question.id,
        topic_id=selected_topic_id,
        question_text=linked_question.question_text,
        question_type=linked_question.question_type,
        options_json=options_json,
        image_url=linked_question.image_url,
        answer_key=linked_question.answer_key,
        marks=marks,
    )
    db.add(q)
    db.commit()
    db.refresh(q)
    return _serialize_quiz_question(q)


def list_quiz_questions(db: Session, quiz_id: int):
    rows = (
        db.query(models.QuizQuestion)
        .filter(models.QuizQuestion.quiz_id == quiz_id)
        .filter(func.lower(models.QuizQuestion.question_type) == "multiple_choice")
        .order_by(models.QuizQuestion.id.asc())
        .all()
    )
    return [_serialize_quiz_question(row) for row in rows]


def assign_quiz_to_classroom(db: Session, quiz_id: int, classroom_id: int):
    students = list_students_in_class(db, classroom_id)
    assigned_count = 0

    for student in students:
        exists = (
            db.query(models.QuizAssignment)
            .filter(models.QuizAssignment.quiz_id == quiz_id, models.QuizAssignment.student_id == student.id)
            .first()
        )
        if exists:
            continue

        assignment = models.QuizAssignment(quiz_id=quiz_id, student_id=student.id)
        db.add(assignment)
        assigned_count += 1

    db.commit()
    return assigned_count


def is_quiz_assigned_to_student(db: Session, quiz_id: int, student_id: int):
    return (
        db.query(models.QuizAssignment)
        .filter(models.QuizAssignment.quiz_id == quiz_id, models.QuizAssignment.student_id == student_id)
        .first()
        is not None
    )


def get_quiz_assignment(db: Session, quiz_id: int, student_id: int):
    return (
        db.query(models.QuizAssignment)
        .filter(models.QuizAssignment.quiz_id == quiz_id, models.QuizAssignment.student_id == student_id)
        .first()
    )


def list_assigned_quizzes_for_student(db: Session, student_id: int):
    rows = (
        db.query(models.QuizAssignment, models.Quiz, models.QuizSubmission, models.Classroom)
        .join(models.Quiz, models.QuizAssignment.quiz_id == models.Quiz.id)
        .join(models.Classroom, models.Classroom.id == models.Quiz.classroom_id)
        .outerjoin(
            models.QuizSubmission,
            (models.QuizSubmission.quiz_id == models.Quiz.id)
            & (models.QuizSubmission.student_id == student_id),
        )
        .filter(models.QuizAssignment.student_id == student_id)
        .order_by(models.QuizAssignment.assigned_at.desc())
        .all()
    )

    quiz_ids = [quiz.id for _assignment, quiz, _submission, _classroom in rows]
    question_count_map = {}
    if quiz_ids:
        question_rows = (
            db.query(models.QuizQuestion.quiz_id, func.count(models.QuizQuestion.id))
            .filter(models.QuizQuestion.quiz_id.in_(quiz_ids))
            .group_by(models.QuizQuestion.quiz_id)
            .all()
        )
        question_count_map = {quiz_id: int(count) for quiz_id, count in question_rows}

    result = []
    scores_changed = False
    for assignment, quiz, submission, classroom in rows:
        question_count = question_count_map.get(quiz.id, 0)
        if question_count > 0:
            estimated_duration_minutes = max(5, round((question_count * 3) / 5) * 5)
        else:
            estimated_duration_minutes = 15

        configured_time_limit = quiz.time_limit_minutes if quiz.time_limit_minutes and quiz.time_limit_minutes > 0 else None
        if configured_time_limit:
            estimated_duration_minutes = configured_time_limit

        submission_score = submission.score if submission else None
        submission_correct_count = None
        submission_total_questions = question_count if submission else None
        submission_answers_count = None
        if submission:
            submission_questions = list_quiz_questions(db, quiz.id)
            submission_answers = _decode_answers_json(submission.answers_json)
            submission_answers_count = len(submission_answers or {})
            _, submission_correct_count = _build_submission_question_reviews(
                submission_questions,
                submission_answers,
            )
            recalculated_score = _calculate_submission_score(db, quiz.id, submission_answers)
            if recalculated_score is not None:
                submission_score = recalculated_score
                if submission.score != recalculated_score:
                    submission.score = recalculated_score
                    db.add(submission)
                    scores_changed = True

        result.append(
            {
                **_serialize_topic(quiz.topic),
                "quiz_id": quiz.id,
                "classroom_id": quiz.classroom_id,
                "classroom_name": classroom.name if classroom else None,
                "teacher_id": quiz.teacher_id,
                "title": quiz.title,
                "description": quiz.description,
                "due_date": quiz.due_date,
                "time_limit_minutes": configured_time_limit,
                "assigned_at": assignment.assigned_at,
                "question_count": question_count,
                "estimated_duration_minutes": estimated_duration_minutes,
                "submission_id": submission.id if submission else None,
                "submission_score": submission_score,
                "submission_correct_count": submission_correct_count,
                "submission_total_questions": submission_total_questions,
                "submission_answers_count": submission_answers_count,
                "submission_submitted_at": submission.submitted_at if submission else None,
            }
        )
    if scores_changed:
        db.commit()
    return result


def build_student_quiz_attempt(db: Session, quiz_id: int, student_id: int):
    quiz = get_quiz(db, quiz_id)
    if not quiz:
        return None

    assignment = get_quiz_assignment(db, quiz_id, student_id)
    if not assignment:
        return None

    now = datetime.utcnow()
    time_limit_minutes = quiz.time_limit_minutes if quiz.time_limit_minutes and quiz.time_limit_minutes > 0 else None
    time_left_seconds = None

    if time_limit_minutes:
        if not assignment.attempt_started_at:
            assignment.attempt_started_at = now
            db.add(assignment)
            db.commit()
            db.refresh(assignment)

        started_at = assignment.attempt_started_at
        expires_at = started_at + timedelta(minutes=time_limit_minutes)
        time_left_seconds = max(0, int((expires_at - now).total_seconds()))
    else:
        started_at = assignment.attempt_started_at or now
        expires_at = None

    questions = list_quiz_questions(db, quiz_id)
    attempt_questions = []
    for item in questions:
        attempt_questions.append(
            {
                "id": item["id"],
                "question_id": item.get("question_id"),
                "topic_id": item["topic_id"],
                "topic_code": item["topic_code"],
                "topic_name": item["topic_name"],
                "question_text": item["question_text"],
                "question_type": item["question_type"],
                "options": item["options"],
                "image_url": item["image_url"],
                "marks": item["marks"],
            }
        )

    return {
        "quiz_id": quiz.id,
        "title": quiz.title,
        "description": quiz.description,
        "due_date": quiz.due_date,
        "time_limit_minutes": time_limit_minutes,
        "time_left_seconds": time_left_seconds,
        "started_at": started_at,
        "expires_at": expires_at,
        "questions": attempt_questions,
    }


def list_quizzes_for_classroom(db: Session, classroom_id: int):
    # Quizzes are class-level content, so a student joining later should still see
    # historically created quizzes for the same classroom, regardless of joined_at.
    return (
        db.query(models.Quiz)
        .filter(models.Quiz.classroom_id == classroom_id)
        .order_by(models.Quiz.created_at.desc())
        .all()
    )


def list_classroom_timeline_events(db: Session, classroom_id: int):
    announcements = list_announcements(db, classroom_id)
    quizzes = list_quizzes_for_classroom(db, classroom_id)

    events = []
    for ann in announcements:
        events.append(
            {
                "event_type": "announcement",
                "source_id": ann.id,
                "title": ann.title,
                "description": ann.content,
                "author_name": _display_user_name(ann.teacher),
                "created_at": ann.created_at,
                "due_date": None,
            }
        )

    for quiz in quizzes:
        description = quiz.description
        if quiz.time_limit_minutes and quiz.time_limit_minutes > 0:
            timer_text = f"Time limit: {quiz.time_limit_minutes} mins"
            description = f"{description} | {timer_text}" if description else timer_text

        topic_data = _serialize_topic(quiz.topic)

        events.append(
            {
                "event_type": "quiz",
                "source_id": quiz.id,
                "title": quiz.title,
                "description": description,
                "author_name": _display_user_name(quiz.teacher),
                "topic_id": topic_data["topic_id"],
                "topic_code": topic_data["topic_code"],
                "topic_name": topic_data["topic_name"],
                "created_at": quiz.created_at,
                "due_date": quiz.due_date,
            }
        )

    events.sort(key=lambda item: item["created_at"], reverse=True)
    return events


def create_or_update_quiz_submission(db: Session, quiz_id: int, student_id: int, answers: dict | None = None):
    answers_json = json.dumps(answers) if answers is not None else None
    score = _calculate_submission_score(db, quiz_id, answers)

    existing = (
        db.query(models.QuizSubmission)
        .filter(models.QuizSubmission.quiz_id == quiz_id, models.QuizSubmission.student_id == student_id)
        .first()
    )

    if existing:
        existing.answers_json = answers_json
        existing.score = score
        existing.submitted_at = datetime.utcnow()
        db.add(existing)
        db.commit()
        db.refresh(existing)
        return existing

    submission = models.QuizSubmission(
        quiz_id=quiz_id,
        student_id=student_id,
        answers_json=answers_json,
        score=score,
    )
    db.add(submission)
    db.commit()
    db.refresh(submission)
    return submission


def list_quiz_submissions_by_quiz(db: Session, quiz_id: int):
    return (
        db.query(models.QuizSubmission)
        .filter(models.QuizSubmission.quiz_id == quiz_id)
        .order_by(models.QuizSubmission.submitted_at.desc())
        .all()
    )


def list_teacher_quizzes(db: Session, teacher_id: int, include_all: bool = False):
    query = db.query(models.Quiz)
    if not include_all:
        query = query.filter(models.Quiz.teacher_id == teacher_id)

    quizzes = query.order_by(models.Quiz.created_at.desc()).all()
    result = []

    for quiz in quizzes:
        assigned_count = (
            db.query(func.count(models.QuizAssignment.id))
            .filter(models.QuizAssignment.quiz_id == quiz.id)
            .scalar()
            or 0
        )
        submission_count = (
            db.query(func.count(models.QuizSubmission.id))
            .filter(models.QuizSubmission.quiz_id == quiz.id)
            .scalar()
            or 0
        )
        average_score = (
            db.query(func.avg(models.QuizSubmission.score))
            .filter(models.QuizSubmission.quiz_id == quiz.id, models.QuizSubmission.score.isnot(None))
            .scalar()
        )

        topic_data = _serialize_topic(quiz.topic)
        result.append(
            {
                "quiz_id": quiz.id,
                "title": quiz.title,
                "classroom_id": quiz.classroom_id,
                "classroom_name": quiz.classroom.name if quiz.classroom else None,
                "topic_id": topic_data["topic_id"],
                "topic_code": topic_data["topic_code"],
                "topic_name": topic_data["topic_name"],
                "due_date": quiz.due_date,
                "created_at": quiz.created_at,
                "assigned_count": int(assigned_count),
                "submission_count": int(submission_count),
                "average_score": float(average_score) if average_score is not None else None,
            }
        )

    return result


def list_teacher_quiz_submissions(db: Session, quiz_id: int):
    rows = (
        db.query(models.QuizSubmission, models.User, models.Quiz, models.Classroom)
        .join(models.User, models.User.id == models.QuizSubmission.student_id)
        .join(models.Quiz, models.Quiz.id == models.QuizSubmission.quiz_id)
        .join(models.Classroom, models.Classroom.id == models.Quiz.classroom_id)
        .filter(models.QuizSubmission.quiz_id == quiz_id)
        .order_by(models.QuizSubmission.submitted_at.desc())
        .all()
    )

    result = []
    for submission, student, quiz, classroom in rows:
        result.append(
            {
                "id": submission.id,
                "quiz_id": submission.quiz_id,
                "student_id": submission.student_id,
                "student_name": _display_user_name(student),
                "answers_json": submission.answers_json,
                "answers": _decode_answers_json(submission.answers_json),
                "score": submission.score,
                "submitted_at": submission.submitted_at,
                "quiz_title": quiz.title,
                "classroom_id": classroom.id,
                "classroom_name": classroom.name,
            }
        )

    return result


def get_student_quiz_review(db: Session, quiz_id: int, student_id: int):
    quiz = get_quiz(db, quiz_id)
    if not quiz:
        return None

    assignment = get_quiz_assignment(db, quiz_id, student_id)
    if not assignment:
        return None

    submission = (
        db.query(models.QuizSubmission)
        .filter(models.QuizSubmission.quiz_id == quiz_id, models.QuizSubmission.student_id == student_id)
        .first()
    )
    if not submission:
        return None

    questions = list_quiz_questions(db, quiz_id)
    answers = _decode_answers_json(submission.answers_json)
    question_reviews, correct_count = _build_submission_question_reviews(questions, answers)
    recalculated_score = _calculate_submission_score(db, quiz_id, answers)
    if recalculated_score is not None and submission.score != recalculated_score:
        submission.score = recalculated_score
        db.add(submission)
        db.commit()

    topic_data = _serialize_topic(quiz.topic)

    return {
        "quiz_id": quiz.id,
        "title": quiz.title,
        "classroom_id": quiz.classroom_id,
        "classroom_name": quiz.classroom.name if quiz.classroom else None,
        "topic_id": topic_data["topic_id"],
        "topic_code": topic_data["topic_code"],
        "topic_name": topic_data["topic_name"],
        "submitted_at": submission.submitted_at,
        "started_at": assignment.attempt_started_at,
        "time_used_seconds": _compute_time_used_seconds(assignment.attempt_started_at, submission.submitted_at),
        "score": recalculated_score if recalculated_score is not None else submission.score,
        "total_questions": len(question_reviews),
        "correct_count": correct_count,
        "questions": question_reviews,
    }


def get_teacher_quiz_detail(db: Session, quiz_id: int):
    quiz = get_quiz(db, quiz_id)
    if not quiz:
        return None

    questions = list_quiz_questions(db, quiz_id)
    question_rows = [
        {
            "id": question["id"],
            "question_text": question["question_text"],
            "question_type": question["question_type"],
            "options": question["options"],
            "image_url": question["image_url"],
            "marks": float(question.get("marks") or 0),
            "correct_option_id": question.get("correct_option_id"),
            "correct_answer": _stringify_answer(question.get("answer_key")),
        }
        for question in questions
    ]

    assignment_rows = (
        db.query(models.QuizAssignment, models.User)
        .join(models.User, models.User.id == models.QuizAssignment.student_id)
        .filter(models.QuizAssignment.quiz_id == quiz_id)
        .order_by(models.User.full_name.asc(), models.User.email.asc())
        .all()
    )

    submission_rows = (
        db.query(models.QuizSubmission)
        .filter(models.QuizSubmission.quiz_id == quiz_id)
        .all()
    )
    submissions_by_student = {submission.student_id: submission for submission in submission_rows}

    completed_students = []
    pending_students = []

    for assignment, student in assignment_rows:
        submission = submissions_by_student.get(student.id)
        base_row = {
            "student_id": student.id,
            "student_name": _display_user_name(student),
            "submission_id": submission.id if submission else None,
            "submitted_at": submission.submitted_at if submission else None,
            "score": submission.score if submission else None,
            "status": "completed" if submission else "pending",
        }
        if submission:
            completed_students.append(base_row)
        else:
            pending_students.append(base_row)

    completed_students.sort(key=lambda item: item.get("submitted_at") or datetime.min, reverse=True)
    pending_students.sort(key=lambda item: (item.get("student_name") or "").lower())

    average_score = (
        db.query(func.avg(models.QuizSubmission.score))
        .filter(models.QuizSubmission.quiz_id == quiz_id, models.QuizSubmission.score.isnot(None))
        .scalar()
    )

    return {
        "quiz_id": quiz.id,
        "title": quiz.title,
        "description": quiz.description,
        "classroom_id": quiz.classroom_id,
        "classroom_name": quiz.classroom.name if quiz.classroom else None,
        "due_date": quiz.due_date,
        "created_at": quiz.created_at,
        "time_limit_minutes": quiz.time_limit_minutes,
        "assigned_count": len(assignment_rows),
        "submission_count": len(completed_students),
        "average_score": float(average_score) if average_score is not None else None,
        "questions": question_rows,
        "completed_students": completed_students,
        "pending_students": pending_students,
    }


def get_teacher_student_quiz_review(db: Session, quiz_id: int, student_id: int):
    quiz = get_quiz(db, quiz_id)
    if not quiz:
        return None

    assignment = get_quiz_assignment(db, quiz_id, student_id)
    if not assignment:
        return None

    submission = (
        db.query(models.QuizSubmission)
        .filter(models.QuizSubmission.quiz_id == quiz_id, models.QuizSubmission.student_id == student_id)
        .first()
    )
    if not submission:
        return None

    student = db.query(models.User).filter(models.User.id == student_id).first()

    questions = list_quiz_questions(db, quiz_id)

    answers = _decode_answers_json(submission.answers_json)
    question_reviews, correct_count = _build_submission_question_reviews(questions, answers)

    return {
        "quiz_id": quiz.id,
        "title": quiz.title,
        "classroom_id": quiz.classroom_id,
        "classroom_name": quiz.classroom.name if quiz.classroom else None,
        "student_id": student_id,
        "student_name": _display_user_name(student),
        "submitted_at": submission.submitted_at,
        "started_at": assignment.attempt_started_at,
        "time_used_seconds": _compute_time_used_seconds(assignment.attempt_started_at, submission.submitted_at),
        "score": submission.score,
        "total_questions": len(question_reviews),
        "correct_count": correct_count,
        "questions": question_reviews,
    }


def create_community_post(
    db: Session,
    student_id: int,
    topic_id: int | None,
    title: str,
    content: str,
    image_url: str | None = None,
):
    post = models.CommunityPost(
        student_id=student_id,
        topic_id=topic_id,
        title=title,
        content=content,
        image_url=image_url,
    )
    db.add(post)
    db.commit()
    db.refresh(post)
    return _serialize_community_post(post)


def create_teacher_resource(
    db: Session,
    teacher_id: int,
    title: str,
    resource_type: str,
    description: str | None = None,
    classroom_id: int | None = None,
    topic_id: int | None = None,
    url: str | None = None,
    file_path: str | None = None,
    original_filename: str | None = None,
    mime_type: str | None = None,
    file_size: int | None = None,
):
    row = models.TeacherResource(
        teacher_id=teacher_id,
        classroom_id=classroom_id,
        topic_id=topic_id,
        title=title,
        description=description,
        resource_type=resource_type,
        url=url,
        file_path=file_path,
        original_filename=original_filename,
        mime_type=mime_type,
        file_size=file_size,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _serialize_teacher_resource(row)


def get_teacher_resource(db: Session, resource_id: int):
    return db.query(models.TeacherResource).filter(models.TeacherResource.id == resource_id).first()


def list_teacher_resources(
    db: Session,
    teacher_id: int,
    topic_id: int | None = None,
    classroom_id: int | None = None,
    include_all: bool = False,
):
    query = db.query(models.TeacherResource)
    if not include_all:
        query = (
            query
            .join(models.Classroom, models.Classroom.id == models.TeacherResource.classroom_id)
            .filter(
                models.TeacherResource.teacher_id == teacher_id,
                models.Classroom.teacher_id == teacher_id,
            )
        )
    if topic_id is not None:
        query = query.filter(models.TeacherResource.topic_id == topic_id)
    if classroom_id is not None:
        query = query.filter(models.TeacherResource.classroom_id == classroom_id)

    rows = query.order_by(models.TeacherResource.created_at.desc()).all()
    return [_serialize_teacher_resource(row) for row in rows]


def list_student_visible_resources(
    db: Session,
    student_id: int,
    topic_id: int | None = None,
):
    classroom_ids = [
        classroom_id
        for (classroom_id,) in (
            db.query(models.ClassroomMember.classroom_id)
            .filter(models.ClassroomMember.student_id == student_id)
            .all()
        )
    ]

    query = db.query(models.TeacherResource)
    if topic_id is not None:
        query = query.filter(models.TeacherResource.topic_id == topic_id)

    if not classroom_ids:
        return []

    query = query.filter(models.TeacherResource.classroom_id.in_(classroom_ids))

    rows = query.order_by(models.TeacherResource.created_at.desc()).all()
    return [_serialize_teacher_resource(row) for row in rows]


def delete_teacher_resource(db: Session, resource_id: int):
    row = get_teacher_resource(db, resource_id)
    if not row:
        return False

    db.query(models.TeacherResource).filter(models.TeacherResource.id == resource_id).delete(synchronize_session=False)
    db.commit()
    return True


def get_community_post(db: Session, post_id: int):
    return db.query(models.CommunityPost).filter(models.CommunityPost.id == post_id).first()


def list_community_comments(db: Session, post_id: int):
    rows = (
        db.query(models.CommunityComment)
        .filter(models.CommunityComment.post_id == post_id)
        .order_by(models.CommunityComment.created_at.asc())
        .all()
    )
    return [_serialize_community_comment(item) for item in rows]


def list_community_posts(db: Session, topic_id: int | None = None):
    query = db.query(models.CommunityPost)
    if topic_id is not None:
        query = query.filter(models.CommunityPost.topic_id == topic_id)
    posts = query.order_by(models.CommunityPost.created_at.desc()).all()
    return [_serialize_community_post(item) for item in posts]


def search_community_posts(db: Session, keyword: str):
    like = f"%{keyword.lower()}%"
    rows = (
        db.query(models.CommunityPost)
        .filter(
            or_(
                func.lower(models.CommunityPost.title).like(like),
                func.lower(models.CommunityPost.content).like(like),
            )
        )
        .order_by(models.CommunityPost.created_at.desc())
        .all()
    )
    return [_serialize_community_post(item) for item in rows]


def serialize_community_post(post: models.CommunityPost):
    return _serialize_community_post(post)


def create_community_comment(db: Session, post_id: int, user_id: int, content: str):
    comment = models.CommunityComment(post_id=post_id, user_id=user_id, content=content)
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return _serialize_community_comment(comment)


def get_community_comment(db: Session, comment_id: int):
    return db.query(models.CommunityComment).filter(models.CommunityComment.id == comment_id).first()


class CommunityPostAlreadySolvedError(Exception):
    pass


def mark_community_post_solved(db: Session, post_id: int, comment_id: int):
    post = get_community_post(db, post_id)
    if not post:
        return None

    if post.solved_comment_id is not None:
        raise CommunityPostAlreadySolvedError()

    updated_count = (
        db.query(models.CommunityPost)
        .filter(
            models.CommunityPost.id == post_id,
            models.CommunityPost.solved_comment_id.is_(None),
        )
        .update(
            {models.CommunityPost.solved_comment_id: comment_id},
            synchronize_session=False,
        )
    )
    if updated_count != 1:
        raise CommunityPostAlreadySolvedError()

    db.commit()
    updated_post = get_community_post(db, post_id)
    return _serialize_community_post(updated_post)


def verify_community_comment(db: Session, comment_id: int):
    comment = get_community_comment(db, comment_id)
    if not comment:
        return None
    comment.is_teacher_verified = True
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return _serialize_community_comment(comment)


def delete_community_comment(db: Session, comment_id: int):
    comment = get_community_comment(db, comment_id)
    if not comment:
        return False

    db.query(models.CommunityPost).filter(models.CommunityPost.solved_comment_id == comment.id).update(
        {models.CommunityPost.solved_comment_id: None},
        synchronize_session=False,
    )
    db.query(models.CommunityComment).filter(models.CommunityComment.id == comment_id).delete(synchronize_session=False)
    db.commit()
    return True


def delete_community_post(db: Session, post_id: int):
    post = get_community_post(db, post_id)
    if not post:
        return False

    db.query(models.CommunityComment).filter(models.CommunityComment.post_id == post_id).delete(synchronize_session=False)
    db.query(models.CommunityPost).filter(models.CommunityPost.id == post_id).delete(synchronize_session=False)
    db.commit()
    return True
