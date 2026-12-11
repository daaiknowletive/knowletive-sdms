import type { ReactNode } from "react";

import { StudentNotificationProvider } from "@/components/student/StudentNotificationProvider";

export default function StudentLayout({ children }: { children: ReactNode }) {
  return (
    <StudentNotificationProvider>{children}</StudentNotificationProvider>
  );
}
