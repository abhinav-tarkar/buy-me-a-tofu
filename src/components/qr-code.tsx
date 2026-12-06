/* eslint-disable @next/next/no-img-element */
import QRCode from "qrcode";

/** Server-rendered QR code as an inline SVG data URI (no client JS). */
export async function QrCode({ value, size = 200, label }: { value: string; size?: number; label: string }) {
  const svg = await QRCode.toString(value, { type: "svg", margin: 1, errorCorrectionLevel: "M", width: size });
  const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return (
    <img src={src} alt={label} width={size} height={size} className="rounded-lg border bg-white p-2" />
  );
}

export async function qrDataUri(value: string, size = 600): Promise<string> {
  const svg = await QRCode.toString(value, { type: "svg", margin: 2, errorCorrectionLevel: "M", width: size });
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
