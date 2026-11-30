import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import CommunityFeed from "./CommunityFeed";

type CommunityRole = "SUPER_ADMIN" | "FACULTY" | "STUDENT";

export default async function CommunityRolePage({
  allowedRole,
}: {
  allowedRole: CommunityRole;
}) {
  const cookieStore = await cookies();
  const token = cookieStore.get("knowletive_session")?.value;

  if (!token) redirect("/");

  const backendUrl = process.env.BACKEND_API_URL;
  if (!backendUrl) {
    throw new Error("Backend configuration is missing.");
  }

  let user: { role?: string };

  try {
    const response = await fetch(`${backendUrl}/auth/me`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) redirect("/");

    user = await response.json();
  } catch {
    redirect("/");
  }

  if (user.role !== allowedRole) redirect("/");

  return <CommunityFeed role={allowedRole} />;
}