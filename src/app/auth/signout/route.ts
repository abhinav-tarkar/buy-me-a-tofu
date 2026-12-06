import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSameOrigin } from "@/lib/security/request";
import { siteUrl } from "@/lib/env";

/** POST-only sign-out (a GET link could be triggered cross-site). */
export async function POST(request: Request) {
  if (!isSameOrigin(request.headers, siteUrl())) return new NextResponse(null, { status: 403 });
  const supabase = await createClient();
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL("/", request.url), { status: 303 });
}
