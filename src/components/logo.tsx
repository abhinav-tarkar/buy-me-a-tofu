import { cn } from "@/lib/utils";

/** Original tofu-cube mascot: a soft, slightly squishy block with a happy face. */
export function TofuMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={cn("size-9", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {/* top face */}
      <path d="M12 22 L32 12 L52 22 L32 32 Z" fill="#FFF7E8" stroke="#3A2A1C" strokeWidth="2.5" strokeLinejoin="round" />
      {/* left face */}
      <path d="M12 22 L32 32 L32 54 L12 44 Z" fill="#F7E3C3" stroke="#3A2A1C" strokeWidth="2.5" strokeLinejoin="round" />
      {/* right face */}
      <path d="M52 22 L32 32 L32 54 L52 44 Z" fill="#EBCB9C" stroke="#3A2A1C" strokeWidth="2.5" strokeLinejoin="round" />
      {/* face on left side */}
      <circle cx="19" cy="35" r="1.9" fill="#3A2A1C" />
      <circle cx="26" cy="38.5" r="1.9" fill="#3A2A1C" />
      <path d="M19.5 41.5 Q22.5 45 25.5 43.5" fill="none" stroke="#3A2A1C" strokeWidth="2" strokeLinecap="round" />
      <ellipse cx="16.5" cy="39.5" rx="2" ry="1.2" fill="#F29C8F" opacity="0.8" />
      {/* little heart */}
      <path
        d="M42 33.5 c-1.6-2.4-5-1-4 1.6 c0.6 1.6 4 3.6 4 3.6 s3.4-2 4-3.6 c1-2.6-2.4-4-4-1.6z"
        fill="#E0624F"
      />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-bold tracking-tight", className)}>
      <TofuMark className="animate-wobble" />
      <span className="text-lg">Buy Me a Tofu</span>
    </span>
  );
}
