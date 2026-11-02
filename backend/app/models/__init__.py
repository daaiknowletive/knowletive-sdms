from app.models.identity import (
    User,
    Role,
    Permission,
    role_permissions,
)

from app.models.organization import (
    College,
    AcademicYear,
    Batch,
)

from app.models.admin_college_assignments import (
    AdminCollegeAssignment,
)

# Domain Management
from app.models.domains import (
    Domain,
)

from app.models.scoring import (
    ScoringCategory,
    ScoringPeriod,
    StudentScore,
    StudentScoreDetail,
    ScoringPeriodStatus,
    StudentScoreStatus,
)

from app.models.faculty_tracker import (
    FacultyDailyTracker,
    FacultyTrackerTask,
    FacultyTrackerStatus,
    FacultyTaskStatus,
)

from app.models.student_tracker import (
    StudentDailyTracker,
    StudentTrackerTask,
    TrackerStatus,
    TrackerTaskStatus,
)

from app.models.people import (
    Student,
    StudentEnrollment,
    Faculty,
    FacultyBatchAssignment,
    CollegeFacultyAssignment,
)

from app.models.attendance import (
    AttendanceSession,
    AttendanceRecord,
    AttendanceStatus,
)

from app.models.activities import (
    Activity,
    ActivityParticipant,
    ActivityType,
    ActivityStatus,
    ParticipationStatus,
    activity_batches,
)


__all__ = [
    "User",
    "Role",
    "Permission",
    "role_permissions",

    "College",
    "AcademicYear",
    "Batch",

    "AdminCollegeAssignment",

    # Domain
    "Domain",

    "Student",
    "StudentEnrollment",
    "Faculty",
    "FacultyBatchAssignment",
    "CollegeFacultyAssignment",

    "AttendanceSession",
    "AttendanceRecord",
    "AttendanceStatus",

    "StudentDailyTracker",
    "StudentTrackerTask",
    "TrackerStatus",
    "TrackerTaskStatus",

    "FacultyDailyTracker",
    "FacultyTrackerTask",
    "FacultyTrackerStatus",
    "FacultyTaskStatus",

    "ScoringCategory",
    "ScoringPeriod",
    "StudentScore",
    "StudentScoreDetail",
    "ScoringPeriodStatus",
    "StudentScoreStatus",

    "Activity",
    "ActivityParticipant",
    "ActivityType",
    "ActivityStatus",
    "ParticipationStatus",
    "activity_batches",
]