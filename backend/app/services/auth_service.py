from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.repositories.user_repository import UserRepository
from app.utils.security import create_access_token, verify_password


class AuthenticationError(Exception):
    pass


class AuthService:
    def __init__(self, db: Session):
        self.db = db
        self.users = UserRepository(db)

    def authenticate(self, email: str, password: str):
        user = self.users.get_by_email(email)
        # Use the same response for unknown email and incorrect password.
        if user is None or not verify_password(password, user.password_hash):
            raise AuthenticationError("Incorrect email or password")
        if not user.is_active:
            raise AuthenticationError("User account is inactive")

        # Avoid redundant post-commit refresh/re-fetch queries while updating last_login_at.
        previous_expire = self.db.expire_on_commit
        self.db.expire_on_commit = False
        try:
            user.last_login_at = datetime.now(timezone.utc)
            self.db.commit()
        finally:
            self.db.expire_on_commit = previous_expire

        token, expires_in = create_access_token(user.id)
        return user, token, expires_in
