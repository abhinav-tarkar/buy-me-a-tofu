import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("homepage", () => {
  test("shows hero, CTAs and footer links", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Good things happen when we support each other.");
    await expect(page.getByRole("link", { name: /Start Receiving Support/ })).toHaveAttribute("href", "/signup");
    await expect(page.getByRole("link", { name: "Explore Creators", exact: true })).toHaveAttribute("href", "/explore");
    await expect(page.getByRole("link", { name: "Privacy policy" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Terms" })).toBeVisible();
  });

  test("has no horizontal overflow (mobile responsiveness)", async ({ page }) => {
    await page.goto("/");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test("FAQ items expand", async ({ page }) => {
    await page.goto("/");
    const first = page.locator("details").filter({ hasText: "Is Buy Me a Tofu free?" });
    await first.locator("summary").click();
    await expect(first).toHaveAttribute("open", "");
  });
});

test.describe("security headers", () => {
  test("sends CSP with nonce, HSTS, frame and sniffing protections", async ({ request }) => {
    const res = await request.get("/");
    const h = res.headers();
    expect(h["content-security-policy"]).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["content-security-policy"]).toContain("object-src 'none'");
    expect(h["strict-transport-security"]).toContain("max-age=");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-powered-by"]).toBeUndefined();
  });

  test("uses a different nonce on every request", async ({ request }) => {
    const a = (await request.get("/")).headers()["content-security-policy"];
    const b = (await request.get("/")).headers()["content-security-policy"];
    expect(a).not.toEqual(b);
  });
});

test.describe("theme", () => {
  test("switches to dark mode and remembers it", async ({ page }) => {
    await page.goto("/");
    const dark = page.locator("header").getByRole("radio", { name: "Dark" }).filter({ visible: true });
    if ((await dark.count()) === 0) await page.getByLabel("Menu").click();
    await dark.first().click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
  });

  test("follows the system preference by default without a flash", async ({ browser }) => {
    const ctx = await browser.newContext({ colorScheme: "dark" });
    const page = await ctx.newPage();
    await page.goto("/");
    await expect(page.locator("html")).toHaveClass(/dark/);
    await ctx.close();
  });
});

test.describe("language", () => {
  test("detects the browser language", async ({ browser }) => {
    const ctx = await browser.newContext({ locale: "ta-IN", extraHTTPHeaders: { "Accept-Language": "ta-IN,ta;q=0.9" } });
    const page = await ctx.newPage();
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "ta");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("நாம் ஒருவருக்கொருவர் ஆதரவளிக்கும்போது நல்லவை நடக்கின்றன.");
    await ctx.close();
  });

  test("manual switch to Urdu sets RTL and persists", async ({ page }) => {
    await page.goto("/");
    const switcher = page.getByTestId("language-switcher").filter({ visible: true });
    if ((await switcher.count()) === 0) await page.getByLabel("Menu").click();
    await switcher.first().selectOption("ur");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).toHaveAttribute("lang", "ur");
    await page.goto("/explore");
    await expect(page.locator("html")).toHaveAttribute("lang", "ur");
  });
});

test.describe("access control", () => {
  for (const path of ["/dashboard", "/dashboard/payments", "/admin", "/admin/users", "/onboarding"]) {
    test(`${path} redirects signed-out visitors to login`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(path).replace(/%2F/g, "%2F")}`));
    });
  }

  test("API rejects cross-origin contribution requests", async ({ request }) => {
    const res = await request.post("/api/contributions", {
      headers: { Origin: "https://evil.example" },
      data: { username: "asha", amountPaise: 5000, idempotencyKey: crypto.randomUUID() },
    });
    expect(res.status()).toBe(403);
  });

  test("sign-out requires POST", async ({ request }) => {
    const res = await request.get("/auth/signout", { maxRedirects: 0 });
    expect(res.status()).toBe(405);
  });

  test("login ignores external redirect targets", async ({ page }) => {
    await page.goto("/login?next=//evil.example");
    await expect(page.locator('input[name="next"]')).toHaveValue("/dashboard");
  });
});

test.describe("forms", () => {
  test("signup shows validation for a short password", async ({ page }) => {
    await page.goto("/signup");
    await page.getByLabel("Email").fill("someone@example.com");
    await page.getByLabel("Password").fill("short");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.locator("form").getByRole("alert")).toContainText("Password must be 10–72 characters.");
  });

  test("login shows a helpful error for an invalid email", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill("not-an-email");
    await page.getByLabel("Password").fill("whatever123");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.locator("form").getByRole("alert")).toContainText("valid email");
  });
});

test.describe("accessibility (WCAG 2.2 AA, axe)", () => {
  for (const path of ["/", "/login", "/signup", "/privacy", "/terms", "/forgot-password"]) {
    for (const scheme of ["light", "dark"] as const) {
      test(`${path} has no axe violations in ${scheme} mode`, async ({ browser }) => {
        const ctx = await browser.newContext({ colorScheme: scheme });
        const page = await ctx.newPage();
        await page.goto(path);
        const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
        await ctx.close();
      });
    }
  }
});

test("unknown pages return a friendly 404", async ({ page }) => {
  const res = await page.goto("/receipt/TOFU-ZZZZ-ZZZZ-ZZZZ".replace(/Z/g, "Q"));
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
