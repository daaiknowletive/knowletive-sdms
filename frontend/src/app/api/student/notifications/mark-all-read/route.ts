import { NextRequest } from "next/server";
import { forwardStudentNotificationRequest } from "@/lib/student-notification-proxy";

export async function POST(request: NextRequest) {
  return forwardStudentNotificationRequest(
    request,
    "/student/notifications/mark-all-read",
    "POST"
  );
}
