"""Seed demo data aligned to the SPM Additional Mathematics syllabus.

Run with the backend environment active:

python -m backend.scripts.seed_demo
"""
from __future__ import annotations

import sys
from datetime import datetime, timedelta
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import func

load_dotenv()

# Ensure repo root is on sys.path so `import backend` works when running the script directly.
repo_root = Path(__file__).resolve().parents[2]
if str(repo_root) not in sys.path:
    sys.path.insert(0, str(repo_root))

from backend.app.database import SessionLocal
from backend.app import crud, models
from backend.app.practice_bank import build_syllabus_practice_bank
from backend.scripts.seed_topics import seed_topics


DEMO_PASSWORD = "DemoPass123!"

# Previous demo data (to be removed safely).
OLD_DEMO_EMAILS = [
    "aina.teacher@demo.edu",
    "haris.teacher@demo.edu",
    "nadia.student@demo.edu",
    "irfan.student@demo.edu",
    "siti.student@demo.edu",
    "weiming.student@demo.edu",
    "alicia.student@demo.edu",
    "rahul.student@demo.edu",
    "amir.student@demo.edu",
    "syafiqah.student@demo.edu",
    "kelvin.student@demo.edu",
    "farah.student@demo.edu",
]

OLD_DEMO_CLASS_CODES = ["F4A101", "F5B202", "F5C303"]

DEMO_TEACHERS = [
    {"full_name": "Ms. Tan Mei Ling", "email": "tan.meiling@spm-demo.edu"},
    {"full_name": "Mr. Ahmad Hafiz", "email": "ahmad.hafiz@spm-demo.edu"},
]

DEMO_STUDENTS = [
    {"full_name": "Jason Ng", "email": "jason.ng@spm-demo.edu"},
    {"full_name": "Nur Aisyah", "email": "nur.aisyah@spm-demo.edu"},
    {"full_name": "Tan Wei Jun", "email": "tan.weijun@spm-demo.edu"},
    {"full_name": "Siti Nurhaliza", "email": "siti.nurhaliza@spm-demo.edu"},
    {"full_name": "Lim Jia En", "email": "lim.jiaen@spm-demo.edu"},
    {"full_name": "Muhammad Danish", "email": "muhammad.danish@spm-demo.edu"},
    {"full_name": "Chong Kai Xin", "email": "chong.kaixin@spm-demo.edu"},
    {"full_name": "Arif Hakimi", "email": "arif.hakimi@spm-demo.edu"},
    {"full_name": "Priya Nair", "email": "priya.nair@spm-demo.edu"},
    {"full_name": "Lee Xin Yi", "email": "lee.xinyi@spm-demo.edu"},
    {"full_name": "Amirul Syafiq", "email": "amirul.syafiq@spm-demo.edu"},
    {"full_name": "Wong Zhi Hao", "email": "wong.zhihao@spm-demo.edu"},
]

FORM4_STUDENT_EMAILS = [
    "jason.ng@spm-demo.edu",
    "nur.aisyah@spm-demo.edu",
    "tan.weijun@spm-demo.edu",
    "siti.nurhaliza@spm-demo.edu",
    "lim.jiaen@spm-demo.edu",
    "muhammad.danish@spm-demo.edu",
]

FORM5_STUDENT_EMAILS = [
    "chong.kaixin@spm-demo.edu",
    "arif.hakimi@spm-demo.edu",
    "priya.nair@spm-demo.edu",
    "lee.xinyi@spm-demo.edu",
    "amirul.syafiq@spm-demo.edu",
    "wong.zhihao@spm-demo.edu",
]

DEMO_CLASSROOMS = [
    {
        "name": "Form 4 Add Maths - Core Foundations",
        "code": "F4CORE",
        "teacher_email": "tan.meiling@spm-demo.edu",
        "students": FORM4_STUDENT_EMAILS,
    },
    {
        "name": "Form 4 Add Maths - Geometry and Vectors",
        "code": "F4GEOM",
        "teacher_email": "tan.meiling@spm-demo.edu",
        "students": FORM4_STUDENT_EMAILS,
    },
    {
        "name": "Form 5 Add Maths - Calculus and Circular Measure",
        "code": "F5CALC",
        "teacher_email": "ahmad.hafiz@spm-demo.edu",
        "students": FORM5_STUDENT_EMAILS,
    },
    {
        "name": "Form 5 Add Maths - Probability and Trigonometry",
        "code": "F5PROB",
        "teacher_email": "ahmad.hafiz@spm-demo.edu",
        "students": FORM5_STUDENT_EMAILS,
    },
]

DEMO_QUIZZES = [
    {
        "title": "Functions and Mapping Practice",
        "class_code": "F4CORE",
        "teacher_email": "tan.meiling@spm-demo.edu",
        "topic_code": "F4_AM_CH01_FUNCTIONS",
        "description": "Form 4 | Chapter 1 Functions | Subtopics: notation, domain, range, mapping.",
        "due_in_days": 5,
        "time_limit_minutes": 20,
        "questions": [
            {
                "question_text": "The relation {(1,2),(2,4),(3,6)} is a function because:",
                "question_type": "multiple_choice",
                "options": [
                    "each input has exactly one output",
                    "input 2 has two outputs",
                    "outputs are not increasing",
                    "domain is empty",
                ],
                "answer_key": "each input has exactly one output",
                "difficulty": "easy",
            },
            {
                "question_text": "If f(x) = 2x - 5, find f(3).",
                "question_type": "multiple_choice",
                "options": ["1", "-1", "6", "11"],
                "answer_key": "1",
                "difficulty": "easy",
            },
            {
                "question_text": "For g(x) = x^2 + 1, what is g(-2)?",
                "question_type": "multiple_choice",
                "options": ["3", "-3", "5", "-5"],
                "answer_key": "5",
                "difficulty": "easy",
            },
            {
                "question_text": "The domain of h(x) = 1/(x - 4) is all real numbers except:",
                "question_type": "multiple_choice",
                "options": ["4", "0", "-4", "1"],
                "answer_key": "4",
                "difficulty": "medium",
            },
            {
                "question_text": "Which set can be the range of y = x^2?",
                "question_type": "multiple_choice",
                "options": ["y >= 0", "y <= 0", "all real numbers", "y < 0"],
                "answer_key": "y >= 0",
                "difficulty": "medium",
            },
        ],
    },
    {
        "title": "Composite and Inverse Functions",
        "class_code": "F4CORE",
        "teacher_email": "tan.meiling@spm-demo.edu",
        "topic_code": "F4_AM_CH01_FUNCTIONS",
        "description": "Form 4 | Chapter 1 Functions | Subtopics: composite functions, inverse functions.",
        "due_in_days": 6,
        "time_limit_minutes": 25,
        "questions": [
            {
                "question_text": "If f(x) = x + 2 and g(x) = 3x, find (f o g)(x).",
                "question_type": "multiple_choice",
                "options": ["3x + 2", "3x + 6", "x + 5", "x + 6"],
                "answer_key": "3x + 2",
                "difficulty": "easy",
            },
            {
                "question_text": "Given f(x) = x + 2 and g(x) = 3x, find (g o f)(1).",
                "question_type": "multiple_choice",
                "options": ["3", "6", "9", "12"],
                "answer_key": "9",
                "difficulty": "easy",
            },
            {
                "question_text": "The inverse of h(x) = 2x - 8 is:",
                "question_type": "multiple_choice",
                "options": ["(x + 8) / 2", "2x + 8", "x / 2 - 8", "x - 4"],
                "answer_key": "(x + 8) / 2",
                "difficulty": "medium",
            },
            {
                "question_text": "If k(x) = x^2 with domain x >= 0, then k^-1(x) is:",
                "question_type": "multiple_choice",
                "options": ["sqrt(x)", "-sqrt(x)", "x^2", "1/x"],
                "answer_key": "sqrt(x)",
                "difficulty": "medium",
            },
            {
                "question_text": "Is m(x) = x^2 one-to-one on all real numbers?",
                "question_type": "multiple_choice",
                "options": ["No", "Yes", "Only if x > 0", "Only if x < 0"],
                "answer_key": "No",
                "difficulty": "medium",
            },
        ],
    },
    {
        "title": "Quadratic Equations and Roots",
        "class_code": "F4CORE",
        "teacher_email": "tan.meiling@spm-demo.edu",
        "topic_code": "F4_AM_CH02_QUADRATIC_FUNCTIONS",
        "description": "Form 4 | Chapter 2 Quadratic Functions | Subtopics: discriminant, roots, vertex.",
        "due_in_days": 7,
        "time_limit_minutes": 25,
        "questions": [
            {
                "question_text": "Solve x^2 - 7x + 12 = 0.",
                "question_type": "short_answer",
                "answer_key": "x = 3 or x = 4",
                "difficulty": "medium",
            },
            {
                "question_text": "Find the discriminant of x^2 + 4x + 5.",
                "question_type": "multiple_choice",
                "options": ["-4", "0", "4", "16"],
                "answer_key": "-4",
                "difficulty": "medium",
            },
            {
                "question_text": "The equation x^2 - 2x + 1 = 0 has:",
                "question_type": "multiple_choice",
                "options": ["two distinct real roots", "one repeated root", "no real roots", "three roots"],
                "answer_key": "one repeated root",
                "difficulty": "easy",
            },
            {
                "question_text": "The x-coordinate of the vertex for y = x^2 - 6x + 5 is:",
                "question_type": "multiple_choice",
                "options": ["-3", "0", "3", "6"],
                "answer_key": "3",
                "difficulty": "easy",
            },
            {
                "question_text": "If the roots of x^2 - 5x + k = 0 are 2 and 3, find k.",
                "question_type": "multiple_choice",
                "options": ["5", "6", "7", "8"],
                "answer_key": "6",
                "difficulty": "medium",
            },
        ],
    },
    {
        "title": "Indices, Surds and Logarithms Review",
        "class_code": "F4CORE",
        "teacher_email": "tan.meiling@spm-demo.edu",
        "topic_code": "F4_AM_CH04_INDICES_SURDS_AND_LOGARITHMS",
        "description": "Form 4 | Chapter 4 Indices, Surds and Logarithms | Subtopics: laws and applications.",
        "due_in_days": 8,
        "time_limit_minutes": 25,
        "questions": [
            {
                "question_text": "Simplify 2^3 * 2^4.",
                "question_type": "multiple_choice",
                "options": ["2^7", "2^12", "2^1", "2^5"],
                "answer_key": "2^7",
                "difficulty": "easy",
            },
            {
                "question_text": "Simplify sqrt(50) in surd form.",
                "question_type": "short_answer",
                "answer_key": "5*sqrt(2)",
                "difficulty": "medium",
            },
            {
                "question_text": "Evaluate 27^(1/3).",
                "question_type": "multiple_choice",
                "options": ["2", "3", "6", "9"],
                "answer_key": "3",
                "difficulty": "easy",
            },
            {
                "question_text": "If log10(x) = 2, then x =",
                "question_type": "multiple_choice",
                "options": ["20", "100", "200", "1000"],
                "answer_key": "100",
                "difficulty": "easy",
            },
            {
                "question_text": "Compute log2(8) + log2(4).",
                "question_type": "multiple_choice",
                "options": ["3", "4", "5", "6"],
                "answer_key": "5",
                "difficulty": "medium",
            },
        ],
    },
    {
        "title": "Arithmetic and Geometric Progressions",
        "class_code": "F4CORE",
        "teacher_email": "tan.meiling@spm-demo.edu",
        "topic_code": "F4_AM_CH05_PROGRESSIONS",
        "description": "Form 4 | Chapter 5 Progressions | Subtopics: nth term, sum of AP and GP.",
        "due_in_days": 9,
        "time_limit_minutes": 25,
        "questions": [
            {
                "question_text": "Find the 5th term of the AP with a = 4 and d = 3.",
                "question_type": "multiple_choice",
                "options": ["10", "13", "16", "19"],
                "answer_key": "16",
                "difficulty": "easy",
            },
            {
                "question_text": "Find the sum of the first 5 terms of the AP 2, 5, 8, 11, 14.",
                "question_type": "multiple_choice",
                "options": ["30", "35", "40", "45"],
                "answer_key": "40",
                "difficulty": "easy",
            },
            {
                "question_text": "Find the 4th term of the GP with a = 3 and r = 2.",
                "question_type": "multiple_choice",
                "options": ["12", "18", "24", "30"],
                "answer_key": "24",
                "difficulty": "easy",
            },
            {
                "question_text": "The common ratio of 6, 12, 24, ... is:",
                "question_type": "multiple_choice",
                "options": ["2", "3", "4", "6"],
                "answer_key": "2",
                "difficulty": "easy",
            },
            {
                "question_text": "Sum of the first 3 terms of GP with a = 5 and r = 0.5 is:",
                "question_type": "short_answer",
                "answer_key": "8.75",
                "difficulty": "medium",
            },
        ],
    },
    {
        "title": "Coordinate Geometry and Vectors",
        "class_code": "F4GEOM",
        "teacher_email": "tan.meiling@spm-demo.edu",
        "topic_code": "F4_AM_CH07_COORDINATE_GEOMETRY",
        "description": "Form 4 | Chapter 7 Coordinate Geometry | Subtopics: midpoint, gradient, vectors.",
        "due_in_days": 10,
        "time_limit_minutes": 25,
        "questions": [
            {
                "question_text": "Find the midpoint of (2,3) and (8,7).",
                "question_type": "multiple_choice",
                "options": ["(5,5)", "(6,5)", "(5,6)", "(4,4)"],
                "answer_key": "(5,5)",
                "difficulty": "easy",
            },
            {
                "question_text": "Find the gradient between (1,2) and (5,10).",
                "question_type": "multiple_choice",
                "options": ["1", "2", "3", "4"],
                "answer_key": "2",
                "difficulty": "easy",
            },
            {
                "question_text": "Equation of a line with gradient 3 passing through (0,2) is:",
                "question_type": "multiple_choice",
                "options": ["y = 3x + 2", "y = 2x + 3", "y = 3x - 2", "y = x + 2"],
                "answer_key": "y = 3x + 2",
                "difficulty": "easy",
            },
            {
                "question_text": "If a = (2,1) and b = (1,4), then a + b =",
                "question_type": "multiple_choice",
                "options": ["(3,5)", "(1,3)", "(2,5)", "(5,3)"],
                "answer_key": "(3,5)",
                "difficulty": "easy",
            },
            {
                "question_text": "The magnitude of vector (3,4) is:",
                "question_type": "multiple_choice",
                "options": ["5", "6", "7", "8"],
                "answer_key": "5",
                "difficulty": "easy",
            },
        ],
    },
    {
        "title": "Solution of Triangles",
        "class_code": "F4GEOM",
        "teacher_email": "tan.meiling@spm-demo.edu",
        "topic_code": "F4_AM_CH09_SOLUTION_OF_TRIANGLES",
        "description": "Form 4 | Chapter 9 Solution of Triangles | Subtopics: sine rule, cosine rule, area.",
        "due_in_days": 11,
        "time_limit_minutes": 25,
        "questions": [
            {
                "question_text": "In a triangle, A = 30 degrees, B = 90 degrees, and side a = 5. Find side b.",
                "question_type": "short_answer",
                "answer_key": "10",
                "difficulty": "medium",
            },
            {
                "question_text": "Area of a triangle with sides 6 and 8 and included angle 90 degrees is:",
                "question_type": "multiple_choice",
                "options": ["12", "20", "24", "30"],
                "answer_key": "24",
                "difficulty": "easy",
            },
            {
                "question_text": "Using cosine rule, if a = 5, b = 5, and C = 60 degrees, then c =",
                "question_type": "multiple_choice",
                "options": ["4", "5", "6", "7"],
                "answer_key": "5",
                "difficulty": "medium",
            },
            {
                "question_text": "If opposite = 9 and hypotenuse = 15, then sin(theta) =",
                "question_type": "multiple_choice",
                "options": ["3/5", "5/3", "2/3", "3/4"],
                "answer_key": "3/5",
                "difficulty": "easy",
            },
            {
                "question_text": "If all three sides are known, which rule is best to find an angle?",
                "question_type": "multiple_choice",
                "options": ["cosine rule", "sine rule", "Pythagoras", "area formula"],
                "answer_key": "cosine rule",
                "difficulty": "easy",
            },
        ],
    },
    {
        "title": "Index Number and Composite Index",
        "class_code": "F4CORE",
        "teacher_email": "tan.meiling@spm-demo.edu",
        "topic_code": "F4_AM_CH10_INDEX_NUMBER",
        "description": "Form 4 | Chapter 10 Index Number | Subtopics: simple index, weighted index.",
        "due_in_days": 12,
        "time_limit_minutes": 20,
        "questions": [
            {
                "question_text": "Base price is 50 and current price is 60. The index number is:",
                "question_type": "multiple_choice",
                "options": ["110", "120", "125", "130"],
                "answer_key": "120",
                "difficulty": "easy",
            },
            {
                "question_text": "An index number of 125 means the price has increased by:",
                "question_type": "multiple_choice",
                "options": ["5%", "10%", "25%", "35%"],
                "answer_key": "25%",
                "difficulty": "easy",
            },
            {
                "question_text": "Weighted index: A goes 10 to 12 (weight 2), B goes 20 to 25 (weight 1). Index is:",
                "question_type": "multiple_choice",
                "options": ["115", "120", "122.5", "130"],
                "answer_key": "122.5",
                "difficulty": "hard",
            },
            {
                "question_text": "If CPI rises from 110 to 121, the inflation rate is:",
                "question_type": "multiple_choice",
                "options": ["5%", "10%", "11%", "21%"],
                "answer_key": "10%",
                "difficulty": "medium",
            },
            {
                "question_text": "Index number compares current prices to:",
                "question_type": "multiple_choice",
                "options": ["base year prices", "future prices", "discount prices", "random prices"],
                "answer_key": "base year prices",
                "difficulty": "easy",
            },
        ],
    },
    {
        "title": "Circular Measure Basics",
        "class_code": "F5CALC",
        "teacher_email": "ahmad.hafiz@spm-demo.edu",
        "topic_code": "F5_AM_CH01_CIRCULAR_MEASURE",
        "description": "Form 5 | Chapter 1 Circular Measure | Subtopics: radians, arc length, sector area.",
        "due_in_days": 6,
        "time_limit_minutes": 20,
        "questions": [
            {
                "question_text": "Convert 150 degrees to radians.",
                "question_type": "multiple_choice",
                "options": ["5pi/6", "3pi/4", "2pi/3", "pi/6"],
                "answer_key": "5pi/6",
                "difficulty": "easy",
            },
            {
                "question_text": "Arc length when r = 6 and theta = pi/3 is:",
                "question_type": "multiple_choice",
                "options": ["2pi", "3pi", "4pi", "6pi"],
                "answer_key": "2pi",
                "difficulty": "medium",
            },
            {
                "question_text": "Sector area when r = 4 and theta = pi/2 is:",
                "question_type": "multiple_choice",
                "options": ["2pi", "4pi", "6pi", "8pi"],
                "answer_key": "4pi",
                "difficulty": "medium",
            },
            {
                "question_text": "pi radians is equal to:",
                "question_type": "multiple_choice",
                "options": ["90 degrees", "120 degrees", "180 degrees", "360 degrees"],
                "answer_key": "180 degrees",
                "difficulty": "easy",
            },
            {
                "question_text": "Angle pi/4 is what fraction of a full circle?",
                "question_type": "multiple_choice",
                "options": ["1/8", "1/6", "1/4", "1/2"],
                "answer_key": "1/8",
                "difficulty": "easy",
            },
        ],
    },
    {
        "title": "Differentiation Fundamentals",
        "class_code": "F5CALC",
        "teacher_email": "ahmad.hafiz@spm-demo.edu",
        "topic_code": "F5_AM_CH02_DIFFERENTIATION",
        "description": "Form 5 | Chapter 2 Differentiation | Subtopics: derivatives, tangent, stationary points.",
        "due_in_days": 7,
        "time_limit_minutes": 25,
        "questions": [
            {
                "question_text": "Differentiate y = x^3.",
                "question_type": "multiple_choice",
                "options": ["3x^2", "x^2", "3x", "x^3"],
                "answer_key": "3x^2",
                "difficulty": "easy",
            },
            {
                "question_text": "For y = x^2 + 1, the gradient at x = 2 is:",
                "question_type": "multiple_choice",
                "options": ["2", "3", "4", "5"],
                "answer_key": "4",
                "difficulty": "easy",
            },
            {
                "question_text": "Find the second derivative of y = x^3.",
                "question_type": "multiple_choice",
                "options": ["6x", "3x^2", "2x", "x"],
                "answer_key": "6x",
                "difficulty": "medium",
            },
            {
                "question_text": "Equation of the tangent to y = 2x^2 at x = 1 is:",
                "question_type": "multiple_choice",
                "options": ["y = 4x - 2", "y = 2x + 1", "y = 4x + 2", "y = x + 2"],
                "answer_key": "y = 4x - 2",
                "difficulty": "medium",
            },
            {
                "question_text": "The x-coordinate of the stationary point of y = x^2 - 4x + 3 is:",
                "question_type": "multiple_choice",
                "options": ["1", "2", "3", "4"],
                "answer_key": "2",
                "difficulty": "medium",
            },
        ],
    },
    {
        "title": "Integration Fundamentals",
        "class_code": "F5CALC",
        "teacher_email": "ahmad.hafiz@spm-demo.edu",
        "topic_code": "F5_AM_CH03_INTEGRATION",
        "description": "Form 5 | Chapter 3 Integration | Subtopics: indefinite/definite integrals, area.",
        "due_in_days": 8,
        "time_limit_minutes": 25,
        "questions": [
            {
                "question_text": "Integrate 3x^2 dx.",
                "question_type": "multiple_choice",
                "options": ["x^3 + C", "3x + C", "x^2 + C", "6x + C"],
                "answer_key": "x^3 + C",
                "difficulty": "easy",
            },
            {
                "question_text": "Integrate 4x^3 dx.",
                "question_type": "multiple_choice",
                "options": ["x^4 + C", "2x^2 + C", "4x^2 + C", "x^3 + C"],
                "answer_key": "x^4 + C",
                "difficulty": "easy",
            },
            {
                "question_text": "Evaluate the definite integral of 2x from 0 to 3.",
                "question_type": "multiple_choice",
                "options": ["6", "9", "12", "18"],
                "answer_key": "9",
                "difficulty": "medium",
            },
            {
                "question_text": "Area under y = x from 0 to 4 is:",
                "question_type": "multiple_choice",
                "options": ["4", "6", "8", "10"],
                "answer_key": "8",
                "difficulty": "medium",
            },
            {
                "question_text": "If F'(x) = 5x^4, then F(x) =",
                "question_type": "multiple_choice",
                "options": ["x^5 + C", "5x^5 + C", "x^4 + C", "25x^3 + C"],
                "answer_key": "x^5 + C",
                "difficulty": "medium",
            },
        ],
    },
    {
        "title": "Probability and Normal Distribution",
        "class_code": "F5PROB",
        "teacher_email": "ahmad.hafiz@spm-demo.edu",
        "topic_code": "F5_AM_CH05_PROBABILITY_DISTRIBUTION",
        "description": "Form 5 | Chapter 5 Probability Distribution | Subtopics: binomial, normal basics.",
        "due_in_days": 9,
        "time_limit_minutes": 25,
        "questions": [
            {
                "question_text": "For a binomial distribution with n = 4 and p = 0.5, the mean is:",
                "question_type": "multiple_choice",
                "options": ["1", "2", "3", "4"],
                "answer_key": "2",
                "difficulty": "easy",
            },
            {
                "question_text": "Probability of getting exactly 2 heads in 3 fair coin tosses is:",
                "question_type": "multiple_choice",
                "options": ["1/8", "3/8", "1/2", "3/4"],
                "answer_key": "3/8",
                "difficulty": "medium",
            },
            {
                "question_text": "Standard deviation of binomial with n = 9 and p = 0.5 is:",
                "question_type": "multiple_choice",
                "options": ["1", "1.5", "2", "3"],
                "answer_key": "1.5",
                "difficulty": "medium",
            },
            {
                "question_text": "For a normal distribution with mean 50 and sd 5, the z-score of 60 is:",
                "question_type": "multiple_choice",
                "options": ["1", "2", "3", "4"],
                "answer_key": "2",
                "difficulty": "easy",
            },
            {
                "question_text": "Which is a discrete random variable?",
                "question_type": "multiple_choice",
                "options": ["number of goals scored", "height of a student", "weight of a bag", "temperature"],
                "answer_key": "number of goals scored",
                "difficulty": "easy",
            },
        ],
    },
    {
        "title": "Trigonometric Functions and Identities",
        "class_code": "F5PROB",
        "teacher_email": "ahmad.hafiz@spm-demo.edu",
        "topic_code": "F5_AM_CH06_TRIGONOMETRIC_FUNCTIONS",
        "description": "Form 5 | Chapter 6 Trigonometric Functions | Subtopics: graphs, identities, angles.",
        "due_in_days": 10,
        "time_limit_minutes": 25,
        "questions": [
            {
                "question_text": "Which identity is always true?",
                "question_type": "multiple_choice",
                "options": ["sin^2 x + cos^2 x = 1", "sin x + cos x = 1", "tan x = sin x", "cos x = 0"],
                "answer_key": "sin^2 x + cos^2 x = 1",
                "difficulty": "easy",
            },
            {
                "question_text": "cos(-30 degrees) equals:",
                "question_type": "multiple_choice",
                "options": ["-cos 30", "cos 30", "sin 30", "-sin 30"],
                "answer_key": "cos 30",
                "difficulty": "easy",
            },
            {
                "question_text": "The amplitude of y = 3 sin x is:",
                "question_type": "multiple_choice",
                "options": ["1", "2", "3", "6"],
                "answer_key": "3",
                "difficulty": "easy",
            },
            {
                "question_text": "The period of y = sin(2x) is:",
                "question_type": "multiple_choice",
                "options": ["2pi", "pi", "pi/2", "4pi"],
                "answer_key": "pi",
                "difficulty": "medium",
            },
            {
                "question_text": "A double-angle identity for cosine is:",
                "question_type": "multiple_choice",
                "options": ["cos 2x = 1 - 2 sin^2 x", "cos 2x = 2 sin x", "cos 2x = sin 2x", "cos 2x = tan x"],
                "answer_key": "cos 2x = 1 - 2 sin^2 x",
                "difficulty": "medium",
            },
        ],
    },
    {
        "title": "Linear Programming and Kinematics",
        "class_code": "F5CALC",
        "teacher_email": "ahmad.hafiz@spm-demo.edu",
        "topic_code": "F5_AM_CH08_KINEMATICS_OF_LINEAR_MOTION",
        "description": "Form 5 | Chapters 7-8 | Subtopics: constraints, feasible region, kinematics.",
        "due_in_days": 11,
        "time_limit_minutes": 25,
        "questions": [
            {
                "question_text": "If u = 2, a = 3, and t = 4, then v = u + at =",
                "question_type": "multiple_choice",
                "options": ["8", "10", "12", "14"],
                "answer_key": "14",
                "difficulty": "easy",
            },
            {
                "question_text": "If u = 0, a = 2, and t = 5, then s = ut + 0.5at^2 is:",
                "question_type": "multiple_choice",
                "options": ["10", "20", "25", "30"],
                "answer_key": "25",
                "difficulty": "easy",
            },
            {
                "question_text": "If s = 2t^2, then velocity v = ds/dt is:",
                "question_type": "multiple_choice",
                "options": ["2t", "4t", "t^2", "4"],
                "answer_key": "4t",
                "difficulty": "medium",
            },
            {
                "question_text": "With constraints x >= 0, y >= 0, x + y <= 6, which point is feasible?",
                "question_type": "multiple_choice",
                "options": ["(2,3)", "(4,4)", "(-1,2)", "(6,1)"],
                "answer_key": "(2,3)",
                "difficulty": "medium",
            },
            {
                "question_text": "In objective function P = 3x + 2y, the coefficient 3 represents:",
                "question_type": "multiple_choice",
                "options": ["profit per unit of x", "profit per unit of y", "constraint value", "total sales"],
                "answer_key": "profit per unit of x",
                "difficulty": "easy",
            },
        ],
    },
]

DEMO_COMMUNITY_POSTS = [
    {
        "student_email": "jason.ng@spm-demo.edu",
        "topic_code": "F4_AM_CH01_FUNCTIONS",
        "title": "Relation vs function check",
        "content": "I drew a mapping diagram and one input points to two outputs. Does that break the function rule?",
        "comments": [
            {
                "user_email": "nur.aisyah@spm-demo.edu",
                "content": "Yes, a function needs exactly one output for each input.",
            },
            {
                "user_email": "tan.meiling@spm-demo.edu",
                "content": "Correct. If any input maps to two outputs, it is not a function.",
                "verify": True,
                "mark_solved": True,
            },
        ],
    },
    {
        "student_email": "nur.aisyah@spm-demo.edu",
        "topic_code": "F4_AM_CH01_FUNCTIONS",
        "title": "Composite order confusion",
        "content": "I keep mixing up fg(x) and gf(x). Any quick tip to remember the order?",
        "comments": [
            {
                "user_email": "tan.weijun@spm-demo.edu",
                "content": "Work inside first, like f(g(x)) means do g then f.",
            },
            {
                "user_email": "tan.meiling@spm-demo.edu",
                "content": "Write the outer function first: f(g(x)) applies g then f.",
                "verify": True,
            },
        ],
    },
    {
        "student_email": "tan.weijun@spm-demo.edu",
        "topic_code": "F4_AM_CH02_QUADRATIC_FUNCTIONS",
        "title": "Discriminant and root types",
        "content": "Why does the discriminant decide how many roots a quadratic has?",
        "comments": [
            {
                "user_email": "siti.nurhaliza@spm-demo.edu",
                "content": "It comes from the quadratic formula. The sqrt part decides if roots are real.",
            },
            {
                "user_email": "tan.meiling@spm-demo.edu",
                "content": "Exactly. If b^2-4ac is negative, the square root is not real.",
                "verify": True,
                "mark_solved": True,
            },
        ],
    },
    {
        "student_email": "siti.nurhaliza@spm-demo.edu",
        "topic_code": "F4_AM_CH04_INDICES_SURDS_AND_LOGARITHMS",
        "title": "Surds with conjugates",
        "content": "How do I simplify surds when the denominator has a square root?",
        "comments": [
            {
                "user_email": "lim.jiaen@spm-demo.edu",
                "content": "Multiply by the conjugate to remove the surd in the denominator.",
            },
            {
                "user_email": "tan.meiling@spm-demo.edu",
                "content": "Yes, use the conjugate to rationalize the denominator.",
                "verify": True,
            },
        ],
    },
    {
        "student_email": "lim.jiaen@spm-demo.edu",
        "topic_code": "F4_AM_CH05_PROGRESSIONS",
        "title": "Finding the common ratio",
        "content": "I see a GP like 3, 6, 12, ... How do I confirm the common ratio quickly?",
        "comments": [
            {
                "user_email": "muhammad.danish@spm-demo.edu",
                "content": "Divide any term by the previous term. Here 6/3 = 2.",
            },
            {
                "user_email": "tan.meiling@spm-demo.edu",
                "content": "Good tip. r is the constant ratio between consecutive terms.",
                "verify": True,
                "mark_solved": True,
            },
        ],
    },
    {
        "student_email": "muhammad.danish@spm-demo.edu",
        "topic_code": "F4_AM_CH09_SOLUTION_OF_TRIANGLES",
        "title": "Sine rule with two angles",
        "content": "If I know two angles and one side, which version of the sine rule should I use?",
        "comments": [
            {
                "user_email": "jason.ng@spm-demo.edu",
                "content": "Use a/sin A = b/sin B. Pick the side and angle you know.",
            },
            {
                "user_email": "tan.meiling@spm-demo.edu",
                "content": "Correct. Match each side with its opposite angle in the ratio.",
                "verify": True,
            },
        ],
    },
    {
        "student_email": "chong.kaixin@spm-demo.edu",
        "topic_code": "F5_AM_CH01_CIRCULAR_MEASURE",
        "title": "150 degrees to radians (photo)",
        "content": "I snapped a photo of a circle diagram. How do I convert 150 degrees to radians?",
        "comments": [
            {
                "user_email": "arif.hakimi@spm-demo.edu",
                "content": "Multiply by pi/180. 150 * pi/180 = 5pi/6.",
            },
            {
                "user_email": "ahmad.hafiz@spm-demo.edu",
                "content": "Yes, use pi/180 to convert. The answer is 5pi/6.",
                "verify": True,
                "mark_solved": True,
            },
        ],
    },
    {
        "student_email": "arif.hakimi@spm-demo.edu",
        "topic_code": "F5_AM_CH02_DIFFERENTIATION",
        "title": "Why derivative is tangent gradient",
        "content": "Is dy/dx always the gradient of the tangent line?",
        "comments": [
            {
                "user_email": "priya.nair@spm-demo.edu",
                "content": "It is the slope at a specific point, so it matches the tangent gradient.",
            },
            {
                "user_email": "ahmad.hafiz@spm-demo.edu",
                "content": "Yes, the derivative gives the instantaneous rate of change at that point.",
                "verify": True,
            },
        ],
    },
    {
        "student_email": "priya.nair@spm-demo.edu",
        "topic_code": "F5_AM_CH03_INTEGRATION",
        "title": "Choosing limits for area",
        "content": "I have a sketch of y = x^2 and a shaded region. How do I set the limits? (photo attached)",
        "comments": [
            {
                "user_email": "lee.xinyi@spm-demo.edu",
                "content": "Use the x-values where the region starts and ends.",
            },
            {
                "user_email": "ahmad.hafiz@spm-demo.edu",
                "content": "Exactly. Find the intersection points to decide the bounds.",
                "verify": True,
            },
        ],
    },
    {
        "student_email": "lee.xinyi@spm-demo.edu",
        "topic_code": "F5_AM_CH04_PERMUTATION_AND_COMBINATION",
        "title": "Permutation or combination?",
        "content": "How can I tell when order matters in a counting problem?",
        "comments": [
            {
                "user_email": "amirul.syafiq@spm-demo.edu",
                "content": "If swapping items changes the outcome, it is a permutation.",
            },
            {
                "user_email": "ahmad.hafiz@spm-demo.edu",
                "content": "Think about whether the arrangement changes the result. If yes, use nPr.",
                "verify": True,
                "mark_solved": True,
            },
        ],
    },
    {
        "student_email": "amirul.syafiq@spm-demo.edu",
        "topic_code": "F5_AM_CH05_PROBABILITY_DISTRIBUTION",
        "title": "When to use binomial distribution",
        "content": "I am unsure if a question should use binomial or normal distribution.",
        "comments": [
            {
                "user_email": "wong.zhihao@spm-demo.edu",
                "content": "Binomial works when trials are fixed and independent with two outcomes.",
            },
            {
                "user_email": "ahmad.hafiz@spm-demo.edu",
                "content": "Correct. Check for fixed n, constant p, and independent trials.",
                "verify": True,
            },
        ],
    },
    {
        "student_email": "wong.zhihao@spm-demo.edu",
        "topic_code": "F5_AM_CH06_TRIGONOMETRIC_FUNCTIONS",
        "title": "Sine graph amplitude and period",
        "content": "How do I read amplitude and period quickly from y = 2 sin(3x)?",
        "comments": [
            {
                "user_email": "chong.kaixin@spm-demo.edu",
                "content": "Amplitude is 2 and period is 2pi/3.",
            },
            {
                "user_email": "ahmad.hafiz@spm-demo.edu",
                "content": "Yes. Amplitude is |2| and period is 2pi/3.",
                "verify": True,
            },
        ],
    },
    {
        "student_email": "chong.kaixin@spm-demo.edu",
        "topic_code": "F5_AM_CH07_LINEAR_PROGRAMMING",
        "title": "Shading feasible region",
        "content": "I drew the constraints and took a photo of my graph. How do I shade the feasible region?",
        "comments": [
            {
                "user_email": "arif.hakimi@spm-demo.edu",
                "content": "Test a point like (0,0) and shade the region that satisfies all constraints.",
            },
            {
                "user_email": "ahmad.hafiz@spm-demo.edu",
                "content": "Good approach. Use a test point to decide which side of each line works.",
                "verify": True,
            },
        ],
    },
    {
        "student_email": "arif.hakimi@spm-demo.edu",
        "topic_code": "F5_AM_CH08_KINEMATICS_OF_LINEAR_MOTION",
        "title": "Velocity vs acceleration",
        "content": "I keep mixing up velocity and acceleration in the formulae. Any quick explanation?",
        "comments": [
            {
                "user_email": "priya.nair@spm-demo.edu",
                "content": "Velocity is rate of change of displacement, acceleration is rate of change of velocity.",
            },
            {
                "user_email": "ahmad.hafiz@spm-demo.edu",
                "content": "Yes, velocity is first derivative of displacement and acceleration is second derivative.",
                "verify": True,
            },
        ],
    },
    {
        "student_email": "priya.nair@spm-demo.edu",
        "topic_code": "F5_AM_CH01_CIRCULAR_MEASURE",
        "title": "VQA tutor for handwritten diagram?",
        "content": "Can the VQA tutor read a handwritten sector diagram? I want to try the image feature.",
        "comments": [
            {
                "user_email": "lee.xinyi@spm-demo.edu",
                "content": "Try a clear photo with labels. The tutor gives hints if the diagram is readable.",
            },
            {
                "user_email": "ahmad.hafiz@spm-demo.edu",
                "content": "Use a well-lit image and a short prompt for the best hints.",
                "verify": True,
            },
        ],
    },
]


DEMO_EMAILS = sorted({row["email"] for row in DEMO_TEACHERS + DEMO_STUDENTS})
DEMO_CLASS_CODES = [row["code"] for row in DEMO_CLASSROOMS]


def _lower_list(values: list[str]):
    return [str(value).strip().lower() for value in values if str(value).strip()]


def cleanup_demo_data(db):
    """Remove older demo data using known demo emails and classroom codes."""
    demo_emails = _lower_list(list(set(DEMO_EMAILS + OLD_DEMO_EMAILS)))
    demo_users = []
    if demo_emails:
        demo_users = (
            db.query(models.User)
            .filter(func.lower(models.User.email).in_(demo_emails))
            .all()
        )

    demo_user_ids = [user.id for user in demo_users]
    demo_teacher_ids = [user.id for user in demo_users if (user.role or "").lower() == "teacher"]

    # Clean demo classrooms (removes quizzes, assignments, submissions, announcements, members).
    for code in sorted(set(DEMO_CLASS_CODES + OLD_DEMO_CLASS_CODES)):
        classroom = db.query(models.Classroom).filter(models.Classroom.class_code == code).first()
        if classroom:
            db.query(models.TeacherResource).filter(
                models.TeacherResource.classroom_id == classroom.id
            ).update({models.TeacherResource.classroom_id: None}, synchronize_session=False)
            crud.delete_classroom_with_related_records(db, classroom.id)

    if demo_user_ids:
        comment_ids = [
            cid
            for (cid,) in db.query(models.CommunityComment.id)
            .filter(models.CommunityComment.user_id.in_(demo_user_ids))
            .all()
        ]
        if comment_ids:
            db.query(models.CommunityPost).filter(
                models.CommunityPost.solved_comment_id.in_(comment_ids)
            ).update({models.CommunityPost.solved_comment_id: None}, synchronize_session=False)
            db.query(models.CommunityComment).filter(
                models.CommunityComment.id.in_(comment_ids)
            ).delete(synchronize_session=False)

        post_ids = [
            pid
            for (pid,) in db.query(models.CommunityPost.id)
            .filter(models.CommunityPost.student_id.in_(demo_user_ids))
            .all()
        ]
        if post_ids:
            db.query(models.CommunityPost).filter(
                models.CommunityPost.id.in_(post_ids)
            ).update({models.CommunityPost.solved_comment_id: None}, synchronize_session=False)
            db.query(models.CommunityComment).filter(
                models.CommunityComment.post_id.in_(post_ids)
            ).delete(synchronize_session=False)
            db.query(models.CommunityPost).filter(
                models.CommunityPost.id.in_(post_ids)
            ).delete(synchronize_session=False)

        db.query(models.PracticeAttempt).filter(
            models.PracticeAttempt.student_id.in_(demo_user_ids)
        ).delete(synchronize_session=False)
        db.query(models.QuizSubmission).filter(
            models.QuizSubmission.student_id.in_(demo_user_ids)
        ).delete(synchronize_session=False)
        db.query(models.QuizAssignment).filter(
            models.QuizAssignment.student_id.in_(demo_user_ids)
        ).delete(synchronize_session=False)
        db.query(models.ClassroomMember).filter(
            models.ClassroomMember.student_id.in_(demo_user_ids)
        ).delete(synchronize_session=False)

    if demo_teacher_ids:
        db.query(models.TeacherResource).filter(
            models.TeacherResource.teacher_id.in_(demo_teacher_ids)
        ).delete(synchronize_session=False)

        legacy_practice_question_ids = [
            qid
            for (qid,) in db.query(models.Question.id)
            .filter(
                models.Question.created_by_id.in_(demo_teacher_ids),
                func.lower(models.Question.usage_type) == "practice",
                models.Question.skill.is_(None),
            )
            .all()
        ]
        if legacy_practice_question_ids:
            db.query(models.PracticeAttempt).filter(
                models.PracticeAttempt.question_id.in_(legacy_practice_question_ids)
            ).delete(synchronize_session=False)
            db.query(models.QuizQuestion).filter(
                models.QuizQuestion.question_id.in_(legacy_practice_question_ids)
            ).delete(synchronize_session=False)
            db.query(models.Question).filter(
                models.Question.id.in_(legacy_practice_question_ids)
            ).delete(synchronize_session=False)

    if demo_user_ids:
        referenced_user_ids = {
            user_id
            for (user_id,) in db.query(models.Question.created_by_id)
            .filter(models.Question.created_by_id.in_(demo_user_ids))
            .distinct()
            .all()
        }
        removable_user_ids = [
            user_id for user_id in demo_user_ids if user_id not in referenced_user_ids
        ]
        if removable_user_ids:
            db.query(models.User).filter(
                models.User.id.in_(removable_user_ids)
            ).delete(synchronize_session=False)

    db.commit()


def _get_user_by_email(db, email: str):
    return (
        db.query(models.User)
        .filter(func.lower(models.User.email) == email.strip().lower())
        .first()
    )


def ensure_user(db, full_name: str, email: str, password: str, role: str):
    user = _get_user_by_email(db, email)
    desired_hash = crud.hash_password(password)

    if user:
        updated = False
        if full_name and user.full_name != full_name:
            user.full_name = full_name
            updated = True
        if (user.role or "").lower() != role:
            user.role = role
            updated = True
        if user.password_hash != desired_hash:
            user.password_hash = desired_hash
            updated = True
        if updated:
            db.add(user)
            db.commit()
            db.refresh(user)
        return user

    return crud.create_user(db, full_name, email, password, role)


def ensure_classroom(db, name: str, teacher_id: int, class_code: str):
    classroom = db.query(models.Classroom).filter(models.Classroom.class_code == class_code).first()
    if classroom:
        updated = False
        if classroom.name != name:
            classroom.name = name
            updated = True
        if classroom.teacher_id != teacher_id:
            classroom.teacher_id = teacher_id
            updated = True
        if updated:
            db.add(classroom)
            db.commit()
            db.refresh(classroom)
        return classroom

    classroom = models.Classroom(name=name, teacher_id=teacher_id, class_code=class_code)
    db.add(classroom)
    db.commit()
    db.refresh(classroom)
    return classroom


def ensure_announcement(db, classroom_id: int, teacher_id: int, title: str, content: str):
    announcement = (
        db.query(models.Announcement)
        .filter(
            models.Announcement.classroom_id == classroom_id,
            func.lower(models.Announcement.title) == title.lower(),
        )
        .first()
    )
    if announcement:
        if announcement.content != content:
            announcement.content = content
            db.add(announcement)
            db.commit()
            db.refresh(announcement)
        return announcement

    announcement = models.Announcement(
        classroom_id=classroom_id,
        teacher_id=teacher_id,
        title=title,
        content=content,
    )
    db.add(announcement)
    db.commit()
    db.refresh(announcement)
    return announcement


def ensure_quiz(
    db,
    classroom_id: int,
    teacher_id: int,
    title: str,
    description: str | None,
    topic_id: int | None,
    due_date: datetime | None,
    time_limit_minutes: int | None,
):
    quiz = (
        db.query(models.Quiz)
        .filter(
            models.Quiz.classroom_id == classroom_id,
            func.lower(models.Quiz.title) == title.lower(),
        )
        .first()
    )
    if quiz:
        updated = False
        if quiz.teacher_id != teacher_id:
            quiz.teacher_id = teacher_id
            updated = True
        if quiz.description != description:
            quiz.description = description
            updated = True
        if quiz.topic_id != topic_id:
            quiz.topic_id = topic_id
            updated = True
        if quiz.due_date != due_date:
            quiz.due_date = due_date
            updated = True
        if quiz.time_limit_minutes != time_limit_minutes:
            quiz.time_limit_minutes = time_limit_minutes
            updated = True
        if updated:
            db.add(quiz)
            db.commit()
            db.refresh(quiz)
        return quiz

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
    return quiz


def ensure_quiz_question(db, quiz_id: int, created_by_id: int, topic_id: int | None, payload: dict):
    question_text = payload.get("question_text", "").strip()
    if not question_text:
        return None

    if payload.get("question_type") != "multiple_choice":
        answer = str(payload.get("answer_key") or "").strip()
        payload = {
            **payload,
            "question_type": "multiple_choice",
            "options": [answer, "None of these", "Insufficient information", "Not applicable"],
            "answer_key": answer,
        }

    existing = (
        db.query(models.QuizQuestion)
        .filter(
            models.QuizQuestion.quiz_id == quiz_id,
            func.lower(models.QuizQuestion.question_text) == question_text.lower(),
        )
        .first()
    )
    if existing:
        return existing

    created = crud.create_quiz_question(
        db,
        quiz_id=quiz_id,
        created_by_id=created_by_id,
        question_id=None,
        topic_id=topic_id,
        question_text=question_text,
        question_type=payload.get("question_type") or "text",
        options=payload.get("options"),
        image_url=None,
        answer_key=payload.get("answer_key"),
        explanation=payload.get("explanation"),
        marks=float(payload.get("marks") or 1.0),
        difficulty=payload.get("difficulty") or "medium",
    )
    if not created:
        return None

    return db.query(models.QuizQuestion).filter(models.QuizQuestion.id == created["id"]).first()


def ensure_practice_question(db, created_by_id: int, topic_id: int | None, payload: dict):
    question_text = payload.get("question_text", "").strip()
    if not question_text or payload.get("question_type") != "multiple_choice":
        return None

    existing = (
        db.query(models.Question)
        .filter(
            func.lower(models.Question.question_text) == question_text.lower(),
            func.lower(models.Question.usage_type) == "practice",
        )
        .first()
    )
    if existing:
        if not existing.is_active:
            existing.is_active = True
            db.add(existing)
            db.commit()
            db.refresh(existing)
        return existing

    created = crud.create_question(
        db,
        created_by_id=created_by_id,
        question_text=question_text,
        question_type=payload.get("question_type") or "multiple_choice",
        answer_key=payload.get("answer_key") or "",
        explanation=payload.get("explanation"),
        topic_id=topic_id,
        options=payload.get("options"),
        image_url=None,
        difficulty=payload.get("difficulty") or "medium",
        usage_type="practice",
        is_active=True,
    )
    return db.query(models.Question).filter(models.Question.id == created["id"]).first()


def ensure_practice_attempt(db, student_id: int, question_id: int, selected_answer: str | None, is_correct: bool):
    existing = (
        db.query(models.PracticeAttempt)
        .filter(
            models.PracticeAttempt.student_id == student_id,
            models.PracticeAttempt.question_id == question_id,
        )
        .first()
    )
    if existing:
        return existing

    return crud.record_practice_attempt(
        db,
        student_id=student_id,
        question_id=question_id,
        selected_answer=selected_answer,
        is_correct=is_correct,
    )


def ensure_community_post(db, student_id: int, topic_id: int | None, title: str, content: str, created_at: datetime):
    post = (
        db.query(models.CommunityPost)
        .filter(
            models.CommunityPost.student_id == student_id,
            func.lower(models.CommunityPost.title) == title.lower(),
        )
        .first()
    )
    if post:
        updated = False
        if post.topic_id != topic_id:
            post.topic_id = topic_id
            updated = True
        if post.content != content:
            post.content = content
            updated = True
        if updated:
            db.add(post)
            db.commit()
            db.refresh(post)
        return post

    post = models.CommunityPost(
        student_id=student_id,
        topic_id=topic_id,
        title=title,
        content=content,
        created_at=created_at,
    )
    db.add(post)
    db.commit()
    db.refresh(post)
    return post


def ensure_community_comment(
    db,
    post_id: int,
    user_id: int,
    content: str,
    created_at: datetime,
    is_teacher_verified: bool = False,
):
    comment = (
        db.query(models.CommunityComment)
        .filter(
            models.CommunityComment.post_id == post_id,
            models.CommunityComment.user_id == user_id,
            func.lower(models.CommunityComment.content) == content.lower(),
        )
        .first()
    )
    if comment:
        updated = False
        if comment.is_teacher_verified != is_teacher_verified:
            comment.is_teacher_verified = is_teacher_verified
            updated = True
        if updated:
            db.add(comment)
            db.commit()
            db.refresh(comment)
        return comment

    comment = models.CommunityComment(
        post_id=post_id,
        user_id=user_id,
        content=content,
        is_teacher_verified=is_teacher_verified,
        created_at=created_at,
    )
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return comment


def build_answer_map_with_correct_count(quiz_questions: list[dict], correct_count: int):
    answers = {}
    for idx, question in enumerate(quiz_questions):
        answer_key = question.get("answer_key")
        if answer_key is None:
            continue

        if idx < correct_count:
            answers[str(question["id"])] = answer_key
        else:
            wrong = "0"
            options = question.get("options") or []
            for opt in options:
                if str(opt) != str(answer_key):
                    wrong = opt
                    break
            answers[str(question["id"])] = wrong

    return answers


def seed_quiz_submissions(db, quiz_id: int, student_ids: list[int], now: datetime):
    quiz_questions = crud.list_quiz_questions(db, quiz_id)
    if not quiz_questions:
        return

    max_questions = len(quiz_questions)
    score_pattern = [5, 4, 3, 2, 1]

    for idx, student_id in enumerate(student_ids[: len(score_pattern)]):
        correct_count = min(score_pattern[idx], max_questions)
        assignment = crud.get_quiz_assignment(db, quiz_id, student_id)
        if assignment and not assignment.attempt_started_at:
            assignment.attempt_started_at = now - timedelta(days=2, hours=idx + 1)
            db.add(assignment)
            db.commit()

        answers = build_answer_map_with_correct_count(quiz_questions, correct_count)
        submission = crud.create_or_update_quiz_submission(
            db,
            quiz_id=quiz_id,
            student_id=student_id,
            answers=answers,
        )
        submission.submitted_at = now - timedelta(days=1, hours=idx)
        db.add(submission)
        db.commit()


def seed_demo():
    created, skipped = seed_topics()
    if created > 0:
        print(f"Seeded topics: {created} (skipped {skipped})")

    db = SessionLocal()
    try:
        cleanup_demo_data(db)

        teachers = {}
        students = {}

        for row in DEMO_TEACHERS:
            user = ensure_user(db, row["full_name"], row["email"], DEMO_PASSWORD, "teacher")
            teachers[row["email"]] = user

        for row in DEMO_STUDENTS:
            user = ensure_user(db, row["full_name"], row["email"], DEMO_PASSWORD, "student")
            students[row["email"]] = user

        topic_codes = set()
        for quiz in DEMO_QUIZZES:
            topic_codes.add(quiz["topic_code"])
        syllabus_practice_bank = build_syllabus_practice_bank()
        for row in syllabus_practice_bank:
            topic_codes.add(row["topic_code"])
        for post in DEMO_COMMUNITY_POSTS:
            topic_codes.add(post["topic_code"])

        topics_by_code = {}
        for code in sorted(topic_codes):
            topic = crud.get_topic_by_code(db, code)
            if not topic:
                raise ValueError(f"Topic code not found: {code}")
            topics_by_code[code] = topic

        classrooms_by_code = {}
        classroom_student_ids = {}
        for classroom in DEMO_CLASSROOMS:
            teacher = teachers[classroom["teacher_email"]]
            row = ensure_classroom(db, classroom["name"], teacher.id, classroom["code"])
            classrooms_by_code[classroom["code"]] = row

            class_student_ids = []
            for student_email in classroom["students"]:
                student = students[student_email]
                crud.add_student_to_class(db, row.id, student.id)
                class_student_ids.append(student.id)

            classroom_student_ids[classroom["code"]] = class_student_ids

            ensure_announcement(
                db,
                classroom_id=row.id,
                teacher_id=teacher.id,
                title="Welcome to the demo classroom",
                content="This week: focus on the syllabus topics and complete the assigned quizzes.",
            )
            ensure_announcement(
                db,
                classroom_id=row.id,
                teacher_id=teacher.id,
                title="Reminder: share questions in the community feed",
                content="Post tricky questions so we can review them together before the quiz.",
            )

        now = datetime.utcnow()
        quizzes_by_title = {}

        for quiz in DEMO_QUIZZES:
            classroom = classrooms_by_code[quiz["class_code"]]
            teacher = teachers[quiz["teacher_email"]]
            topic = topics_by_code[quiz["topic_code"]]
            due_date = now + timedelta(days=int(quiz["due_in_days"]))

            quiz_row = ensure_quiz(
                db,
                classroom_id=classroom.id,
                teacher_id=teacher.id,
                title=quiz["title"],
                description=quiz.get("description"),
                topic_id=topic.id if topic else None,
                due_date=due_date,
                time_limit_minutes=quiz.get("time_limit_minutes"),
            )
            quizzes_by_title[quiz["title"]] = quiz_row

            for question in quiz["questions"]:
                ensure_quiz_question(
                    db,
                    quiz_id=quiz_row.id,
                    created_by_id=teacher.id,
                    topic_id=topic.id if topic else None,
                    payload=question,
                )

            crud.assign_quiz_to_classroom(db, quiz_row.id, classroom.id)

        practice_questions = []
        teacher_for_practice = teachers["tan.meiling@spm-demo.edu"]
        for question in syllabus_practice_bank:
            topic = topics_by_code[question["topic_code"]]
            row = ensure_practice_question(
                db,
                created_by_id=teacher_for_practice.id,
                topic_id=topic.id if topic else None,
                payload=question,
            )
            if row:
                practice_questions.append(row)

        if practice_questions:
            practice_student_emails = [
                "jason.ng@spm-demo.edu",
                "nur.aisyah@spm-demo.edu",
                "chong.kaixin@spm-demo.edu",
            ]
            practice_students = [students[email] for email in practice_student_emails]
            for idx, practice in enumerate(practice_questions):
                student = practice_students[idx % len(practice_students)]
                selected = practice.answer_key if idx % 2 == 0 else "0"
                ensure_practice_attempt(
                    db,
                    student_id=student.id,
                    question_id=practice.id,
                    selected_answer=selected,
                    is_correct=idx % 2 == 0,
                )

        for quiz in DEMO_QUIZZES:
            quiz_row = quizzes_by_title.get(quiz["title"])
            if not quiz_row:
                continue

            student_ids = classroom_student_ids.get(quiz["class_code"], [])
            if not student_ids:
                continue

            seed_quiz_submissions(db, quiz_row.id, student_ids, now)

        for idx, post_def in enumerate(DEMO_COMMUNITY_POSTS):
            student = students[post_def["student_email"]]
            topic = topics_by_code[post_def["topic_code"]]
            post = ensure_community_post(
                db,
                student_id=student.id,
                topic_id=topic.id if topic else None,
                title=post_def["title"],
                content=post_def["content"],
                created_at=now - timedelta(days=idx + 1),
            )

            solved_comment_id = None
            for c_idx, comment_def in enumerate(post_def["comments"]):
                commenter = teachers.get(comment_def["user_email"]) or students.get(comment_def["user_email"])
                if not commenter:
                    continue

                comment = ensure_community_comment(
                    db,
                    post_id=post.id,
                    user_id=commenter.id,
                    content=comment_def["content"],
                    created_at=now - timedelta(days=idx + 1, minutes=10 + (c_idx * 5)),
                    is_teacher_verified=bool(comment_def.get("verify")),
                )
                if comment_def.get("mark_solved"):
                    solved_comment_id = comment.id

            if solved_comment_id and post.solved_comment_id != solved_comment_id:
                post.solved_comment_id = solved_comment_id
                db.add(post)
                db.commit()

        repaired_submission_count = crud.repair_quiz_submission_scores(db)
        if repaired_submission_count:
            print(f"Repaired quiz submission scores: {repaired_submission_count}")

        active_practice_counts = (
            db.query(models.Topic.code, func.count(models.Question.id))
            .join(models.Question, models.Question.topic_id == models.Topic.id)
            .filter(
                func.lower(models.Question.usage_type) == "practice",
                models.Question.is_active == True,  # noqa: E712
            )
            .group_by(models.Topic.code)
            .order_by(models.Topic.code)
            .all()
        )
        active_practice_total = sum(count for _, count in active_practice_counts)
        print(f"Active practice questions: {active_practice_total}")
        print(f"Topics with active practice questions: {len(active_practice_counts)}")
        print("Active practice questions per topic:")
        for topic_code, count in active_practice_counts:
            print(f"- {topic_code}: {count}")

        print("Demo seed complete.")
        print("Teachers:")
        for row in DEMO_TEACHERS:
            print(f"- {row['email']}")
        print("Students:")
        for row in DEMO_STUDENTS:
            print(f"- {row['email']}")
        print("Shared password:")
        print(f"- {DEMO_PASSWORD}")
    finally:
        db.close()


if __name__ == "__main__":
    seed_demo()
