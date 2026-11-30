
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { connection } from "next/server";
const BACKEND_URL = process.env.BACKEND_API_URL;

export async function GET() {
  await connection();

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

    const response = await fetch(
      `${BACKEND_URL}/faculty/me/assignments`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      }
    );

    const responseText = await response.text();

    return new NextResponse(responseText, {
      status: response.status,
      headers: {
        "Content-Type":
          response.headers.get("content-type") ||
          "application/json",
      },
    });
  } catch (error) {
    console.error("Faculty assignments proxy error:", error);

    return NextResponse.json(
      { detail: "Unable to retrieve assigned batches." },
      { status: 503 }
    );
  }
}
