
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

const BACKEND_URL = process.env.BACKEND_API_URL;

interface RouteContext {
  params: Promise<{
    studentId: string;
  }>;
}

async function authorizeSuperAdmin() {
  const cookieStore = await cookies();
  const token = cookieStore.get("knowletive_session")?.value;

  if (!token) {
    return {
      error: NextResponse.json(
        { detail: "Authentication required." },
        { status: 401 }
      ),
    };
  }

  if (!BACKEND_URL) {
    return {
      error: NextResponse.json(
        { detail: "Backend configuration is missing." },
        { status: 500 }
      ),
    };
  }

  try {
    const response = await fetch(`${BACKEND_URL}/auth/me`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      return {
        error: NextResponse.json(
          { detail: "Invalid or expired session." },
          { status: 401 }
        ),
      };
    }

    const user = await response.json();

    if (user.role !== "SUPER_ADMIN") {
      return {
        error: NextResponse.json(
          { detail: "SUPER_ADMIN access required." },
          { status: 403 }
        ),
      };
    }

    return { token };
  } catch {
    return {
      error: NextResponse.json(
        { detail: "Authentication server unavailable." },
        { status: 503 }
      ),
    };
  }
}

// GET: Retrieve individual student
export async function GET(
  _request: NextRequest,
  context: RouteContext
) {
  const auth = await authorizeSuperAdmin();

  if (auth.error) return auth.error;

  try {
    const { studentId } = await context.params;

    const response = await fetch(
      `${BACKEND_URL}/students/${encodeURIComponent(studentId)}`,
      {
        headers: {
          Authorization: `Bearer ${auth.token}`,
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
      { detail: "Unable to retrieve student details." },
      { status: 503 }
    );
  }
}

// PATCH: Update student profile
export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await authorizeSuperAdmin();

  if (auth.error) return auth.error;

  try {
    const { studentId } = await context.params;
    const body = await request.json();

    const response = await fetch(
      `${BACKEND_URL}/students/${encodeURIComponent(studentId)}`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${auth.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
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
      { detail: "Unable to update student profile." },
      { status: 503 }
    );
  }
}
