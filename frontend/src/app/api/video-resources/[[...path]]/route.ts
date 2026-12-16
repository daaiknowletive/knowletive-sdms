import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

const BACKEND_URL = process.env.BACKEND_API_URL;

type RouteContext = {
  params: Promise<{
    path?: string[];
  }>;
};

async function forwardVideoRequest(
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
  request: NextRequest,
  context: RouteContext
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

    const { path = [] } = await context.params;
    const endpoint = path.map(encodeURIComponent).join("/");
    const query = request.nextUrl.searchParams.toString();

    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
    };

    let body: BodyInit | undefined;
    if (method === "POST" || method === "PATCH" || method === "PUT") {
      const incomingType = request.headers.get("content-type") || "";
      if (incomingType.includes("multipart/form-data")) {
        headers["Content-Type"] = incomingType;
        body = Buffer.from(await request.arrayBuffer());
      } else {
        headers["Content-Type"] = "application/json";
        body = await request.text();
      }
    }

    const response = await fetch(
      `${BACKEND_URL}/video-resources${endpoint ? `/${endpoint}` : ""}${
        query ? `?${query}` : ""
      }`,
      {
        method,
        headers,
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(30000),
      }
    );

    const responseType = (response.headers.get("content-type") || "").toLowerCase();
    if (responseType.startsWith("image/")) {
      const responseHeaders = new Headers();
      responseHeaders.set("Content-Type", responseType);
      const cacheControl = response.headers.get("cache-control");
      responseHeaders.set("Cache-Control", cacheControl || "private, max-age=86400");
      responseHeaders.set("X-Content-Type-Options", "nosniff");

      return new NextResponse(response.body, {
        status: response.status,
        headers: responseHeaders,
      });
    }

    const data = await response.json().catch(() => ({}));
    return NextResponse.json(data, {
      status: response.status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Video resources proxy error:", error);
    return NextResponse.json(
      { detail: "Video resources service is unavailable." },
      { status: 503 }
    );
  }
}

export async function GET(request: NextRequest, context: RouteContext) {
  return forwardVideoRequest("GET", request, context);
}

export async function POST(request: NextRequest, context: RouteContext) {
  return forwardVideoRequest("POST", request, context);
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  return forwardVideoRequest("PATCH", request, context);
}

export async function PUT(request: NextRequest, context: RouteContext) {
  return forwardVideoRequest("PUT", request, context);
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  return forwardVideoRequest("DELETE", request, context);
}
