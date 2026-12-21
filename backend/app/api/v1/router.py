
from fastapi import APIRouter

from app.api.v1.project_development import (
    router as project_development_router,
)
from app.api.v1.health import router as health_router
from app.api.v1.auth import router as auth_router
from app.api.v1.users import router as users_router
from app.api.v1.students import router as students_router
from app.api.v1.faculty import router as faculty_router
from app.api.v1.courses import router as courses_router
from app.api.v1.academic_years import router as academic_years_router
from app.api.v1.batches import router as batches_router
from app.api.v1.attendance import router as attendance_router
from app.api.v1.student_activity import router as student_activity_router
from app.api.v1.activities import router as activities_router
from app.api.v1.scoring import router as scoring_router
from app.api.v1.student_tracker import router as student_tracker_router
from app.api.v1.work_submissions import router as work_submissions_router
from app.api.v1.student_issues import router as student_issues_router
from app.api.v1.communication import router as communication_router
from app.api.v1.study_materials import router as study_materials_router
from app.api.v1.notifications import router as notifications_router
from app.api.v1.student_notifications import (
    router as student_notifications_router,
)
from app.api.v1.spoken_english import router as spoken_english_router
from app.api.v1.leaderboard import router as leaderboard_router
from app.api.v1.video_resources import router as video_resources_router
from app.api.v1.email_notifications import router as email_notifications_router
from app.api.v1.live_classes import router as live_classes_router
from app.api.v1.student_holds import router as student_holds_router

# Community Feed
from app.api.v1.community import router as community_router
from app.api.v1.suggestions import router as suggestions_router

api_router = APIRouter()

api_router.include_router(health_router)
api_router.include_router(auth_router)
api_router.include_router(users_router)
api_router.include_router(students_router)
api_router.include_router(faculty_router)
api_router.include_router(courses_router)
api_router.include_router(academic_years_router)
api_router.include_router(batches_router)
api_router.include_router(attendance_router)
api_router.include_router(student_activity_router)
api_router.include_router(activities_router)
api_router.include_router(scoring_router)
api_router.include_router(student_tracker_router)
api_router.include_router(work_submissions_router)
api_router.include_router(project_development_router)
api_router.include_router(student_issues_router)
api_router.include_router(communication_router)
api_router.include_router(study_materials_router)
api_router.include_router(notifications_router)
api_router.include_router(student_notifications_router)
api_router.include_router(spoken_english_router)
api_router.include_router(leaderboard_router)
api_router.include_router(video_resources_router)
api_router.include_router(email_notifications_router)
api_router.include_router(live_classes_router)
api_router.include_router(student_holds_router)

# Community Feed
api_router.include_router(community_router)
api_router.include_router(suggestions_router)