
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";


async function getBackendResponse(
  method: "GET" | "POST",
  body?: unknown
) {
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

  try {
    const response = await fetch(`${backendUrl}/suggestions?page=1&page_size=50`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(method === "POST" ? { "Content-Type": "application/json" } : {}),
      },
      ...(method === "POST" ? { body: JSON.stringify(body) } : {}),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });

    const data = await response.json();

    return NextResponse.json(data, { status: response.status });
  } catch {
    return NextResponse.json(
      { detail: "Unable to connect to the backend. Please try again." },
      { status: 502 }
    );
  }
}

export async function GET() {
  return getBackendResponse("GET");
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    return getBackendResponse("POST", body);
  } catch {
    return NextResponse.json(
      { detail: "Invalid request data." },
      { status: 400 }
    );
  }
}
