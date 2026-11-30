
import { NextRequest, NextResponse } from "next/server";

const BACKEND_URL = process.env.BACKEND_API_URL;

export async function POST(request: NextRequest) {
  try {
    if (!BACKEND_URL) {
      return NextResponse.json(
        { detail: "Backend configuration is missing." },
        { status: 500 }
      );
    }

    const body = await request.json();

    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");

    if (!email || !password) {
      return NextResponse.json(
        { detail: "Email and password are required." },
        { status: 400 }
      );
    }

    const formData = new URLSearchParams();
    formData.set("username", email);
    formData.set("password", password);

    const backendResponse = await fetch(
      `${BACKEND_URL}/auth/login`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: formData.toString(),
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      }
    );

    const result = await backendResponse.json();

    if (!backendResponse.ok) {
      return NextResponse.json(
        { detail: result.detail || "Invalid email or password." },
        { status: backendResponse.status }
      );
    }

    if (!result.access_token || !result.user) {
      return NextResponse.json(
        { detail: "Invalid authentication response." },
        { status: 502 }
      );
    }

    const response = NextResponse.json({
      user: result.user,
    });

    response.cookies.set("knowletive_session", result.access_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: result.expires_in,
    });

    return response;
  } catch {
    return NextResponse.json(
      { detail: "Unable to connect to the authentication server." },
      { status: 503 }
    );
  }
}
