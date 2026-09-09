"""Simple helper to create DB tables for the application.
Run this with the backend venv active:

python -m backend.scripts.init_db

This will load .env and create tables using the configured DATABASE_URL.
"""
from dotenv import load_dotenv
load_dotenv()

from backend.app.database import engine, Base
from backend.app import crud, models  # noqa: F401
from backend.app.database import SessionLocal
from backend.scripts.seed_topics import seed_topics

print('Creating database tables...')
Base.metadata.create_all(bind=engine)
print('Done.')

created_count, skipped_count = seed_topics()
print(f'Seeded topics. Created={created_count}, Skipped={skipped_count}')

db = SessionLocal()
try:
	topic_content_created = crud.seed_default_topic_contents(db)
finally:
	db.close()

print(f'Seeded topic learning content. Created={topic_content_created}')
