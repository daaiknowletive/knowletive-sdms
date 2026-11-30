
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

const BACKEND_URL = process.env.BACKEND_API_URL;

type RouteContext = {
  params: Promise<{
    path: string[];
  }>;
};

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

export async function GET(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await authorizeSuperAdmin();

  if (auth.error) return auth.error;

  try {
    const { path } = await context.params;

    const backendPath = path
      .map((segment) => encodeURIComponent(segment))
      .join("/");

    const query = request.nextUrl.searchParams.toString();

    const response = await fetch(
      `${BACKEND_URL}/student-activity/${backendPath}${query ? `?${query}` : ""}`,
      {
        headers: {
          Authorization: `Bearer ${auth.token}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      }
    );

    const data = await response.json();

    return NextResponse.json(data, {
      status: response.status,
    });
  } catch {
    return NextResponse.json(
      { detail: "Unable to retrieve student activity data." },
      { status: 503 }
    );
  }
}
