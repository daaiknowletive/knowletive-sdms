from dataclasses import dataclass
import html
from urllib.parse import urlparse


@dataclass(slots=True)
class RenderedEmail:
    subject: str
    html_body: str
    text_body: str


def _safe_portal_url(portal_url: str | None) -> str:
    raw = (portal_url or "https://sdms.knowletive.in").strip().rstrip("/")
    try:
        parsed = urlparse(raw)
        if parsed.scheme.lower() in {"http", "https"} and parsed.netloc:
            return raw
    except ValueError:
        pass
    return "https://sdms.knowletive.in"


def _wrap_html_layout(
    *,
    eyebrow: str,
    title: str,
    accent_bg: str,
    body_html: str,
    cta_label: str,
    cta_url: str,
) -> str:
    e_eyebrow = html.escape(eyebrow, quote=True)
    e_title = html.escape(title, quote=True)
    e_cta_label = html.escape(cta_label, quote=True)
    e_cta_url = html.escape(cta_url, quote=True)

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{e_title}</title>
</head>
<body style="margin:0;padding:0;background-color:#f3f6fc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#17243a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f3f6fc;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #dbe4f3;box-shadow:0 12px 30px rgba(14,42,107,0.08);">
          <tr>
            <td style="background:{accent_bg};padding:26px 28px;color:#ffffff;">
              <div style="font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;opacity:0.88;">
                Knowletive SDMS &bull; {e_eyebrow}
              </div>
              <h1 style="margin:8px 0 0;font-size:21px;line-height:1.3;font-weight:700;color:#ffffff;">
                {e_title}
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              {body_html}
              <div style="margin-top:26px;text-align:left;">
                <a href="{e_cta_url}" target="_blank" rel="noopener noreferrer"
                   style="display:inline-block;background-color:#1d4ed8;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 22px;border-radius:10px;">
                  {e_cta_label}
                </a>
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background-color:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;line-height:1.6;color:#64748b;">
              Regards,<br />
              <strong style="color:#334155;">Training &amp; Placement Department &bull; Knowletive SDMS</strong><br />
              This is an automated individual notification intended solely for the addressed recipient.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def _detail_rows_html(rows: list[tuple[str, str]]) -> str:
    cells = []
    for label, value in rows:
        cells.append(
            f"""<tr>
  <td style="padding:9px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;font-weight:600;color:#475569;width:36%;">
    {html.escape(label, quote=True)}
  </td>
  <td style="padding:9px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;font-weight:600;color:#0f172a;">
    {html.escape(value, quote=True)}
  </td>
</tr>"""
        )
    return f"""<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
  style="margin:18px 0;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;border-collapse:separate;overflow:hidden;">
  {"".join(cells)}
</table>"""


def render_absence_alert_email(
    *,
    student_name: str,
    student_code: str,
    course_name: str,
    batch_name: str,
    lecture_name: str,
    attendance_date_str: str,
    trainer_name: str,
    portal_url: str | None = None,
) -> RenderedEmail:
    base_url = _safe_portal_url(portal_url)
    login_url = f"{base_url}/student/dashboard"
    subject = "Attendance Alert – You Were Marked Absent"

    rows = [
        ("Student Name", student_name),
        ("Student ID", student_code),
        ("Course", course_name),
        ("Batch", batch_name),
        ("Lecture", lecture_name),
        ("Date", attendance_date_str),
        ("Trainer", trainer_name),
        ("Status", "Absent"),
    ]

    body_html = f"""
      <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#1e293b;">
        Dear <strong>{html.escape(student_name, quote=True)}</strong>,
      </p>
      <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#334155;">
        You have been marked <strong style="color:#dc2626;">Absent</strong> for a lecture. Please review the attendance details below:
      </p>
      {_detail_rows_html(rows)}
      <p style="margin:14px 0 0;font-size:13px;line-height:1.6;color:#475569;">
        If you believe this attendance record is incorrect, please contact your trainer promptly.
      </p>
    """

    html_body = _wrap_html_layout(
        eyebrow="Attendance Notification",
        title="You Were Marked Absent",
        accent_bg="linear-gradient(135deg,#0e2a6b 0%,#1d4ed8 60%,#2563eb 100%)",
        body_html=body_html,
        cta_label="View Attendance in Student Portal",
        cta_url=login_url,
    )

    text_body = (
        f"Dear {student_name},\n\n"
        "You have been marked absent for a lecture.\n\n"
        "Attendance Details:\n"
        f"- Student Name: {student_name}\n"
        f"- Student ID: {student_code}\n"
        f"- Course: {course_name}\n"
        f"- Batch: {batch_name}\n"
        f"- Lecture: {lecture_name}\n"
        f"- Date: {attendance_date_str}\n"
        f"- Trainer: {trainer_name}\n"
        "- Status: Absent\n\n"
        "If you believe this attendance record is incorrect, please contact your trainer.\n\n"
        f"Student Portal: {login_url}\n\n"
        "Regards,\n"
        "Training & Placement Department\n"
    )

    return RenderedEmail(subject=subject, html_body=html_body, text_body=text_body)


def render_notice_email(
    *,
    recipient_name: str,
    title: str,
    message: str,
    category: str | None,
    priority: str | None,
    published_date_str: str,
    portal_url: str | None = None,
) -> RenderedEmail:
    base_url = _safe_portal_url(portal_url)
    login_url = f"{base_url}/student/notifications"
    clean_category = (category or "GENERAL").strip() or "GENERAL"
    clean_priority = (priority or "NORMAL").strip().upper() or "NORMAL"
    prefix = "[URGENT] " if clean_priority in {"URGENT", "HIGH"} else ""
    subject = f"{prefix}Official Notice: {title}"[:250]

    priority_color = "#dc2626" if clean_priority == "URGENT" else (
        "#d97706" if clean_priority == "HIGH" else "#1d4ed8"
    )

    body_html = f"""
      <p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#1e293b;">
        Dear <strong>{html.escape(recipient_name, quote=True)}</strong>,
      </p>
      <div style="margin:0 0 16px;">
        <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:#eff6ff;color:#1d4ed8;font-size:11px;font-weight:700;margin-right:6px;">
          {html.escape(clean_category.upper(), quote=True)}
        </span>
        <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:#f8fafc;border:1px solid {priority_color};color:{priority_color};font-size:11px;font-weight:700;">
          PRIORITY: {html.escape(clean_priority, quote=True)}
        </span>
      </div>
      <h2 style="margin:0 0 10px;font-size:18px;line-height:1.4;color:#0f172a;">
        {html.escape(title, quote=True)}
      </h2>
      <div style="padding:16px;background-color:#f8fafc;border-left:4px solid #1d4ed8;border-radius:8px;font-size:14px;line-height:1.7;color:#334155;white-space:pre-line;">
        {html.escape(message, quote=True)}
      </div>
      <p style="margin:14px 0 0;font-size:12px;color:#64748b;">
        Published on: <strong>{html.escape(published_date_str, quote=True)}</strong>
      </p>
    """

    html_body = _wrap_html_layout(
        eyebrow="Notice & Announcement",
        title=title,
        accent_bg="linear-gradient(135deg,#0e2a6b 0%,#1d4ed8 60%,#0284c7 100%)",
        body_html=body_html,
        cta_label="Open Student Portal",
        cta_url=login_url,
    )

    text_body = (
        f"Dear {recipient_name},\n\n"
        f"New Official Notice ({clean_category.upper()} | Priority: {clean_priority})\n"
        f"Title: {title}\n"
        f"Published: {published_date_str}\n\n"
        f"{message}\n\n"
        f"View in Portal: {login_url}\n\n"
        "Regards,\n"
        "Training & Placement Department\n"
    )

    return RenderedEmail(subject=subject, html_body=html_body, text_body=text_body)


def render_low_attendance_warning_email(
    *,
    student_name: str,
    student_code: str,
    course_name: str,
    batch_name: str,
    attendance_percentage: float,
    threshold_percentage: float,
    attended_lectures: int,
    absent_lectures: int,
    total_lectures: int,
    portal_url: str | None = None,
) -> RenderedEmail:
    base_url = _safe_portal_url(portal_url)
    login_url = f"{base_url}/student/dashboard"
    subject = (
        f"Low Attendance Warning – {attendance_percentage:.1f}% "
        f"(Minimum Required: {threshold_percentage:.0f}%)"
    )

    rows = [
        ("Student Name", student_name),
        ("Student ID", student_code),
        ("Course", course_name),
        ("Batch", batch_name),
        ("Current Attendance", f"{attendance_percentage:.1f}%"),
        ("Required Minimum", f"{threshold_percentage:.0f}%"),
        ("Classes Attended", f"{attended_lectures} of {total_lectures}"),
        ("Classes Missed (Absent)", str(absent_lectures)),
    ]

    body_html = f"""
      <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#1e293b;">
        Dear <strong>{html.escape(student_name, quote=True)}</strong>,
      </p>
      <div style="margin:0 0 16px;padding:14px 16px;background-color:#fef2f2;border:1px solid #fecaca;border-radius:12px;">
        <div style="font-size:13px;font-weight:700;color:#b91c1c;">
          Attendance Below Required Threshold ({attendance_percentage:.1f}% &lt; {threshold_percentage:.0f}%)
        </div>
        <div style="margin-top:4px;font-size:13px;line-height:1.55;color:#7f1d1d;">
          Regular lecture attendance is mandatory to stay eligible for assessments, project evaluations, and placement drives.
        </div>
      </div>
      {_detail_rows_html(rows)}
      <p style="margin:14px 0 0;font-size:13px;line-height:1.6;color:#475569;">
        Please prioritize attending upcoming sessions regularly and speak with your trainer if you need support.
      </p>
    """

    html_body = _wrap_html_layout(
        eyebrow="Attendance Advisory",
        title="Low Attendance Warning",
        accent_bg="linear-gradient(135deg,#7f1d1d 0%,#dc2626 65%,#ea580c 100%)",
        body_html=body_html,
        cta_label="Check Attendance Dashboard",
        cta_url=login_url,
    )

    text_body = (
        f"Dear {student_name},\n\n"
        f"LOW ATTENDANCE WARNING: Your attendance in {batch_name} ({course_name}) has dropped to "
        f"{attendance_percentage:.1f}%, which is below the minimum requirement of {threshold_percentage:.0f}%.\n\n"
        f"- Student ID: {student_code}\n"
        f"- Attended: {attended_lectures} / {total_lectures} lectures\n"
        f"- Absent: {absent_lectures}\n\n"
        "Please attend upcoming sessions regularly to maintain eligibility.\n"
        f"Dashboard: {login_url}\n"
    )

    return RenderedEmail(subject=subject, html_body=html_body, text_body=text_body)


def render_weekly_attendance_summary_email(
    *,
    student_name: str,
    student_code: str,
    course_name: str,
    batch_name: str,
    week_range_str: str,
    weekly_present: int,
    weekly_absent: int,
    weekly_total: int,
    overall_percentage: float,
    threshold_percentage: float,
    portal_url: str | None = None,
) -> RenderedEmail:
    base_url = _safe_portal_url(portal_url)
    login_url = f"{base_url}/student/dashboard"
    subject = f"Weekly Attendance Summary ({week_range_str}) – {batch_name}"[:250]

    standing = (
        "Good Standing"
        if overall_percentage >= threshold_percentage
        else f"Below {threshold_percentage:.0f}% Minimum"
    )

    rows = [
        ("Student Name", student_name),
        ("Student ID", student_code),
        ("Course / Batch", f"{course_name} • {batch_name}"),
        ("Summary Period", week_range_str),
        ("This Week Attended", f"{weekly_present} of {weekly_total}"),
        ("This Week Absent", str(weekly_absent)),
        ("Overall Attendance", f"{overall_percentage:.1f}% ({standing})"),
    ]

    body_html = f"""
      <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#1e293b;">
        Dear <strong>{html.escape(student_name, quote=True)}</strong>,
      </p>
      <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#334155;">
        Here is your weekly attendance summary for <strong>{html.escape(week_range_str, quote=True)}</strong>:
      </p>
      {_detail_rows_html(rows)}
      <p style="margin:14px 0 0;font-size:13px;line-height:1.6;color:#475569;">
        Consistent attendance keeps your academic progress and batch leaderboard standing strong.
      </p>
    """

    html_body = _wrap_html_layout(
        eyebrow="Weekly Report",
        title="Weekly Attendance Summary",
        accent_bg="linear-gradient(135deg,#0e2a6b 0%,#1d4ed8 65%,#0ea5e9 100%)",
        body_html=body_html,
        cta_label="Open Student Portal",
        cta_url=login_url,
    )

    text_body = (
        f"Dear {student_name},\n\n"
        f"Weekly Attendance Summary ({week_range_str}) for {course_name} - {batch_name}:\n"
        f"- This Week Attended: {weekly_present} / {weekly_total}\n"
        f"- This Week Absent: {weekly_absent}\n"
        f"- Overall Attendance: {overall_percentage:.1f}% ({standing})\n\n"
        f"Portal: {login_url}\n"
    )

    return RenderedEmail(subject=subject, html_body=html_body, text_body=text_body)


def render_test_configuration_email(
    *,
    sender_name: str,
    sender_email: str,
    recipient_email: str,
    portal_url: str | None = None,
) -> RenderedEmail:
    base_url = _safe_portal_url(portal_url)
    subject = "Knowletive SDMS – Brevo Email Configuration Test Successful"
    rows = [
        ("Provider", "Brevo Transactional API v3"),
        ("Sender Name", sender_name),
        ("Sender Email", sender_email),
        ("Recipient", recipient_email),
        ("Status", "Verified & Working"),
    ]
    body_html = f"""
      <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#1e293b;">
        Your Knowletive SDMS email notification configuration is working properly.
      </p>
      {_detail_rows_html(rows)}
      <p style="margin:14px 0 0;font-size:13px;line-height:1.6;color:#475569;">
        Automated absence alerts, official notices, and low-attendance warnings will be dispatched using this verified sender.
      </p>
    """
    html_body = _wrap_html_layout(
        eyebrow="Configuration Test",
        title="Brevo Integration Verified",
        accent_bg="linear-gradient(135deg,#065f46 0%,#059669 65%,#10b981 100%)",
        body_html=body_html,
        cta_label="Open Knowletive SDMS",
        cta_url=base_url,
    )
    text_body = (
        "Knowletive SDMS Brevo email configuration test succeeded.\n"
        f"Sender: {sender_name} <{sender_email}>\n"
        f"Recipient: {recipient_email}\n"
    )
    return RenderedEmail(subject=subject, html_body=html_body, text_body=text_body)
