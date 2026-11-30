
import { NextResponse } from "next/server";
import { cookies } from "next/headers";

const BACKEND_URL = process.env.BACKEND_API_URL;

type RouteContext = {
  params: Promise<{
    academicYearId: string;
  }>;
};

export async function PATCH(
  request: Request,
  context: RouteContext
) {
  const cookieStore = await cookies();
  const token = cookieStore.get("knowletive_session")?.value;

  if (!token) {
    return NextResponse.json(
      { detail: "Authentication required." },
      { status: 401 }
    );
  }

  if (!BACKEND_URL) {
    return NextResponse.json(
      { detail: "Backend configuration is missing." },
      { status: 500 }
    );
  }

  try {
    const authResponse = await fetch(`${BACKEND_URL}/auth/me`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    if (!authResponse.ok) {
      return NextResponse.json(
        { detail: "Invalid or expired session." },
        { status: 401 }
      );
    }

    const user = await authResponse.json();

    if (user.role !== "SUPER_ADMIN") {
      return NextResponse.json(
        { detail: "SUPER_ADMIN access required." },
        { status: 403 }
      );
    }

    const { academicYearId } = await context.params;

    const response = await fetch(
      `${BACKEND_URL}/academic-years/${encodeURIComponent(academicYearId)}/set-current`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      }
    );

    const data = await response.json();

    return NextResponse.json(data, {
      status: response.status,
    });
  } catch {
    return NextResponse.json(
      { detail: "Unable to set current academic year." },
      { status: 503 }
    );
  }
}
