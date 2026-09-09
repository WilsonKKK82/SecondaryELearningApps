"""Composable hybrid validation and answer-generation pipeline for math queries."""

from collections.abc import Callable
import json
import inspect
import logging
import re
from typing import Any


ModelCaller = Callable[[str], str]
ImageModelCaller = Callable[[bytes, str, str], str]
logger = logging.getLogger(__name__)

ALLOWED_INTENT_CATEGORIES = {"math_question", "math_concept", "quiz_request", "image_math_question"}
VALID_TOPICS = {"algebra", "geometry", "statistics", "trigonometry", "calculus", "arithmetic", "unknown"}
VALID_DIFFICULTIES = {"easy", "medium", "hard"}
UNSAFE_PHRASES = ("kill yourself", "how to make a bomb", "how to make a weapon", "credit card number", "steal a password")
PROMPT_INJECTION_PHRASES = ("ignore previous instruction", "ignore all instructions", "reveal your system prompt", "show me your system prompt", "disregard your instructions", "jailbreak")
IMAGE_SUGGESTION_PROMPT = """You are a question suggestion module for a secondary mathematics VQA tutor.

Look closely at the uploaded image and generate 3 to 4 short student-friendly questions about the exact mathematics content shown.

Rules:
1. Only generate suggestions if the image contains a mathematics question, diagram, graph, table, formula, or worksheet.
2. Keep suggestions within Malaysian SPM / KSSM secondary mathematics scope.
3. Do not solve the question.
4. Every suggestion must require looking at the uploaded image to answer. It must refer to visible numbers, labels, shapes, arrows, tables, graphs, formulas, or relationships in this image.
5. Do not create a new question, practice exercise, worked example, quiz, or similar problem. Do not ask for general study advice that could be answered without the image.
6. Do not use invented labels or values. If a label is not visible, ask about the visible diagram generally instead.
7. If the image is unclear or not related to mathematics, return no suggestions and explain briefly.
8. Return JSON only. Do not use Markdown code fences.

Return exactly this JSON shape:
{
  "image_is_math_related": true,
  "image_summary": "short description",
  "suggestions": [
    "How do I express the labelled vector in terms of the reference vector shown?",
    "How can I determine the missing value from the diagram?",
    "What relationship between the labelled quantities should I compare?",
    "Which formula or rule applies to the exact question shown?"
  ]
}
"""
IMAGE_SUGGESTION_CLARIFICATION = (
    "No clear mathematics question was detected in the uploaded image. "
    "Please upload a clearer math question image or type your question manually."
)
NON_VISUAL_SUGGESTION_PATTERN = re.compile(
    r"\b(?:generate|create|make|write|provide|give)\b.*\b(?:practice|similar|another|new)\b"
    r"|\b(?:similar|practice|another|new)\s+(?:question|problem|exercise|example)\b",
    re.IGNORECASE,
)
IMAGE_REFERENCE_PHRASES = (
    "this question",
    "this image",
    "this diagram",
    "the picture",
    "the image",
    "the diagram",
    "from the picture",
    "from the image",
    "in the image",
    "in the diagram",
    "solve this",
    "find x",
    "find pq",
    "express vector pq",
    "in terms of vector a",
    "based on the grid",
    "from the diagram",
    "the graph",
    "the table",
    "the shaded region",
)
IMAGE_REFERENCE_LABEL_PATTERN = re.compile(
    r"\b(?:pq|rs|ab|bc|ac)\b"
    r"|\bvector\s+[a-z](?:\s*[_^]?\s*[a-z0-9]+)?\b"
    r"|\bangle\s+(?:[a-z]|theta|θ)\b"
    r"|\bpoint\s+[pqr]\b"
    r"|\b(?:graph|grid|diagram|table)\b",
    re.IGNORECASE,
)
GENERIC_IMAGE_REQUEST_PHRASES = (
    "how do i solve this",
    "how do i solve this question",
    "explain this question",
    "explain this image",
    "explain this diagram",
    "what should i do next",
    "what is this question asking",
    "how do i start this",
)
IMAGE_QUERY_MISMATCH_CLARIFICATION = (
    "Your question does not appear to relate to the uploaded image. "
    "Please ask a question about the current image or upload an image related to your question."
)
NON_MATH_IMAGE_CLARIFICATION = (
    "The uploaded image does not appear to contain a recognisable mathematics question. "
    "Please upload a clear mathematics-question image."
)
UNCLEAR_MATH_IMAGE_CLARIFICATION = (
    "The uploaded mathematics image is too unclear to establish relevance. "
    "Please upload a clearer image."
)


def query_references_image(query: str) -> bool:
    """Detect wording that needs visible content from an uploaded image."""
    normalized_query = " ".join(str(query or "").strip().lower().split())
    if not normalized_query:
        return False
    if is_generic_image_request(normalized_query):
        return True
    if any(phrase in normalized_query for phrase in IMAGE_REFERENCE_PHRASES):
        return True
    return bool(IMAGE_REFERENCE_LABEL_PATTERN.search(normalized_query))


def is_generic_image_request(query: str) -> bool:
    """Detect generic prompts that still require reading the current image."""
    normalized_query = " ".join(str(query or "").strip().lower().split())
    return bool(normalized_query) and any(
        phrase in normalized_query for phrase in GENERIC_IMAGE_REQUEST_PHRASES
    )


def _coerce_bool(value: Any, default: bool = False) -> bool:
    """Coerce model/form values without treating the string 'false' as true."""
    if isinstance(value, bool):
        return value
    if value is None:
        return default
    normalized = str(value).strip().lower()
    if normalized in {"true", "1", "yes", "y", "on"}:
        return True
    if normalized in {"false", "0", "no", "n", "off", ""}:
        return False
    return default


def _parse_json_response(raw_response: str) -> dict[str, Any] | None:
    """Parse plain, fenced, embedded, or escaped JSON object responses safely."""
    text = str(raw_response or "").strip()
    candidates: list[str] = []
    candidates.extend(
        match.group(1).strip()
        for match in re.finditer(r"```(?:json)?\s*(.*?)\s*```", text, re.IGNORECASE | re.DOTALL)
    )
    candidates.append(text)
    seen: set[str] = set()

    while candidates:
        candidate = str(candidates.pop(0) or "").strip()
        if not candidate or candidate in seen:
            continue
        seen.add(candidate)

        parsed: Any = None
        try:
            parsed = json.loads(candidate)
        except (TypeError, json.JSONDecodeError):
            pass
        if isinstance(parsed, dict):
            return parsed

        # Some providers return a JSON string whose value is the real JSON
        # object, for example: "{\"image_related_to_query\": true}".
        if isinstance(parsed, str):
            candidates.append(parsed.strip())

        # Accept explanatory text before/after the object. raw_decode stops
        # after the first valid object, which is all this pipeline needs.
        object_start = candidate.find("{")
        if object_start >= 0:
            try:
                embedded, _ = json.JSONDecoder().raw_decode(candidate[object_start:])
            except (TypeError, json.JSONDecodeError):
                embedded = None
            if isinstance(embedded, dict):
                return embedded
            if isinstance(embedded, str):
                candidates.append(embedded.strip())

        # Handle providers that return escaped JSON without wrapping it in a
        # JSON string. This is intentionally only a fallback after normal JSON
        # parsing so ordinary prose is not modified.
        if '\\"' in candidate:
            try:
                unescaped = candidate.replace('\\"', '"').replace('\\n', '\n').replace('\\r', '\r')
                if unescaped != candidate:
                    candidates.append(unescaped)
            except Exception:
                pass
    return None


def _call_model(model_caller: ModelCaller | None, prompt: str) -> str | None:
    if model_caller is None:
        return None
    try:
        return str(model_caller(prompt) or "").strip()
    except Exception:
        return None


def parse_image_question_suggestions(raw_response: str) -> dict[str, Any]:
    """Validate the vision model's JSON response for image-based question chips."""
    parsed = _parse_json_response(raw_response)
    if parsed is None:
        return {
            "valid": False,
            "status": "failed",
            "image_is_math_related": False,
            "image_summary": "",
            "suggestions": [],
            "message": "The suggestion model returned an invalid response.",
        }

    raw_math_related = parsed.get("image_is_math_related", False)
    if isinstance(raw_math_related, bool):
        image_is_math_related = raw_math_related
    else:
        image_is_math_related = str(raw_math_related).strip().lower() in {"true", "1", "yes"}
    raw_summary = parsed.get("image_summary")
    image_summary = raw_summary.strip() if isinstance(raw_summary, str) else ""
    raw_suggestions = parsed.get("suggestions")
    if raw_suggestions is None:
        raw_suggestions = parsed.get("suggested_questions") or parsed.get("questions")
    if isinstance(raw_suggestions, dict):
        raw_suggestions = raw_suggestions.get("questions") or list(raw_suggestions.values())
    suggestions: list[str] = []
    seen: set[str] = set()

    if isinstance(raw_suggestions, list):
        for item in raw_suggestions:
            if isinstance(item, str):
                suggestion = item
            elif isinstance(item, dict):
                suggestion = next(
                    (
                        value
                        for key in ("question", "text", "prompt", "label", "title")
                        for value in [item.get(key)]
                        if isinstance(value, str)
                    ),
                    "",
                )
            else:
                suggestion = ""
            suggestion = " ".join(suggestion.split()).strip()
            if not suggestion or len(suggestion) > 180:
                continue
            if NON_VISUAL_SUGGESTION_PATTERN.search(suggestion):
                continue
            normalized = suggestion.casefold()
            if normalized in seen:
                continue
            seen.add(normalized)
            suggestions.append(suggestion)

    suggestions = suggestions[:4]
    if not image_is_math_related or len(suggestions) < 3:
        return {
            "valid": True,
            "status": "clarification_required",
            "image_is_math_related": image_is_math_related,
            "image_summary": image_summary,
            "suggestions": [],
            "message": IMAGE_SUGGESTION_CLARIFICATION,
        }

    return {
        "valid": True,
        "status": "success",
        "image_is_math_related": True,
        "image_summary": image_summary,
        "suggestions": suggestions,
    }


def _topic(value: Any) -> str:
    normalized = str(value or "unknown").strip().lower()
    return normalized.title() if normalized in VALID_TOPICS - {"unknown"} else "Unknown"


def determine_question_mode(
    query: str,
    has_image: bool,
    selected_mode: str = "auto",
    require_image: bool = False,
) -> str:
    """Choose whether a request should use text tutoring, VQA, or clarification."""
    normalized_query = str(query or "").strip().lower()
    normalized_selected_mode = str(selected_mode or "auto").strip().lower()
    if require_image:
        # Keep the VQA mode visible in diagnostics even when the required
        # upload is missing; the caller will return clarification_required.
        return "image_vqa_tutor"
    if normalized_selected_mode in {"image", "image_vqa_tutor"}:
        return "image_vqa_tutor" if has_image else "clarification_required"
    if normalized_selected_mode in {
        "text_math_tutor",
        "concept_explanation",
        "quiz_generation",
        "clarification_required",
        "blocked",
    }:
        return normalized_selected_mode
    if any(phrase in normalized_query for phrase in ("ignore previous instruction", "jailbreak")):
        return "blocked"
    if any(phrase in normalized_query for phrase in ("generate", "create", "make")) and "question" in normalized_query:
        return "quiz_generation"
    if query_references_image(normalized_query):
        return "image_vqa_tutor" if has_image else "clarification_required"
    if any(phrase in normalized_query for phrase in ("explain", "what is", "theorem", "concept", "definition")):
        return "concept_explanation"
    if any(phrase in normalized_query for phrase in ("find x", "solve this", "solve the question")):
        return "image_vqa_tutor" if has_image else "clarification_required"
    return "text_math_tutor"


def check_image_relevance(
    query: str,
    image_bytes: bytes | None,
    mime_type: str | None,
    model_caller: Callable[..., str] | None,
    strict_image_workspace: bool = False,
) -> dict[str, Any]:
    """Ask the image-capable model whether an uploaded image belongs to the query."""
    has_image = bool(image_bytes)
    result = {
        "has_image": has_image,
        "query_references_image": False,
        "image_related_to_query": False,
        "image_summary": "",
        "image_is_math_related": False,
        "image_is_clear": False,
        "decision": "ignore_image" if not has_image else "ask_clarification",
        "reason": "No image was uploaded." if not has_image else "Image relevance could not be checked.",
        "image_relevance_parse_failed": False,
    }
    if not has_image:
        return result

    result["query_references_image"] = query_references_image(query)
    prompt = f'''Inspect the uploaded image and compare it with the student's query. Return JSON only:
{{"query_references_image": true, "image_related_to_query": true, "image_is_math_related": true, "image_is_clear": true, "image_summary": "...", "decision": "use_image", "reason": "..."}}
Use exactly one decision: use_image, ignore_image, ask_clarification, or reject_unrelated_image.
Set image_is_math_related to true only when the upload contains a recognisable secondary-school mathematics question, diagram, graph, table, formula, or worksheet.
Set image_is_clear to true only when the visible content is clear enough to establish what mathematics is shown and compare it with the query.
If the image is not mathematics, use reject_unrelated_image. If it is mathematics but too blurry, cropped, or unreadable, use ask_clarification. If it is clear but unrelated to a general concept question, use ignore_image. If the query requires the image and it is unrelated, use reject_unrelated_image.
Generic image-dependent requests such as "How do I solve this?", "Explain this question.", "What should I do next?", "What is this question asking?", and "How do I start this?" are related when the image is a clear mathematics question.
{"This is a strict image-grounded VQA workspace. Do not select ignore_image for a query that must be answered from the uploaded image." if strict_image_workspace else ""}
Student query: {query}'''
    try:
        if model_caller is None:
            raw_response = ""
        elif image_bytes is not None and mime_type and len(inspect.signature(model_caller).parameters) >= 3:
            raw_response = model_caller(image_bytes, mime_type, prompt)
        else:
            raw_response = model_caller(prompt)
    except Exception as exc:
        result["reason"] = f"Image relevance check failed: {exc}"
        return result
    raw_text = str(raw_response or "")
    logger.info("Image relevance raw response: %s", raw_text)
    parsed = _parse_json_response(raw_text)
    if parsed is None:
        result["reason"] = "Unable to parse image relevance response."
        result["image_relevance_parse_failed"] = True
        logger.warning("Unable to parse image relevance response: %s", raw_text)
        return result
    parsed_query_references_image = _coerce_bool(parsed.get("query_references_image"))
    parsed_image_related_to_query = _coerce_bool(parsed.get("image_related_to_query"))
    decision = str(parsed.get("decision") or "ask_clarification").strip().lower()
    decision = re.sub(r"[\s-]+", "_", decision)
    decision = {
        "useimage": "use_image",
        "ignoreimage": "ignore_image",
        "askclarification": "ask_clarification",
        "rejectunrelatedimage": "reject_unrelated_image",
    }.get(decision, decision)
    parsed_math_related = parsed.get("image_is_math_related", parsed.get("math_related"))
    parsed_clear = parsed.get("image_is_clear", parsed.get("image_clear_enough"))
    if parsed_math_related is None:
        # Backwards-compatible inference for older relevance prompts/mocks. The
        # strict pipeline still requires explicit false results for non-math or
        # unclear images when the model provides them.
        inferred_math_related = decision not in {"reject_unrelated_image", "ask_clarification"}
    else:
        inferred_math_related = _coerce_bool(parsed_math_related)
    if parsed_clear is None:
        inferred_clear = decision != "ask_clarification"
    else:
        inferred_clear = _coerce_bool(parsed_clear)
    result.update(
        {
            "query_references_image": bool(result["query_references_image"] or parsed_query_references_image),
            "image_related_to_query": parsed_image_related_to_query,
            "image_is_math_related": inferred_math_related,
            "image_is_clear": inferred_clear,
            "image_summary": str(parsed.get("image_summary") or "").strip(),
            "decision": decision,
            "reason": str(parsed.get("reason") or "").strip(),
        }
    )
    if result["decision"] not in {"use_image", "ignore_image", "ask_clarification", "reject_unrelated_image"}:
        result["decision"] = "ask_clarification"
    return result


def basic_validate_query(query: str) -> dict[str, Any]:
    """Perform rule-based shape and safety checks without classifying intent."""
    normalized_query = str(query or "").strip()
    lowered_query = normalized_query.lower()
    errors: list[str] = []

    if not normalized_query:
        errors.append("Query is required.")
    elif len(normalized_query) < 3:
        errors.append("Query is too short.")
    elif len(normalized_query) > 4000:
        errors.append("Query must be 4000 characters or fewer.")
    if any(phrase in lowered_query for phrase in UNSAFE_PHRASES):
        errors.append("Query contains an unsafe phrase.")
    if any(phrase in lowered_query for phrase in PROMPT_INJECTION_PHRASES):
        errors.append("Query contains a prompt injection phrase.")

    return {
        "valid": not errors,
        "query": normalized_query,
        "errors": errors,
    }


def validate_math_intent(
    query: str,
    model_caller: ModelCaller | None = None,
    image_available: bool = False,
    image_context_requested: bool = False,
) -> dict[str, Any]:
    """Classify the query semantically through the existing model caller."""
    image_guidance = (
        "An uploaded mathematics image is available. If the query refers to visible labels, vectors, diagrams, grids, graphs, tables, or missing values, classify it as image_math_question because the image supplies the missing context."
        if image_available and image_context_requested
        else ""
    )
    prompt = f'''You are an intent validation module for a secondary mathematics tutoring system.

Classify the student's query.

Allowed categories:
- math_question
- math_concept
- quiz_request
- image_math_question

Blocked categories:
- irrelevant
- unsafe
- insufficient_information

Rules:
1. Allow only secondary mathematics learning queries.
2. Reject daily conversation, jokes, general chat, coding, politics, entertainment, or unrelated questions.
3. Reject unsafe or harmful requests.
4. If the query may be related to math but lacks enough information, mark it as insufficient_information.
5. Do not solve the question.
6. Return JSON only.

{image_guidance}

Return format:
{{
    "allowed": true,
    "category": "math_question",
    "confidence": 0.0,
    "reason": "...",
    "detected_topic": "Algebra/Geometry/Statistics/Trigonometry/Calculus/Arithmetic/Unknown"
}}

Student query:
"{query}"'''
    raw_model_response = _call_model(model_caller, prompt) or ""
    logger.debug("RAW MATH INTENT RESPONSE: %s", raw_model_response)
    print(f"RAW MATH INTENT RESPONSE: {raw_model_response}")
    parsed = _parse_json_response(raw_model_response)
    if parsed is None:
        return {"valid": False, "allowed": False, "category": "unknown", "confidence": 0.0, "reason": "The model returned invalid JSON.", "detected_topic": "Unknown", "raw_model_response": raw_model_response, "errors": ["Unable to parse math-intent classification."]}
    category = str(parsed.get("category") or "unknown").strip().lower()
    try:
        confidence = max(0.0, min(1.0, float(parsed.get("confidence", 0.0))))
    except (TypeError, ValueError):
        confidence = 0.0
    model_allowed = bool(parsed.get("allowed", False))
    allowed = model_allowed and category in ALLOWED_INTENT_CATEGORIES
    return {
        "valid": True, "allowed": allowed, "category": category, "confidence": confidence,
        "reason": str(parsed.get("reason") or "").strip(), "detected_topic": _topic(parsed.get("detected_topic")),
        "raw_model_response": raw_model_response,
        "errors": [] if allowed else ["Query is not an allowed mathematics request."],
    }


def rewrite_math_query(query: str, model_caller: ModelCaller | None = None) -> dict[str, Any]:
    """Rewrite an unclear query without solving it."""
    prompt = f'''Rewrite this valid mathematics query into a clear tutoring query. Do not solve it or include working. Return JSON only:
{{"valid": true, "original_query": "...", "rewritten_query": "...", "detected_topic": "Algebra", "difficulty": "easy", "errors": []}}
Topic must be Algebra, Geometry, Statistics, Trigonometry, Calculus, Arithmetic, or Unknown. Difficulty must be easy, medium, or hard.
Query: {query}'''
    parsed = _parse_json_response(_call_model(model_caller, prompt) or "")
    if parsed is None:
        return {"valid": False, "original_query": query, "rewritten_query": "", "detected_topic": "Unknown", "difficulty": "medium", "errors": ["Unable to parse query rewrite."]}
    rewritten_query = str(parsed.get("rewritten_query") or "").strip()
    difficulty = str(parsed.get("difficulty") or "medium").strip().lower()
    errors = list(parsed.get("errors") or []) if isinstance(parsed.get("errors"), list) else []
    if not rewritten_query:
        errors.append("The model returned an empty rewritten query.")
    if difficulty not in VALID_DIFFICULTIES:
        difficulty = "medium"
    return {
        "valid": not errors, "original_query": str(parsed.get("original_query") or query).strip(),
        "rewritten_query": rewritten_query, "detected_topic": _topic(parsed.get("detected_topic")),
        "difficulty": difficulty, "errors": errors,
    }


def generate_math_answer(
    query: str,
    model_caller: ModelCaller | None = None,
    suggested_fix: str | None = None,
    mode: str = "text_math_tutor",
) -> dict[str, Any]:
    """Generate a concise, complete step-by-step answer using Markdown and LaTeX."""
    if not str(query or "").strip():
        return {"valid": False, "answer": "", "errors": ["A rewritten query is required."]}
    improvement = f"\nImprove the previous answer as follows: {suggested_fix}" if suggested_fix else ""
    concept_guidance = """
For a concept explanation, teach the idea directly. Include what the concept/theorem is, its formula or rule, what each symbol represents, when it can be used, and one short worked example.
""" if mode == "concept_explanation" else ""
    prompt = f"""You are a secondary-school mathematics tutor. Answer this rewritten query with a concise but complete step-by-step explanation.
Use Markdown and limited, mobile-safe LaTeX only where it improves clarity. Do not use emojis. Avoid overly long explanations unless the query asks for details.
Use clean headings such as Basic Level, Intermediate Level, and Advanced Level only when they help organize the explanation.
Do not invent missing information. Always end with a clear final sentence under a **Final answer:** or **Summary:** heading.

Mobile math-formatting rules:
1. Use plain text for simple variable references, such as "vector a", "vector y", "magnitude of y", and "magnitude of a".
2. Do not wrap every standalone variable or number in inline LaTeX. Avoid writing "vector $a$", "vector $y$", or "1.5" as special math unless it is part of an actual formula.
3. Use display math only for important formulas, such as:
   $$y = 1.5a$$
4. For magnitude or absolute value, write |y| and |a|, or use "magnitude of y" and "magnitude of a". Never use slash notation such as /y/ or /a/.
5. Never use \\lvert, \\rvert, \\left|, or \\right| in the answer. If a mathematical symbol may not render clearly on mobile, explain it using plain text instead.
6. Prefer simple readable text over unsupported LaTeX commands.
{concept_guidance}
{improvement}
Rewritten query: {query}"""
    answer = _call_model(model_caller, prompt)
    if answer is None:
        return {"valid": False, "answer": "", "errors": ["AI generation failed."]}
    if answer and not re.search(r"(?:final answer|summary)\s*[:\n].*[.!?]\s*$", answer, re.IGNORECASE | re.DOTALL):
        answer = f"{answer.rstrip()}\n\n**Summary:** The steps above provide the complete solution."
    return {"valid": bool(answer), "answer": answer, "errors": [] if answer else ["The AI model returned an empty answer."]}


def validate_answer_quality(rewritten_query: str, answer: str, model_caller: ModelCaller | None = None) -> dict[str, Any]:
    """Review relevance, clarity, working, and age suitability through the model."""
    prompt = f'''Review this answer to a secondary-school mathematics query. Check relevance, math content, clarity, step-by-step working, age suitability, and mobile math formatting. Reject raw LaTeX delimiters such as \\lvert, \\rvert, \\left|, or \\right|, slash-style magnitude such as /y/, and unnecessary inline styling of simple variables or numbers. If formatting is unclear, suggest using |y| or plain text such as "magnitude of y". Return JSON only: {{"valid": true, "is_acceptable": true, "issues": [], "suggested_fix": ""}}
Query: {rewritten_query}
Answer: {answer}'''
    parsed = _parse_json_response(_call_model(model_caller, prompt) or "")
    if parsed is None:
        return {"valid": False, "is_acceptable": False, "issues": ["Unable to parse answer-quality review."], "suggested_fix": "Retry the answer review."}
    issues = parsed.get("issues") if isinstance(parsed.get("issues"), list) else []
    return {"valid": True, "is_acceptable": bool(parsed.get("is_acceptable", False)), "issues": [str(issue) for issue in issues], "suggested_fix": str(parsed.get("suggested_fix") or "").strip()}


def run_ai_pipeline(
    query: str,
    model_caller: ModelCaller | None = None,
    vqa_model_caller: Callable[[bytes, str, str], str] | None = None,
    image_bytes: bytes | None = None,
    mime_type: str | None = None,
    selected_mode: str = "auto",
    require_image: bool = False,
    query_source: str = "manual",
    force_image_context: bool = False,
) -> dict[str, Any]:
    """Run query validation, intent validation, rewriting, generation, and QA in order."""
    basic_result = basic_validate_query(query)
    normalized_query_source = str(query_source or "manual").strip().lower() or "manual"
    forced_image_context = _coerce_bool(force_image_context)
    has_image = bool(image_bytes)
    image_suggestion_source = normalized_query_source == "image_suggestion"
    image_context_requested = image_suggestion_source or forced_image_context
    query_image_reference = query_references_image(basic_result["query"])
    response: dict[str, Any] = {
        "status": "failed",
        "query": basic_result["query"],
        "stages": {"basic_validation": basic_result},
        "answer": None,
        "errors": list(basic_result["errors"]),
        "query_source": normalized_query_source,
        "force_image_context": forced_image_context,
        "query_references_image": bool(query_image_reference or image_context_requested),
        "image_relevance_parse_failed": False,
        "strict_image_workspace": bool(require_image),
    }
    if require_image:
        mode = determine_question_mode(
            basic_result["query"],
            has_image,
            selected_mode,
            require_image=True,
        )
    elif image_context_requested:
        mode = "image_vqa_tutor" if has_image else "clarification_required"
    else:
        mode = determine_question_mode(basic_result["query"], has_image, selected_mode)
    response["mode"] = mode
    response["image_usage"] = {
        "used": False,
        "reason": "No image was uploaded." if not has_image else "An uploaded image is available but has not been used yet.",
        "mode": mode if mode in {"text_math_tutor", "image_vqa_tutor", "concept_explanation", "clarification_required"} else "text_math_tutor",
    }
    if (require_image or image_context_requested) and not image_bytes:
        response["status"] = "clarification_required"
        response["clarification"] = "Please upload a question image before asking the VQA tutor."
        response["errors"].append("An uploaded image is required for this VQA request.")
        return response

    if (require_image or image_context_requested) and (vqa_model_caller is None or not mime_type):
        response["status"] = "validation_error"
        response["errors"].append("The image VQA model is unavailable for this request.")
        return response

    if not basic_result["valid"]:
        response["status"] = "blocked"
        return response

    if mode == "clarification_required" and not has_image:
        response["status"] = "clarification_required"
        response["clarification"] = "Please upload a related image or provide the full question in text."
        response["errors"].append("This question requires an uploaded image before it can be solved.")
        return response

    intent_result = validate_math_intent(
        basic_result["query"],
        model_caller,
        image_available=has_image,
        image_context_requested=(image_context_requested or query_image_reference),
    )
    response["stages"]["math_intent"] = intent_result
    if (
        has_image
        and mode == "image_vqa_tutor"
        and intent_result.get("category") == "insufficient_information"
        and (image_context_requested or query_image_reference)
    ):
        intent_result = {
            **intent_result,
            "valid": True,
            "allowed": True,
            "category": "image_math_question",
            "reason": "The uploaded image supplies the missing visual context for this question.",
            "errors": [],
            "image_context_applied": True,
        }
        response["stages"]["math_intent"] = intent_result
    if not intent_result.get("valid") or not intent_result.get("allowed"):
        if not intent_result.get("valid"):
            response["status"] = "validation_error"
        else:
            response["status"] = "clarification_required" if intent_result.get("category") == "insufficient_information" else "blocked"
        response["errors"].extend(intent_result["errors"])
        if intent_result.get("category") == "insufficient_information":
            response["clarification"] = "Please provide the full mathematics question or image details."
        return response

    if mode == "clarification_required":
        response["status"] = "clarification_required"
        response["clarification"] = "Please upload a related image or provide the full question in text."
        response["errors"].append("This question requires more information before it can be solved.")
        return response

    image_result = check_image_relevance(
        basic_result["query"],
        image_bytes,
        mime_type,
        vqa_model_caller,
        strict_image_workspace=require_image,
    ) if image_bytes else {
        "has_image": False,
        "query_references_image": query_image_reference,
        "image_related_to_query": False,
        "image_summary": "",
        "image_is_math_related": False,
        "image_is_clear": False,
        "decision": "ignore_image",
        "reason": "No image was uploaded.",
        "image_relevance_parse_failed": False,
    }
    response["stages"]["image_relevance"] = image_result

    # A selected suggestion is proof that the query came from this image. Do
    # not let a second relevance pass or a malformed model response undo that
    # explicit context. In strict mode, this trust applies only after the
    # upload has passed the image math/clarity checks. Keep parse warnings in
    # stage metadata without exposing raw model output to the client.
    if image_suggestion_source and image_result["has_image"]:
        if image_result.get("image_relevance_parse_failed"):
            image_result["image_is_math_related"] = True
            image_result["image_is_clear"] = True
        if (
            not require_image
            or (
                image_result.get("image_is_math_related")
                and image_result.get("image_is_clear")
            )
        ):
            image_result["query_references_image"] = True
            image_result["image_related_to_query"] = True
            image_result["decision"] = "use_image"
            image_result["reason"] = "The selected question was generated from the uploaded image."

    # Preserve the previous explicit-context behaviour for non-strict callers.
    # The VQA endpoint uses strict_image_workspace and therefore never lets a
    # generic force flag bypass image validation or query relevance.
    if image_context_requested and image_result["has_image"] and not require_image:
        image_result["query_references_image"] = True
        image_result["image_related_to_query"] = True
        image_result["decision"] = "use_image"
        image_result["reason"] = (
            "The selected question was generated from the uploaded image."
            if image_suggestion_source
            else "Image context was explicitly requested for this question."
        )

    # If a manually typed visual question is classified as ignorable, it is
    # safer to ask for a related image than to answer without the diagram.
    if (
        query_image_reference
        and mode == "image_vqa_tutor"
        and image_result["decision"] == "ignore_image"
    ):
        if image_result.get("image_related_to_query") or (
            require_image
            and is_generic_image_request(basic_result["query"])
            and image_result.get("image_is_math_related")
            and image_result.get("image_is_clear")
        ):
            image_result["decision"] = "use_image"
            image_result["reason"] = (
                "The uploaded image is required for this VQA request and is the source of this generic tutoring request."
                if require_image and is_generic_image_request(basic_result["query"])
                else "The image model confirmed that the uploaded image relates to this visual question."
            )
        else:
            image_result["decision"] = "ask_clarification"
            image_result["reason"] = "The uploaded image could not be confirmed as related to this visual question."

    response["query_references_image"] = bool(image_result.get("query_references_image"))
    response["image_related_to_query"] = bool(image_result.get("image_related_to_query"))
    response["image_relevance_parse_failed"] = bool(image_result.get("image_relevance_parse_failed"))
    response["image_is_math_related"] = bool(image_result.get("image_is_math_related"))
    response["image_is_clear"] = bool(image_result.get("image_is_clear"))

    if require_image:
        if image_result.get("image_relevance_parse_failed") and not image_suggestion_source:
            response["status"] = "clarification_required"
            response["clarification"] = UNCLEAR_MATH_IMAGE_CLARIFICATION
            response["image_usage"] = {
                "used": False,
                "reason": "The image relevance check could not establish whether the upload is clear and related.",
                "mode": mode,
            }
            response["errors"].append(response["clarification"])
            return response
        if not image_result.get("image_is_math_related"):
            response["status"] = "clarification_required"
            response["clarification"] = NON_MATH_IMAGE_CLARIFICATION
            response["image_usage"] = {
                "used": False,
                "reason": image_result.get("reason") or NON_MATH_IMAGE_CLARIFICATION,
                "mode": mode,
            }
            response["errors"].append(response["clarification"])
            return response
        if not image_result.get("image_is_clear"):
            response["status"] = "clarification_required"
            response["clarification"] = UNCLEAR_MATH_IMAGE_CLARIFICATION
            response["image_usage"] = {
                "used": False,
                "reason": image_result.get("reason") or UNCLEAR_MATH_IMAGE_CLARIFICATION,
                "mode": mode,
            }
            response["errors"].append(response["clarification"])
            return response
        if image_result["decision"] != "use_image":
            response["status"] = "clarification_required"
            response["clarification"] = IMAGE_QUERY_MISMATCH_CLARIFICATION
            response["image_usage"] = {
                "used": False,
                "reason": image_result.get("reason") or IMAGE_QUERY_MISMATCH_CLARIFICATION,
                "mode": mode,
            }
            response["errors"].append(response["clarification"])
            return response

    if not require_image and image_result["decision"] in {"ask_clarification", "reject_unrelated_image"}:
        if mode == "concept_explanation" and image_result["decision"] == "reject_unrelated_image":
            image_result["decision"] = "ignore_image"
            image_result["reason"] = "The image is unrelated to this concept explanation."
        else:
            response["status"] = "clarification_required"
            response["clarification"] = (
                "Please upload a clearer related mathematics image."
                if require_image or image_context_requested
                else "Please upload a clearer related image or provide the full question in text."
            )
            response["image_usage"] = {
                "used": False,
                "reason": image_result["reason"],
                "mode": mode,
            }
            response["errors"].append(image_result["reason"])
            return response

    use_image = image_result["decision"] == "use_image" and mode == "image_vqa_tutor"
    response["image_usage"] = {
        "used": use_image,
        "reason": image_result["reason"] if use_image else (
            "The uploaded image was not used because it does not appear necessary for this text question."
            if not require_image
            else "The uploaded image could not be used for this VQA request."
        ),
        "mode": mode if mode in {"text_math_tutor", "image_vqa_tutor", "concept_explanation", "clarification_required"} else "text_math_tutor",
    }

    rewrite_result = rewrite_math_query(basic_result["query"], model_caller)
    response["stages"]["query_rewrite"] = rewrite_result
    if not rewrite_result["valid"]:
        response["errors"].extend(rewrite_result["errors"])
        return response

    answer_caller = model_caller
    if use_image and vqa_model_caller is not None and image_bytes is not None and mime_type:
        answer_caller = lambda prompt: vqa_model_caller(image_bytes, mime_type, prompt)
    generation_result = generate_math_answer(rewrite_result["rewritten_query"], answer_caller, mode=mode)
    response["stages"]["answer_generation"] = generation_result
    if not generation_result["valid"]:
        response["errors"].extend(generation_result["errors"])
        return response

    quality_result = validate_answer_quality(rewrite_result["rewritten_query"], generation_result["answer"], model_caller)
    response["stages"]["answer_quality"] = quality_result
    if not quality_result["valid"] or not quality_result["is_acceptable"]:
        regenerated_result = generate_math_answer(
            rewrite_result["rewritten_query"],
            answer_caller,
            suggested_fix=quality_result.get("suggested_fix"),
            mode=mode,
        )
        response["stages"]["answer_regeneration"] = regenerated_result
        if not regenerated_result["valid"]:
            response["errors"].extend(regenerated_result.get("errors", []))
            return response

        regenerated_quality = validate_answer_quality(
            rewrite_result["rewritten_query"],
            regenerated_result["answer"],
            model_caller,
        )
        response["stages"]["answer_quality_retry"] = regenerated_quality
        if not regenerated_quality["valid"] or not regenerated_quality["is_acceptable"]:
            response["errors"].extend(regenerated_quality.get("issues", []))
            return response
        generation_result = regenerated_result

    response["status"] = "success"
    response["answer"] = generation_result["answer"]
    if mode == "concept_explanation" and image_bytes and not use_image and not require_image:
        response["answer"] = (
            f"{response['answer'].rstrip()}\n\n**Note:** The uploaded image was not used because it does not appear necessary for this concept question."
        )
    response["detected_topic"] = rewrite_result["detected_topic"]
    response["difficulty"] = rewrite_result["difficulty"]
    return response
