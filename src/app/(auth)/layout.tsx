import { TofuMark } from "@/components/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-12">
      <TofuMark className="mb-6 size-14" />
      <div className="w-full rounded-xl border bg-card p-6 shadow-sm sm:p-8">{children}</div>
    </div>
  );
}
