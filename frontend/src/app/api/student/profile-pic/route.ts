import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

const BACKEND_URL = process.env.BACKEND_API_URL;

async function proxyProfilePicRequest(request: NextRequest) {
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

    const headers: HeadersInit = {
      Authorization: `Bearer ${token}`,
    };

    let body: BodyInit | undefined;
    if (request.method !== "GET" && request.method !== "DELETE") {
      body = Buffer.from(await request.arrayBuffer());
      const contentType = request.headers.get("content-type");
      if (contentType) {
        headers["Content-Type"] = contentType;
      }
    }

    const response = await fetch(`${BACKEND_URL}/students/me/profile-pic`, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(30000),
    });

    const responseHeaders = new Headers();
    const responseType = response.headers.get("content-type");
    if (responseType) {
      responseHeaders.set("Content-Type", responseType);
    }
    responseHeaders.set("Cache-Control", "no-store");

    return new NextResponse(response.body, {
      status: response.status,
      headers: responseHeaders,
    });
  } catch (error) {
    console.error("Student profile-pic API proxy error:", error);
    return NextResponse.json(
      { detail: "Profile picture service is unavailable." },
      { status: 503 }
    );
  }
}

export async function POST(request: NextRequest) {
  return proxyProfilePicRequest(request);
}

export async function DELETE(request: NextRequest) {
  return proxyProfilePicRequest(request);
}
