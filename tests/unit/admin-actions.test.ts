import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ row: null as unknown, update: vi.fn(), ban: vi.fn(async () => ({ error: null as unknown })) }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("@/lib/data/public", () => ({ usernameTag: (u: string) => `u:${u}` }));
vi.mock("@/lib/auth", () => ({ requireAdmin: vi.fn(async () => ({ id: "1b4e28ba-2fa1-41d2-883f-0016d3cca427" })) }));
vi.mock("@/lib/audit", () => ({ audit: vi.fn(async () => undefined) }));
vi.mock("@/lib/security/rate-limit", () => ({ rateLimit: vi.fn(async () => true) }));
vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    const chain = {
      update: (v: unknown) => (db.update(v), chain),
      eq: () => chain,
      neq: () => chain,
      select: () => chain,
      maybeSingle: async () => ({ data: db.row, error: null }),
    };
    return { from: () => chain, auth: { admin: { updateUserById: db.ban } } };
  },
}));

const { setSuspensionAction, resolveReportAction } = await import("@/app/admin/actions");
const { requireAdmin } = await import("@/lib/auth");
const { audit } = await import("@/lib/audit");
const { rateLimit } = await import("@/lib/security/rate-limit");

const ADMIN = "1b4e28ba-2fa1-41d2-883f-0016d3cca427";
const USER = "4b3f8a3e-2b8d-4a50-9c1e-6a5d3c2b1a00";
const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

describe("admin actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.row = { username: "asha", id: USER };
  });

  it("does nothing when the caller is not an admin", async () => {
    vi.mocked(requireAdmin).mockRejectedValueOnce(new Error("NEXT_REDIRECT"));
    await expect(setSuspensionAction(form({ userId: USER, suspend: "true" }))).rejects.toThrow("NEXT_REDIRECT");
    expect(db.update).not.toHaveBeenCalled();
  });

  it("suspends, blocks sign-in and records it, with control characters removed", async () => {
    await setSuspensionAction(form({ userId: USER, suspend: "true", reason: "spam\u0000\u001b[31m" }));
    expect(db.update).toHaveBeenCalledWith({ is_suspended: true, suspended_reason: "spam[31m" });
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ metadata: { reason: "spam[31m", signInUpdated: true } }));
  });

  it("records when the sign-in block failed instead of hiding it", async () => {
    db.ban.mockResolvedValueOnce({ error: new Error("auth down") });
    await setSuspensionAction(form({ userId: USER, suspend: "true" }));
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ metadata: { reason: "", signInUpdated: false } }));
  });

  it.each([
    ["self-suspension", { userId: ADMIN, suspend: "true" }],
    ["a bad id", { userId: "1 or 1=1", suspend: "true" }],
    ["a bad flag", { userId: USER, suspend: "maybe" }],
    ["a long reason", { userId: USER, suspend: "true", reason: "x".repeat(201) }],
  ])("refuses %s", async (_name, fields) => {
    await setSuspensionAction(form(fields as Record<string, string>));
    expect(db.update).not.toHaveBeenCalled();
  });

  it("stops when rate limited", async () => {
    vi.mocked(rateLimit).mockResolvedValueOnce(false);
    await setSuspensionAction(form({ userId: USER, suspend: "true" }));
    expect(db.update).not.toHaveBeenCalled();
  });

  it("does not audit a report that was already handled", async () => {
    db.row = null;
    await resolveReportAction(form({ id: USER, status: "resolved" }));
    expect(audit).not.toHaveBeenCalled();
  });
});
