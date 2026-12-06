import { NextResponse } from "next/server";
import { networkInterfaces } from "node:os";
import QRCode from "qrcode";

export const dynamic = "force-dynamic";

export type IpadLink = { label: string; hint: string; url: string; qr: string };
export type IpadView = { on: false } | { on: true; key: string; links: IpadLink[] };

/**
 * "Open on iPad": the addresses an iPad can use to reach this laptop, each with a QR code that already holds the
 * access key. Only answers in iPad mode (scripts/ipad.mjs), and the middleware only lets in devices that have the key.
 */
export async function GET() {
  const key = process.env.KANTOR_ACCESS_KEY;
  if (!key) return NextResponse.json({ on: false } satisfies IpadView);
  const port = process.env.KANTOR_PORT || "3456";
  const links: IpadLink[] = [];
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list ?? []) {
      if (a.family !== "IPv4" || a.internal || a.address.startsWith("169.254.")) continue;
      const [x, y] = a.address.split(".").map(Number);
      const tailscale = x === 100 && y >= 64 && y <= 127;
      const url = `http://${a.address}:${port}/?kunci=${encodeURIComponent(key)}`;
      const qr = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#2B1030", light: "#FFFFFF" } });
      links.push(tailscale
        ? { label: "Tailscale", hint: "works from anywhere, with Tailscale on the iPad", url, qr }
        : { label: "Same Wi-Fi", hint: "the iPad is on the same Wi-Fi as this laptop", url, qr });
    }
  }
  links.sort((a, b) => Number(a.label === "Tailscale") - Number(b.label === "Tailscale"));
  return NextResponse.json({ on: true, key, links } satisfies IpadView);
}
