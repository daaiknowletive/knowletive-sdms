
from getpass import getpass

from sqlalchemy import select

from app.db.session import SessionLocal
from app.models.identity import User
from app.utils.security import hash_password


EMAIL = "admin.test@knowletive.com"


def main():
    print("\n=== Knowletive Test ADMIN Password Reset ===")

    password = getpass("Enter new ADMIN password: ")
    confirm = getpass("Confirm new ADMIN password: ")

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
            print("Error: Test ADMIN account not found.")
            return

        if user.role.code != "ADMIN":
            print("Error: Account does not have the ADMIN role.")
            return

        user.password_hash = hash_password(password)
        db.commit()

        print("\nPassword reset successfully.")
        print("Email:", user.email)
        print("Role:", user.role.code)
        print("Main SUPER_ADMIN account was not modified.")

    except Exception:
        db.rollback()
        print("Password reset failed. Transaction rolled back.")
        raise

    finally:
        db.close()


if __name__ == "__main__":
    main()
