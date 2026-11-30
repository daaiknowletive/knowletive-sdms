
from app.core.roles import RoleCode
from app.core.permissions import PermissionCode


# Helper: convert permission enums into string values
def permission_values(*permissions):
    return {permission.value for permission in permissions}


# Super Admin: complete system access
SUPER_ADMIN_PERMISSIONS = (
    {permission.value for permission in PermissionCode}
    - {PermissionCode.ATTENDANCE_MANAGE.value}
)


# Admin: operational management, without privileged system controls
ADMIN_PERMISSIONS = permission_values(
    PermissionCode.DASHBOARD_VIEW,
    PermissionCode.USERS_VIEW,
    PermissionCode.USERS_CREATE,
    PermissionCode.USERS_UPDATE,
    PermissionCode.STUDENTS_VIEW,
    PermissionCode.STUDENTS_CREATE,
    PermissionCode.STUDENTS_UPDATE,
    PermissionCode.STUDENTS_DELETE,
    PermissionCode.FACULTY_VIEW,
    PermissionCode.FACULTY_CREATE,
    PermissionCode.FACULTY_UPDATE,
    PermissionCode.FACULTY_DELETE,
    PermissionCode.FACULTY_ASSIGNMENTS_MANAGE,
    PermissionCode.ATTENDANCE_VIEW,
    PermissionCode.ATTENDANCE_MANAGE,
    PermissionCode.STUDENT_TRACKER_VIEW,
    PermissionCode.STUDENT_TRACKER_MANAGE,
    PermissionCode.FACULTY_TRACKER_VIEW,
    PermissionCode.FACULTY_TRACKER_MANAGE,
    PermissionCode.SCORING_VIEW,
    PermissionCode.SCORING_MANAGE,
    PermissionCode.ACTIVITIES_VIEW,
    PermissionCode.ACTIVITIES_MANAGE,
    PermissionCode.DOMAINS_VIEW,
    PermissionCode.DOMAINS_MANAGE,
    PermissionCode.REQUIREMENTS_VIEW,
    PermissionCode.REQUIREMENTS_MANAGE,
    PermissionCode.EXPERT_SESSIONS_VIEW,
    PermissionCode.EXPERT_SESSIONS_MANAGE,
    PermissionCode.PEP_VIEW,
    PermissionCode.PEP_MANAGE,
    PermissionCode.VISITS_VIEW,
    PermissionCode.VISITS_MANAGE,
    PermissionCode.DAILY_REPORTS_VIEW,
    PermissionCode.DAILY_REPORTS_MANAGE,
    PermissionCode.MANUALS_VIEW,
    PermissionCode.MANUALS_MANAGE,
    PermissionCode.PROJECTS_VIEW,
    PermissionCode.PROJECTS_CREATE,
    PermissionCode.PROJECTS_SUBMIT,
    PermissionCode.PROJECTS_REVIEW,
    PermissionCode.PROJECTS_MANAGE,
    PermissionCode.PLACEMENTS_VIEW,
    PermissionCode.PLACEMENTS_MANAGE,
    PermissionCode.REPORTS_VIEW,
    PermissionCode.REPORTS_EXPORT,
    PermissionCode.NOTIFICATIONS_VIEW,
    PermissionCode.NOTIFICATIONS_MANAGE,
    PermissionCode.PROMPT_LOGS_VIEW,
    PermissionCode.PROMPT_LOGS_MANAGE,
    PermissionCode.BACKUPS_VIEW,
    PermissionCode.AUDIT_LOGS_VIEW,
    PermissionCode.COURSES_VIEW,
    PermissionCode.ACADEMIC_YEARS_VIEW,
    PermissionCode.BATCHES_VIEW,
    PermissionCode.WORK_SUBMISSIONS_VIEW,
    PermissionCode.WORK_SUBMISSIONS_MANAGE,
    PermissionCode.SPOKEN_ENGLISH_VIEW,
    PermissionCode.SPOKEN_ENGLISH_MANAGE,
    PermissionCode.ISSUES_VIEW,
    PermissionCode.ISSUES_RESPOND,
    PermissionCode.COMMUNICATION_VIEW,
)


# College Faculty: strictly read-only
COLLEGE_FACULTY_PERMISSIONS = permission_values(
    PermissionCode.DASHBOARD_VIEW,
    PermissionCode.STUDENTS_VIEW,
    PermissionCode.FACULTY_VIEW,
    PermissionCode.ATTENDANCE_VIEW,
    PermissionCode.STUDENT_TRACKER_VIEW,
    PermissionCode.FACULTY_TRACKER_VIEW,
    PermissionCode.SCORING_VIEW,
    PermissionCode.ACTIVITIES_VIEW,
    PermissionCode.DOMAINS_VIEW,
    PermissionCode.REQUIREMENTS_VIEW,
    PermissionCode.EXPERT_SESSIONS_VIEW,
    PermissionCode.PEP_VIEW,
    PermissionCode.VISITS_VIEW,
    PermissionCode.DAILY_REPORTS_VIEW,
    PermissionCode.MANUALS_VIEW,
    PermissionCode.PLACEMENTS_VIEW,
    PermissionCode.REPORTS_VIEW,
    PermissionCode.SPOKEN_ENGLISH_VIEW,
    PermissionCode.NOTIFICATIONS_VIEW,
    PermissionCode.PROJECTS_VIEW,
    PermissionCode.SUGGESTIONS_SUBMIT,
    PermissionCode.SUGGESTIONS_VIEW,
   
)


# Faculty: teaching and management operations
# Access will be restricted to assigned batches by backend authorization.
FACULTY_PERMISSIONS = permission_values(
    PermissionCode.DASHBOARD_VIEW,
    PermissionCode.STUDENTS_VIEW,
    PermissionCode.FACULTY_VIEW,
    PermissionCode.ATTENDANCE_VIEW,
    PermissionCode.ATTENDANCE_MANAGE,
    PermissionCode.STUDENT_TRACKER_VIEW,
    PermissionCode.STUDENT_TRACKER_MANAGE,
    PermissionCode.FACULTY_TRACKER_VIEW,
    PermissionCode.FACULTY_TRACKER_MANAGE,
    PermissionCode.SCORING_VIEW,
    PermissionCode.SCORING_MANAGE,
    PermissionCode.ACTIVITIES_VIEW,
    PermissionCode.ACTIVITIES_MANAGE,
    PermissionCode.DOMAINS_VIEW,
    PermissionCode.REQUIREMENTS_VIEW,
    PermissionCode.EXPERT_SESSIONS_VIEW,
    PermissionCode.EXPERT_SESSIONS_MANAGE,
    PermissionCode.PEP_VIEW,
    PermissionCode.PEP_MANAGE,
    PermissionCode.VISITS_VIEW,
    PermissionCode.VISITS_MANAGE,
    PermissionCode.DAILY_REPORTS_VIEW,
    PermissionCode.DAILY_REPORTS_MANAGE,
    PermissionCode.MANUALS_VIEW,
    PermissionCode.MANUALS_MANAGE,
    PermissionCode.PROJECTS_VIEW,
    PermissionCode.PROJECTS_REVIEW,
    PermissionCode.PLACEMENTS_VIEW,
    PermissionCode.REPORTS_VIEW,
    PermissionCode.NOTIFICATIONS_VIEW,
    PermissionCode.PROMPT_LOGS_VIEW,
    PermissionCode.WORK_SUBMISSIONS_VIEW,
    PermissionCode.WORK_SUBMISSIONS_MANAGE,
    PermissionCode.SPOKEN_ENGLISH_VIEW,
    PermissionCode.SPOKEN_ENGLISH_MANAGE,
    PermissionCode.ISSUES_VIEW,
    PermissionCode.ISSUES_RESPOND,
    PermissionCode.COMMUNICATION_VIEW,
    PermissionCode.COMMUNICATION_SEND,
    PermissionCode.SUGGESTIONS_VIEW,
)


# Student: own records and permitted submissions
# Backend authorization must enforce ownership of every student resource.
STUDENT_PERMISSIONS = permission_values(
    PermissionCode.DASHBOARD_VIEW,
    PermissionCode.STUDENT_TRACKER_VIEW,
    PermissionCode.STUDENT_TRACKER_MANAGE,
    PermissionCode.ATTENDANCE_VIEW,
    PermissionCode.SCORING_VIEW,
    PermissionCode.ACTIVITIES_VIEW,
    PermissionCode.DOMAINS_VIEW,
    PermissionCode.REQUIREMENTS_VIEW,
    PermissionCode.EXPERT_SESSIONS_VIEW,
    PermissionCode.PEP_VIEW,
    PermissionCode.PEP_MANAGE,
    PermissionCode.VISITS_VIEW,
    PermissionCode.MANUALS_VIEW,
    PermissionCode.PROJECTS_VIEW,
    PermissionCode.PROJECTS_CREATE,
    PermissionCode.PROJECTS_SUBMIT,
    PermissionCode.PLACEMENTS_VIEW,
    PermissionCode.PLACEMENTS_MANAGE,
    PermissionCode.REPORTS_VIEW,
    PermissionCode.NOTIFICATIONS_VIEW,
    PermissionCode.WORK_SUBMISSIONS_VIEW,
    PermissionCode.WORK_SUBMISSIONS_SUBMIT,
    PermissionCode.SPOKEN_ENGLISH_VIEW,
    PermissionCode.SPOKEN_ENGLISH_SUBMIT,
    PermissionCode.ISSUES_VIEW,
    PermissionCode.ISSUES_CREATE,
    PermissionCode.ISSUES_RESPOND,
    PermissionCode.COMMUNICATION_VIEW,
    PermissionCode.COMMUNICATION_SEND,
    
)


ROLE_PERMISSION_MAP = {
    RoleCode.SUPER_ADMIN: SUPER_ADMIN_PERMISSIONS,
    RoleCode.ADMIN: ADMIN_PERMISSIONS,
    RoleCode.COLLEGE_FACULTY: COLLEGE_FACULTY_PERMISSIONS,
    RoleCode.FACULTY: FACULTY_PERMISSIONS,
    RoleCode.STUDENT: STUDENT_PERMISSIONS,
}
