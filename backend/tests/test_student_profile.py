import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app import crud, models, schemas
from app.database import Base
from app.routers import students


@pytest.fixture
def db_session():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(bind=engine)
    session_factory = sessionmaker(bind=engine)
    session = session_factory()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def student_and_class(db_session):
    teacher = models.User(
        full_name="Teacher One",
        email="teacher-profile@example.com",
        password_hash="unused",
        role="teacher",
    )
    student = models.User(
        full_name="Student One",
        email="student-profile@example.com",
        password_hash=crud.hash_password("old-password"),
        role="student",
        token="student-profile-token",
    )
    db_session.add_all([teacher, student])
    db_session.commit()
    db_session.refresh(teacher)
    db_session.refresh(student)

    classroom = crud.create_classroom(db_session, "Algebra", teacher.id, "ALG001")
    membership = crud.add_student_to_class(db_session, classroom.id, student.id)
    return student, classroom, membership


def test_student_profile_update_returns_safe_profile_data(db_session, student_and_class):
    student, _, _ = student_and_class

    result = students.update_student_profile(
        schemas.StudentProfileUpdate(name="Updated Student"),
        student,
        db_session,
    )

    assert result["name"] == "Updated Student"
    assert result["full_name"] == "Updated Student"
    assert "password_hash" not in result

    with pytest.raises(HTTPException) as error:
        students.update_student_profile(
            schemas.StudentProfileUpdate(name="   "),
            student,
            db_session,
        )
    assert error.value.status_code == 400


def test_student_password_update_verifies_current_password(db_session, student_and_class):
    student, _, _ = student_and_class

    with pytest.raises(HTTPException) as error:
        students.update_student_password(
            schemas.StudentPasswordUpdate(
                current_password="wrong-password",
                new_password="new-password",
            ),
            student,
            db_session,
        )
    assert error.value.status_code == 400

    result = students.update_student_password(
        schemas.StudentPasswordUpdate(
            current_password="old-password",
            new_password="new-password",
        ),
        student,
        db_session,
    )

    assert result == {"message": "Password updated successfully"}
    assert student.password_hash == crud.hash_password("new-password")


def test_teacher_can_use_shared_profile_and_password_update_endpoints(db_session):
    teacher = models.User(
        full_name="Teacher One",
        email="teacher-shared-profile@example.com",
        password_hash=crud.hash_password("old-password"),
        role="teacher",
        token="teacher-shared-profile-token",
    )
    db_session.add(teacher)
    db_session.commit()
    db_session.refresh(teacher)

    profile = students.update_student_profile(
        schemas.StudentProfileUpdate(name="Updated Teacher"),
        teacher,
        db_session,
    )
    assert profile["name"] == "Updated Teacher"
    assert profile["role"] == "teacher"
    assert "password_hash" not in profile

    password = students.update_student_password(
        schemas.StudentPasswordUpdate(
            current_password="old-password",
            new_password="new-password",
        ),
        teacher,
        db_session,
    )
    assert password == {"message": "Password updated successfully"}
    assert teacher.password_hash == crud.hash_password("new-password")


def test_student_class_list_includes_teacher_and_joined_date(db_session, student_and_class):
    student, classroom, membership = student_and_class

    result = crud.list_classrooms_for_user(db_session, student)

    assert result[0]["id"] == classroom.id
    assert result[0]["teacher_name"] == "Teacher One"
    assert result[0]["joined_at"] == membership.joined_at
