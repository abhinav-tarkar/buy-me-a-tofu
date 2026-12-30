import { NextResponse } from "next/server";
import { getActiveUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { errorJson } from "@/lib/http";
import { rateLimit } from "@/lib/security/rate-limit";
import { csvRow } from "@/lib/security/csv";
import { contributionStatusSchema } from "@/lib/validation";
import type { Contribution } from "@/lib/types";

const MAX_ROWS = 10_000;
const PAGE = 1000;

/** CSV export of the signed-in creator's contributions (RLS-scoped query). */
export async function GET(request: Request) {
  const user = await getActiveUser();
  if (!user) return errorJson("unauthorized", 401);
  if (user.profile.role !== "creator" && user.profile.role !== "admin") return errorJson("forbidden", 403);
  if (!(await rateLimit("export", user.id))) return errorJson("rate_limited", 429);

  const url = new URL(request.url);
  const rawStatus = url.searchParams.get("status");
  const parsedStatus = contributionStatusSchema.nullable().safeParse(rawStatus === "" || rawStatus === "all" ? null : rawStatus);
  if (!parsedStatus.success) return errorJson("invalid_input", 422);
  const status = parsedStatus.data;
  const supabase = await createClient();

  let csv = csvRow(["reference", "created_at", "paid_at", "status", "method", "verification", "amount_inr", "supporter", "message", "gateway_payment_id", "upi_utr"]);
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    let q = supabase
      .from("contributions")
      .select("reference, created_at, paid_at, status, mode, verification, amount_paise, supporter_name, is_anonymous, message, provider_payment_id, upi_utr")
      .eq("creator_id", user.id)
      .order("created_at", { ascending: false })
      .range(from, from + PAGE - 1);
    if (status) q = q.eq("status", status);
    const { data, error } = await q.returns<Contribution[]>();
    if (error) return errorJson("server_error", 500);
    for (const c of data ?? []) {
      csv += csvRow([
        c.reference,
        c.created_at,
        c.paid_at ?? "",
        c.status,
        c.mode,
        c.verification ?? "",
        (c.amount_paise / 100).toFixed(2),
        c.is_anonymous ? "Anonymous" : c.supporter_name,
        c.message,
        c.provider_payment_id ?? "",
        c.upi_utr ?? "",
      ]);
    }
    if (!data || data.length < PAGE) break;
  }

  const filename = `tofu-contributions-${new Date().toISOString().slice(0, 10)}.csv`;
  return new NextResponse("﻿" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
