import type { ReactNode } from "react";

import { StudentNotificationProvider } from "@/components/student/StudentNotificationProvider";
import { StudentProfileProvider } from "@/components/student/StudentProfileContext";

export default function StudentLayout({ children }: { children: ReactNode }) {
  return (
    <StudentProfileProvider>
      <StudentNotificationProvider>{children}</StudentNotificationProvider>
    </StudentProfileProvider>
  );
}
