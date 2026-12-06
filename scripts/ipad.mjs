// Starts the office so an iPad (or any other device) can open it too, protected by an access key.
//   npm run ipad      (the "Buka Kantor untuk iPad" launchers run this after preparing the app)
// The key is made once and kept in data/akses-ipad.txt on this laptop. Delete that file to make a new one;
// devices that used the old key will then ask for the new one.
import { randomInt } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { spawn, spawnSync } from "node:child_process";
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

const key = accessKey();
const withKey = (base) => `${base}/?kunci=${encodeURIComponent(key)}`;

const status = await running();
if (status === 401) {
  console.log("Kantor sudah berjalan dalam mode iPad. Membuka browser…");
  openBrowser(withKey(LOCAL));
  process.exit(0);
}
if (status) {
  console.log("❌ Kantor sedang berjalan dalam mode biasa (hanya untuk laptop ini).");
  console.log("   Tutup dulu jendela “Buka Kantor”, lalu klik “Buka Kantor untuk iPad” lagi.");
  process.exit(1);
}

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
