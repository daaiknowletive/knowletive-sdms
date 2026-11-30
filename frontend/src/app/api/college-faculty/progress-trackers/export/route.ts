
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";



export async function GET(request: NextRequest) {
  const cookieStore = await cookies();
  const token = cookieStore.get("knowletive_session")?.value;

  if (!token) {
    return NextResponse.json(
      { detail: "Authentication required. Please login again." },
      { status: 401 }
    );
  }

  const backendUrl = process.env.BACKEND_API_URL;

  if (!backendUrl) {
    return NextResponse.json(
      { detail: "Backend API configuration is missing." },
      { status: 500 }
    );
  }

  const params = new URLSearchParams();

  for (const key of ["batch_id", "status", "search"]) {
    const value = request.nextUrl.searchParams.get(key);

    if (value) {
      params.set(key, value);
    }
  }

  try {
    const upstream = await fetch(
      `${backendUrl}/student-tracker/college-faculty/export?${params.toString()}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(60000),
      }
    );

    if (!upstream.ok) {
      const detail = await upstream.text();

      return new NextResponse(detail || "Excel export failed.", {
        status: upstream.status,
        headers: {
          "Content-Type":
            upstream.headers.get("content-type") || "text/plain",
        },
      });
    }

    const headers = new Headers();

    headers.set(
      "Content-Type",
      upstream.headers.get("content-type") ||
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );

    headers.set(
      "Content-Disposition",
      upstream.headers.get("content-disposition") ||
        'attachment; filename="college-faculty-progress-trackers.xlsx"'
    );

    headers.set("Cache-Control", "no-store");

    return new NextResponse(upstream.body, {
      status: 200,
      headers,
    });
  } catch (error) {
    console.error("Progress tracker Excel export error:", error);

    return NextResponse.json(
      { detail: "Unable to connect to the backend Excel export API." },
      { status: 502 }
    );
  }
}
