import { NextRequest } from "next/server";
import { forwardStudentNotificationRequest } from "@/lib/student-notification-proxy";

export async function GET(request: NextRequest) {
  return forwardStudentNotificationRequest(
    request,
    "/student/sidebar-badges",
    "GET"
  );
}
