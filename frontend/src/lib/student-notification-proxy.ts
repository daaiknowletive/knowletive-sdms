import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

const BACKEND_URL = process.env.BACKEND_API_URL;

export async function forwardStudentNotificationRequest(
  request: NextRequest,
  backendPath: string,
  method: "GET" | "POST"
) {
  const cookieStore = await cookies();
  const token = cookieStore.get("knowletive_session")?.value;

  try {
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

    const query = request.nextUrl.searchParams.toString();
    const targetUrl = `${BACKEND_URL.replace(/\/$/, "")}${backendPath}${
      query ? `?${query}` : ""
    }`;

    const headers: HeadersInit = {
      Authorization: `Bearer ${token}`,
    };

    let body: string | undefined;
    if (method === "POST") {
      const rawBody = await request.text();
      if (rawBody) {
        body = rawBody;
        headers["Content-Type"] =
          request.headers.get("content-type") || "application/json";
      }
    }

    const response = await fetch(targetUrl, {
      method,
      headers,
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });

    const text = await response.text();
    if (!text.trim()) {
      return new NextResponse(null, { status: response.status });
    }

    try {
      return NextResponse.json(JSON.parse(text), {
        status: response.status,
      });
    } catch {
      return NextResponse.json(
        { detail: "Unexpected response from notification service." },
        { status: response.status >= 400 ? response.status : 502 }
      );
    }
  } catch (error) {
    console.error("Student notification proxy error:", error);
    return NextResponse.json(
      { detail: "Student notification service is unavailable." },
      { status: 503 }
    );
  }
}
