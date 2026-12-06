"use client";
/* eslint-disable @next/next/no-img-element */
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Loader2, Lock, Smartphone } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { FieldError, FieldHint, Input, Label, Textarea } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { estimateGatewayFee, formatMoney, isValidAmount, MAX_AMOUNT_PAISE, MIN_AMOUNT_PAISE } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { PaymentMode } from "@/lib/types";

interface RazorpayResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}
interface RazorpayInstance {
  open(): void;
  on(event: "payment.failed", cb: (resp: unknown) => void): void;
}
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

interface StartResponse {
  reference: string;
  mode: PaymentMode;
  razorpay?: { keyId: string; orderId: string; amountPaise: number; currency: string; creatorName: string };
  upi?: { uri: string; qrSvg: string; vpa: string; payeeName: string };
}

let checkoutPromise: Promise<void> | null = null;
function loadCheckout(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  checkoutPromise ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      checkoutPromise = null;
      reject(new Error("checkout_load_failed"));
    };
    document.body.appendChild(s);
  });
  return checkoutPromise;
}

function newKey() {
  return crypto.randomUUID();
}

export function SupportForm({
  username,
  mode,
  presetsPaise,
  suggestedPaise,
}: {
  username: string;
  mode: PaymentMode;
  presetsPaise: number[];
  suggestedPaise: number;
}) {
  const t = useTranslations("support");
  const tc = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const fmt = (p: number) => formatMoney(p, locale === "en" ? "en-IN" : locale);

  const initial = presetsPaise.includes(suggestedPaise) ? suggestedPaise : (presetsPaise[0] ?? suggestedPaise);
  const [selected, setSelected] = useState<number | "custom">(initial);
  const [custom, setCustom] = useState("");
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [upi, setUpi] = useState<{ reference: string; data: NonNullable<StartResponse["upi"]> } | null>(null);
  const [utr, setUtr] = useState("");
  // One idempotency key per (amount) attempt; retries reuse it so a double
  // click or network retry can never create two orders.
  const [idemKey, setIdemKey] = useState(newKey);

  const amountPaise = useMemo(() => {
    if (selected !== "custom") return selected;
    const n = Number(custom.replace(/[, ]/g, ""));
    return Number.isFinite(n) ? Math.round(n * 100) : NaN;
  }, [selected, custom]);
  const amountValid = isValidAmount(amountPaise);

  function changeAmount(next: number | "custom") {
    setSelected(next);
    setIdemKey(newKey());
    setError(null);
  }

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!amountValid) {
      setError(t("errorAmount"));
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/contributions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          amountPaise,
          supporterName: anonymous ? "" : name,
          message,
          isAnonymous: anonymous,
          idempotencyKey: idemKey,
        }),
      });
      if (res.status === 429) throw new Error(t("errorRateLimited"));
      if (!res.ok) throw new Error(t("errorGeneric"));
      const data = (await res.json()) as StartResponse;

      if (data.mode === "upi_direct" && data.upi) {
        setUpi({ reference: data.reference, data: data.upi });
        setBusy(false);
        return;
      }
      if (data.mode === "razorpay" && data.razorpay) {
        setNotice(t("loadingCheckout"));
        await loadCheckout();
        const Razorpay = window.Razorpay;
        if (!Razorpay) throw new Error(t("errorGeneric"));
        const rzp = new Razorpay({
          key: data.razorpay.keyId,
          order_id: data.razorpay.orderId,
          amount: data.razorpay.amountPaise,
          currency: data.razorpay.currency,
          name: "Buy Me a Tofu",
          description: `A tofu for ${data.razorpay.creatorName}`,
          notes: { reference: data.reference },
          theme: { color: "#a8520a" },
          handler: async (resp: RazorpayResponse) => {
            setNotice(t("processing"));
            // Server verifies signature + re-fetches the payment from Razorpay.
            try {
              await fetch("/api/contributions/verify", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ reference: data.reference, ...resp }),
              });
            } finally {
              router.push(`/receipt/${data.reference}`);
            }
          },
          modal: {
            ondismiss: () => {
              setBusy(false);
              setNotice(null);
              setError(t("cancelled"));
            },
          },
        });
        rzp.open();
        setNotice(null);
        return;
      }
      throw new Error(t("errorGeneric"));
    } catch (err) {
      setBusy(false);
      setNotice(null);
      setIdemKey(newKey()); // a failed start must not pin retries to a failed order
      setError(err instanceof Error && err.message ? err.message : t("errorGeneric"));
    }
  }

  async function claimUpi() {
    if (!upi) return;
    setBusy(true);
    try {
      await fetch(`/api/contributions/${upi.reference}/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ utr: utr.trim() }),
      });
    } finally {
      router.push(`/receipt/${upi.reference}`);
    }
  }

  if (upi) {
    const qrSrc = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(upi.data.qrSvg)}`;
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <h3 className="text-lg font-semibold">{t("upiTitle")}</h3>
        <p className="text-2xl font-bold">{fmt(amountPaise)}</p>
        <img src={qrSrc} alt={t("upiScan")} width={220} height={220} className="rounded-xl border bg-white p-2" />
        <p className="text-sm text-muted-foreground">{t("upiScan")}</p>
        <p className="text-sm">
          {t("upiVpa")}: <span className="font-mono font-semibold" dir="ltr">{upi.data.vpa}</span>
        </p>
        <a href={upi.data.uri} className={buttonVariants({ variant: "outline", className: "w-full sm:hidden" })}>
          <Smartphone aria-hidden="true" /> {t("upiOpenApp")}
        </a>
        <div className="w-full space-y-2 text-start">
          <p className="text-sm">{t("upiAfterPay")}</p>
          <Label htmlFor="utr">
            {t("upiUtr")} <span className="text-muted-foreground">({tc("optional")})</span>
          </Label>
          <Input id="utr" inputMode="text" autoComplete="off" maxLength={35} value={utr} onChange={(e) => setUtr(e.target.value)} />
          <FieldHint>{t("upiUtrHint")}</FieldHint>
        </div>
        <Button className="w-full" size="lg" onClick={claimUpi} disabled={busy}>
          {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          {t("upiPaid")}
        </Button>
        <p className="text-xs text-muted-foreground">{t("upiUnverifiedNote")}</p>
      </div>
    );
  }

  return (
    <form onSubmit={start} className="space-y-5" noValidate>
      <fieldset>
        <legend className="text-sm font-medium">{t("amount")}</legend>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {presetsPaise.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={selected === p}
              onClick={() => changeAmount(p)}
              className={cn(
                "h-12 rounded-xl border text-base font-semibold transition-colors",
                selected === p ? "border-primary bg-primary-soft text-primary" : "bg-card hover:bg-muted",
              )}
            >
              {fmt(p)}
            </button>
          ))}
        </div>
        <div className="mt-3 space-y-1">
          <Label htmlFor="custom-amount">{t("customAmount")}</Label>
          <Input
            id="custom-amount"
            inputMode="decimal"
            placeholder="250"
            value={custom}
            aria-invalid={selected === "custom" && custom !== "" && !amountValid}
            aria-describedby="amount-hint"
            onFocus={() => selected !== "custom" && changeAmount("custom")}
            onChange={(e) => {
              setCustom(e.target.value);
              if (selected !== "custom") changeAmount("custom");
            }}
          />
          <FieldHint id="amount-hint">
            {t("customAmountHint")} ({fmt(MIN_AMOUNT_PAISE)} – {fmt(MAX_AMOUNT_PAISE)})
          </FieldHint>
        </div>
      </fieldset>

      <div className="space-y-1">
        <Label htmlFor="supporter-name">{t("yourName")}</Label>
        <Input
          id="supporter-name"
          autoComplete="name"
          maxLength={60}
          value={anonymous ? "" : name}
          disabled={anonymous}
          placeholder={t("yourNamePlaceholder")}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor="supporter-message">{t("message")}</Label>
        <Textarea id="supporter-message" maxLength={500} rows={3} value={message} placeholder={t("messagePlaceholder")} onChange={(e) => setMessage(e.target.value)} />
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-1 size-4 accent-[var(--primary)]" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
        <span>
          <span className="font-medium">{t("anonymous")}</span>
          <span className="block text-muted-foreground">{t("anonymousHint")}</span>
        </span>
      </label>

      {error ? <FieldError>{error}</FieldError> : null}
      {notice ? <Alert>{notice}</Alert> : null}

      <Button type="submit" size="lg" className="w-full" disabled={busy || !amountValid} aria-busy={busy}>
        {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
        {t("payButton", { amount: amountValid ? fmt(amountPaise) : "—" })}
      </Button>

      <p className="text-xs text-muted-foreground">
        {mode === "razorpay"
          ? t("feeNoteGateway", { amount: amountValid ? fmt(amountPaise) : "—", fee: amountValid ? fmt(estimateGatewayFee(amountPaise)) : "—" })
          : t("feeNoteUpi", { amount: amountValid ? fmt(amountPaise) : "—" })}
      </p>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Lock aria-hidden="true" className="size-3.5" /> {t("secureNote")}
      </p>
    </form>
  );
}
