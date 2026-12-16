import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

const BACKEND_URL = process.env.BACKEND_API_URL;

type RouteContext = {
  params: Promise<{
    path?: string[];
  }>;
};

async function forwardLeaderboardRequest(
  method: "GET" | "POST",
  request: NextRequest,
  context: RouteContext
) {
  try {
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

    const { path = [] } = await context.params;
    const endpoint = path.map(encodeURIComponent).join("/");
    const query = request.nextUrl.searchParams.toString();

    const response = await fetch(
      `${BACKEND_URL}/leaderboard${endpoint ? `/${endpoint}` : ""}${
        query ? `?${query}` : ""
      }`,
      {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(25000),
      }
    );

    const data = await response.json().catch(() => ({}));
    return NextResponse.json(data, {
      status: response.status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Leaderboard proxy error:", error);
    return NextResponse.json(
      { detail: "Leaderboard service is unavailable." },
      { status: 503 }
    );
  }
}

export async function GET(request: NextRequest, context: RouteContext) {
  return forwardLeaderboardRequest("GET", request, context);
}

export async function POST(request: NextRequest, context: RouteContext) {
  return forwardLeaderboardRequest("POST", request, context);
}
