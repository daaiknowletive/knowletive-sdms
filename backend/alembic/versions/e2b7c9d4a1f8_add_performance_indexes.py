"""Add database performance indexes for hot queries and composite filters.

Revision ID: e2b7c9d4a1f8
Revises: d1a4c8e9b2f0
Create Date: 2026-12-11 15:05:00.000000
"""

from alembic import op


# revision identifiers, used by Alembic.
revision = "e2b7c9d4a1f8"
down_revision = "d1a4c8e9b2f0"
branch_labels = None
depends_on = None


INDEX_STATEMENTS = [
    # Case-insensitive email lookup on login
    "CREATE INDEX IF NOT EXISTS ix_users_email_lower ON users (lower(email))",
    # Student & enrollment lookups
    "CREATE INDEX IF NOT EXISTS ix_students_status_created_at ON students (status, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_student_enrollments_batch_status ON student_enrollments (batch_id, status)",
    "CREATE INDEX IF NOT EXISTS ix_student_enrollments_student_status ON student_enrollments (student_id, status)",
    "CREATE INDEX IF NOT EXISTS ix_student_enrollments_batch_ay_status ON student_enrollments (batch_id, academic_year_id, status)",
    # Faculty & college-faculty batch access
    "CREATE INDEX IF NOT EXISTS ix_faculty_batch_assignments_faculty_active ON faculty_batch_assignments (faculty_id, is_active)",
    "CREATE INDEX IF NOT EXISTS ix_faculty_batch_assignments_batch_active ON faculty_batch_assignments (batch_id, is_active)",
    "CREATE INDEX IF NOT EXISTS ix_cf_batch_access_user_active ON college_faculty_batch_access (user_id, is_active, revoked_at)",
    "CREATE INDEX IF NOT EXISTS ix_cf_batch_access_user_batch_active ON college_faculty_batch_access (user_id, batch_id, is_active, revoked_at)",
    "CREATE INDEX IF NOT EXISTS ix_ef_student_access_user_active ON external_faculty_student_access (user_id, is_active, revoked_at)",
    # Organization
    "CREATE INDEX IF NOT EXISTS ix_batches_active_created_at ON batches (is_active, created_at DESC)",
    # Attendance
    "CREATE INDEX IF NOT EXISTS ix_attendance_sessions_batch_date_created ON attendance_sessions (batch_id, attendance_date DESC, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_attendance_records_session_marked ON attendance_records (session_id, marked_at)",
    # Scoring
    "CREATE INDEX IF NOT EXISTS ix_scoring_periods_batch_status_start ON scoring_periods (batch_id, status, start_date DESC)",
    "CREATE INDEX IF NOT EXISTS ix_student_scores_period_status ON student_scores (period_id, status)",
    "CREATE INDEX IF NOT EXISTS ix_student_scores_student_status_eval ON student_scores (student_id, status, evaluated_at DESC)",
    # Trackers
    "CREATE INDEX IF NOT EXISTS ix_student_daily_trackers_status_date ON student_daily_trackers (status, tracking_date DESC)",
    "CREATE INDEX IF NOT EXISTS ix_student_daily_trackers_student_status_date ON student_daily_trackers (student_id, status, tracking_date DESC)",
    # Daily work & spoken english
    "CREATE INDEX IF NOT EXISTS ix_work_assignments_batch_status_created ON work_assignments (batch_id, status, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_work_submissions_student_submitted ON work_submissions (student_id, submitted_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_work_submissions_status_submitted ON work_submissions (status, submitted_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_spoken_lessons_batch_status_created ON spoken_english_lessons (batch_id, status, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_spoken_assignments_batch_status_created ON spoken_english_assignments (batch_id, status, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_spoken_submissions_student_submitted ON spoken_english_submissions (student_id, submitted_at DESC)",
    # Issues & communication
    "CREATE INDEX IF NOT EXISTS ix_student_issues_student_status_created ON student_issues (student_id, status, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_student_issues_batch_status_created ON student_issues (batch_id, status, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_student_issue_messages_issue_created ON student_issue_messages (issue_id, created_at)",
    "CREATE INDEX IF NOT EXISTS ix_comm_conversations_student_updated ON communication_conversations (student_id, updated_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_comm_conversations_batch_updated ON communication_conversations (batch_id, updated_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_comm_conversations_updated_at ON communication_conversations (updated_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_comm_messages_conv_created ON communication_messages (conversation_id, created_at DESC)",
    # Study materials, activities, projects, announcements, community
    "CREATE INDEX IF NOT EXISTS ix_study_materials_status_created ON study_materials (status, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_study_material_batches_batch_mat ON study_material_batches (batch_id, material_id)",
    "CREATE INDEX IF NOT EXISTS ix_activities_status_start ON activities (status, start_date DESC)",
    "CREATE INDEX IF NOT EXISTS ix_activity_batches_batch_act ON activity_batches (batch_id, activity_id)",
    "CREATE INDEX IF NOT EXISTS ix_projects_batch_status_created ON projects (batch_id, status, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_project_members_student_left ON project_members (student_id, left_at)",
    "CREATE INDEX IF NOT EXISTS ix_project_sessions_proj_date_rev ON project_sessions (project_id, session_date DESC, revision_number DESC)",
    "CREATE INDEX IF NOT EXISTS ix_announcements_status_created ON announcements (status, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_community_posts_status_created ON community_posts (status, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_community_comments_post_parent_created ON community_comments (post_id, parent_comment_id, created_at)",
]

DROP_STATEMENTS = [
    "DROP INDEX IF EXISTS ix_community_comments_post_parent_created",
    "DROP INDEX IF EXISTS ix_community_posts_status_created",
    "DROP INDEX IF EXISTS ix_announcements_status_created",
    "DROP INDEX IF EXISTS ix_project_sessions_proj_date_rev",
    "DROP INDEX IF EXISTS ix_project_members_student_left",
    "DROP INDEX IF EXISTS ix_projects_batch_status_created",
    "DROP INDEX IF EXISTS ix_activity_batches_batch_act",
    "DROP INDEX IF EXISTS ix_activities_status_start",
    "DROP INDEX IF EXISTS ix_study_material_batches_batch_mat",
    "DROP INDEX IF EXISTS ix_study_materials_status_created",
    "DROP INDEX IF EXISTS ix_comm_messages_conv_created",
    "DROP INDEX IF EXISTS ix_comm_conversations_updated_at",
    "DROP INDEX IF EXISTS ix_comm_conversations_batch_updated",
    "DROP INDEX IF EXISTS ix_comm_conversations_student_updated",
    "DROP INDEX IF EXISTS ix_student_issue_messages_issue_created",
    "DROP INDEX IF EXISTS ix_student_issues_batch_status_created",
    "DROP INDEX IF EXISTS ix_student_issues_student_status_created",
    "DROP INDEX IF EXISTS ix_spoken_submissions_student_submitted",
    "DROP INDEX IF EXISTS ix_spoken_assignments_batch_status_created",
    "DROP INDEX IF EXISTS ix_spoken_lessons_batch_status_created",
    "DROP INDEX IF EXISTS ix_work_submissions_status_submitted",
    "DROP INDEX IF EXISTS ix_work_submissions_student_submitted",
    "DROP INDEX IF EXISTS ix_work_assignments_batch_status_created",
    "DROP INDEX IF EXISTS ix_student_daily_trackers_student_status_date",
    "DROP INDEX IF EXISTS ix_student_daily_trackers_status_date",
    "DROP INDEX IF EXISTS ix_student_scores_student_status_eval",
    "DROP INDEX IF EXISTS ix_student_scores_period_status",
    "DROP INDEX IF EXISTS ix_scoring_periods_batch_status_start",
    "DROP INDEX IF EXISTS ix_attendance_records_session_marked",
    "DROP INDEX IF EXISTS ix_attendance_sessions_batch_date_created",
    "DROP INDEX IF EXISTS ix_batches_active_created_at",
    "DROP INDEX IF EXISTS ix_ef_student_access_user_active",
    "DROP INDEX IF EXISTS ix_cf_batch_access_user_batch_active",
    "DROP INDEX IF EXISTS ix_cf_batch_access_user_active",
    "DROP INDEX IF EXISTS ix_faculty_batch_assignments_batch_active",
    "DROP INDEX IF EXISTS ix_faculty_batch_assignments_faculty_active",
    "DROP INDEX IF EXISTS ix_student_enrollments_batch_ay_status",
    "DROP INDEX IF EXISTS ix_student_enrollments_student_status",
    "DROP INDEX IF EXISTS ix_student_enrollments_batch_status",
    "DROP INDEX IF EXISTS ix_students_status_created_at",
    "DROP INDEX IF EXISTS ix_users_email_lower",
]


def upgrade() -> None:
    for stmt in INDEX_STATEMENTS:
        op.execute(stmt)


def downgrade() -> None:
    for stmt in DROP_STATEMENTS:
        op.execute(stmt)
