"use client";
/* eslint-disable @next/next/no-img-element */
import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ImageUp, Loader2, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { FieldError, FieldHint } from "@/components/ui/input";

const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];
const MAX_INPUT_BYTES = 10 * 1024 * 1024;

/** Downscale + re-encode to WebP in the browser (strips EXIF/GPS metadata too). */
async function resize(file: File, maxW: number, maxH: number, square: boolean): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  let sx = 0, sy = 0, sw = bitmap.width, sh = bitmap.height;
  if (square) {
    const side = Math.min(sw, sh);
    sx = (sw - side) / 2;
    sy = (sh - side) / 2;
    sw = sh = side;
  }
  const scale = Math.min(1, maxW / sw, maxH / sh);
  const w = Math.round(sw * scale), h = Math.round(sh * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, w, h);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), "image/webp", 0.85),
  );
}

export function ImageUpload({
  userId,
  name,
  kind,
  label,
  initialUrl,
}: {
  userId: string;
  name: string;
  kind: "avatar" | "cover";
  label: string;
  initialUrl: string | null;
}) {
  const t = useTranslations("dashboard.profileForm");
  const inputRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(initialUrl ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!ACCEPTED.includes(file.type)) return setError(t("imageType"));
    if (file.size > MAX_INPUT_BYTES) return setError(t("imageTooLarge"));
    setBusy(true);
    try {
      const blob = kind === "avatar" ? await resize(file, 400, 400, true) : await resize(file, 1500, 500, false);
      const path = `${userId}/${kind}.webp`;
      const supabase = createClient();
      const { error: upErr } = await supabase.storage
        .from("profile-media")
        .upload(path, blob, { upsert: true, contentType: "image/webp", cacheControl: "3600" });
      if (upErr) throw upErr;
      const { data } = supabase.storage.from("profile-media").getPublicUrl(path);
      setUrl(`${data.publicUrl}?v=${Date.now()}`);
    } catch {
      setError(t("imageType"));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{label}</p>
      <input type="hidden" name={name} value={url} />
      <div className="flex flex-wrap items-center gap-3">
        {url ? (
          <img
            src={url}
            alt=""
            className={kind === "avatar" ? "size-20 rounded-full border object-cover" : "h-20 w-60 rounded-xl border object-cover"}
          />
        ) : (
          <div className={kind === "avatar" ? "size-20 rounded-full border border-dashed bg-muted" : "h-20 w-60 rounded-xl border border-dashed bg-muted"} />
        )}
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED.join(",")}
          className="sr-only"
          id={`${name}-file`}
          onChange={(e) => onFile(e.target.files?.[0])}
        />
        <Button variant="outline" size="sm" disabled={busy} onClick={() => inputRef.current?.click()}>
          {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <ImageUp aria-hidden="true" />}
          {busy ? t("uploading") : t("upload")}
        </Button>
        {url ? (
          <Button variant="ghost" size="sm" onClick={() => setUrl("")}>
            <Trash2 aria-hidden="true" /> {t("remove")}
          </Button>
        ) : null}
      </div>
      <FieldHint>{t("imageHint")}</FieldHint>
      <FieldError>{error}</FieldError>
    </div>
  );
}
