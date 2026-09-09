from types import SimpleNamespace
import json

from app import crud
from app.practice_bank import load_supplied_practice_bank


def test_practice_grading_compares_option_ids_only():
    question = SimpleNamespace(answer_key="B")

    assert crud.evaluate_practice_answer(question, "B") is True
    assert crud.evaluate_practice_answer(question, "A") is False
    assert crud.evaluate_practice_answer(question, "the correct answer text") is False


def test_legacy_open_ended_answer_is_not_accepted():
    question = SimpleNamespace(answer_key="x = 0 and x = 1")

    assert crud.evaluate_practice_answer(question, "x = 0 and x = 1") is False


def test_legacy_mcq_text_answer_resolves_to_option_id():
    question = SimpleNamespace(
        answer_key="10",
        options_json=json.dumps(["6", "10", "12", "15"]),
    )

    assert crud.resolve_correct_option_id(
        crud._decode_question_options(question.options_json), question.answer_key
    ) == "B"
    assert crud.evaluate_practice_answer(question, "B") is True
    assert crud.evaluate_practice_answer(question, "C") is False


def test_legacy_pi_question_text_answer_resolves_to_option_id():
    question = SimpleNamespace(
        answer_key="60",
        options_json=json.dumps(["30°", "45°", "60°", "90°"]),
    )

    assert crud.resolve_correct_option_id(
        crud._decode_question_options(question.options_json), question.answer_key
    ) == "C"
    assert crud.evaluate_practice_answer(question, "C") is True


def test_supplied_bank_has_valid_mcq_coverage_for_all_topics():
    bank = load_supplied_practice_bank()
    topic_counts = {}
    for question in bank:
        topic_counts[question["topic_code"]] = topic_counts.get(question["topic_code"], 0) + 1
        assert question["question_type"] == "multiple_choice"
        assert len(question["options"]) == 4
        assert question["answer_key"] in {"A", "B", "C", "D"}

    assert len(bank) == 108
    assert len(topic_counts) == 18
    assert min(topic_counts.values()) == 6
