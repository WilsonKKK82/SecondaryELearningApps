from datetime import datetime, timedelta

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app import crud, models
from app.database import Base


@pytest.fixture
def db_session():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(bind=engine)
    Session = sessionmaker(bind=engine)
    session = Session()
    try:
        yield session
    finally:
        session.close()


def test_late_joining_student_sees_existing_classroom_content(db_session):
    teacher = models.User(
        full_name="Teacher One",
        email="teacher@example.com",
        password_hash="hash",
        role="teacher",
    )
    student = models.User(
        full_name="Student One",
        email="student@example.com",
        password_hash="hash",
        role="student",
    )
    db_session.add_all([teacher, student])
    db_session.commit()
    db_session.refresh(teacher)
    db_session.refresh(student)

    classroom = crud.create_classroom(db_session, "Math 101", teacher.id, "CLASS123")

    announcement = crud.create_announcement(
        db_session,
        classroom.id,
        teacher.id,
        "Welcome to class",
        "This announcement was created before the student joined.",
    )

    quiz = models.Quiz(
        classroom_id=classroom.id,
        teacher_id=teacher.id,
        title="Old classroom quiz",
        description="Visible to late joins",
    )
    db_session.add(quiz)
    db_session.commit()
    db_session.refresh(quiz)

    membership = crud.add_student_to_class(db_session, classroom.id, student.id)
    membership.joined_at = datetime.utcnow() + timedelta(days=1)
    db_session.add(membership)
    db_session.commit()
    db_session.refresh(membership)

    announcements = crud.list_announcements(db_session, classroom.id)
    quizzes = crud.list_quizzes_for_classroom(db_session, classroom.id)
    timeline = crud.list_classroom_timeline_events(db_session, classroom.id)

    assert [item.id for item in announcements] == [announcement.id]
    assert [item.id for item in quizzes] == [quiz.id]
    assert any(item["event_type"] == "announcement" and item["source_id"] == announcement.id for item in timeline)
    assert any(item["event_type"] == "quiz" and item["source_id"] == quiz.id for item in timeline)
    assert announcement.teacher_id == teacher.id
    assert quiz.teacher_id == teacher.id
