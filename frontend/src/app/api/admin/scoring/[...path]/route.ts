
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

const BACKEND_URL = process.env.BACKEND_API_URL;

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

async function getSessionToken() {
  const cookieStore = await cookies();
  const token = cookieStore.get("knowletive_session")?.value;

  if (!token) {
    return {
      token: null,
      error: NextResponse.json(
        { detail: "Authentication required." },
        { status: 401 }
      ),
    };
  }

  if (!BACKEND_URL) {
    return {
      token: null,
      error: NextResponse.json(
        { detail: "Backend configuration is missing." },
        { status: 500 }
      ),
    };
  }

  return { token, error: null };
}

async function forwardRequest(
  request: NextRequest,
  context: RouteContext,
  method: "GET" | "POST" | "PATCH"
) {
  const auth = await getSessionToken();
  if (auth.error) return auth.error;

  try {
    const { path } = await context.params;
    const endpoint = path.map(encodeURIComponent).join("/");
    const query = request.nextUrl.searchParams.toString();

    const body =
      method === "POST" || method === "PATCH"
        ? await request.text()
        : undefined;

    const response = await fetch(
      `${BACKEND_URL}/scoring/${endpoint}${query ? `?${query}` : ""}`,
      {
        method,
        headers: {
          Authorization: `Bearer ${auth.token}`,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body ? { body } : {}),
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      }
    );

    const responseText = await response.text();

    console.log(
      `[Scoring Proxy] ${method} /scoring/${endpoint}`,
      "Status:",
      response.status,
      "Response:",
      responseText || "(empty response)"
    );

    if (!responseText.trim()) {
      return new NextResponse(null, { status: response.status });
    }

    try {
      return NextResponse.json(JSON.parse(responseText), {
        status: response.status,
      });
    } catch {
      return NextResponse.json(
        {
          detail: response.ok
            ? "Backend returned an invalid response."
            : responseText,
        },
        { status: response.ok ? 502 : response.status }
      );
    }
  } catch (error) {
    console.error("[Scoring Proxy] Request failed:", error);

    return NextResponse.json(
      {
        detail:
          error instanceof Error
            ? error.message
            : "Unable to process scoring request.",
      },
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

export async function PATCH(request: NextRequest, context: RouteContext) {
  return forwardRequest(request, context, "PATCH");
}
