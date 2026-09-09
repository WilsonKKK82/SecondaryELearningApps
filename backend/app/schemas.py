from pydantic import BaseModel, EmailStr, Field
from typing import Optional, Dict, Any, Literal
from datetime import datetime


class UserCreate(BaseModel):
    # internal/admin use only
    full_name: Optional[str] = None
    email: EmailStr
    password: str
    role: Literal["admin", "teacher", "student"]


class AdminCreateTeacher(BaseModel):
    full_name: str
    email: EmailStr
    password: str


class AdminUserRoleUpdate(BaseModel):
    role: Literal["admin", "teacher", "student"]


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserRegister(BaseModel):
    full_name: str
    email: EmailStr
    password: str
    referral_code: Optional[str] = None


class ProfileUpdate(BaseModel):
    full_name: str


class StudentProfileUpdate(BaseModel):
    name: Optional[str] = None
    full_name: Optional[str] = None


class StudentPasswordUpdate(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8)


class StudentProfileOut(BaseModel):
    id: int
    name: Optional[str] = None
    full_name: Optional[str] = None
    email: EmailStr
    role: str


class MessageOut(BaseModel):
    message: str


class ReferralJoinRequest(BaseModel):
    referral_code: str


class UserOut(BaseModel):
    id: int
    full_name: Optional[str]
    email: EmailStr
    role: str

    class Config:
        orm_mode = True


class AuthOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str
    user_id: int


class TopicOut(BaseModel):
    id: int
    code: str
    name: str
    chapter_number: int
    form_level: int
    category_key: str
    category_label: str
    sort_order: int
    subject_name: str
    is_active: bool
    created_at: datetime

    class Config:
        orm_mode = True


class TopicSeededResourceOut(BaseModel):
    title: str
    description: Optional[str] = None
    resource_type: str = "notes"
    url: Optional[str] = None


class TopicContentOut(BaseModel):
    topic_id: int
    topic_code: str
    topic_name: str
    chapter_number: int
    form_level: int
    category_key: str
    category_label: str
    sort_order: int
    subject_name: str
    concept_explanation: str
    key_formulas: list[str] = Field(default_factory=list)
    worked_example_title: str
    worked_example_problem: str
    worked_example_steps: list[str] = Field(default_factory=list)
    seeded_resources: list[TopicSeededResourceOut] = Field(default_factory=list)


class ClassroomCreate(BaseModel):
    name: str


class ClassroomJoinRequest(BaseModel):
    code: str


class ClassroomOut(BaseModel):
    id: int
    name: str
    teacher_id: int
    class_code: str
    teacher_name: Optional[str] = None
    joined_at: Optional[datetime] = None
    created_at: Optional[datetime] = None

    class Config:
        orm_mode = True


class AdminClassroomSummaryOut(BaseModel):
    id: int
    name: str
    teacher_id: int
    teacher_name: Optional[str] = None
    class_code: str
    student_count: int = 0
    quiz_count: int = 0


class AdminActionOut(BaseModel):
    status: str
    detail: str


class AnnouncementCreate(BaseModel):
    title: str
    content: str


class AnnouncementOut(BaseModel):
    id: int
    classroom_id: int
    teacher_id: int
    teacher_name: Optional[str] = None
    title: str
    content: str
    created_at: datetime

    class Config:
        orm_mode = True


class QuizCreate(BaseModel):
    classroom_id: int
    title: str
    description: Optional[str] = None
    topic_id: Optional[int] = None
    due_date: Optional[datetime] = None
    time_limit_minutes: Optional[int] = None


class QuizOut(BaseModel):
    id: int
    classroom_id: int
    teacher_id: int
    title: str
    description: Optional[str]
    topic_id: Optional[int] = None
    topic_code: Optional[str] = None
    topic_name: Optional[str] = None
    due_date: Optional[datetime]
    time_limit_minutes: Optional[int]
    created_at: datetime

    class Config:
        orm_mode = True


class QuizQuestionCreate(BaseModel):
    question_id: Optional[int] = None
    question_text: Optional[str] = ""
    question_type: Literal["multiple_choice"] = "multiple_choice"
    topic_id: Optional[int] = None
    options: Optional[list[Any]] = None
    image_url: Optional[str] = None
    answer_key: Optional[str] = None
    correct_option_id: Optional[Literal["A", "B", "C", "D"]] = None
    explanation: Optional[str] = None
    marks: float = 1.0
    difficulty: Literal["easy", "medium", "hard"] = "medium"


class QuizQuestionOut(BaseModel):
    id: int
    quiz_id: int
    question_id: Optional[int] = None
    topic_id: Optional[int] = None
    topic_code: Optional[str] = None
    topic_name: Optional[str] = None
    question_text: str
    question_type: str
    options: Optional[list[Any]] = None
    correct_option_id: Optional[str] = None
    explanation: Optional[str] = None
    image_url: Optional[str]
    answer_key: Optional[str]
    marks: float
    difficulty: Optional[str] = None
    type: Optional[str] = None

    class Config:
        orm_mode = True


class QuizAssignRequest(BaseModel):
    classroom_id: Optional[int] = None


class QuizAssignOut(BaseModel):
    status: str
    quiz_id: int
    classroom_id: int
    assigned_count: int


class StudentQuizOut(BaseModel):
    quiz_id: int
    classroom_id: int
    classroom_name: Optional[str] = None
    teacher_id: int
    title: str
    description: Optional[str]
    topic_id: Optional[int] = None
    topic_code: Optional[str] = None
    topic_name: Optional[str] = None
    due_date: Optional[datetime]
    time_limit_minutes: Optional[int] = None
    assigned_at: datetime
    question_count: int = 0
    estimated_duration_minutes: int = 0
    submission_id: Optional[int] = None
    submission_score: Optional[float] = None
    submission_correct_count: Optional[int] = None
    submission_total_questions: Optional[int] = None
    submission_answers_count: Optional[int] = None
    submission_submitted_at: Optional[datetime] = None


class QuizReviewQuestionOut(BaseModel):
    id: int
    topic_id: Optional[int] = None
    topic_code: Optional[str] = None
    topic_name: Optional[str] = None
    question_text: str
    question_type: str
    options: Optional[list[Any]] = None
    image_url: Optional[str] = None
    marks: float = 1.0
    selected_answer: Optional[str] = None
    correct_option_id: Optional[str] = None
    correct_answer: Optional[str] = None
    explanation: Optional[str] = None
    is_answered: bool = False
    is_correct: bool = False


class StudentQuizReviewOut(BaseModel):
    quiz_id: int
    title: str
    classroom_id: int
    classroom_name: Optional[str] = None
    topic_id: Optional[int] = None
    topic_code: Optional[str] = None
    topic_name: Optional[str] = None
    submitted_at: datetime
    started_at: Optional[datetime] = None
    time_used_seconds: Optional[int] = None
    score: Optional[float] = None
    total_questions: int = 0
    correct_count: int = 0
    questions: list[QuizReviewQuestionOut]


class TeacherQuizQuestionOut(BaseModel):
    id: int
    question_text: str
    question_type: str
    options: Optional[list[Any]] = None
    image_url: Optional[str] = None
    marks: float = 1.0
    correct_answer: Optional[str] = None


class TeacherQuizStudentStatusOut(BaseModel):
    student_id: int
    student_name: Optional[str] = None
    submission_id: Optional[int] = None
    submitted_at: Optional[datetime] = None
    score: Optional[float] = None
    status: Literal["completed", "pending"]


class TeacherQuizDetailOut(BaseModel):
    quiz_id: int
    title: str
    description: Optional[str] = None
    classroom_id: int
    classroom_name: Optional[str] = None
    due_date: Optional[datetime] = None
    created_at: datetime
    time_limit_minutes: Optional[int] = None
    assigned_count: int = 0
    submission_count: int = 0
    average_score: Optional[float] = None
    questions: list[TeacherQuizQuestionOut]
    completed_students: list[TeacherQuizStudentStatusOut]
    pending_students: list[TeacherQuizStudentStatusOut]


class TeacherStudentQuizReviewOut(BaseModel):
    quiz_id: int
    title: str
    classroom_id: int
    classroom_name: Optional[str] = None
    student_id: int
    student_name: Optional[str] = None
    submitted_at: datetime
    started_at: Optional[datetime] = None
    time_used_seconds: Optional[int] = None
    score: Optional[float] = None
    total_questions: int = 0
    correct_count: int = 0
    questions: list[QuizReviewQuestionOut]


class QuizQuestionAttemptOut(BaseModel):
    id: int
    question_id: Optional[int] = None
    topic_id: Optional[int] = None
    topic_code: Optional[str] = None
    topic_name: Optional[str] = None
    question_text: str
    question_type: str
    options: Optional[list[Any]] = None
    correct_option_id: Optional[str] = None
    image_url: Optional[str] = None
    marks: float = 1.0


class QuizAttemptOut(BaseModel):
    quiz_id: int
    title: str
    description: Optional[str] = None
    due_date: Optional[datetime] = None
    time_limit_minutes: Optional[int] = None
    time_left_seconds: Optional[int] = None
    started_at: datetime
    expires_at: Optional[datetime] = None
    questions: list[QuizQuestionAttemptOut]


class QuestionCreate(BaseModel):
    question_text: str
    question_type: Literal["multiple_choice"] = "multiple_choice"
    topic_id: Optional[int] = None
    options: Optional[list[Any]] = None
    image_url: Optional[str] = None
    answer_key: str
    correct_option_id: Optional[Literal["A", "B", "C", "D"]] = None
    explanation: Optional[str] = None
    skill: Optional[str] = None
    difficulty: Literal["easy", "medium", "hard"] = "medium"
    type: Literal["practice", "quiz"] = "practice"


class QuestionUpdate(BaseModel):
    question_text: Optional[str] = None
    question_type: Optional[Literal["multiple_choice"]] = None
    topic_id: Optional[int] = None
    options: Optional[list[Any]] = None
    image_url: Optional[str] = None
    answer_key: Optional[str] = None
    correct_option_id: Optional[Literal["A", "B", "C", "D"]] = None
    difficulty: Optional[Literal["easy", "medium", "hard"]] = None
    type: Optional[Literal["practice", "quiz"]] = None
    is_active: Optional[bool] = None


class QuestionOut(BaseModel):
    id: int
    question_text: str
    question_type: str
    topic_id: Optional[int] = None
    topic_code: Optional[str] = None
    topic_name: Optional[str] = None
    options: Optional[list[Any]] = None
    image_url: Optional[str] = None
    answer_key: Optional[str] = None
    correct_option_id: Optional[str] = None
    explanation: Optional[str] = None
    skill: Optional[str] = None
    difficulty: str
    type: str
    created_by_id: int
    created_by_name: Optional[str] = None
    is_active: bool
    created_at: datetime
    updated_at: datetime


class PracticeQuestionOut(BaseModel):
    id: int
    question_text: str
    question_type: str
    topic_id: Optional[int] = None
    topic_code: Optional[str] = None
    topic_name: Optional[str] = None
    options: Optional[list[Any]] = None
    correct_option_id: Optional[str] = None
    explanation: Optional[str] = None
    image_url: Optional[str] = None
    difficulty: str


class PracticeAttemptCreate(BaseModel):
    selected_answer: Optional[Literal["A", "B", "C", "D"]] = None


class PracticeAttemptFeedbackOut(BaseModel):
    question_id: int
    is_correct: bool
    selected_answer: Optional[str] = None
    correct_option_id: Optional[str] = None
    correct_answer: Optional[str] = None
    topic_id: Optional[int] = None
    topic_code: Optional[str] = None
    topic_name: Optional[str] = None
    attempted_at: datetime


class PracticeTopicProgressOut(BaseModel):
    topic_id: Optional[int] = None
    topic_code: Optional[str] = None
    topic_name: Optional[str] = None
    attempted_count: int = 0
    correct_count: int = 0
    accuracy_percent: float = 0.0


class PracticeSummaryOut(BaseModel):
    attempted_count: int = 0
    correct_count: int = 0
    accuracy_percent: float = 0.0
    topic_breakdown: list[PracticeTopicProgressOut]
    activity_dates: list[datetime] = Field(default_factory=list)


class ClassroomTimelineEventOut(BaseModel):
    event_type: Literal["announcement", "quiz"]
    source_id: int
    title: str
    description: Optional[str] = None
    author_name: Optional[str] = None
    topic_id: Optional[int] = None
    topic_code: Optional[str] = None
    topic_name: Optional[str] = None
    created_at: datetime
    due_date: Optional[datetime] = None


class QuizSubmissionCreate(BaseModel):
    answers: Optional[Dict[str, Any]] = None


class QuizSubmissionOut(BaseModel):
    id: int
    quiz_id: int
    student_id: int
    answers_json: Optional[str]
    answers: Optional[Dict[str, Any]] = None
    score: Optional[float]
    submitted_at: datetime
    student_name: Optional[str] = None
    quiz_title: Optional[str] = None
    classroom_id: Optional[int] = None
    classroom_name: Optional[str] = None

    class Config:
        orm_mode = True


class TeacherQuizSummaryOut(BaseModel):
    quiz_id: int
    title: str
    classroom_id: int
    classroom_name: Optional[str] = None
    topic_id: Optional[int] = None
    topic_code: Optional[str] = None
    topic_name: Optional[str] = None
    due_date: Optional[datetime] = None
    created_at: datetime
    assigned_count: int = 0
    submission_count: int = 0
    average_score: Optional[float] = None


class TeacherQuizSubmissionOut(BaseModel):
    id: int
    quiz_id: int
    student_id: int
    student_name: Optional[str] = None
    answers_json: Optional[str]
    answers: Optional[Dict[str, Any]] = None
    score: Optional[float]
    submitted_at: datetime
    quiz_title: Optional[str] = None
    classroom_id: Optional[int] = None
    classroom_name: Optional[str] = None


class TeacherResourceCreate(BaseModel):
    title: str
    classroom_id: int
    file_path: str
    original_filename: str
    mime_type: str
    file_size: int = Field(gt=0)
    description: Optional[str] = None
    resource_type: Literal["worksheet", "notes", "revision", "other"] = "notes"
    topic_id: Optional[int] = None


class TeacherResourceFileUploadOut(BaseModel):
    file_path: str
    original_filename: str
    mime_type: str
    file_size: int


class TeacherResourceOut(BaseModel):
    id: int
    teacher_id: int
    classroom_id: Optional[int] = None
    classroom_name: Optional[str] = None
    topic_id: Optional[int] = None
    topic_code: Optional[str] = None
    topic_name: Optional[str] = None
    title: str
    description: Optional[str] = None
    resource_type: str
    url: Optional[str] = None
    file_path: Optional[str] = None
    original_filename: Optional[str] = None
    mime_type: Optional[str] = None
    file_size: Optional[int] = None
    created_at: datetime


class CommunityPostCreate(BaseModel):
    title: str
    content: str
    image_url: Optional[str] = None
    topic_id: Optional[int] = None


class CommunityPostOut(BaseModel):
    id: int
    student_id: int
    student_name: Optional[str] = None
    topic_id: Optional[int] = None
    topic_code: Optional[str] = None
    topic_name: Optional[str] = None
    title: str
    content: str
    image_url: Optional[str]
    solved_comment_id: Optional[int]
    created_at: datetime

    class Config:
        orm_mode = True


class CommunityCommentCreate(BaseModel):
    content: str


class CommunityCommentOut(BaseModel):
    id: int
    post_id: int
    user_id: int
    user_name: Optional[str] = None
    user_role: Optional[str] = None
    content: str
    is_teacher_verified: bool
    created_at: datetime

    class Config:
        orm_mode = True


class MarkSolvedRequest(BaseModel):
    comment_id: int
