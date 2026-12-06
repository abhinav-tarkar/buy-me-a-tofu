"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Polls the server-side status of a pending payment and refreshes on change. */
export function StatusPoller({ reference, initialStatus }: { reference: string; initialStatus: string }) {
  const router = useRouter();
  useEffect(() => {
    if (initialStatus !== "pending") return;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;
    const tick = async () => {
      attempts++;
      try {
        const res = await fetch(`/api/contributions/${reference}/status`, { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as { status: string };
          if (data.status !== initialStatus) {
            router.refresh();
            return;
          }
        }
      } catch {
        /* network blip: keep polling */
      }
      if (!cancelled && attempts < 40) timer = setTimeout(tick, Math.min(2000 + attempts * 500, 10_000));
    };
    timer = setTimeout(tick, 2000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [reference, initialStatus, router]);
  return null;
}
