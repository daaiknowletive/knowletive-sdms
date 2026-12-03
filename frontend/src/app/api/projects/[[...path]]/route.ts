
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

const BACKEND_URL = process.env.BACKEND_API_URL;

type RouteContext = {
  params: Promise<{
    path?: string[];
  }>;
};

async function proxyRequest(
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

    const body =
      request.method === "GET" || request.method === "HEAD"
        ? undefined
        : Buffer.from(await request.arrayBuffer());

    const headers: HeadersInit = {
      Authorization: `Bearer ${token}`,
    };

    const contentType = request.headers.get("content-type");

    if (body && contentType) {
      headers["Content-Type"] = contentType;
    }

    const response = await fetch(
      `${BACKEND_URL}/projects${endpoint ? `/${endpoint}` : ""}${
        query ? `?${query}` : ""
      }`,
      {
        method: request.method,
        headers,
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(120000),
      }
    );

    const responseHeaders = new Headers();

    const responseContentType =
      response.headers.get("content-type");

    const contentDisposition =
      response.headers.get("content-disposition");

    if (responseContentType) {
      responseHeaders.set("Content-Type", responseContentType);
    }

    if (contentDisposition) {
      responseHeaders.set(
        "Content-Disposition",
        contentDisposition
      );
    }

    responseHeaders.set("Cache-Control", "no-store");

    // Buffer the response before forwarding it to the browser.
    const responseBody =
      request.method === "HEAD"
        ? null
        : await response.arrayBuffer();

    return new NextResponse(responseBody, {
      status: response.status,
      headers: responseHeaders,
    });

  } catch (error) {
    console.error(
      "Project Development API proxy error:",
      error
    );

    return NextResponse.json(
      { detail: "Project Development service is unavailable." },
      { status: 503 }
    );
  }
}

export async function GET(
  request: NextRequest,
  context: RouteContext
) {
  return proxyRequest(request, context);
}

export async function POST(
  request: NextRequest,
  context: RouteContext
) {
  return proxyRequest(request, context);
}

export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  return proxyRequest(request, context);
}
