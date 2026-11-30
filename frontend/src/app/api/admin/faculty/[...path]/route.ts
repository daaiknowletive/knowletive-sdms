import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

const BACKEND_URL = process.env.BACKEND_API_URL;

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
      headers: { Authorization: `Bearer ${token}` },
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

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

async function forwardRequest(
  request: NextRequest,
  context: RouteContext,
  method: "GET" | "POST" | "DELETE"
) {
  const auth = await authorizeSuperAdmin();
  if (auth.error) return auth.error;

  try {
    const { path } = await context.params;

    if (!path?.length || path.some((part) => !part || part.includes(".."))) {
      return NextResponse.json(
        { detail: "Invalid faculty batch-access path." },
        { status: 400 }
      );
    }

    const endpoint = path.map((part) => encodeURIComponent(part)).join("/");
    const query = request.nextUrl.searchParams.toString();
    const url = `${BACKEND_URL}/faculty/${endpoint}${query ? `?${query}` : ""}`;

    // Forward the actual POST payload from the browser.
    // Some endpoints (such as batch-access grant) may intentionally send no body.
    const requestBody = method === "POST" ? await request.text() : undefined;
    const contentType = request.headers.get("content-type");

    const response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${auth.token}`,
        ...(contentType ? { "Content-Type": contentType } : {}),
      },
      ...(requestBody ? { body: requestBody } : {}),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    const responseText = await response.text();

    let responseData: unknown = null;
    if (responseText) {
      try {
        responseData = JSON.parse(responseText);
      } catch {
        responseData = { detail: responseText };
      }
    }

    return NextResponse.json(responseData, { status: response.status });
  } catch {
    return NextResponse.json(
      { detail: "Unable to process faculty request." },
      { status: 503 }
    );
  }
}

export async function GET(request: NextRequest, context: RouteContext) {
  return forwardRequest(request, context, "GET");
}

export async function POST(request: NextRequest, context: RouteContext) {
  return forwardRequest(request, context, "POST");
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  return forwardRequest(request, context, "DELETE");
}
