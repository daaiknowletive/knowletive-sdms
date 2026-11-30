
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

const BACKEND_URL = process.env.BACKEND_API_URL;

interface RouteContext {
  params: Promise<{
    userId: string;
  }>;
}

export async function PATCH(
  request: NextRequest,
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

    const currentUser = await authResponse.json();

    if (currentUser.role !== "SUPER_ADMIN") {
      return NextResponse.json(
        { detail: "SUPER_ADMIN access required." },
        { status: 403 }
      );
    }

    const { userId } = await context.params;
    const body = await request.json();

    if (typeof body.is_active !== "boolean") {
      return NextResponse.json(
        { detail: "is_active must be true or false." },
        { status: 400 }
      );
    }

    const response = await fetch(
      `${BACKEND_URL}/users/${encodeURIComponent(userId)}/status`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          is_active: body.is_active,
        }),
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
      { detail: "Unable to update user status." },
      { status: 503 }
    );
  }
}
