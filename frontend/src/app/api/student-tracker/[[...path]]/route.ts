
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

const BACKEND_URL = process.env.BACKEND_API_URL;

type RouteContext = {
  params: Promise<{
    path?: string[];
  }>;
};

async function getSessionToken() {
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

  return { token };
}

async function proxyRequest(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await getSessionToken();

  if (auth.error) return auth.error;

  try {
    const { path = [] } = await context.params;

    const backendPath = path
      .map((segment) => encodeURIComponent(segment))
      .join("/");

    const query = request.nextUrl.searchParams.toString();

    const endpoint = `${BACKEND_URL}/student-tracker${
      backendPath ? `/${backendPath}` : ""
    }${query ? `?${query}` : ""}`;

    const headers: HeadersInit = {
      Authorization: `Bearer ${auth.token}`,
    };

    let body: string | undefined;

    if (request.method !== "GET") {
      body = await request.text();
      headers["Content-Type"] =
        request.headers.get("content-type") || "application/json";
    }

    const response = await fetch(endpoint, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });

    const responseText = await response.text();

    return new NextResponse(responseText, {
      status: response.status,
      headers: {
        "Content-Type":
          response.headers.get("content-type") || "application/json",
      },
    });
  } catch {
    return NextResponse.json(
      { detail: "Student Tracker service is unavailable." },
      { status: 503 }
    );
  }
}

export async function GET(
  request: NextRequest,
  context: RouteContext
) {
  return proxyRequest(request, context);
}

export async function POST(
  request: NextRequest,
  context: RouteContext
) {
  return proxyRequest(request, context);
}

export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  return proxyRequest(request, context);
}
