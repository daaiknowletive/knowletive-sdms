from collections.abc import Callable
from threading import Lock
import time
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.identity import Permission, User, role_permissions
from app.repositories.user_repository import UserRepository
from app.utils.security import decode_access_token


oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")

_ROLE_PERM_TTL_SECONDS = 60.0
_role_perm_cache: dict[UUID, tuple[float, frozenset[str]]] = {}
_role_perm_lock = Lock()


def invalidate_role_permissions_cache(role_id: UUID | None = None) -> None:
    """Clear cached permission codes for a specific role or all roles."""
    with _role_perm_lock:
        if role_id is None:
            _role_perm_cache.clear()
        else:
            _role_perm_cache.pop(role_id, None)


def get_role_permission_codes(db: Session, role_id: UUID) -> frozenset[str]:
    """Return permission codes for a role using a short-TTL in-process cache."""
    now = time.monotonic()
    with _role_perm_lock:
        entry = _role_perm_cache.get(role_id)
        if entry is not None and (now - entry[0]) < _ROLE_PERM_TTL_SECONDS:
            return entry[1]

    codes = frozenset(
        db.scalars(
            select(Permission.code)
            .join(role_permissions, Permission.id == role_permissions.c.permission_id)
            .where(role_permissions.c.role_id == role_id)
        ).all()
    )
    with _role_perm_lock:
        _role_perm_cache[role_id] = (now, codes)
    return codes


def get_user_permission_codes(user: User) -> frozenset[str]:
    """Read attached cached permission codes or fall back to role.permissions."""
    cached = getattr(user, "_cached_permission_codes", None)
    if cached is not None:
        return cached
    return frozenset(permission.code for permission in user.role.permissions)


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    credentials_error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        user_id: UUID = decode_access_token(token)
    except (jwt.InvalidTokenError, ValueError, TypeError):
        raise credentials_error

    user = UserRepository(db).get_by_id_with_role(user_id)
    if user is None or not user.is_active:
        raise credentials_error

    user._cached_permission_codes = get_role_permission_codes(db, user.role_id)
    return user


def require_roles(*allowed_roles: str) -> Callable:
    allowed = {role.upper() for role in allowed_roles}

    def dependency(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role.code.upper() not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient role permissions",
            )
        return current_user

    return dependency


def require_permissions(*required_permissions: str) -> Callable:
    required = set(required_permissions)

    def dependency(current_user: User = Depends(get_current_user)) -> User:
        granted = get_user_permission_codes(current_user)
        if not required.issubset(granted):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions",
            )
        return current_user

    return dependency
