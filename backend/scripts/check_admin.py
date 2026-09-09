import sys
from pathlib import Path

# Ensure repo root is on sys.path so `import backend` works when running the script directly
repo_root = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(repo_root))

from backend.app.database import SessionLocal
from backend.app import crud


def main():
    db = SessionLocal()
    try:
        u = db.query(crud.models.User).filter(crud.models.User.email == 'admin@elearning.com').first()
        print('found:', bool(u))
        if u:
            print('id:', u.id)
            print('email:', u.email)
            print('role:', u.role)
            print('token:', u.token)
    finally:
        db.close()


if __name__ == '__main__':
    main()
