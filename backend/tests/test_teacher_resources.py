import pytest
from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app import crud, models, schemas
from app.database import Base
from app.routers import resources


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


def make_teacher(db_session, name, email):
    teacher = models.User(
        full_name=name,
        email=email,
        password_hash="hash",
        role="teacher",
    )
    db_session.add(teacher)
    db_session.commit()
    db_session.refresh(teacher)
    return teacher


def make_resource_payload(classroom_id):
    return schemas.TeacherResourceCreate(
        title="Functions revision",
        classroom_id=classroom_id,
        resource_type="revision",
        file_path="/resource-files/functions-revision.pdf",
        original_filename="functions-revision.pdf",
        mime_type="application/pdf",
        file_size=1024,
    )


def test_resource_creation_requires_classroom_and_pdf_metadata():
    with pytest.raises(ValidationError):
        schemas.TeacherResourceCreate(title="Missing source")


def test_teacher_can_create_pdf_resource_for_owned_classroom(db_session):
    teacher = make_teacher(db_session, "Teacher One", "teacher-one@example.com")
    classroom = crud.create_classroom(db_session, "Additional Mathematics", teacher.id, "MATH01")

    result = resources.create_teacher_resource(make_resource_payload(classroom.id), teacher, db_session)

    assert result["classroom_id"] == classroom.id
    assert result["file_path"].endswith(".pdf")
    assert result["mime_type"] == "application/pdf"
    assert result["url"] is None


def test_teacher_cannot_attach_resource_to_another_teachers_classroom(db_session):
    owner = make_teacher(db_session, "Owner Teacher", "owner@example.com")
    other_teacher = make_teacher(db_session, "Other Teacher", "other@example.com")
    classroom = crud.create_classroom(db_session, "Owner Class", owner.id, "OWNER1")

    with pytest.raises(HTTPException) as error:
        resources.create_teacher_resource(make_resource_payload(classroom.id), other_teacher, db_session)

    assert error.value.status_code == 403
