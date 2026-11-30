
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.identity import Role, User
from app.repositories.user_repository import UserRepository
from app.utils.security import hash_password


class UserManagementError(Exception):
    pass


class UserService:
    def __init__(self, db: Session):
        self.db = db
        self.users = UserRepository(db)

    @staticmethod
    def _role_code(user: User) -> str:
        return user.role.code.upper()

    def list_users(
        self,
        offset: int = 0,
        limit: int = 20,
        search: str | None = None,
    ):
        return self.users.list_users(offset, limit, search)

    def get_user(self, user_id: UUID) -> User:
        user = self.users.get_by_id(user_id)
        if user is None:
            raise UserManagementError("User not found.")
        return user

    def list_roles(self):
        return self.users.list_roles()

    def get_role(self, role_id: UUID) -> Role:
        role = self.db.get(Role, role_id)
        if role is None:
            raise UserManagementError("Role not found.")
        return role

    def create_user(
        self,
        *,
        email: str,
        full_name: str,
        password: str,
        role_code: str,
        actor: User,
    ) -> User:
        actor_role = self._role_code(actor)
        requested_role = role_code.strip().upper()

        if actor_role == "ADMIN" and requested_role != "STUDENT":
            raise UserManagementError(
                "ADMIN can create STUDENT accounts only."
            )

        role = self.users.get_role_by_code(requested_role)
        if role is None:
            raise UserManagementError("Requested role does not exist.")

        if self.users.get_by_email(email):
            raise UserManagementError(
                "A user with this email already exists."
            )

        user = User(
            email=email.strip().lower(),
            full_name=full_name.strip(),
            password_hash=hash_password(password),
            role_id=role.id,
            is_active=True,
            is_verified=False,
        )

        try:
            self.users.create(user)
            self.db.commit()
            return self.users.get_by_id(user.id)
        except Exception:
            self.db.rollback()
            raise

    def update_user(
        self,
        user_id: UUID,
        *,
        email: str | None = None,
        full_name: str | None = None,
        password: str | None = None,
        actor: User,
    ) -> User:
        user = self.get_user(user_id)

        if self._role_code(actor) == "ADMIN":
            if self._role_code(user) == "SUPER_ADMIN":
                raise UserManagementError(
                    "ADMIN cannot modify a SUPER_ADMIN account."
                )

        if email is not None:
            normalized_email = email.strip().lower()
            existing = self.users.get_by_email(normalized_email)

            if existing is not None and existing.id != user.id:
                raise UserManagementError(
                    "Another user already uses this email."
                )

            user.email = normalized_email

        if full_name is not None:
            user.full_name = full_name.strip()

        if password is not None:
            user.password_hash = hash_password(password)

        try:
            self.db.commit()
            return self.users.get_by_id(user.id)
        except Exception:
            self.db.rollback()
            raise

    def verify_user(
        self,
        user_id: UUID,
        *,
        actor: User,
    ) -> User:
        user = self.get_user(user_id)

        if self._role_code(actor) == "ADMIN":
            if self._role_code(user) == "SUPER_ADMIN":
                raise UserManagementError(
                    "ADMIN cannot verify a SUPER_ADMIN account."
                )

        user.is_verified = True

        try:
            self.db.commit()
            return self.users.get_by_id(user.id)
        except Exception:
            self.db.rollback()
            raise

    def _ensure_not_last_active_super_admin(self, user: User):
        if (
            self._role_code(user) != "SUPER_ADMIN"
            or not user.is_active
        ):
            return

        statement = (
            select(User.id)
            .join(Role, User.role_id == Role.id)
            .where(
                Role.code == "SUPER_ADMIN",
                User.is_active.is_(True),
            )
            .with_for_update()
        )

        active_admin_ids = self.db.scalars(statement).all()

        if len(active_admin_ids) <= 1:
            raise UserManagementError(
                "The last active SUPER_ADMIN cannot be "
                "deactivated, deleted, or demoted."
            )

    def update_status(
        self,
        user_id: UUID,
        *,
        is_active: bool,
        actor: User,
    ) -> User:
        user = self.get_user(user_id)

        if self._role_code(actor) == "ADMIN":
            if self._role_code(user) == "SUPER_ADMIN":
                raise UserManagementError(
                    "ADMIN cannot change a SUPER_ADMIN account."
                )

        if not is_active:
            self._ensure_not_last_active_super_admin(user)

        user.is_active = is_active

        try:
            self.db.commit()
            return self.users.get_by_id(user.id)
        except Exception:
            self.db.rollback()
            raise

    def assign_role(
        self,
        user_id: UUID,
        *,
        role_code: str,
        actor: User,
    ) -> User:
        if self._role_code(actor) != "SUPER_ADMIN":
            raise UserManagementError(
                "Only SUPER_ADMIN can assign user roles."
            )

        user = self.get_user(user_id)
        new_role_code = role_code.strip().upper()

        new_role = self.users.get_role_by_code(new_role_code)
        if new_role is None:
            raise UserManagementError("Requested role does not exist.")

        if (
            self._role_code(user) == "SUPER_ADMIN"
            and new_role_code != "SUPER_ADMIN"
        ):
            self._ensure_not_last_active_super_admin(user)

        user.role_id = new_role.id

        try:
            self.db.commit()
            return self.users.get_by_id(user.id)
        except Exception:
            self.db.rollback()
            raise
