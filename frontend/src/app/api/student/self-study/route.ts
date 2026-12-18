import { NextResponse } from "next/server";
import { cookies } from "next/headers";

const BACKEND_URL = process.env.BACKEND_API_URL;

type PortalStatus = {
  configured: boolean;
  url: string | null;
};

type PortalsPayload = {
  java_mastery: PortalStatus;
  data_analysis_mastery: PortalStatus;
};

function validatePortalUrl(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get("knowletive_session")?.value;

  try {
    if (!token) {
      return NextResponse.json(
        { detail: "Authentication required." },
        { status: 401 }
      );
    }

    let backendPayload: PortalsPayload | null = null;

    if (BACKEND_URL) {
      const response = await fetch(
        `${BACKEND_URL}/students/me/self-study-portals`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
          signal: AbortSignal.timeout(8000),
        }
      );

      if (response.status === 401 || response.status === 403) {
        const err = await response.json().catch(() => ({}));
        return NextResponse.json(
          { detail: err.detail || "Access denied." },
          { status: response.status }
        );
      }

      if (response.ok) {
        backendPayload = (await response.json()) as PortalsPayload;
      }
    }

    const javaUrl =
      validatePortalUrl(backendPayload?.java_mastery?.url) ??
      validatePortalUrl(process.env.JAVA_MASTERY_URL) ??
      validatePortalUrl(process.env.NEXT_PUBLIC_JAVA_MASTERY_URL) ??
      "https://javamastery.knowletive.in/";

    const dataAnalysisUrl =
      validatePortalUrl(backendPayload?.data_analysis_mastery?.url) ??
      validatePortalUrl(process.env.DATA_ANALYSIS_MASTERY_URL) ??
      validatePortalUrl(process.env.NEXT_PUBLIC_DATA_ANALYSIS_MASTERY_URL) ??
      "https://data-analyst-portal.knowletive.in/";

    return NextResponse.json(
      {
        java_mastery: {
          configured: javaUrl !== null,
          url: javaUrl,
        },
        data_analysis_mastery: {
          configured: dataAnalysisUrl !== null,
          url: dataAnalysisUrl,
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Self Study portal config error:", error);
    return NextResponse.json(
      { detail: "Unable to load Self Study portal configuration." },
      { status: 503 }
    );
  }
}
