// The assistant's own WhatsApp number, linked like WhatsApp Web (unofficial: whatsapp-web.js).
// Messages only go out when a person presses "Approve & send" in Virtual Office.
// The login is kept in data/wa-session/ on this computer (git-ignored). Optional: needs `npm install whatsapp-web.js`.
import "server-only";
import { existsSync, rmSync, readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { join } from "node:path";
import { normalizePhone, normalizeTarget, isGroup } from "./whatsapp";
import { call_, workspace } from "./multica";
import { telegram } from "./telegram";

export type BotState = {
  status: "missing" | "off" | "starting" | "code" | "ready" | "error";
  code?: string; phone?: string; name?: string; error?: string;
  /** While starting: when it began and what it is doing now, so the page can show progress. */
  since?: string; step?: string;
  /** A login is saved on this computer, so "Try again" can reconnect without a new code. */
  linked?: boolean;
};
type WaClient = {
  initialize(): Promise<void>; destroy(): Promise<void>; logout(): Promise<void>;
  on(ev: string, f: (...a: unknown[]) => void): void;
  getNumberId(n: string): Promise<{ _serialized: string } | null>;
  getChats(): Promise<{ id: { _serialized: string }; name?: string; isGroup?: boolean; participants?: unknown[]; groupMetadata?: { participants?: unknown[] } }[]>;
  sendMessage(to: string, text: string): Promise<unknown>;
  getState(): Promise<unknown>;
  info?: { wid?: { user?: string }; pushname?: string };
};
type Box = { state: BotState; client: WaClient | null; lastSent: number; queue: Promise<unknown> };

const g = globalThis as unknown as { __kantorWa?: Box };
const box: Box = g.__kantorWa ??= { state: { status: "off" }, client: null, lastSent: 0, queue: Promise.resolve() };
const SESSION = join(process.cwd(), "data", "wa-session");
/** The bot's hidden browser. Not the person's own Google Chrome: while a hidden copy of that app runs, a Mac treats Chrome as already open,
 *  so clicking the Chrome icon shows no window. Prefer Puppeteer's separate headless browser; Google Chrome is the last resort. */
function pickChrome() {
  if (process.env.KANTOR_CHROME) return process.env.KANTOR_CHROME;
  const base = join(homedir(), ".cache", "puppeteer", "chrome-headless-shell");
  try {
    for (const v of readdirSync(base).sort().reverse())
      for (const d of readdirSync(join(base, v))) { const exe = join(base, v, d, "chrome-headless-shell"); if (existsSync(exe)) return exe; }
  } catch { /* not installed */ }
  return "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
}
const CHROME = pickChrome();
/** Present the hidden browser as the Chrome version it really is: WhatsApp Web stops fully loading for old versions,
 *  and a fixed number would go stale as the browser is updated. */
const CHROME_MAJOR = CHROME.match(/[-_/](\d{3})\.\d+\.\d+\.\d+/)?.[1] ?? "146";
const USER_AGENT = `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME_MAJOR}.0.0.0 Safari/537.36`;

/** Tell Ara on Telegram once when the link needs her, not again until it has been working in between. */
let alerted = false;
function alertOnce(text: string) {
  if (alerted) return; alerted = true;
  const waiting = readQueue().filter(x => x.status === "waiting").length;
  telegram(`📵 **WhatsApp asisten terputus.** ${text}${waiting ? `\n\n${waiting} pesan terjadwal menunggu dan akan terkirim begitu tersambung lagi.` : ""}`, "Ara")
    .catch(() => {});
}
const GAP_MS = 20_000; // space messages out a little, like a person would

let libError = "";
async function lib(): Promise<{ Client: new (o: object) => WaClient; LocalAuth: new (o: object) => unknown } | null> {
  try {
    const m = await import(/* webpackIgnore: true */ "whatsapp-web.js" as string);
    return (m.default ?? m) as never;
  } catch (e) { libError = String(e instanceof Error ? e.message : e).slice(0, 300); return null; }
}

export async function botState(): Promise<BotState> {
  if (box.state.status === "missing") box.state = { status: "off" };
  if (box.state.status === "off" && !(await lib())) return { status: "missing", error: libError };
  return { ...box.state, linked: hasSession() };
}
export const hasSession = () => existsSync(SESSION);

/** Start the bot. With `phone` (the bot's own number) and no saved login, WhatsApp gives an 8-character pairing code. */
export async function startBot(phone?: string) {
  const pair = phone ? normalizePhone(phone) : null;
  if (box.client && box.state.status !== "error" && !(pair && box.state.status !== "ready")) return box.state;
  const W = await lib();
  if (!W) { box.state = { status: "missing" }; return box.state; }
  // Typing the number and pressing Connect means "link with a new code"; "Try again" (no number) reuses the saved login.
  if (pair && box.state.status !== "ready") {
    if (box.client) { const old = box.client; box.client = null; await old.destroy().catch(() => {}); }
    await new Promise<void>(r => execFile("pkill", ["-f", `user-data-dir=${join(SESSION, "session")}`], () => r()));
    rmSync(SESSION, { recursive: true, force: true });
  }
  if (!pair && !hasSession()) throw new Error("Write the assistant's WhatsApp number first.");
  // A failed start leaves its hidden Chrome running and holding the login folder, so the next start hangs:
  // close the old one first.
  if (box.client) { const old = box.client; box.client = null; await old.destroy().catch(() => {}); }
  await new Promise<void>(r => execFile("pkill", ["-f", `user-data-dir=${join(SESSION, "session")}`], () => r()));
  box.state = { status: "starting", since: new Date().toISOString(), step: "Opening WhatsApp Web…" };
  const client = new W.Client({
    authStrategy: new W.LocalAuth({ dataPath: SESSION }),
    // The library's default identity is Chrome 101 (2022); current WhatsApp Web no longer fully loads for it.
    userAgent: USER_AGENT,
    puppeteer: { headless: true, executablePath: existsSync(CHROME) ? CHROME : undefined, args: ["--no-sandbox"] },
    ...(pair && !hasSession() ? { pairWithPhoneNumber: { phoneNumber: pair, showNotification: true, intervalMs: 180_000 } } : {}),
  });
  box.client = client;
  // whatsapp-web.js asks WhatsApp Web for its connection module as soon as the page reports a version, but newer
  // WhatsApp Web builds load that module a moment later, so the library crashed with "Cannot read properties of null
  // (reading 'Socket')". Wait (up to a minute) for the module before letting the library carry on.
  const lc = client as unknown as { inject: () => Promise<unknown>; pupPage?: { evaluate(js: string): Promise<unknown> } | null };
  const inject = lc.inject.bind(client);
  lc.inject = async () => {
    const until = Date.now() + 60_000;
    while (Date.now() < until) {
      const ok = await lc.pupPage?.evaluate("(() => { try { return !!window.require('WAWebSocketModel')?.Socket } catch { return false } })()").catch(() => false);
      if (ok) break;
      await new Promise(r => setTimeout(r, 500));
    }
    return inject();
  };
  const mine = () => box.client === client;
  const giveUp = async (state: BotState, forgetLogin = false) => {
    if (!mine()) return;
    box.client = null; box.state = state;
    await client.destroy().catch(() => {});
    await new Promise<void>(r => execFile("pkill", ["-f", `user-data-dir=${join(SESSION, "session")}`], () => r()));
    if (forgetLogin) rmSync(SESSION, { recursive: true, force: true });
  };
  // Never wait forever: if WhatsApp isn't ready (or showing a code) after 2 minutes, stop and say so.
  setTimeout(() => {
    if (mine() && box.state.status === "starting") {
      alertOnce("Gagal menyala dalam 2 menit. Kantor akan mencoba lagi sendiri; kalau tetap terputus, buka Virtual Office → WhatsApp contacts → Try again.");
      void giveUp({ status: "error", error: "WhatsApp didn't finish starting within 2 minutes. This usually clears up on a second try: press Try again. If it keeps happening, check this laptop's internet." });
    }
  }, 120_000);
  client.on("loading_screen", (pct) => { if (mine() && box.state.status === "starting") box.state = { ...box.state, step: `Loading chats… ${pct}%` }; });
  client.on("authenticated", () => { if (mine() && box.state.status === "starting") box.state = { ...box.state, step: "Logged in, loading chats…" }; });
  // WhatsApp shows its login screen: the saved login no longer works (the phone removed this linked device,
  // or was offline too long). Waiting won't help, so forget the dead login and ask for a new code.
  client.on("qr", () => {
    if (pair) return;
    console.log("[whatsapp] logged out by WhatsApp, needs linking again");
    alertOnce("WhatsApp mengeluarkan laptop dari nomor asisten. Buka Virtual Office → WhatsApp contacts, ketik nomor asisten, klik Connect, lalu masukkan kodenya di HP asisten (Linked devices → Link with phone number).");
    void giveUp({ status: "off", error: "WhatsApp logged this laptop out of the assistant's number. This happens when the phone removes the linked device, or the phone was offline for a long time. Type the assistant's number below and press Connect to link it again with a new code." }, true);
  });
  client.on("code", c => { box.state = { status: "code", code: String(c), phone: pair ?? undefined }; });
  client.on("ready", () => {
    box.state = { status: "ready", phone: client.info?.wid?.user, name: client.info?.pushname };
    alerted = false;
    console.log("[whatsapp] connected as", client.info?.wid?.user);
  });
  client.on("auth_failure", m => { box.state = { status: "error", error: `WhatsApp refused the login: ${String(m)}` }; });
  client.on("disconnected", r => {
    if (!mine()) return;
    box.state = { status: "off", error: `Disconnected (${String(r)}).` };
    box.client = null; client.destroy().catch(() => {});
  });
  client.initialize().catch(e => {
    if (!mine()) return; // stopped on purpose (cancelled, timed out, or logged out): keep that message
    box.state = { status: "error", error: String(e instanceof Error ? e.message : e).slice(0, 300) };
    box.client = null;
  });
  return box.state;
}

/** Stop a start that is taking too long, keeping the saved login (unlike stopBot). */
export async function cancelStart() {
  const c = box.client; box.client = null;
  if (c) await c.destroy().catch(() => {});
  await new Promise<void>(r => execFile("pkill", ["-f", `user-data-dir=${join(SESSION, "session")}`], () => r()));
  box.state = { status: "off" };
  return botState();
}

/** Unlink the assistant's number from this computer. */
export async function stopBot() {
  const c = box.client; box.client = null;
  if (c) { await c.logout().catch(() => {}); await c.destroy().catch(() => {}); }
  rmSync(SESSION, { recursive: true, force: true });
  box.state = { status: "off" };
}

/** The hidden WhatsApp Web page reloaded or closed under us (after sleep or a WhatsApp update): the login is fine, the page isn't. */
const pageGone = (e: unknown) => /detached Frame|Target closed|Session closed|Execution context was destroyed|Protocol error|page has been closed/i.test(String(e instanceof Error ? e.message : e));

/** Throw away the dead page and reconnect with the saved login; resolves once WhatsApp is ready again. */
async function reconnect() {
  const old = box.client; box.client = null;
  box.state = { status: "off" };
  if (old) await old.destroy().catch(() => {});
  // The bot's own hidden Chrome can outlive a broken connection and keep the login folder locked: close just that one.
  await new Promise<void>(r => execFile("pkill", ["-f", `user-data-dir=${join(SESSION, "session")}`], () => r()));
  await new Promise(r => setTimeout(r, 2000));
  console.log("[whatsapp] page was gone, reconnecting");
  await startBot();
  const until = Date.now() + 90_000;
  while (Date.now() < until) {
    if (box.state.status === "ready") return;
    if (box.state.status === "error" || box.state.status === "code") break;
    await new Promise(r => setTimeout(r, 1000));
  }
  throw new Error("The assistant's WhatsApp lost its connection and couldn't reconnect. Open WhatsApp contacts to check it.");
}

/** The WhatsApp groups the assistant's number is in. */
export async function botGroups() {
  const c = box.client;
  if (!c || box.state.status !== "ready") throw new Error("The assistant's WhatsApp isn't connected.");
  // Read groups straight from WhatsApp Web's chat list. The library's getChats() breaks on current WhatsApp Web
  // builds (it failed with a one-letter error, "r"), so it is only the fallback.
  const page = (c as unknown as { pupPage?: { evaluate<T>(f: () => T): Promise<T> } | null }).pupPage;
  type G = { id: string; name: string; size: number };
  const direct = await page?.evaluate((): G[] | null => {
    try {
      const w = window as unknown as { require(m: string): { Chat: { getModelsArray(): { id?: { server?: string; _serialized: string }; formattedTitle?: string; name?: string; groupMetadata?: { participants?: { length: number } } }[] } } };
      return w.require("WAWebCollections").Chat.getModelsArray().filter(ch => ch.id?.server === "g.us")
        .map(ch => ({ id: ch.id!._serialized, name: ch.formattedTitle || ch.name || "Group", size: ch.groupMetadata?.participants?.length ?? 0 }));
    } catch { return null; }
  }).catch(() => null);
  const list: G[] = direct ?? (await c.getChats()).filter(x => x.isGroup)
    .map(x => ({ id: x.id._serialized, name: x.name ?? "Group", size: (x.groupMetadata?.participants ?? x.participants ?? []).length }));
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

/** Send one message from the assistant's number. Messages go out one at a time, at least 20 seconds apart. */
export function botSend(phone: string, text: string) {
  const once = async () => {
    const c = box.client;
    if (!c || box.state.status !== "ready") throw new Error("The assistant's WhatsApp isn't connected.");
    const to = normalizeTarget(phone);
    if (!to) throw new Error("That phone number doesn't look right.");
    let chat: string;
    if (isGroup(to)) {
      const g = (await c.getChats()).find(x => x.isGroup && x.id._serialized === to);
      if (!g) throw new Error("The assistant's number isn't in that WhatsApp group (anymore). Add it to the group first.");
      chat = to;
    } else {
      const id = await c.getNumberId(to);
      if (!id) throw new Error(`+${to} isn't on WhatsApp.`);
      chat = id._serialized;
    }
    const wait = box.lastSent + GAP_MS - Date.now();
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    await c.sendMessage(chat, text);
    box.lastSent = Date.now();
    return { at: new Date().toISOString() };
  };
  const run = async () => {
    try { return await once(); } catch (e) {
      if (!pageGone(e) && box.state.status === "ready") throw e;
      // The page died (or the bot dropped): reconnect once and try again.
      if (!hasSession()) throw e;
      await reconnect();
      return once();
    }
  };
  const p = box.queue.then(run, run);
  box.queue = p.catch(() => {});
  return p;
}

/** On app start: reconnect if the assistant's number was linked before, then keep an eye on it. */
export async function autoStartBot() {
  if (hasSession() && (await lib())) await startBot().catch(e => console.warn("[whatsapp]", String(e).slice(0, 200)));
  watchBot();
}

/** Every 5 minutes: if the link quietly died (laptop slept, WhatsApp Web reloaded, a start failed), reconnect with the
 *  saved login. A logged-out number can't be fixed here: that one needs Ara, and she gets a Telegram message. */
function watchBot() {
  const gg = globalThis as unknown as { __kantorWaWatch?: ReturnType<typeof setInterval> };
  if (gg.__kantorWaWatch) return;
  gg.__kantorWaWatch = setInterval(async () => {
    try {
      if (box.state.status === "ready" && box.client) {
        const c = box.client;
        const ok = await Promise.race([c.getState().then(st => st === "CONNECTED"), new Promise<boolean>(r => setTimeout(() => r(false), 30_000))]).catch(() => false);
        if (ok || box.client !== c) return;
        console.log("[whatsapp] health check failed, reconnecting");
        await reconnect().catch(() => {});
      } else if ((box.state.status === "off" || box.state.status === "error") && !box.client && hasSession()) {
        console.log("[whatsapp] not connected, trying the saved login again");
        await startBot().catch(() => {});
      }
    } catch { /* next round */ }
  }, 5 * 60_000);
}

// ---- Scheduled messages: approved now, sent at a set time (data/wa-queue.json) ----
/** `trigger`: approved in advance, sent as soon as that task is done (instead of at a time). */
export type Trigger = { issueId: string; ws: string; title: string };
export type Queued = { id: string; phone: string; name: string; text: string; at: string; status: "waiting" | "sent" | "failed" | "cancelled"; error?: string; sentAt?: string; trigger?: Trigger };
const QUEUE = join(process.cwd(), "data", "wa-queue.json");
const readQueue = (): Queued[] => { try { return JSON.parse(readFileSync(QUEUE, "utf8")); } catch { return []; } };
const writeQueue = (q: Queued[]) => {
  mkdirSync(join(process.cwd(), "data"), { recursive: true });
  const weekAgo = Date.now() - 7 * 864e5; // keep sent/failed ones for a week
  writeFileSync(QUEUE, JSON.stringify(q.filter(x => x.status === "waiting" || Date.parse(x.sentAt ?? x.at) > weekAgo), null, 2));
};
export const listQueue = () => readQueue().filter(x => x.status !== "cancelled").sort((a, b) => a.at.localeCompare(b.at));

export function scheduleSend(phone: string, name: string, text: string, at: Date, trigger?: Trigger) {
  const to = normalizeTarget(phone);
  if (!to) throw new Error("That phone number doesn't look right.");
  if (!trigger && at.getTime() < Date.now() - 60_000) throw new Error("That time has already passed.");
  // Approving the same message for the same task twice keeps one.
  const dup = trigger && readQueue().find(x => x.status === "waiting" && x.trigger?.issueId === trigger.issueId && x.phone === to && x.text === text);
  if (dup) return dup;
  const item: Queued = { id: randomUUID(), phone: to, name, text, at: at.toISOString(), status: "waiting", ...(trigger ? { trigger } : {}) };
  writeQueue([...readQueue(), item]);
  return item;
}
export function cancelQueued(id: string) {
  const q = readQueue();
  const it = q.find(x => x.id === id);
  if (!it || it.status !== "waiting") throw new Error("That message isn't waiting any more.");
  it.status = "cancelled"; writeQueue(q);
}

let running = false;
/** Send the scheduled messages whose time has come (runs every minute while the app is open). */
export async function runDueSends() {
  if (running || box.state.status !== "ready") return;
  running = true;
  try {
    // Messages approved for "when this task is done": look up each task once.
    const status = new Map<string, string>();
    for (const it of readQueue().filter(x => x.status === "waiting" && x.trigger)) {
      const t = it.trigger!;
      if (status.has(t.issueId)) continue;
      try {
        const ws = await workspace(t.ws);
        const i = await call_<{ status: string }>("GET", `/api/issues/${t.issueId}`, ws.id);
        status.set(t.issueId, i.status);
      } catch (e) { if (/→ 404/.test(String(e))) status.set(t.issueId, "deleted"); }
    }
    const gone = readQueue().filter(x => x.status === "waiting" && x.trigger && ["cancelled", "deleted"].includes(status.get(x.trigger.issueId) ?? ""));
    if (gone.length) {
      const q = readQueue();
      for (const g2 of gone) { const cur = q.find(x => x.id === g2.id); if (cur) Object.assign(cur, { status: "cancelled", error: "The task was cancelled, so the message wasn't sent.", sentAt: new Date().toISOString() }); }
      writeQueue(q);
    }
    const due = (x: Queued) => x.status === "waiting" && (x.trigger ? status.get(x.trigger.issueId) === "done" : Date.parse(x.at) <= Date.now());
    for (const it of readQueue().filter(due)) {
      let r: Partial<Queued>;
      try { await botSend(it.phone, it.text); r = { status: "sent", sentAt: new Date().toISOString() }; }
      catch (e) { r = { status: "failed", error: String(e instanceof Error ? e.message : e).slice(0, 200), sentAt: new Date().toISOString() }; }
      const q = readQueue(); const cur = q.find(x => x.id === it.id);
      if (cur && cur.status === "waiting") { Object.assign(cur, r); writeQueue(q); }
      console.log("[whatsapp]", r.status, "to", it.name || it.phone);
    }
  } finally { running = false; }
}

// Check for scheduled messages every minute, once per server (started when this module first loads).
// It also checks the hidden WhatsApp page is still alive, and reconnects before anyone presses Approve & send.
async function keepAlive() {
  const c = box.client;
  if (!c || box.state.status !== "ready") return;
  try { await Promise.race([c.getState(), new Promise((_, no) => setTimeout(() => no(new Error("Session closed (no answer)")), 20_000))]); }
  catch (e) {
    if (!pageGone(e)) return;
    const p = box.queue.then(reconnect);
    box.queue = p.catch(err => console.warn("[whatsapp]", String(err).slice(0, 200)));
    await box.queue;
  }
}
const timers = globalThis as unknown as { __kantorWaTimer?: ReturnType<typeof setInterval> };
if (timers.__kantorWaTimer) clearInterval(timers.__kantorWaTimer);
timers.__kantorWaTimer = setInterval(() => { keepAlive().then(runDueSends).catch(e => console.warn("[whatsapp]", String(e).slice(0, 200))); }, 60_000);
