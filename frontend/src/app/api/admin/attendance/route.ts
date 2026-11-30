
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

const BACKEND_URL = process.env.BACKEND_API_URL;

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

// GET: Accessible attendance batches
export async function GET(request: NextRequest) {
  const auth = await getSessionToken();

  if (auth.error) return auth.error;

  try {
    const query = request.nextUrl.searchParams.toString();

    const response = await fetch(
      `${BACKEND_URL}/attendance/batches${query ? `?${query}` : ""}`,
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
      { detail: "Unable to retrieve attendance batches." },
      { status: 503 }
    );
  }
}

// POST: Create attendance session
export async function POST(request: NextRequest) {
  const auth = await getSessionToken();

  if (auth.error) return auth.error;

  try {
    const body = await request.json();

    const response = await fetch(`${BACKEND_URL}/attendance`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${auth.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    const data = await response.json();

    return NextResponse.json(data, {
      status: response.status,
    });
  } catch {
    return NextResponse.json(
      { detail: "Unable to save attendance." },
      { status: 503 }
    );
  }
}
