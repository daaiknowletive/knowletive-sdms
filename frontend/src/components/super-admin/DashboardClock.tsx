"use client";

import { useEffect, useState } from "react";

/**
 * Time-dependent pieces of the dashboard header.
 *
 * `new Date()` cannot be called while the server page is prerendering, so the
 * current date and hour are read only after the component has mounted in the
 * browser. Before that, a neutral fallback is shown, which also keeps the
 * server and client HTML identical (no hydration mismatch).
 */

// Today's date, shown as a small pill in the header.
export function DashboardDatePill() {
  const [label, setLabel] = useState("");

  useEffect(() => {
    setLabel(
      new Date().toLocaleDateString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    );
  }, []);

  if (!label) return null;

  return (
    <div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 shadow-sm md:flex">
      <svg
        className="h-4 w-4 text-blue-500"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="3" y="4" width="18" height="17" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
      </svg>
      {label}
    </div>
  );
}

// "Good morning, Name!" based on the visitor's own local time.
export function GreetingText({ name }: { name: string }) {
  const [greeting, setGreeting] = useState("Welcome back");

  useEffect(() => {
    const hour = new Date().getHours();

    setGreeting(
      hour < 12
        ? "Good morning"
        : hour < 17
          ? "Good afternoon"
          : "Good evening"
    );
  }, []);

  return (
    <>
      {greeting}, {name}!
    </>
  );
}