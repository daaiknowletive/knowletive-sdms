import { Suspense } from "react";
import BatchDetailsClient from "./BatchDetailsClient";

export const instant = false;

export default async function BatchDetailsPage({
  params,
}: {
  params: Promise<{ batchId: string }>;
}) {
  const { batchId } = await params;
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#f3f6fc] p-10 text-center text-sm text-slate-500">
          Loading batch details...
        </main>
      }
    >
      <BatchDetailsClient batchId={batchId} />
    </Suspense>
  );
}
