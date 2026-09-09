"""Loader and validator for the supplied SPM Additional Mathematics MCQ bank."""

import json
import re
from pathlib import Path

from .topic_catalog import TOPIC_ROWS

BANK_PATH = Path(__file__).resolve().parents[2] / "practice_question_bank_spm_addmath_mcq.json"

TOPIC_ID_ALIASES = {
    "form4-solution-triangles": "F4_AM_CH09_SOLUTION_OF_TRIANGLES",
    "form4-index-numbers": "F4_AM_CH10_INDEX_NUMBER",
    "form5-permutation-combination": "F5_AM_CH04_PERMUTATION_AND_COMBINATION",
    "form5-kinematics": "F5_AM_CH08_KINEMATICS_OF_LINEAR_MOTION",
}


def _topic_id_to_code(topic_id):
    slug = str(topic_id or "").strip().lower()
    if slug in TOPIC_ID_ALIASES:
        return TOPIC_ID_ALIASES[slug]
    form_prefix = "F4_AM_" if slug.startswith("form4-") else "F5_AM_"
    chapter_slug = slug.split("-", 1)[1] if "-" in slug else slug
    return f"{form_prefix}{chapter_slug.replace('-', '_').upper()}"


def _topic_metadata_to_code(question):
    form_match = re.search(r"\d+", str(question.get("form") or ""))
    chapter_match = re.search(r"\d+", str(question.get("chapter") or ""))
    if form_match and chapter_match:
        form_level = int(form_match.group())
        chapter_number = int(chapter_match.group())
        for row in TOPIC_ROWS:
            if row["form_level"] == form_level and row["chapter_number"] == chapter_number:
                return row["code"]
    return _topic_id_to_code(question.get("topicId"))


def load_supplied_practice_bank():
    with BANK_PATH.open("r", encoding="utf-8") as source:
        payload = json.load(source)

    questions = payload.get("questions") if isinstance(payload, dict) else None
    if not isinstance(questions, list):
        raise ValueError("Practice question bank must contain a questions list")

    topic_codes = {row["code"] for row in TOPIC_ROWS}
    normalized = []
    for question in questions:
        if not isinstance(question, dict) or question.get("question_type") != "multiple_choice":
            continue

        topic_code = _topic_metadata_to_code(question)
        options = question.get("options")
        correct_option_id = str(question.get("correctOptionId") or "").strip().upper()
        if (
            topic_code not in topic_codes
            or not str(question.get("question") or "").strip()
            or not isinstance(options, list)
            or len(options) != 4
            or correct_option_id not in {"A", "B", "C", "D"}
            or any(not isinstance(option, dict) or not str(option.get("text") or "").strip() for option in options)
        ):
            continue

        normalized.append({
            "external_id": str(question.get("id") or "").strip(),
            "topic_code": topic_code,
            "question_text": str(question["question"]).strip(),
            "question_type": "multiple_choice",
            "options": options,
            "answer_key": correct_option_id,
            "explanation": str(question.get("explanation") or "").strip() or None,
            "difficulty": str(question.get("difficulty") or "medium").strip().lower(),
            "skill": str(question.get("skill") or "").strip() or None,
        })

    if len(normalized) != len(questions):
        raise ValueError(f"Practice question bank contains {len(questions) - len(normalized)} invalid questions")
    return normalized


def build_syllabus_practice_bank():
    return load_supplied_practice_bank()
