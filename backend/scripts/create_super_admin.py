
from getpass import getpass

from sqlalchemy import select, func

from app.db.session import SessionLocal
from app.models.identity import User, Role
from app.utils.security import hash_password


def create_super_admin():
    print("\n=== Knowletive SDMS: Initial Super Admin Setup ===\n")

    email = input("Administrator email: ").strip().lower()
    full_name = input("Administrator full name: ").strip()

    if not email or not full_name:
        print("Error: Email and full name are required.")
        return

    password = getpass("Create password: ")
    confirm_password = getpass("Confirm password: ")

    if password != confirm_password:
        print("Error: Passwords do not match.")
        return

    if len(password) < 12:
        print("Error: Use a password with at least 12 characters.")
        return

    try:
        with SessionLocal.begin() as db:
            existing_admin = db.scalar(
                select(func.count())
                .select_from(User)
                .join(Role, User.role_id == Role.id)
                .where(Role.code == "SUPER_ADMIN")
            )

            if existing_admin:
                raise ValueError(
                    "A SUPER_ADMIN account already exists. "
                    "No account was created."
                )

            existing_user = db.scalar(
                select(User).where(User.email == email)
            )

            if existing_user:
                raise ValueError(
                    "This email is already registered. "
                    "No account was created."
                )

            super_admin_role = db.scalar(
                select(Role).where(Role.code == "SUPER_ADMIN")
            )

            if super_admin_role is None:
                raise ValueError(
                    "SUPER_ADMIN role is missing. "
                    "Run the initial database seeding first."
                )

            admin = User(
                email=email,
                full_name=full_name,
                password_hash=hash_password(password),
                role_id=super_admin_role.id,
                is_active=True,
                is_verified=True,
            )

            db.add(admin)
            db.flush()

            print("\nSuper Admin account created successfully.")
            print(f"Email: {admin.email}")
            print(f"Role: {super_admin_role.code}")
            print(f"Active: {admin.is_active}")
            print(f"Verified: {admin.is_verified}")

    except ValueError as exc:
        print(f"\nSetup stopped: {exc}")
    except Exception:
        print("\nUnexpected error. The transaction was rolled back.")
        raise


if __name__ == "__main__":
    create_super_admin()
