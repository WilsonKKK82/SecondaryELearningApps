import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app import crud, models, schemas
from app.database import Base
from app.routers import community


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
def community_fixture(db_session):
    owner = models.User(
        full_name="Post Owner",
        email="community-owner@example.com",
        password_hash="unused",
        role="student",
        token="owner-token",
    )
    teacher = models.User(
        full_name="Teacher One",
        email="community-teacher@example.com",
        password_hash="unused",
        role="teacher",
        token="teacher-token",
    )
    db_session.add_all([owner, teacher])
    db_session.commit()
    db_session.refresh(owner)
    db_session.refresh(teacher)

    post = models.CommunityPost(
        student_id=owner.id,
        title="Is this a function?",
        content="Please explain the mapping.",
    )
    other_post = models.CommunityPost(
        student_id=owner.id,
        title="Another question",
        content="A separate post.",
    )
    db_session.add_all([post, other_post])
    db_session.commit()
    db_session.refresh(post)
    db_session.refresh(other_post)

    first = models.CommunityComment(post_id=post.id, user_id=teacher.id, content="First answer")
    second = models.CommunityComment(post_id=post.id, user_id=owner.id, content="Second answer")
    foreign = models.CommunityComment(post_id=other_post.id, user_id=teacher.id, content="Foreign answer")
    db_session.add_all([first, second, foreign])
    db_session.commit()
    db_session.refresh(first)
    db_session.refresh(second)
    db_session.refresh(foreign)

    return owner, teacher, post, first, second, foreign


def test_solved_answer_cannot_be_changed(db_session, community_fixture):
    owner, _, post, first, second, _ = community_fixture

    result = community.mark_post_solved(
        post.id,
        schemas.MarkSolvedRequest(comment_id=first.id),
        user=owner,
        db=db_session,
    )

    assert result["solved_comment_id"] == first.id

    with pytest.raises(HTTPException) as error:
        community.mark_post_solved(
            post.id,
            schemas.MarkSolvedRequest(comment_id=second.id),
            user=owner,
            db=db_session,
        )

    assert error.value.status_code == 409
    assert error.value.detail == "This post already has a solved answer and cannot be changed."


def test_mark_solved_rejects_comment_from_another_post(db_session, community_fixture):
    owner, _, post, _, _, foreign = community_fixture

    with pytest.raises(HTTPException) as error:
        community.mark_post_solved(
            post.id,
            schemas.MarkSolvedRequest(comment_id=foreign.id),
            user=owner,
            db=db_session,
        )

    assert error.value.status_code == 400
    assert error.value.detail == "Comment does not belong to this post"


def test_teacher_can_mark_an_unsolved_post(db_session, community_fixture):
    _, teacher, _, _, _, foreign = community_fixture

    result = community.mark_post_solved(
        foreign.post_id,
        schemas.MarkSolvedRequest(comment_id=foreign.id),
        user=teacher,
        db=db_session,
    )

    assert result["solved_comment_id"] == foreign.id
