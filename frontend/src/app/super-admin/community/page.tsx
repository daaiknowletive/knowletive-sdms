import CommunityRolePage from "@/components/community/CommunityRolePage";

export const instant = false;

export default function SuperAdminCommunityPage() {
  return <CommunityRolePage allowedRole="SUPER_ADMIN" />;
}