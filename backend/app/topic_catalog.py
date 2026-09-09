SUBJECT_NAME = "Additional Mathematics"

CATEGORY_LABELS = {
    "algebra_functions": "Algebra & Functions",
    "geometry_vectors": "Geometry & Vectors",
    "statistics_probability_decision_math": "Statistics, Probability & Decision Math",
    "calculus_motion": "Calculus & Motion",
}

TOPIC_ROWS = [
    # Form 4
    {
        "code": "F4_AM_CH01_FUNCTIONS",
        "name": "Chapter 1: Functions",
        "chapter_number": 1,
        "form_level": 4,
        "category_key": "algebra_functions",
        "category_label": "Algebra & Functions",
        "sort_order": 1,
    },
    {
        "code": "F4_AM_CH02_QUADRATIC_FUNCTIONS",
        "name": "Chapter 2: Quadratic Functions",
        "chapter_number": 2,
        "form_level": 4,
        "category_key": "algebra_functions",
        "category_label": "Algebra & Functions",
        "sort_order": 2,
    },
    {
        "code": "F4_AM_CH03_SYSTEMS_OF_EQUATIONS",
        "name": "Chapter 3: Systems of Equations",
        "chapter_number": 3,
        "form_level": 4,
        "category_key": "algebra_functions",
        "category_label": "Algebra & Functions",
        "sort_order": 3,
    },
    {
        "code": "F4_AM_CH04_INDICES_SURDS_AND_LOGARITHMS",
        "name": "Chapter 4: Indices, Surds and Logarithms",
        "chapter_number": 4,
        "form_level": 4,
        "category_key": "algebra_functions",
        "category_label": "Algebra & Functions",
        "sort_order": 4,
    },
    {
        "code": "F4_AM_CH05_PROGRESSIONS",
        "name": "Chapter 5: Progressions",
        "chapter_number": 5,
        "form_level": 4,
        "category_key": "algebra_functions",
        "category_label": "Algebra & Functions",
        "sort_order": 5,
    },
    {
        "code": "F4_AM_CH06_LINEAR_LAW",
        "name": "Chapter 6: Linear Law",
        "chapter_number": 6,
        "form_level": 4,
        "category_key": "algebra_functions",
        "category_label": "Algebra & Functions",
        "sort_order": 6,
    },
    {
        "code": "F4_AM_CH07_COORDINATE_GEOMETRY",
        "name": "Chapter 7: Coordinate Geometry",
        "chapter_number": 7,
        "form_level": 4,
        "category_key": "geometry_vectors",
        "category_label": "Geometry & Vectors",
        "sort_order": 7,
    },
    {
        "code": "F4_AM_CH08_VECTORS",
        "name": "Chapter 8: Vectors",
        "chapter_number": 8,
        "form_level": 4,
        "category_key": "geometry_vectors",
        "category_label": "Geometry & Vectors",
        "sort_order": 8,
    },
    {
        "code": "F4_AM_CH09_SOLUTION_OF_TRIANGLES",
        "name": "Chapter 9: Solution of Triangles",
        "chapter_number": 9,
        "form_level": 4,
        "category_key": "geometry_vectors",
        "category_label": "Geometry & Vectors",
        "sort_order": 9,
    },
    {
        "code": "F4_AM_CH10_INDEX_NUMBER",
        "name": "Chapter 10: Index Number",
        "chapter_number": 10,
        "form_level": 4,
        "category_key": "statistics_probability_decision_math",
        "category_label": "Statistics, Probability & Decision Math",
        "sort_order": 10,
    },
    # Form 5
    {
        "code": "F5_AM_CH01_CIRCULAR_MEASURE",
        "name": "Chapter 1: Circular Measure",
        "chapter_number": 1,
        "form_level": 5,
        "category_key": "geometry_vectors",
        "category_label": "Geometry & Vectors",
        "sort_order": 11,
    },
    {
        "code": "F5_AM_CH02_DIFFERENTIATION",
        "name": "Chapter 2: Differentiation",
        "chapter_number": 2,
        "form_level": 5,
        "category_key": "calculus_motion",
        "category_label": "Calculus & Motion",
        "sort_order": 12,
    },
    {
        "code": "F5_AM_CH03_INTEGRATION",
        "name": "Chapter 3: Integration",
        "chapter_number": 3,
        "form_level": 5,
        "category_key": "calculus_motion",
        "category_label": "Calculus & Motion",
        "sort_order": 13,
    },
    {
        "code": "F5_AM_CH04_PERMUTATION_AND_COMBINATION",
        "name": "Chapter 4: Permutation and Combination",
        "chapter_number": 4,
        "form_level": 5,
        "category_key": "statistics_probability_decision_math",
        "category_label": "Statistics, Probability & Decision Math",
        "sort_order": 14,
    },
    {
        "code": "F5_AM_CH05_PROBABILITY_DISTRIBUTION",
        "name": "Chapter 5: Probability Distribution",
        "chapter_number": 5,
        "form_level": 5,
        "category_key": "statistics_probability_decision_math",
        "category_label": "Statistics, Probability & Decision Math",
        "sort_order": 15,
    },
    {
        "code": "F5_AM_CH06_TRIGONOMETRIC_FUNCTIONS",
        "name": "Chapter 6: Trigonometric Functions",
        "chapter_number": 6,
        "form_level": 5,
        "category_key": "algebra_functions",
        "category_label": "Algebra & Functions",
        "sort_order": 16,
    },
    {
        "code": "F5_AM_CH07_LINEAR_PROGRAMMING",
        "name": "Chapter 7: Linear Programming",
        "chapter_number": 7,
        "form_level": 5,
        "category_key": "statistics_probability_decision_math",
        "category_label": "Statistics, Probability & Decision Math",
        "sort_order": 17,
    },
    {
        "code": "F5_AM_CH08_KINEMATICS_OF_LINEAR_MOTION",
        "name": "Chapter 8: Kinematics of Linear Motion",
        "chapter_number": 8,
        "form_level": 5,
        "category_key": "calculus_motion",
        "category_label": "Calculus & Motion",
        "sort_order": 18,
    },
]

TOPIC_ROWS_BY_CODE = {row["code"]: row for row in TOPIC_ROWS}
TOPIC_ROWS_BY_FORM_CHAPTER = {(row["form_level"], row["chapter_number"]): row for row in TOPIC_ROWS}


def normalize_form_level(value):
    if value is None:
        return None
    if isinstance(value, int):
        return value

    text = str(value).strip()
    if not text:
        return None

    digits = "".join(ch for ch in text if ch.isdigit())
    if not digits:
        return None

    try:
        return int(digits)
    except ValueError:
        return None


def _normalize_chapter_number(value):
    if value is None:
        return None

    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def resolve_topic_category(form_level=None, chapter_number=None, code=None, name=None):
    row = TOPIC_ROWS_BY_CODE.get(str(code or "").strip())
    if row:
        return row["category_key"], row["category_label"]

    normalized_form_level = normalize_form_level(form_level)
    normalized_chapter_number = _normalize_chapter_number(chapter_number)
    if normalized_form_level is not None and normalized_chapter_number is not None:
        mapped = TOPIC_ROWS_BY_FORM_CHAPTER.get((normalized_form_level, normalized_chapter_number))
        if mapped:
            return mapped["category_key"], mapped["category_label"]

    source = str(name or "").lower()
    if any(token in source for token in ["differentiation", "integration", "kinematic", "motion", "calculus"]):
        return "calculus_motion", CATEGORY_LABELS["calculus_motion"]
    if any(token in source for token in ["geometry", "vector", "coordinate", "circle", "triangle", "circular"]):
        return "geometry_vectors", CATEGORY_LABELS["geometry_vectors"]
    if any(token in source for token in ["stat", "probability", "permutation", "combination", "index number", "linear programming", "decision"]):
        return "statistics_probability_decision_math", CATEGORY_LABELS["statistics_probability_decision_math"]
    if any(token in source for token in ["trigon", "sin", "cos", "tan", "function", "algebra", "equation", "quadratic", "progression", "logarithm", "linear law"]):
        return "algebra_functions", CATEGORY_LABELS["algebra_functions"]

    return "algebra_functions", CATEGORY_LABELS["algebra_functions"]


def resolve_topic_sort_order(form_level=None, chapter_number=None, code=None):
    row = TOPIC_ROWS_BY_CODE.get(str(code or "").strip())
    if row:
        return int(row["sort_order"])

    normalized_form_level = normalize_form_level(form_level)
    normalized_chapter_number = _normalize_chapter_number(chapter_number)
    if normalized_form_level is not None and normalized_chapter_number is not None:
        mapped = TOPIC_ROWS_BY_FORM_CHAPTER.get((normalized_form_level, normalized_chapter_number))
        if mapped:
            return int(mapped["sort_order"])
        return normalized_form_level * 100 + normalized_chapter_number

    return 0
