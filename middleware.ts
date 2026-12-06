// iPad mode: when the office is started for other devices (KANTOR_ACCESS_KEY is set, see scripts/ipad.mjs),
// every page and API call needs the access key once per device. It is then kept in a cookie for a year.
// Without KANTOR_ACCESS_KEY (the normal launcher, only reachable from this laptop) nothing changes.
import { NextResponse, type NextRequest } from "next/server";

const COOKIE = "kantor_akses";
const YEAR = 60 * 60 * 24 * 365;

/** Same key, whatever the dashes, spaces or capitals. */
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
function same(a: string, b: string) {
  const x = norm(a), y = norm(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0);
  return diff === 0 && x.length > 0;
}

/** Back to the page on the very address the device used (not a rewritten host), so it keeps the cookie. */
function allow(req: NextRequest, path: string, key: string) {
  const host = req.headers.get("host") || req.nextUrl.host;
  const res = NextResponse.redirect(new URL(path, `${req.nextUrl.protocol}//${host}`), 303);
  res.cookies.set(COOKIE, norm(key), { httpOnly: true, sameSite: "lax", path: "/", maxAge: YEAR });
  return res;
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

function gate(next: string, wrong: boolean) {
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Kantor"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/manifest.webmanifest">
<title>Virtual Office · access key</title>
<style>
:root{color-scheme:light dark;--ink:#2B1030;--bg:#FFF1F5;--panel:#fff;--pink:#FF69B4}
@media (prefers-color-scheme:dark){:root{--ink:#FFF1F5;--bg:#1d0b20;--panel:#2e1a31}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--ink);font:16px/1.5 ui-sans-serif,system-ui,-apple-system,sans-serif;padding:24px}
form{background:var(--panel);border:2px solid var(--ink);border-radius:14px;box-shadow:4px 4px 0 var(--ink);padding:24px;width:min(420px,100%);display:flex;flex-direction:column;gap:12px}
h1{margin:0;font-size:22px}p{margin:0}small{opacity:.75}
input{font:inherit;font-size:20px;letter-spacing:.08em;padding:12px;border:2px solid var(--ink);border-radius:10px;background:transparent;color:inherit;text-align:center}
button{font:inherit;font-weight:700;font-size:17px;padding:12px;border:2px solid var(--ink);border-radius:10px;background:var(--pink);color:#2B1030;box-shadow:3px 3px 0 var(--ink)}
.bad{color:#E8264B;font-weight:700}
</style></head><body>
<form method="post" action="/masuk">
<h1>🏢 Virtual Office</h1>
<p>Type the access key shown in the office window on the laptop.</p>
${wrong ? `<p class="bad">That key doesn't match. Check it on the laptop and try again.</p>` : ""}
<input name="kunci" aria-label="Access key" placeholder="xxxx-xxxx-xxxx" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" autofocus required>
<input type="hidden" name="next" value="${esc(next)}">
<button>Open the office</button>
<small>On the laptop: the window that opened with “Buka Kantor untuk iPad”, or <b>Open on iPad</b> in the office menu. You only need this once on each device.</small>
</form></body></html>`;
  return new NextResponse(html, { status: 401, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

/** Only go back to a page of this office, never somewhere else. */
const safeNext = (n: string | null) => (n && n.startsWith("/") && !n.startsWith("//") ? n : "/");

export async function middleware(req: NextRequest) {
  const key = process.env.KANTOR_ACCESS_KEY;
  if (!key) return NextResponse.next();
  const url = req.nextUrl;

  // The key typed on the access page.
  if (url.pathname === "/masuk" && req.method === "POST") {
    const form = await req.formData().catch(() => null);
    const typed = String(form?.get("kunci") ?? "");
    const next = safeNext(String(form?.get("next") ?? "/"));
    if (same(typed, key)) return allow(req, next, key);
    return gate(next, true);
  }

  // The key in a link or QR code (?kunci=…): remember it and drop it from the address bar.
  const q = url.searchParams.get("kunci");
  if (q !== null) {
    const clean = url.clone(); clean.searchParams.delete("kunci");
    const path = clean.pathname + clean.search;
    if (same(q, key)) return allow(req, path, key);
    return gate(path, true);
  }

  if (same(req.cookies.get(COOKIE)?.value ?? "", key)) return NextResponse.next();
  if (url.pathname.startsWith("/api/")) return NextResponse.json({ error: "This device needs the office access key. Reload the page." }, { status: 401 });
  return gate(url.pathname + url.search, false);
}

export const config = {
  // Files the iPad needs before it has the key (home-screen icon and app manifest) stay open.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|apple-touch-icon.png|icon-192.png|icon-512.png).*)"],
};
