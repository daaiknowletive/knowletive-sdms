
from sqlalchemy import select

from app.core.permissions import PermissionCode
from app.core.role_permissions import ROLE_PERMISSION_MAP
from app.core.roles import SYSTEM_ROLES, RoleCode
from app.db.session import SessionLocal
from app.models.identity import Permission, Role


def permission_name(code: str) -> str:
    """Convert users.assign_roles into Assign Roles."""
    return code.split(".", 1)[-1].replace("_", " ").title()


def seed_initial_data() -> None:
    with SessionLocal.begin() as db:

        # Validate that every system role has a permission mapping.
        mapped_roles = set(ROLE_PERMISSION_MAP.keys())
        defined_roles = {item["code"] for item in SYSTEM_ROLES}

        if mapped_roles != defined_roles:
            raise ValueError(
                "SYSTEM_ROLES and ROLE_PERMISSION_MAP do not match."
            )

        # Validate that all mapped permissions exist in PermissionCode.
        valid_permissions = {item.value for item in PermissionCode}
        mapped_permissions = set().union(*ROLE_PERMISSION_MAP.values())

        unknown_permissions = mapped_permissions - valid_permissions

        if unknown_permissions:
            raise ValueError(
                f"Unknown permissions: {sorted(unknown_permissions)}"
            )

        # Create or retrieve permissions.
        permission_objects = {}

        for permission_enum in PermissionCode:
            code = permission_enum.value

            permission = db.scalar(
                select(Permission).where(Permission.code == code)
            )

            if permission is None:
                permission = Permission(
                    code=code,
                    name=permission_name(code),
                    module=code.split(".", 1)[0],
                    description=(
                        f"Permission to {permission_name(code).lower()}."
                    ),
                )
                db.add(permission)

            permission_objects[code] = permission

        db.flush()

        # Project Development permissions.
        project_permission_codes = {
            PermissionCode.PROJECTS_VIEW.value,
            PermissionCode.PROJECTS_CREATE.value,
            PermissionCode.PROJECTS_SUBMIT.value,
            PermissionCode.PROJECTS_REVIEW.value,
            PermissionCode.PROJECTS_MANAGE.value,
        }

        # Create or retrieve roles and synchronize permissions.
        for role_data in SYSTEM_ROLES:

            role_code = role_data["code"]

            code = (
                role_code.value
                if isinstance(role_code, RoleCode)
                else str(role_code)
            )

            role = db.scalar(
                select(Role).where(Role.code == code)
            )

            if role is None:
                role = Role(
                    code=code,
                    name=role_data["name"],
                    description=f"System role: {role_data['name']}",
                    is_system=True,
                )
                db.add(role)
                db.flush()

            desired_codes = ROLE_PERMISSION_MAP[role_code]

            # Super Admin must have view-only attendance access.
            if role_code == RoleCode.SUPER_ADMIN:
                for permission in list(role.permissions):
                    if (
                        permission.code
                        == PermissionCode.ATTENDANCE_MANAGE.value
                    ):
                        role.permissions.remove(permission)

            # Synchronize only Project Development permissions.
            # Other module permissions remain untouched.
            for permission in list(role.permissions):
                if (
                    permission.code in project_permission_codes
                    and permission.code not in desired_codes
                ):
                    role.permissions.remove(permission)

            # Read existing permissions after synchronization.
            existing_codes = {
                permission.code
                for permission in role.permissions
            }

            # Assign missing permissions.
            for permission_code in desired_codes:
                if permission_code not in existing_codes:
                    role.permissions.append(
                        permission_objects[permission_code]
                    )

        db.flush()

    print("Initial database seeding completed successfully.")
    print(f"Roles processed: {len(SYSTEM_ROLES)}")
    print(f"Permissions processed: {len(PermissionCode)}")


if __name__ == "__main__":
    seed_initial_data()
