// Starts the office so an iPad (or any other device) can open it too, protected by an access key.
//   npm run ipad      (the "Buka Kantor untuk iPad" launchers run this after preparing the app)
// The key is made once and kept in data/akses-ipad.txt on this laptop. Delete that file to make a new one;
// devices that used the old key will then ask for the new one.
import { randomInt } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 3456;
const LOCAL = `http://127.0.0.1:${PORT}`;
const KEY_FILE = join(ROOT, "data", "akses-ipad.txt");

function accessKey() {
  if (existsSync(KEY_FILE)) {
    const k = readFileSync(KEY_FILE, "utf8").trim();
    if (k.replace(/[^a-z0-9]/gi, "").length >= 12) return k;
  }
  // No look-alike letters (0/o, 1/l/i), so it's easy to type on an iPad.
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  const raw = Array.from({ length: 12 }, () => abc[randomInt(abc.length)]).join("");
  const k = raw.match(/.{4}/g).join("-");
  mkdirSync(dirname(KEY_FILE), { recursive: true });
  writeFileSync(KEY_FILE, k + "\n", { mode: 0o600 });
  return k;
}

/** This laptop's addresses another device can reach: home/office Wi-Fi, and Tailscale if it's installed. */
function addresses() {
  const out = [];
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list ?? []) {
      if (a.family !== "IPv4" || a.internal || a.address.startsWith("169.254.")) continue;
      const [x, y] = a.address.split(".").map(Number);
      out.push({ ip: a.address, tailscale: x === 100 && y >= 64 && y <= 127 });
    }
  }
  return out;
}

function openBrowser(url) {
  const cmd = process.platform === "darwin" ? ["open", [url]] : process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : ["xdg-open", [url]];
  try {
    const p = spawn(cmd[0], cmd[1], { stdio: "ignore", detached: true });
    p.on("error", () => console.log(`Buka di browser laptop ini: ${url}`));
    p.unref();
  } catch { console.log(`Buka di browser laptop ini: ${url}`); }
}

async function running() {
  try { return (await fetch(`${LOCAL}/api/ipad`, { signal: AbortSignal.timeout(2000) })).status; } catch { return 0; }
}

const sh = (cmd, args) => { try { return execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return ""; } };

/** The programs listening on the office port, with the "next" parents that started them (npm run dev, next dev). */
function holders() {
  const out = [];
  if (process.platform === "win32") {
    const pids = new Set(sh("netstat", ["-ano", "-p", "TCP"]).split(/\r?\n/)
      .filter(l => /LISTENING/.test(l) && new RegExp(`:${PORT}\\s`).test(l)).map(l => l.trim().split(/\s+/).pop()));
    for (const pid of pids) {
      const name = (sh("tasklist", ["/FI", `PID eq ${pid}`, "/FO", "CSV", "/NH"]).split(",")[0] || "").replace(/"/g, "");
      if (pid && pid !== "0") out.push({ pid: Number(pid), cmd: name || "?" });
    }
    return out;
  }
  const seen = new Set();
  for (const pid of sh("lsof", ["-nP", `-iTCP:${PORT}`, "-sTCP:LISTEN", "-t"]).split(/\s+/).filter(Boolean).map(Number)) {
    let p = pid;
    for (let depth = 0; p > 1 && depth < 4 && !seen.has(p); depth++) {
      const [ppid, ...rest] = sh("ps", ["-o", "ppid=,command=", "-p", String(p)]).trim().split(/\s+/);
      const cmd = rest.join(" ");
      if (!cmd || (depth > 0 && !/next|npm/.test(cmd))) break;
      seen.add(p); out.push({ pid: p, cmd });
      p = Number(ppid);
    }
  }
  return out;
}

async function ask(q) {
  if (!process.stdin.isTTY) return false;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const a = (await rl.question(q)).trim().toLowerCase();
  rl.close();
  return a === "" || a === "y" || a === "ya";
}

/** Something else answers on the office port (the normal office, or `npm run dev`): offer to stop it. */
async function freePort() {
  const hs = holders();
  console.log("Kantor sedang berjalan dalam mode biasa (hanya untuk laptop ini), jadi mode iPad belum bisa dinyalakan.");
  if (hs.length) {
    console.log("Program yang memakainya:");
    for (const h of hs) console.log(`   [${h.pid}] ${h.cmd.length > 110 ? h.cmd.slice(0, 107) + "…" : h.cmd}`);
  }
  const ours = hs.length > 0 && hs.every(h => /node|next|npm/i.test(h.cmd));
  if (!ours) {
    console.log("❌ Tutup dulu jendela “Buka Kantor” (atau Terminal yang menjalankan npm run dev), lalu klik “Buka Kantor untuk iPad” lagi.");
    return false;
  }
  if (!(await ask("Matikan kantor yang lama itu sekarang dan lanjut ke mode iPad? [Y/n] "))) return false;
  for (const h of hs) {
    try {
      if (process.platform === "win32") sh("taskkill", ["/PID", String(h.pid), "/T", "/F"]);
      else process.kill(h.pid, "SIGTERM");
    } catch { /* already gone */ }
  }
  for (let i = 0; i < 15 && (await running()); i++) await new Promise(r => setTimeout(r, 1000));
  if (await running()) {
    console.log("❌ Kantor lama menyala lagi sendiri. Mungkin ada aplikasi yang menyalakannya otomatis; tutup aplikasi itu dulu.");
    for (const h of holders()) console.log(`   [${h.pid}] ${h.cmd}`);
    return false;
  }
  console.log("✓ Kantor lama sudah dimatikan.");
  return true;
}

const key = accessKey();
const withKey = (base) => `${base}/?kunci=${encodeURIComponent(key)}`;

const status = await running();
if (status === 401) {
  console.log("Kantor sudah berjalan dalam mode iPad. Membuka browser…");
  openBrowser(withKey(LOCAL));
  process.exit(process.argv.includes("--cek") ? 10 : 0);
}
if (status && !(await freePort())) process.exit(1);
// --cek: only make sure the port is free (the launchers then update, install and build before starting).
if (process.argv.includes("--cek")) process.exit(0);

if (!existsSync(join(ROOT, ".next", "BUILD_ID"))) {
  console.log("Menyiapkan app (sekitar 1 menit)…");
  const b = spawnSync(process.platform === "win32" ? "npm.cmd" : "npm", ["run", "build", "--silent"], { cwd: ROOT, stdio: "inherit", shell: process.platform === "win32" });
  if (b.status !== 0) process.exit(b.status ?? 1);
}

const next = spawn(process.execPath, [join(ROOT, "node_modules", "next", "dist", "bin", "next"), "start", "-H", "0.0.0.0", "-p", String(PORT)], {
  cwd: ROOT, stdio: ["ignore", "ignore", "inherit"],
  env: { ...process.env, KANTOR_ACCESS_KEY: key, KANTOR_PORT: String(PORT) },
});
for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(sig, () => { next.kill(sig); process.exit(0); });
next.on("exit", code => process.exit(code ?? 0));

for (let i = 0; i < 60 && (await running()) !== 401; i++) await new Promise(r => setTimeout(r, 1000));
if ((await running()) !== 401) {
  // Another server took 127.0.0.1:3456 next to ours (e.g. `npm run dev`): this laptop and the iPad would each see a different office.
  console.log("⚠️  Ada kantor lain yang juga menyala di laptop ini (mis. npm run dev atau preview di aplikasi Claude),");
  console.log("   sehingga laptop dan iPad melihat kantor yang berbeda. Matikan yang ini dulu, lalu buka launcher lagi:");
  for (const h of holders()) console.log(`   [${h.pid}] ${h.cmd.length > 110 ? h.cmd.slice(0, 107) + "…" : h.cmd}`);
}

const list = addresses();
const wifi = list.filter(a => !a.tailscale), ts = list.filter(a => a.tailscale);
console.log("");
console.log("🏢 Kantor Virtual · mode iPad");
console.log("");
console.log("Di iPad, buka Safari lalu ketik salah satu alamat ini:");
for (const a of wifi) console.log(`   http://${a.ip}:${PORT}        (Wi-Fi yang sama dengan laptop)`);
for (const a of ts) console.log(`   http://${a.ip}:${PORT}        (Tailscale, bisa dari mana saja)`);
if (!list.length) console.log("   (laptop belum tersambung ke Wi-Fi)");
console.log("");
console.log(`Kunci akses:  ${key}`);
console.log("Atau lebih cepat: di kantor yang terbuka di laptop, klik “Open on iPad” lalu pindai QR-nya dengan kamera iPad.");
console.log("");
console.log("Tips:");
console.log("  • Kalau Mac bertanya “izinkan node menerima koneksi?”, pilih Allow.");
console.log("  • Di iPad: tombol Share → “Add to Home Screen” supaya kantor punya ikon sendiri.");
console.log("  • Laptop harus tetap menyala dan tidak tidur (layar boleh mati, tutup laptop jangan).");
console.log("");
console.log("Biarkan jendela ini terbuka selama memakai kantor. Tutup jendela ini untuk mematikan kantor.");
openBrowser(withKey(LOCAL));
