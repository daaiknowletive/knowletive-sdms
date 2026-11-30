from getpass import getpass

from sqlalchemy import select

from app.db.session import SessionLocal
from app.models.identity import User
from app.utils.security import hash_password

EMAIL = "student.test@knowletive.com"


def main():
    print("\n=== First Test Student Password Reset ===")

    password = getpass("Enter new student password: ")
    confirm = getpass("Confirm new student password: ")

    if len(password) < 12:
        print("Error: Password must contain at least 12 characters.")
        return

    if password != confirm:
        print("Error: Passwords do not match.")
        return

    db = SessionLocal()

    try:
        user = db.scalar(
            select(User).where(User.email == EMAIL)
        )

        if user is None:
            print("Student account not found.")
            return

        if user.role.code != "STUDENT":
            print("Error: This account is not a STUDENT.")
            return

        user.password_hash = hash_password(password)
        db.commit()

        print("\nStudent password reset successfully.")
        print("Email:", user.email)
        print("Role:", user.role.code)

    except Exception:
        db.rollback()
        print("Reset failed. Transaction rolled back.")
        raise

    finally:
        db.close()


if __name__ == "__main__":
    main()