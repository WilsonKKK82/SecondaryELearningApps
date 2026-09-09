"""Seed Additional Mathematics syllabus topics.

Run with backend environment active:

python -m backend.scripts.seed_topics
"""

from dotenv import load_dotenv

load_dotenv()

from backend.app.database import SessionLocal
from backend.app import crud
from backend.app.topic_catalog import SUBJECT_NAME, TOPIC_ROWS


def seed_topics() -> tuple[int, int]:
    db = SessionLocal()
    created = 0
    skipped = 0
    try:
        for row in TOPIC_ROWS:
            code = row["code"]
            existing = crud.get_topic_by_code(db, code)
            if existing:
                skipped += 1
                continue

            crud.create_topic(
                db,
                code=code,
                name=row["name"],
                chapter_number=row["chapter_number"],
                form_level=row["form_level"],
                category_key=row["category_key"],
                category_label=row["category_label"],
                sort_order=row["sort_order"],
                subject_name=SUBJECT_NAME,
                is_active=True,
            )
            created += 1

        return created, skipped
    finally:
        db.close()


if __name__ == "__main__":
    created_count, skipped_count = seed_topics()
    print(f"Seed complete. Created={created_count}, Skipped={skipped_count}")
