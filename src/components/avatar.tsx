/* eslint-disable @next/next/no-img-element -- images are pre-resized at upload; next/image optimisation isn't available on all free hosts */
import { cn } from "@/lib/utils";

const ACCENT_BG: Record<string, string> = {
  amber: "bg-amber-200 text-amber-900",
  green: "bg-emerald-200 text-emerald-900",
  rose: "bg-rose-200 text-rose-900",
  blue: "bg-sky-200 text-sky-900",
  violet: "bg-violet-200 text-violet-900",
};

export function Avatar({
  src,
  name,
  accent = "amber",
  size = 48,
  className,
}: {
  src: string | null | undefined;
  name: string;
  accent?: string;
  size?: number;
  className?: string;
}) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("") || "?";
  if (src) {
    return (
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        className={cn("shrink-0 rounded-full border bg-muted object-cover", className)}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-bold", ACCENT_BG[accent] ?? ACCENT_BG.amber, className)}
      style={{ width: size, height: size, fontSize: size / 2.6 }}
    >
      {initials}
    </span>
  );
}
