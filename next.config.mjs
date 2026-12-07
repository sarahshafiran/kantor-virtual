import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

// whatsapp-web.js (optional, for the assistant's WhatsApp number) runs as a normal Node package, not bundled.
// `next dev` (and the Claude preview) builds into .next-dev, so it never breaks the office built in .next
// that the launchers start, even when both run at the same time.
/** @type {(phase: string) => import('next').NextConfig} */
export default (phase) => ({
  reactStrictMode: true,
  serverExternalPackages: ["whatsapp-web.js", "puppeteer", "puppeteer-core"],
  distDir: phase === PHASE_DEVELOPMENT_SERVER ? ".next-dev" : ".next",
});
