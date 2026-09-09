import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app import crud, models, schemas
from app.database import Base
from app.routers import auth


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


def test_teacher_can_create_an_account_without_admin(db_session):
    payload = schemas.UserRegister(
        full_name="Teacher One",
        email="teacher-signup@example.com",
        password="teacher-password",
    )

    result = auth.register_teacher(payload, db_session)
    teacher = db_session.query(models.User).filter(models.User.email == payload.email).one()

    assert result["role"] == "teacher"
    assert result["user_id"] == teacher.id
    assert result["access_token"] == teacher.token
    assert teacher.role == "teacher"
    assert teacher.password_hash == crud.hash_password(payload.password)
    assert teacher.password_hash != payload.password
    assert "password" not in result
    assert "password_hash" not in result

    authenticated = crud.authenticate_user(db_session, payload.email, payload.password)
    assert authenticated.id == teacher.id


def test_teacher_registration_rejects_duplicate_email(db_session):
    existing = crud.create_user(
        db_session,
        "Existing User",
        "duplicate-signup@example.com",
        "existing-password",
        "student",
    )
    payload = schemas.UserRegister(
        full_name="New Teacher",
        email=existing.email,
        password="teacher-password",
    )

    with pytest.raises(HTTPException) as error:
        auth.register_teacher(payload, db_session)

    assert error.value.status_code == 400
    assert error.value.detail == "Email already registered"


def test_teacher_registration_rejects_empty_name_or_password(db_session):
    with pytest.raises(HTTPException) as empty_name_error:
        auth.register_teacher(
            schemas.UserRegister(
                full_name="   ",
                email="empty-name@example.com",
                password="teacher-password",
            ),
            db_session,
        )

    assert empty_name_error.value.status_code == 400
    assert empty_name_error.value.detail == "Full name cannot be empty"

    with pytest.raises(HTTPException) as empty_password_error:
        auth.register_teacher(
            schemas.UserRegister(
                full_name="Teacher Three",
                email="empty-password@example.com",
                password="",
            ),
            db_session,
        )

    assert empty_password_error.value.status_code == 400
    assert empty_password_error.value.detail == "Password cannot be empty"


def test_public_registration_routes_assign_fixed_roles(db_session):
    student = auth.register_student(
        schemas.UserRegister(
            full_name="Student One",
            email="student-signup@example.com",
            password="student-password",
        ),
        db_session,
    )
    teacher = auth.register_teacher(
        schemas.UserRegister(
            full_name="Teacher Two",
            email="teacher-signup-two@example.com",
            password="teacher-password",
        ),
        db_session,
    )

    assert student["role"] == "student"
    assert teacher["role"] == "teacher"
    assert db_session.query(models.User).filter(models.User.role == "admin").count() == 0
