
from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    status,
)
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.dependencies import require_permissions
from app.db.session import get_db
from app.models.identity import User
from app.schemas.users import (
    RoleRead,
    UserCreate,
    UserRead,
    UserRoleAssignment,
    UserStatusUpdate,
    UserUpdate,
)
from app.services.user_service import (
    UserManagementError,
    UserService,
)


router = APIRouter(
    prefix="/users",
    tags=["User Management"],
)


# ---------------------------------------------------------
# SERIALIZERS
# ---------------------------------------------------------

def serialize_user(user: User) -> UserRead:
    return UserRead(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        is_active=user.is_active,
        is_verified=user.is_verified,
        role=user.role.code,
        permissions=sorted(
            permission.code
            for permission in user.role.permissions
        ),
        last_login_at=user.last_login_at,
        created_at=user.created_at,
        updated_at=user.updated_at,
    )


def serialize_role(role) -> RoleRead:
    return RoleRead(
        id=role.id,
        code=role.code,
        name=role.name,
        description=role.description,
        is_system=role.is_system,
        permissions=sorted(
            permission.code
            for permission in role.permissions
        ),
    )


# ---------------------------------------------------------
# ERROR HANDLING
# ---------------------------------------------------------

def handle_service_error(exc: UserManagementError):
    message = str(exc)

    if message in {
        "User not found.",
        "Role not found.",
    }:
        code = status.HTTP_404_NOT_FOUND

    elif (
        "already exists" in message
        or "already uses" in message
    ):
        code = status.HTTP_409_CONFLICT

    elif (
        "Only SUPER_ADMIN" in message
        or "cannot modify" in message
        or "cannot change" in message
        or "cannot verify" in message
        or "last active SUPER_ADMIN" in message
        or "can create" in message
    ):
        code = status.HTTP_403_FORBIDDEN

    else:
        code = status.HTTP_400_BAD_REQUEST

    raise HTTPException(
        status_code=code,
        detail=message,
    )


# ---------------------------------------------------------
# 1. LIST USERS
# GET /api/v1/users
# ---------------------------------------------------------

@router.get(
    "",
    response_model=dict,
    dependencies=[
        Depends(require_permissions("users.view"))
    ],
)
def list_users(
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    search: str | None = Query(
        default=None,
        max_length=150,
    ),
    db: Session = Depends(get_db),
):
    users, total = UserService(db).list_users(
        offset=offset,
        limit=limit,
        search=search,
    )

    return {
        "items": [
            serialize_user(user)
            for user in users
        ],
        "total": total,
        "offset": offset,
        "limit": limit,
    }


# ---------------------------------------------------------
# 2. LIST ROLES
# GET /api/v1/users/roles
# IMPORTANT: Must appear before /{user_id}
# ---------------------------------------------------------

@router.get(
    "/roles",
    response_model=list[RoleRead],
    dependencies=[
        Depends(require_permissions("users.view"))
    ],
)
def list_roles(
    db: Session = Depends(get_db),
):
    roles = UserService(db).list_roles()

    return [
        serialize_role(role)
        for role in roles
    ]


# ---------------------------------------------------------
# 3. GET ROLE DETAILS
# GET /api/v1/users/roles/{role_id}
# ---------------------------------------------------------

@router.get(
    "/roles/{role_id}",
    response_model=RoleRead,
    dependencies=[
        Depends(require_permissions("users.view"))
    ],
)
def get_role(
    role_id: UUID,
    db: Session = Depends(get_db),
):
    try:
        role = UserService(db).get_role(role_id)
        return serialize_role(role)

    except UserManagementError as exc:
        handle_service_error(exc)


# ---------------------------------------------------------
# 4. GET USER DETAILS
# GET /api/v1/users/{user_id}
# ---------------------------------------------------------

@router.get(
    "/{user_id}",
    response_model=UserRead,
    dependencies=[
        Depends(require_permissions("users.view"))
    ],
)
def get_user(
    user_id: UUID,
    db: Session = Depends(get_db),
):
    try:
        user = UserService(db).get_user(user_id)
        return serialize_user(user)

    except UserManagementError as exc:
        handle_service_error(exc)


# ---------------------------------------------------------
# 5. CREATE USER
# POST /api/v1/users
# ---------------------------------------------------------

@router.post(
    "",
    response_model=UserRead,
    status_code=status.HTTP_201_CREATED,
)
def create_user(
    payload: UserCreate,
    db: Session = Depends(get_db),
    actor: User = Depends(
        require_permissions("users.create")
    ),
):
    try:
        user = UserService(db).create_user(
            email=str(payload.email),
            full_name=payload.full_name,
            password=payload.password,
            role_code=payload.role_code,
            actor=actor,
        )

        return serialize_user(user)

    except UserManagementError as exc:
        handle_service_error(exc)

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user with this email already exists.",
        )


# ---------------------------------------------------------
# 6. UPDATE USER
# PATCH /api/v1/users/{user_id}
# ---------------------------------------------------------

@router.patch(
    "/{user_id}",
    response_model=UserRead,
)
def update_user(
    user_id: UUID,
    payload: UserUpdate,
    db: Session = Depends(get_db),
    actor: User = Depends(
        require_permissions("users.update")
    ),
):
    try:
        user = UserService(db).update_user(
            user_id,
            email=(
                str(payload.email)
                if payload.email is not None
                else None
            ),
            full_name=payload.full_name,
            password=payload.password,
            actor=actor,
        )

        return serialize_user(user)

    except UserManagementError as exc:
        handle_service_error(exc)

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user with this email already exists.",
        )


# ---------------------------------------------------------
# 7. UPDATE USER STATUS
# PATCH /api/v1/users/{user_id}/status
# ---------------------------------------------------------

@router.patch(
    "/{user_id}/status",
    response_model=UserRead,
)
def update_user_status(
    user_id: UUID,
    payload: UserStatusUpdate,
    db: Session = Depends(get_db),
    actor: User = Depends(
        require_permissions("users.update")
    ),
):
    try:
        user = UserService(db).update_status(
            user_id,
            is_active=payload.is_active,
            actor=actor,
        )

        return serialize_user(user)

    except UserManagementError as exc:
        handle_service_error(exc)


# ---------------------------------------------------------
# 8. VERIFY USER ACCOUNT
# PATCH /api/v1/users/{user_id}/verify
# ---------------------------------------------------------

@router.patch(
    "/{user_id}/verify",
    response_model=UserRead,
)
def verify_user_account(
    user_id: UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(
        require_permissions("users.update")
    ),
):
    try:
        user = UserService(db).verify_user(
            user_id,
            actor=actor,
        )

        return serialize_user(user)

    except UserManagementError as exc:
        handle_service_error(exc)


# ---------------------------------------------------------
# 9. ASSIGN USER ROLE
# PATCH /api/v1/users/{user_id}/role
# ---------------------------------------------------------

@router.patch(
    "/{user_id}/role",
    response_model=UserRead,
)
def assign_user_role(
    user_id: UUID,
    payload: UserRoleAssignment,
    db: Session = Depends(get_db),
    actor: User = Depends(
        require_permissions("users.assign_roles")
    ),
):
    try:
        user = UserService(db).assign_role(
            user_id,
            role_code=payload.role_code,
            actor=actor,
        )

        return serialize_user(user)

    except UserManagementError as exc:
        handle_service_error(exc)
