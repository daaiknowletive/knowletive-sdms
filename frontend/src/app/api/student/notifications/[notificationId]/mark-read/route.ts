import { NextRequest } from "next/server";
import { forwardStudentNotificationRequest } from "@/lib/student-notification-proxy";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ notificationId: string }> }
) {
  const { notificationId } = await context.params;
  return forwardStudentNotificationRequest(
    request,
    `/student/notifications/${encodeURIComponent(notificationId)}/mark-read`,
    "POST"
  );
}
