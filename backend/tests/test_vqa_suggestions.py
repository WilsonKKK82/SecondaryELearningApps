import json

from app.ai_pipeline import (
    IMAGE_SUGGESTION_CLARIFICATION,
    check_image_relevance,
    generate_math_answer,
    parse_image_question_suggestions,
    query_references_image,
    run_ai_pipeline,
)


def test_clear_math_image_response_returns_three_to_four_suggestions():
    result = parse_image_question_suggestions(
        json.dumps(
            {
                "image_is_math_related": True,
                "image_summary": "A quadratic equation worksheet.",
                "suggestions": [
                    "How do I express vector PQ in terms of vector a shown in the diagram?",
                    "How can I determine vector x from the grid?",
                    "What relationship between vector RS and vector a should I compare?",
                    "Which rule applies to the exact diagram shown?",
                    "Generate a similar practice question.",
                    "This extra suggestion must be ignored.",
                ],
            }
        )
    )

    assert result["valid"] is True
    assert result["status"] == "success"
    assert result["image_is_math_related"] is True
    assert result["suggestions"] == [
        "How do I express vector PQ in terms of vector a shown in the diagram?",
        "How can I determine vector x from the grid?",
        "What relationship between vector RS and vector a should I compare?",
        "Which rule applies to the exact diagram shown?",
    ]


def test_unrelated_image_response_requires_clarification():
    result = parse_image_question_suggestions(
        '{"image_is_math_related": false, "image_summary": "A landscape photo.", "suggestions": []}'
    )

    assert result["valid"] is True
    assert result["status"] == "clarification_required"
    assert result["suggestions"] == []
    assert result["message"] == IMAGE_SUGGESTION_CLARIFICATION


def test_unclear_response_with_too_few_suggestions_does_not_create_chips():
    result = parse_image_question_suggestions(
        '{"image_is_math_related": true, "image_summary": "Blurry worksheet.", "suggestions": ["Explain this."]}'
    )

    assert result["status"] == "clarification_required"
    assert result["suggestions"] == []


def test_wrapped_json_and_object_suggestions_are_normalized():
    result = parse_image_question_suggestions(
        "Model response:\n"
        "```json\n"
        '{"image_is_math_related": true, "suggestions": '
        '[{"question": "Solve this step by step."}, '
        '{"text": "Explain the formula."}, '
        '{"prompt": "Find the missing value."}]}'
        "\n```"
    )

    assert result["status"] == "success"
    assert result["suggestions"] == [
        "Solve this step by step.",
        "Explain the formula.",
        "Find the missing value.",
    ]


def test_strict_vqa_pipeline_requires_an_uploaded_image():
    def unexpected_text_model(_prompt):
        raise AssertionError("The text model should not run when the image is missing.")

    result = run_ai_pipeline(
        "Explain how to solve this question.",
        model_caller=unexpected_text_model,
        require_image=True,
    )

    assert result["status"] == "clarification_required"
    assert result["mode"] == "image_vqa_tutor"
    assert result["image_usage"]["used"] is False
    assert result["clarification"] == "Please upload a question image before asking the VQA tutor."


def test_strict_vqa_pipeline_uses_the_image_even_when_relevance_says_ignore():
    image_calls = []

    def text_model(prompt):
        if "Classify the student's query." in prompt:
            return json.dumps(
                {
                    "allowed": True,
                    "category": "math_question",
                    "confidence": 0.99,
                    "reason": "It is a mathematics tutoring request.",
                    "detected_topic": "Algebra",
                }
            )
        if "Rewrite this valid mathematics query" in prompt:
            return json.dumps(
                {
                    "valid": True,
                    "original_query": "Explain this image.",
                    "rewritten_query": "Explain how to solve the mathematics question shown in the uploaded image.",
                    "detected_topic": "Algebra",
                    "difficulty": "medium",
                    "errors": [],
                }
            )
        if "Review this answer" in prompt:
            return json.dumps(
                {
                    "valid": True,
                    "is_acceptable": True,
                    "issues": [],
                    "suggested_fix": "",
                }
            )
        raise AssertionError(f"Unexpected text-model prompt: {prompt}")

    def image_model(_image_bytes, _mime_type, prompt):
        if "Inspect the uploaded image" in prompt:
            return json.dumps(
                {
                    "query_references_image": False,
                    "image_related_to_query": False,
                    "image_summary": "A mathematics worksheet.",
                    "decision": "ignore_image",
                    "reason": "The prompt looks like a concept explanation.",
                }
            )
        image_calls.append(prompt)
        return "The uploaded image contains the values needed for the solution.\n\n**Summary:** Image-based answer."

    result = run_ai_pipeline(
        "Explain this image.",
        model_caller=text_model,
        vqa_model_caller=image_model,
        image_bytes=b"fake-image",
        mime_type="image/jpeg",
        selected_mode="image_vqa_tutor",
        require_image=True,
    )

    assert result["status"] == "success"
    assert result["mode"] == "image_vqa_tutor"
    assert result["image_usage"]["used"] is True
    assert "required for this VQA request" in result["image_usage"]["reason"]
    assert len(image_calls) == 1


def test_answer_prompt_requests_mobile_safe_math_formatting():
    prompts = []

    def text_model(prompt):
        prompts.append(prompt)
        return "**Summary:** The answer is formatted clearly."

    result = generate_math_answer(
        "Compare vector y and vector a.",
        model_caller=text_model,
        mode="image_vqa_tutor",
    )

    assert result["valid"] is True
    assert len(prompts) == 1
    prompt = prompts[0]
    assert "plain text for simple variable references" in prompt
    assert "Never use slash notation" in prompt
    assert "Never use \\lvert" in prompt
    assert "display math only for important formulas" in prompt


RELATED_VECTOR_IMAGE = b"related-vector-diagram"
UNRELATED_IMAGE = b"unrelated-landscape"
SUGGESTION_VECTOR_IMAGE = b"suggestion-vector-diagram"
GEOMETRY_IMAGE = b"geometry-angle-diagram"
CALCULUS_IMAGE = b"calculus-curve-question"
ALGEBRA_IMAGE = b"algebra-equation-question"
NON_MATH_IMAGE = b"non-math-landscape"
BLURRY_MATH_IMAGE = b"blurry-math-question"


def _routing_text_model(prompt):
    if "Classify the student's query." in prompt:
        query = prompt.split("Student query:", 1)[-1].lower()
        if "pythagoras" in query:
            return json.dumps({
                "allowed": True,
                "category": "math_concept",
                "confidence": 1,
                "reason": "Mathematics concept.",
                "detected_topic": "Geometry",
            })
        return json.dumps({
            "allowed": True,
            "category": "image_math_question" if any(
                phrase in query for phrase in ("solve this", "vector", "pq", "diagram")
            ) else "math_question",
            "confidence": 1,
            "reason": "Mathematics tutoring request.",
            "detected_topic": "Geometry",
        })
    if "Rewrite this valid mathematics query" in prompt:
        query = prompt.split("Query:", 1)[-1].strip()
        return json.dumps({
            "valid": True,
            "original_query": query,
            "rewritten_query": query,
            "detected_topic": "Geometry",
            "difficulty": "medium",
            "errors": [],
        })
    if "Review this answer" in prompt:
        return '{"valid": true, "is_acceptable": true, "issues": [], "suggested_fix": ""}'
    return "**Summary:** The text-based answer is complete."


def _routing_image_model(image_bytes, _mime_type, prompt):
    if "Inspect the uploaded image" in prompt:
        if image_bytes == UNRELATED_IMAGE:
            return json.dumps({
                "query_references_image": False,
                "image_related_to_query": False,
                "image_summary": "A landscape photo.",
                "decision": "reject_unrelated_image",
                "reason": "The uploaded image is unrelated.",
            })
        if image_bytes == SUGGESTION_VECTOR_IMAGE:
            return "The model returned an explanation before the JSON object."
        return json.dumps({
            "query_references_image": True,
            "image_related_to_query": True,
            "image_summary": "A vector diagram on a grid.",
            "decision": "use_image",
            "reason": "The diagram contains the requested vector labels.",
        })
    return "The vector diagram contains the values needed to answer the question.\n\n**Summary:** The image-based answer is complete."


def _insufficient_visual_intent_text_model(prompt):
    if "Classify the student's query." in prompt:
        return json.dumps({
            "allowed": False,
            "category": "insufficient_information",
            "confidence": 0.9,
            "reason": "The vector coordinates are in the uploaded diagram.",
            "detected_topic": "Geometry",
        })
    return _routing_text_model(prompt)


def _strict_workspace_text_model(prompt):
    if "Classify the student's query." in prompt:
        query = prompt.split("Student query:", 1)[-1].lower()
        if "capital of" in query or "weather" in query:
            return json.dumps({
                "allowed": False,
                "category": "irrelevant",
                "confidence": 1,
                "reason": "This is not a mathematics tutoring request.",
                "detected_topic": "Unknown",
            })
        return json.dumps({
            "allowed": True,
            "category": "math_concept" if "pythagoras" in query else "image_math_question",
            "confidence": 1,
            "reason": "This is a secondary mathematics tutoring request.",
            "detected_topic": "Geometry",
        })
    if "Rewrite this valid mathematics query" in prompt:
        query = prompt.split("Query:", 1)[-1].strip()
        return json.dumps({
            "valid": True,
            "original_query": query,
            "rewritten_query": query,
            "detected_topic": "Geometry",
            "difficulty": "medium",
            "errors": [],
        })
    if "Review this answer" in prompt:
        return '{"valid": true, "is_acceptable": true, "issues": [], "suggested_fix": ""}'
    return "**Summary:** The mathematics answer uses the uploaded image."


def _strict_workspace_image_model(image_bytes, _mime_type, prompt):
    if "Inspect the uploaded image" in prompt:
        query = prompt.split("Student query:", 1)[-1].lower()
        if image_bytes == NON_MATH_IMAGE:
            return json.dumps({
                "query_references_image": True,
                "image_related_to_query": False,
                "image_is_math_related": False,
                "image_is_clear": True,
                "image_summary": "A landscape photo.",
                "decision": "reject_unrelated_image",
                "reason": "No mathematics content is visible.",
            })
        if image_bytes == BLURRY_MATH_IMAGE:
            return json.dumps({
                "query_references_image": True,
                "image_related_to_query": False,
                "image_is_math_related": True,
                "image_is_clear": False,
                "image_summary": "A blurry mathematics worksheet.",
                "decision": "ask_clarification",
                "reason": "The mathematics content is too blurry to read.",
            })
        if "pythagoras" in query:
            return json.dumps({
                "query_references_image": False,
                "image_related_to_query": False,
                "image_is_math_related": True,
                "image_is_clear": True,
                "image_summary": "An algebra question.",
                "decision": "reject_unrelated_image",
                "reason": "The query asks about a concept not shown in this image.",
            })
        return json.dumps({
            "query_references_image": True,
            "image_related_to_query": True,
            "image_is_math_related": True,
            "image_is_clear": True,
            "image_summary": "A clear mathematics question.",
            "decision": "use_image",
            "reason": "The uploaded mathematics image contains the information needed.",
        })
    return "The uploaded mathematics image contains the information needed to answer this question.\n\n**Summary:** Image-grounded answer."


def test_image_relevance_parser_handles_fences_escaped_json_and_extra_text():
    payload = {
        "query_references_image": True,
        "image_related_to_query": True,
        "image_summary": "A vector diagram.",
        "decision": "use_image",
        "reason": "The labels match the query.",
    }
    responses = [
        "Before JSON:\n```json\n" + json.dumps(payload) + "\n```\nAfter JSON.",
        json.dumps(json.dumps(payload)),
        "Model response: " + json.dumps(payload) + " trailing text.",
    ]

    for raw_response in responses:
        result = check_image_relevance(
            "How do I express vector PQ in terms of vector a?",
            b"vector-image",
            "image/jpeg",
            lambda _image, _mime, _prompt, raw=raw_response: raw,
        )
        assert result["decision"] == "use_image"
        assert result["image_related_to_query"] is True
        assert result["image_relevance_parse_failed"] is False


def test_visual_query_detector_covers_diagram_labels_and_phrases():
    assert query_references_image("How do I express vector PQ in terms of vector a?") is True
    assert query_references_image("Find AC from the grid") is True
    assert query_references_image("What is angle θ in the diagram?") is True
    assert query_references_image("Explain Pythagoras theorem") is False


def test_image_suggestion_routes_to_vqa_even_when_relevance_json_is_invalid():
    result = run_ai_pipeline(
        "How do I express vector PQ in terms of vector a?",
        model_caller=_insufficient_visual_intent_text_model,
        vqa_model_caller=_routing_image_model,
        image_bytes=SUGGESTION_VECTOR_IMAGE,
        mime_type="image/jpeg",
        selected_mode="image",
        require_image=True,
        query_source="image_suggestion",
        force_image_context="true",
    )

    assert result["status"] == "success"
    assert result["mode"] == "image_vqa_tutor"
    assert result["query_references_image"] is True
    assert result["image_usage"]["used"] is True
    assert result["image_relevance_parse_failed"] is True
    assert result["stages"]["image_relevance"]["image_relevance_parse_failed"] is True
    assert result["stages"]["math_intent"]["image_context_applied"] is True


def test_unrelated_image_is_ignored_for_general_concept_question():
    result = run_ai_pipeline(
        "Explain Pythagoras theorem",
        model_caller=_routing_text_model,
        vqa_model_caller=_routing_image_model,
        image_bytes=UNRELATED_IMAGE,
        mime_type="image/jpeg",
    )

    assert result["status"] == "success"
    assert result["mode"] == "concept_explanation"
    assert result["image_usage"]["used"] is False


def test_unrelated_image_requires_clarification_for_visual_question():
    result = run_ai_pipeline(
        "Solve this question",
        model_caller=_routing_text_model,
        vqa_model_caller=_routing_image_model,
        image_bytes=UNRELATED_IMAGE,
        mime_type="image/jpeg",
    )

    assert result["status"] == "clarification_required"
    assert result["mode"] == "image_vqa_tutor"
    assert result["image_usage"]["used"] is False


def test_visual_question_without_image_requires_clarification():
    result = run_ai_pipeline(
        "How do I express vector PQ in terms of vector a?",
        model_caller=_routing_text_model,
    )

    assert result["status"] == "clarification_required"
    assert result["mode"] == "clarification_required"
    assert result["query_references_image"] is True
    assert result["image_usage"]["used"] is False


def test_manual_visual_vector_query_uses_related_image():
    result = run_ai_pipeline(
        "How do I express vector y in terms of vector a?",
        model_caller=_routing_text_model,
        vqa_model_caller=_routing_image_model,
        image_bytes=RELATED_VECTOR_IMAGE,
        mime_type="image/jpeg",
    )

    assert result["status"] == "success"
    assert result["mode"] == "image_vqa_tutor"
    assert result["query_references_image"] is True
    assert result["image_usage"]["used"] is True


def _strict_pipeline(query, image, **kwargs):
    return run_ai_pipeline(
        query,
        model_caller=_strict_workspace_text_model,
        vqa_model_caller=_strict_workspace_image_model,
        image_bytes=image,
        mime_type="image/jpeg",
        require_image=True,
        **kwargs,
    )


def test_strict_workspace_accepts_geometry_visual_query():
    result = _strict_pipeline("Find angle x", GEOMETRY_IMAGE)

    assert result["status"] == "success"
    assert result["mode"] == "image_vqa_tutor"
    assert result["query_references_image"] is True
    assert result["image_usage"]["used"] is True


def test_strict_workspace_accepts_generic_calculus_image_request():
    result = _strict_pipeline("How do I start this?", CALCULUS_IMAGE)

    assert result["status"] == "success"
    assert result["mode"] == "image_vqa_tutor"
    assert result["image_usage"]["used"] is True


def test_strict_workspace_accepts_image_suggestion():
    result = _strict_pipeline(
        "How do I express vector PQ in terms of vector a?",
        ALGEBRA_IMAGE,
        selected_mode="image",
        query_source="image_suggestion",
        force_image_context="true",
    )

    assert result["status"] == "success"
    assert result["mode"] == "image_vqa_tutor"
    assert result["query_source"] == "image_suggestion"
    assert result["image_usage"]["used"] is True


def test_strict_workspace_rejects_valid_math_query_unrelated_to_image():
    result = _strict_pipeline("What is Pythagoras theorem?", ALGEBRA_IMAGE)

    assert result["status"] == "clarification_required"
    assert result["clarification"] == (
        "Your question does not appear to relate to the uploaded image. "
        "Please ask a question about the current image or upload an image related to your question."
    )
    assert result["image_usage"]["used"] is False


def test_strict_workspace_rejects_non_mathematics_image():
    result = _strict_pipeline("Find the value of x", NON_MATH_IMAGE)

    assert result["status"] == "clarification_required"
    assert "recognisable mathematics question" in result["clarification"]
    assert result["image_is_math_related"] is False
    assert result["image_usage"]["used"] is False


def test_strict_workspace_rejects_non_mathematics_query():
    result = _strict_pipeline("What is the capital of Malaysia?", ALGEBRA_IMAGE)

    assert result["status"] == "blocked"
    assert result["image_usage"]["used"] is False


def test_strict_workspace_requests_clearer_blurry_math_image():
    result = _strict_pipeline("Solve this question", BLURRY_MATH_IMAGE)

    assert result["status"] == "clarification_required"
    assert result["clarification"] == (
        "The uploaded mathematics image is too unclear to establish relevance. "
        "Please upload a clearer image."
    )
    assert result["image_is_math_related"] is True
    assert result["image_is_clear"] is False
    assert result["image_usage"]["used"] is False
