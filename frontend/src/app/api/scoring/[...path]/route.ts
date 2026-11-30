
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

const BACKEND_URL = process.env.BACKEND_API_URL;

type RouteContext = {
  params: Promise<{
    path: string[];
  }>;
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
        ? await request.json()
        : undefined;

    const response = await fetch(
      `${BACKEND_URL}/scoring/${endpoint}${query ? `?${query}` : ""}`,
      {
        method,
        headers: {
          Authorization: `Bearer ${auth.token}`,
          ...(body !== undefined
            ? { "Content-Type": "application/json" }
            : {}),
        },
        ...(body !== undefined
          ? { body: JSON.stringify(body) }
          : {}),
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      }
    );

    const responseText = await response.text();

    if (!responseText.trim()) {
      return new NextResponse(null, {
        status: response.status,
      });
    }

    let data: unknown;

    try {
      data = JSON.parse(responseText);
    } catch {
      console.error(
        "Scoring backend returned a non-JSON response:",
        response.status,
        responseText.slice(0, 1000)
      );

      return NextResponse.json(
        {
          detail:
            response.ok
              ? "Scoring operation completed, but the backend returned an invalid response."
              : "Scoring backend returned an unexpected response.",
        },
        { status: response.ok ? 502 : response.status }
      );
    }

    return NextResponse.json(data, {
      status: response.status,
    });
  } catch (error) {
    console.error("Scoring API proxy error:", error);

    return NextResponse.json(
      { detail: "Unable to process scoring request." },
      { status: 503 }
    );
  }
}

export async function GET(
  request: NextRequest,
  context: RouteContext
) {
  return forwardRequest(request, context, "GET");
}

export async function POST(
  request: NextRequest,
  context: RouteContext
) {
  return forwardRequest(request, context, "POST");
}

export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  return forwardRequest(request, context, "PATCH");
}
