import pytest
from fastapi import HTTPException

from app.core.dependencies import require_permissions
from app.core.permissions import PermissionCode
from app.core.roles import RoleCode


class MockPermission:
    def __init__(self, code):
        self.code = code


class MockRole:
    def __init__(self, code, permissions):
        self.code = code
        self.permissions = [MockPermission(p) for p in permissions]


class MockUser:
    def __init__(self, role, permissions):
        self.role = MockRole(role, permissions)


permission_check = require_permissions(
    PermissionCode.FACULTY_ASSIGNMENTS_MANAGE.value
)


@pytest.mark.parametrize(
    "role, permissions, expected",
    [
        (RoleCode.SUPER_ADMIN.value, ["faculty_assignments.manage"], True),
        (RoleCode.ADMIN.value, ["faculty_assignments.manage"], True),
        (RoleCode.COLLEGE_FACULTY.value, [], False),
        (RoleCode.FACULTY.value, [], False),
        (RoleCode.STUDENT.value, [], False),
    ],
)
def test_faculty_assignment_permission(role, permissions, expected):
    user = MockUser(role, permissions)

    if expected:
        assert permission_check(current_user=user) is user
    else:
        with pytest.raises(HTTPException) as exc:
            permission_check(current_user=user)

        assert exc.value.status_code == 403