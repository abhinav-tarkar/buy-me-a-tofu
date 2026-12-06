import { cn } from "@/lib/utils";
import { CircleAlert, CircleCheck, Info } from "lucide-react";

export function Alert({
  tone = "info",
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { tone?: "info" | "success" | "warning" | "danger" }) {
  const Icon = tone === "success" ? CircleCheck : tone === "info" ? Info : CircleAlert;
  return (
    <div
      role={tone === "danger" || tone === "warning" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-3 rounded-xl border px-4 py-3 text-sm",
        tone === "info" && "border-border bg-muted text-foreground",
        tone === "success" && "border-transparent bg-success-soft text-success",
        tone === "warning" && "border-transparent bg-warning-soft text-warning",
        tone === "danger" && "border-transparent bg-danger-soft text-danger",
        className,
      )}
      {...props}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
