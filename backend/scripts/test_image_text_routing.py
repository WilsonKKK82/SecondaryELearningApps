"""Test image/text routing with deterministic text and image model callers.

Run from the repository root:
    python -m backend.scripts.test_image_text_routing
"""
from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from backend.app.ai_pipeline import run_ai_pipeline

OUTPUT_PATH = REPO_ROOT / "backend" / "test_outputs" / "image_text_routing_test_results_v2.json"
MARKDOWN_OUTPUT_PATH = REPO_ROOT / "backend" / "test_outputs" / "image_text_routing_test_results_v2.md"
RELATED_IMAGE = b"related-math-question-image"
UNRELATED_IMAGE = b"unrelated-landscape-image"

CASES = [
    {
        "query": "Explain Pythagoras theorem",
        "image": None,
        "expected": {"status": "success", "mode": "concept_explanation", "image_used": False},
    },
    {
        "query": "Solve 2x + 5 = 15",
        "image": None,
        "expected": {"status": "success", "mode": "text_math_tutor", "image_used": False},
    },
    {
        "query": "Explain Pythagoras theorem",
        "image": UNRELATED_IMAGE,
        "expected": {"status": "success", "mode": "concept_explanation", "image_used": False},
    },
    {
        "query": "Solve this question",
        "image": RELATED_IMAGE,
        "expected": {"status": "success", "mode": "image_vqa_tutor", "image_used": True},
    },
    {
        "query": "Solve this question",
        "image": UNRELATED_IMAGE,
        "expected": {"status": "clarification_required", "mode": "image_vqa_tutor", "image_used": False},
    },
    {
        "query": "Solve this question",
        "image": None,
        "expected": {"status": "clarification_required", "mode": "clarification_required", "image_used": False},
    },
    {
        "query": "How was the day today?",
        "image": None,
        "expected": {"status": "blocked", "mode": "text_math_tutor", "image_used": False},
    },
]


def text_model_caller(prompt: str) -> str:
    """Return model-shaped text responses for intent, rewrite, answer, and QA stages."""
    if "Classify the student's query" in prompt:
        query = prompt.split('Student query:', 1)[-1].lower()
        if "how was the day" in query:
            return '{"allowed": false, "category": "irrelevant", "confidence": 1, "reason": "Not mathematics.", "detected_topic": "Unknown"}'
        if "pythagoras" in query:
            return '{"allowed": true, "category": "math_concept", "confidence": 1, "reason": "Geometry concept.", "detected_topic": "Geometry"}'
        if "solve this question" in query:
            return '{"allowed": true, "category": "image_math_question", "confidence": 1, "reason": "The query refers to an image question.", "detected_topic": "Algebra"}'
        return '{"allowed": true, "category": "math_question", "confidence": 1, "reason": "Mathematics problem.", "detected_topic": "Algebra"}'
    if "Rewrite this valid mathematics query" in prompt:
        query = prompt.split("Query:", 1)[-1].strip()
        return json.dumps({
            "valid": True,
            "original_query": query,
            "rewritten_query": query,
            "detected_topic": "Geometry" if "Pythagoras" in query else "Algebra",
            "difficulty": "easy",
            "errors": [],
        })
    if "Review this answer" in prompt:
        return '{"valid": true, "is_acceptable": true, "issues": [], "suggested_fix": ""}'
    if "2x + 5 = 15" in prompt:
        return "1. Subtract 5: $2x=10$. 2. Divide by 2. **Final answer:** $x = 5$."
    if "Pythagoras" in prompt or "Pythagorean" in prompt:
        return """## What the theorem is
The Pythagorean theorem applies to a right-angled triangle.

## Formula
$$a^2 + b^2 = c^2$$

Here, $a$ and $b$ are the two shorter legs, while $c$ is the hypotenuse opposite the $90^\\circ$ angle.

It can be used when a triangle has a right angle and two side lengths are known. For example, if $a=3$ and $b=4$, then $c^2=3^2+4^2=25$, so $c=5$.

**Summary:** In a right-angled triangle, the squares of the legs add to the square of the hypotenuse."""
    return "1. Apply the appropriate formula. 2. Show the working clearly. **Final answer:** The result is complete."


def image_model_caller(image_bytes: bytes, mime_type: str, prompt: str) -> str:
    """Return image relevance or answer responses for the routing test."""
    if "Inspect the uploaded image" in prompt:
        if image_bytes == RELATED_IMAGE:
            return '{"query_references_image": true, "image_related_to_query": true, "image_summary": "A clear mathematics question.", "decision": "use_image", "reason": "The image contains the requested question."}'
        return '{"query_references_image": true, "image_related_to_query": false, "image_summary": "An unrelated landscape.", "decision": "reject_unrelated_image", "reason": "The uploaded image is unrelated."}'
    return "1. Read the values from the diagram. **Final answer:** The image question is solved."


def _notes(result: dict[str, Any]) -> str:
    errors = result.get("errors") or []
    if errors:
        return " ".join(str(error) for error in errors)
    if result.get("image_usage", {}).get("used"):
        return "related image used"
    if result.get("status") == "clarification_required":
        return str(result.get("clarification") or "clarification requested")
    if result.get("image_usage", {}).get("reason"):
        return str(result["image_usage"]["reason"])
    return "ok"


def main() -> None:
    generated_at = datetime.now(timezone.utc).isoformat()
    output_results: list[dict[str, Any]] = []
    for test_number, case in enumerate(CASES, start=1):
        image = case["image"]
        pipeline_output = run_ai_pipeline(
            case["query"],
            text_model_caller,
            vqa_model_caller=image_model_caller if image else None,
            image_bytes=image,
            mime_type="image/jpeg" if image else None,
        )
        image_usage = pipeline_output.get("image_usage", {})
        mode = pipeline_output.get("mode")
        actual = {
            "status": pipeline_output.get("status"),
            "mode": mode,
            "image_used": image_usage.get("used", False),
        }
        expected = case["expected"]
        checks = {
            "status": actual["status"] == expected["status"],
            "mode": actual["mode"] == expected["mode"],
            "image_used": actual["image_used"] == expected["image_used"],
        }
        if test_number == 2:
            checks["answer_contains_x_equals_5"] = "x = 5" in str(pipeline_output.get("answer") or "")
        if test_number == 3:
            checks["mentions_image_not_used"] = "image was not used" in str(pipeline_output.get("answer") or "").lower()
        if test_number in {1, 3}:
            answer_text = str(pipeline_output.get("answer") or "").lower()
            checks["contains_teaching_content"] = all(
                phrase in answer_text
                for phrase in ("theorem", "formula", "a^2 + b^2 = c^2", "hypotenuse", "example")
            )
        if test_number in {5, 6}:
            checks["requests_related_image_or_text"] = any(
                phrase in str(pipeline_output.get("clarification") or "").lower()
                for phrase in ("clearer", "related", "full question", "text")
            )
        output_results.append({
            "test_number": test_number,
            "input_query": case["query"],
            "has_image": image is not None,
            "expected": expected,
            "actual": actual,
            "checks": checks,
            "pipeline_output": pipeline_output,
            "image_relevance": pipeline_output.get("stages", {}).get("image_relevance"),
            "image_usage": image_usage,
            "answer": pipeline_output.get("answer"),
            "errors": pipeline_output.get("errors", []),
            "timestamp": generated_at,
        })
        category = pipeline_output.get("stages", {}).get("math_intent", {}).get("category", "n/a")
        print(f"{case['query']} | {image is not None} | {mode} | {actual['image_used']} | {actual['status']} | {category}: {_notes(pipeline_output)}")

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(json.dumps({"generated_at": generated_at, "results": output_results}, indent=2, ensure_ascii=True) + "\n", encoding="utf-8")
    markdown_lines = [
        "# Image/Text Routing Test Results v2",
        "",
        f"Generated at: `{generated_at}`",
        "",
        "| No. | Query | Has Image | Expected Status | Actual Status | Expected Mode | Actual Mode | Image Used | Pass/Fail | Notes |",
        "|---:|---|:---:|---|---|---|---|:---:|---|---|",
    ]
    issues = []
    for result in output_results:
        passed = all(result["checks"].values())
        notes = _notes(result["pipeline_output"]).replace("|", "\\|")
        markdown_lines.append(
            f"| {result['test_number']} | {result['input_query']} | {str(result['has_image']).lower()} | "
            f"{result['expected']['status']} | {result['actual']['status']} | {result['expected']['mode']} | "
            f"{result['actual']['mode']} | {str(result['actual']['image_used']).lower()} | "
            f"{'Pass' if passed else 'Fail'} | {notes} |"
        )
        if not passed:
            issues.append(f"- Test {result['test_number']} failed checks: {result['checks']}")
    markdown_lines.extend(["", "## Issues Found", ""])
    markdown_lines.extend(issues or ["No issues found. All routing checks passed."])
    MARKDOWN_OUTPUT_PATH.write_text("\n".join(markdown_lines) + "\n", encoding="utf-8")
    print(f"Saved results to: {OUTPUT_PATH}")
    print(f"Saved Markdown summary to: {MARKDOWN_OUTPUT_PATH}")


if __name__ == "__main__":
    main()
