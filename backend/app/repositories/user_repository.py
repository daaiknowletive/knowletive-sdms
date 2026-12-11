
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.models.identity import Role, User


class UserRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_by_email(self, email: str) -> User | None:
        statement = (
            select(User)
            .where(func.lower(User.email) == email.strip().lower())
            .options(joinedload(User.role).selectinload(Role.permissions))
        )
        return self.db.scalar(statement)

    def get_by_id(self, user_id: UUID) -> User | None:
        statement = (
            select(User)
            .where(User.id == user_id)
            .options(joinedload(User.role).selectinload(Role.permissions))
        )
        return self.db.scalar(statement)

    def get_by_id_with_role(self, user_id: UUID) -> User | None:
        """Fetch user with role in a single JOIN query (permissions loaded via TTL cache)."""
        statement = (
            select(User)
            .where(User.id == user_id)
            .options(joinedload(User.role))
        )
        return self.db.scalar(statement)

    def list_users(
        self,
        offset: int = 0,
        limit: int = 20,
        search: str | None = None,
    ) -> tuple[list[User], int]:
        statement = select(User).options(
            joinedload(User.role).selectinload(Role.permissions)
        )

        count_statement = select(func.count()).select_from(User)

        if search:
            term = f"%{search.strip()}%"
            condition = (
                User.email.ilike(term)
                | User.full_name.ilike(term)
            )
            statement = statement.where(condition)
            count_statement = count_statement.where(condition)

        total = self.db.scalar(count_statement) or 0

        statement = (
            statement
            .order_by(User.created_at.desc())
            .offset(offset)
            .limit(limit)
        )

        users = list(self.db.scalars(statement).unique().all())
        return users, total

    def get_role_by_code(self, role_code: str) -> Role | None:
        statement = (
            select(Role)
            .where(func.upper(Role.code) == role_code.strip().upper())
            .options(selectinload(Role.permissions))
        )
        return self.db.scalar(statement)

    def list_roles(self) -> list[Role]:
        statement = (
            select(Role)
            .options(selectinload(Role.permissions))
            .order_by(Role.code)
        )
        return list(self.db.scalars(statement).all())

    def create(self, user: User) -> User:
        self.db.add(user)
        self.db.flush()
        return user
