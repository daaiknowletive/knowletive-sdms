from enum import StrEnum


class PermissionCode(StrEnum):
    # Dashboard
    DASHBOARD_VIEW = "dashboard.view"

    # User Management
    USERS_VIEW = "users.view"
    USERS_CREATE = "users.create"
    USERS_UPDATE = "users.update"
    USERS_DELETE = "users.delete"
    USERS_ASSIGN_ROLES = "users.assign_roles"

    # Student Management
    STUDENTS_VIEW = "students.view"
    STUDENTS_CREATE = "students.create"
    STUDENTS_UPDATE = "students.update"
    STUDENTS_DELETE = "students.delete"

    # Faculty Management
    FACULTY_VIEW = "faculty.view"
    FACULTY_CREATE = "faculty.create"
    FACULTY_UPDATE = "faculty.update"
    FACULTY_DELETE = "faculty.delete"
    FACULTY_ASSIGNMENTS_MANAGE = "faculty_assignments.manage"
    
    # Academic Management
    COURSES_VIEW = "courses.view"
    COURSES_MANAGE = "courses.manage"

    ACADEMIC_YEARS_VIEW = "academic_years.view"
    ACADEMIC_YEARS_MANAGE = "academic_years.manage"

    BATCHES_VIEW = "batches.view"
    BATCHES_MANAGE = "batches.manage"


    # Attendance
    ATTENDANCE_VIEW = "attendance.view"
    ATTENDANCE_MANAGE = "attendance.manage"

    # Daily Work Submissions
    WORK_SUBMISSIONS_VIEW = "work_submissions.view"
    WORK_SUBMISSIONS_MANAGE = "work_submissions.manage"
    WORK_SUBMISSIONS_SUBMIT = "work_submissions.submit"

    # Student Daily Tracker
    STUDENT_TRACKER_VIEW = "student_tracker.view"
    STUDENT_TRACKER_MANAGE = "student_tracker.manage"

    # Faculty Tracker
    FACULTY_TRACKER_VIEW = "faculty_tracker.view"
    FACULTY_TRACKER_MANAGE = "faculty_tracker.manage"

    # Scoring
    SCORING_VIEW = "scoring.view"
    SCORING_MANAGE = "scoring.manage"

    # Activities and Fun & Learn
    ACTIVITIES_VIEW = "activities.view"
    ACTIVITIES_MANAGE = "activities.manage"

    # Domains and Requirements
    DOMAINS_VIEW = "domains.view"
    DOMAINS_MANAGE = "domains.manage"
    REQUIREMENTS_VIEW = "requirements.view"
    REQUIREMENTS_MANAGE = "requirements.manage"

    # Industry Expert Sessions
    EXPERT_SESSIONS_VIEW = "expert_sessions.view"
    EXPERT_SESSIONS_MANAGE = "expert_sessions.manage"

    # PEP and Tests
    PEP_VIEW = "pep.view"
    PEP_MANAGE = "pep.manage"

    # Offline Visits
    VISITS_VIEW = "visits.view"
    VISITS_MANAGE = "visits.manage"

    # Daily College Reporting
    DAILY_REPORTS_VIEW = "daily_reports.view"
    DAILY_REPORTS_MANAGE = "daily_reports.manage"

    # Student Manuals and Learning Materials
    MANUALS_VIEW = "manuals.view"
    MANUALS_MANAGE = "manuals.manage"

    # Project Development
    PROJECTS_VIEW = "projects.view"
    PROJECTS_CREATE = "projects.create"
    PROJECTS_SUBMIT = "projects.submit"
    PROJECTS_REVIEW = "projects.review"
    PROJECTS_MANAGE = "projects.manage"

    # Internships and Placements
    PLACEMENTS_VIEW = "placements.view"
    PLACEMENTS_MANAGE = "placements.manage"

    # Reports
    REPORTS_VIEW = "reports.view"
    REPORTS_EXPORT = "reports.export"

    # Notifications
    NOTIFICATIONS_VIEW = "notifications.view"
    NOTIFICATIONS_MANAGE = "notifications.manage"

    # Prompt Usage Logs (manual records, no AI integration)
    PROMPT_LOGS_VIEW = "prompt_logs.view"
    PROMPT_LOGS_MANAGE = "prompt_logs.manage"

    # Backup Management
    BACKUPS_VIEW = "backups.view"
    BACKUPS_MANAGE = "backups.manage"

    # Audit Logs
    AUDIT_LOGS_VIEW = "audit_logs.view"

    # System Settings
    SETTINGS_MANAGE = "settings.manage"

    # Student Issue Management
    ISSUES_VIEW = "issues.view"
    ISSUES_CREATE = "issues.create"
    ISSUES_RESPOND = "issues.respond"

    # Faculty and Student Communication
    COMMUNICATION_VIEW = "communication.view"
    COMMUNICATION_SEND = "communication.send"


    # Spoken English
    SPOKEN_ENGLISH_VIEW = "spoken_english.view"
    SPOKEN_ENGLISH_MANAGE = "spoken_english.manage"
    SPOKEN_ENGLISH_SUBMIT = "spoken_english.submit"

    # Suggestions
    SUGGESTIONS_SUBMIT = "suggestions.submit"
    SUGGESTIONS_VIEW = "suggestions.view"