import CommunityRolePage from "@/components/community/CommunityRolePage";

export const instant = false;

export default function StudentCommunityPage() {
  return <CommunityRolePage allowedRole="STUDENT" />;
}