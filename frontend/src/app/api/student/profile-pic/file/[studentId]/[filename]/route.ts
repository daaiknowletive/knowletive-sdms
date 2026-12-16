import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

const BACKEND_URL = process.env.BACKEND_API_URL;

type RouteContext = {
  params: Promise<{
    studentId: string;
    filename: string;
  }>;
};

export async function GET(_request: NextRequest, context: RouteContext) {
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

    const { studentId, filename } = await context.params;
    const response = await fetch(
      `${BACKEND_URL}/students/profile-pic/file/${encodeURIComponent(
        studentId
      )}/${encodeURIComponent(filename)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      }
    );

    const responseHeaders = new Headers();
    const contentType = response.headers.get("content-type");
    if (contentType) {
      responseHeaders.set("Content-Type", contentType);
    }
    const cacheControl = response.headers.get("cache-control");
    if (cacheControl) {
      responseHeaders.set("Cache-Control", cacheControl);
    }
    responseHeaders.set("X-Content-Type-Options", "nosniff");

    return new NextResponse(response.body, {
      status: response.status,
      headers: responseHeaders,
    });
  } catch (error) {
    console.error("Student profile-pic file proxy error:", error);
    return NextResponse.json(
      { detail: "Unable to load profile image." },
      { status: 503 }
    );
  }
}
