
from enum import StrEnum


class RoleCode(StrEnum):
    SUPER_ADMIN = "SUPER_ADMIN"
    ADMIN = "ADMIN"
    COLLEGE_FACULTY = "COLLEGE_FACULTY"
    FACULTY = "FACULTY"
    STUDENT = "STUDENT"


SYSTEM_ROLES = [
    {
        "code": RoleCode.SUPER_ADMIN,
        "name": "Super Admin",
    },
    {
        "code": RoleCode.ADMIN,
        "name": "Admin",
    },
    {
        "code": RoleCode.COLLEGE_FACULTY,
        "name": "College Faculty",
    },
    {
        "code": RoleCode.FACULTY,
        "name": "Faculty",
    },
    {
        "code": RoleCode.STUDENT,
        "name": "Student",
    },
]
