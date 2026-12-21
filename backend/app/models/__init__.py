
from app.models.identity import (
    User,
    Role,
    Permission,
    role_permissions,
)

from app.models.organization import (
    EducationalInstitution,
    Course,
    AcademicYear,
    Batch,
)

from app.models.domains import (
    Domain,
)

from app.models.people import (
    Student,
    StudentEducationRecord,
    StudentEnrollment,
    Faculty,
    FacultyBatchAssignment,
    ExternalFacultyInstitutionAssignment,
    ExternalFacultyStudentAccess,
    CollegeFacultyBatchAccess,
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

from app.models.work_submissions import (
    WorkAssignment,
    WorkAssignmentAttachment,
    WorkSubmission,
    WorkSubmissionAttachment,
    WorkSubmissionEvaluation,
)

from app.models.project_development import (
    Project,
    ProjectMember,
    ProjectSession,
    ProjectTask,
    ProjectMilestone,
    ProjectIssue,
    ProjectResource,
    ProjectAttachment,
    ProjectReview,
)

from app.models.student_issues import (
    StudentIssue,
    StudentIssueMessage,
)
from app.models.suggestions import Suggestion

from app.models.communication import (
    CommunicationConversation,
    CommunicationMessage,
    CommunicationParticipantRead,
)

from app.models.study_material import (
    AssignmentSubmission,
    AssignmentSubmissionFile,
    StudyMaterial,
    StudyMaterialNotification,
    study_material_batches,
)

from app.models.notification import (
    Announcement,
    Notification,
    announcement_target_students,
)
from app.models.email_notification import (
    EmailConfiguration,
    EmailNotificationLog,
    EmailNotificationEvent,
)
from app.models.live_class import LiveClassMeeting
from app.models.student_hold import StudentHold, StudentHoldHistory

from app.models.spoken_english import (
    SpokenEnglishLesson,
    SpokenEnglishMaterial,
    SpokenEnglishVocabulary,
    SpokenEnglishAssignment,
    SpokenEnglishSubmission,
    SpokenEnglishEvaluation,
)
from app.models.community import (
    CommunityPost,
    CommunityPostBatch,
    CommunityPostAttachment,
    CommunityComment,
    CommunityPostLike,
)
from app.models.leaderboard import StudentLeaderboardSnapshot
from app.models.video_resource import (
    VideoResource,
    video_resource_batches,
    video_resource_students,
)


__all__ = [
    "User",
    "Role",
    "Permission",
    "role_permissions",

    "EducationalInstitution",
    "Course",
    "AcademicYear",
    "Batch",

    "Domain",

    "Student",
    "StudentEducationRecord",
    "StudentEnrollment",
    "Faculty",
    "FacultyBatchAssignment",
    "ExternalFacultyInstitutionAssignment",
    "ExternalFacultyStudentAccess",
    "CollegeFacultyBatchAccess",

    "AttendanceSession",
    "AttendanceRecord",
    "AttendanceStatus",

    "Activity",
    "ActivityParticipant",
    "ActivityType",
    "ActivityStatus",
    "ParticipationStatus",
    "activity_batches",

    "ScoringCategory",
    "ScoringPeriod",
    "StudentScore",
    "StudentScoreDetail",
    "ScoringPeriodStatus",
    "StudentScoreStatus",

    "FacultyDailyTracker",
    "FacultyTrackerTask",
    "FacultyTrackerStatus",
    "FacultyTaskStatus",

    "StudentDailyTracker",
    "StudentTrackerTask",
    "TrackerStatus",
    "TrackerTaskStatus",

    "WorkAssignment",
    "WorkAssignmentAttachment",
    "WorkSubmission",
    "WorkSubmissionAttachment",
    "WorkSubmissionEvaluation",

    "Project",
    "ProjectMember",
    "ProjectSession",
    "ProjectTask",
    "ProjectMilestone",
    "ProjectIssue",
    "ProjectResource",
    "ProjectAttachment",
    "ProjectReview",

    "StudentIssue",
    "StudentIssueMessage",
    "Suggestion",

    "CommunicationConversation",
    "CommunicationMessage",
    "CommunicationParticipantRead",

    "AssignmentSubmission",
    "AssignmentSubmissionFile",
    "StudyMaterial",
    "StudyMaterialNotification",
    "study_material_batches",

    "Announcement",
    "Notification",
    "announcement_target_students",

    "EmailConfiguration",
    "EmailNotificationLog",
    "EmailNotificationEvent",
    "LiveClassMeeting",
    "StudentHold",
    "StudentHoldHistory",

    "SpokenEnglishLesson",
    "SpokenEnglishMaterial",
    "SpokenEnglishVocabulary",
    "SpokenEnglishAssignment",
    "SpokenEnglishSubmission",
    "SpokenEnglishEvaluation",

    "CommunityPost",
    "CommunityPostBatch",
    "CommunityPostAttachment",
    "CommunityComment",
    "CommunityPostLike",
    "StudentLeaderboardSnapshot",
    "VideoResource",
    "video_resource_batches",
    "video_resource_students",
]
