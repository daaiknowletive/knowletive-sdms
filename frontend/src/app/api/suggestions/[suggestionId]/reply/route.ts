
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

interface RouteContext {
  params: Promise<{
    suggestionId: string;
  }>;
}

export async function POST(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { suggestionId } = await context.params;

    if (!suggestionId) {
      return NextResponse.json(
        { detail: "Suggestion ID is required." },
        { status: 400 }
      );
    }

    const body = await request.json();

    const cookieStore = await cookies();
    const token = cookieStore.get("knowletive_session")?.value;

    if (!token) {
      return NextResponse.json(
        { detail: "Please log in again." },
        { status: 401 }
      );
    }

    const backendUrl = process.env.BACKEND_API_URL;

    if (!backendUrl) {
      return NextResponse.json(
        { detail: "Backend configuration is missing." },
        { status: 500 }
      );
    }

    const response = await fetch(
      `${backendUrl}/suggestions/${encodeURIComponent(suggestionId)}/reply`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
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
      { detail: "Unable to submit reply. Please try again." },
      { status: 502 }
    );
  }
}
