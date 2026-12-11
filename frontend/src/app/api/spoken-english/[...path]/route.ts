
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";


async function proxy(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;

  const token = (await cookies()).get("knowletive_session")?.value;

  if (!token) {
    return NextResponse.json(
      { detail: "Authentication required." },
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

  const target =
    `${backendUrl.replace(/\/$/, "")}/spoken-english/` +
    path.map(encodeURIComponent).join("/") +
    request.nextUrl.search;

  const headers = new Headers();
  headers.set("Authorization", `Bearer ${token}`);

  const contentType = request.headers.get("content-type");

  if (contentType) {
    headers.set("Content-Type", contentType);
  }

  try {
    const body = ["GET", "HEAD"].includes(request.method)
      ? undefined
      : Buffer.from(await request.arrayBuffer());

    const response = await fetch(target, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(30000),
    });

    const responseType =
      response.headers.get("content-type") || "";

    if (responseType.includes("application/json")) {
      const data = await response.json();

      return NextResponse.json(data, {
        status: response.status,
      });
    }

    const bytes = await response.arrayBuffer();

    return new NextResponse(bytes, {
      status: response.status,
      headers: {
        "Content-Type": responseType || "application/octet-stream",
        "Content-Disposition":
          response.headers.get("content-disposition") || "",
      },
    });
  } catch (error) {
    console.error("Spoken English API proxy error:", error);

    return NextResponse.json(
      { detail: "Spoken English service is unavailable." },
      { status: 502 }
    );
  }
}

export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
