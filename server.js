"use strict";

const express = require("express");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const dns = require("node:dns").promises;
const net = require("node:net");
const sharp = require("sharp");

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);

const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || "0.0.0.0";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "Kondangan";
const DEMO_API_KEY = process.env.DEMO_API_KEY || "";
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "apikeys.json");
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_NAME_LENGTH = 60;
const MAX_TIME_LENGTH = 30;

fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(DB_FILE)) {
  fs.writeFileSync(DB_FILE, JSON.stringify({ users: [] }, null, 2), { mode: 0o600 });
}

app.use(express.json({ limit: "16kb" }));
app.use(express.static(path.join(__dirname, "public"), { extensions: ["html"] }));

function readDb() {
  try {
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
    if (!parsed || !Array.isArray(parsed.users)) throw new Error("Format database salah");
    return parsed;
  } catch (err) {
    console.error("Database error:", err.message);
    throw new Error("Database API Key tidak dapat dibaca");
  }
}

function writeDb(db) {
  const temp = DB_FILE + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(db, null, 2), { mode: 0o600 });
  fs.renameSync(temp, DB_FILE);
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function safeEqual(a, b) {
  const aa = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}

function adminAuth(req, res, next) {
  if (!ADMIN_PASSWORD) {
    return res.status(503).json({
      success: false,
      message: "ADMIN_PASSWORD belum diatur pada environment hosting."
    });
  }
  const supplied = req.get("x-admin-password") || "";
  if (!safeEqual(supplied, ADMIN_PASSWORD)) {
    return res.status(401).json({ success: false, message: "Password admin salah." });
  }
  next();
}

function getApiKey(req) {
  return req.get("x-api-key") || req.query.key || "";
}

function requireApiKey(req, res, next) {
  const supplied = getApiKey(req);
  if (!supplied) {
    return res.status(401).json({ success: false, message: "API Key diperlukan." });
  }

  if (DEMO_API_KEY && safeEqual(supplied, DEMO_API_KEY)) {
    req.apiOwner = "Demo";
    return next();
  }

  let db;
  try {
    db = readDb();
  } catch {
    return res.status(500).json({ success: false, message: "Database sedang bermasalah." });
  }

  const hash = sha256(supplied);
  const user = db.users.find(item => item.keyHash === hash && !item.revoked);
  if (!user) {
    return res.status(403).json({ success: false, message: "API Key tidak valid atau sudah dicabut." });
  }

  req.apiOwner = user.username;
  req.apiUserId = user.id;
  next();
}

// Reject local/private destinations to reduce SSRF risk.
// Only HTTPS image URLs are accepted. Redirects are disabled.
function isPrivateAddress(address) {
  const version = net.isIP(address);
  if (version === 4) {
    const p = address.split(".").map(Number);
    return p[0] === 0 || p[0] === 10 || p[0] === 127 ||
      (p[0] === 169 && p[1] === 254) ||
      (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
      (p[0] === 192 && p[1] === 168) ||
      (p[0] === 100 && p[1] >= 64 && p[1] <= 127) ||
      p[0] >= 224;
  }
  if (version === 6) {
    const a = address.toLowerCase();
    return a === "::1" || a === "::" || a.startsWith("fc") ||
      a.startsWith("fd") || a.startsWith("fe80:") ||
      a.startsWith("::ffff:127.") || a.startsWith("::ffff:10.");
  }
  return true;
}

async function validatePublicHttpsUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("URL foto tidak valid.");
  }

  if (url.protocol !== "https:") throw new Error("URL foto harus menggunakan HTTPS.");
  if (url.username || url.password) throw new Error("URL dengan username/password tidak diizinkan.");
  if (url.port && url.port !== "443") throw new Error("Port URL tidak diizinkan.");

  const hostname = url.hostname.toLowerCase();
  if (hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".local")) {
    throw new Error("Host lokal tidak diizinkan.");
  }

  const records = await dns.lookup(hostname, { all: true, verbatim: true });
  if (!records.length || records.some(record => isPrivateAddress(record.address))) {
    throw new Error("Alamat IP privat atau lokal tidak diizinkan.");
  }
  return url;
}

async function downloadImage(rawUrl) {
  const url = await validatePublicHttpsUrl(rawUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch(url, {
      method: "GET",
      redirect: "error",
      signal: controller.signal,
      headers: { "User-Agent": "MAX-XTREEM-API/1.0" }
    });

    if (!response.ok) throw new Error("Gagal mengambil foto (HTTP " + response.status + ").");

    const type = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"].includes(type)) {
      throw new Error("URL tidak mengarah ke format gambar yang didukung.");
    }

    const declaredSize = Number(response.headers.get("content-length") || 0);
    if (declaredSize > MAX_IMAGE_BYTES) throw new Error("Ukuran foto maksimal 8 MB.");

    const reader = response.body.getReader();
    const chunks = [];
    let total = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_IMAGE_BYTES) {
        await reader.cancel();
        throw new Error("Ukuran foto maksimal 8 MB.");
      }
      chunks.push(Buffer.from(value));
    }

    if (!total) throw new Error("File gambar kosong.");
    return Buffer.concat(chunks, total);
  } finally {
    clearTimeout(timer);
  }
}

function escapeXml(value) {
  return String(value).replace(/[<>&"']/g, char => ({
    "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;"
  }[char]));
}

function fitText(text, maxChars) {
  const chars = Array.from(text);
  return chars.length > maxChars ? chars.slice(0, maxChars - 1).join("") + "…" : text;
}

async function makeFakeCall(photoUrl, name, duration) {
  const photoBuffer = await downloadImage(photoUrl);

  const avatar = await sharp(photoBuffer, { limitInputPixels: 20_000_000 })
    .rotate()
    .resize(320, 320, { fit: "cover", position: "centre" })
    .png()
    .toBuffer();

  const circleMask = Buffer.from(
    `<svg width="320" height="320"><circle cx="160" cy="160" r="160" fill="white"/></svg>`
  );

  const circularAvatar = await sharp(avatar)
    .composite([{ input: circleMask, blend: "dest-in" }])
    .png()
    .toBuffer();

  const safeName = escapeXml(fitText(name.trim(), 28));
  const safeDuration = escapeXml(fitText(duration.trim(), 22));

  const backgroundSvg = Buffer.from(`
    <svg width="720" height="1280" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#101b36"/>
          <stop offset="0.55" stop-color="#080d19"/>
          <stop offset="1" stop-color="#182a43"/>
        </linearGradient>
        <radialGradient id="glow">
          <stop offset="0" stop-color="#244c75" stop-opacity=".8"/>
          <stop offset="1" stop-color="#080d19" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="720" height="1280" fill="url(#bg)"/>
      <circle cx="360" cy="600" r="440" fill="url(#glow)"/>
      <circle cx="360" cy="635" r="174" fill="none" stroke="#ffffff" stroke-opacity=".18" stroke-width="3"/>
      <text x="360" y="1050" text-anchor="middle" font-family="Arial" font-size="25" fill="#c8d2df">Panggilan masuk</text>
      <text x="360" y="1120" text-anchor="middle" font-family="Arial" font-size="22" fill="#9ba9bd">MAX-X'TREEM</text>
    </svg>
  `);

  const textSvg = Buffer.from(`
    <svg width="720" height="1280" xmlns="http://www.w3.org/2000/svg">
      <text x="360" y="150" text-anchor="middle"
        font-family="Arial,sans-serif" font-size="40" font-weight="bold"
        fill="#ffffff">${safeName}</text>
      <text x="360" y="200" text-anchor="middle"
        font-family="Arial,sans-serif" font-size="30"
        fill="#d1d1d1">${safeDuration}</text>
    </svg>
  `);

  return sharp(backgroundSvg)
    .composite([
      { input: circularAvatar, left: 200, top: 475 },
      { input: textSvg, left: 0, top: 0 }
    ])
    .png()
    .toBuffer();
}

// Basic health endpoint
app.get("/health", (req, res) => {
  res.json({ success: true, name: "MAX-X'TREEM API", status: "online" });
});

// Admin: create user API key. The raw key is shown only once.
app.post("/admin/create", adminAuth, (req, res) => {
  const username = String(req.body.username || "").trim();
  if (!username || username.length > MAX_NAME_LENGTH) {
    return res.status(400).json({ success: false, message: "Nama user wajib diisi (maksimal 60 karakter)." });
  }

  const db = readDb();
  const id = crypto.randomUUID();
  const apiKey = "MAX-" + crypto.randomBytes(32).toString("hex");

  db.users.push({
    id,
    username,
    keyHash: sha256(apiKey),
    createdAt: new Date().toISOString(),
    revoked: false
  });
  writeDb(db);

  res.json({
    success: true,
    message: "API Key berhasil dibuat. Simpan sekarang, key tidak ditampilkan lagi.",
    user: { id, username, apiKey, createdAt: new Date().toISOString() }
  });
});

// Admin: list users (never return key hashes)
app.get("/admin/users", adminAuth, (req, res) => {
  const db = readDb();
  res.json({
    success: true,
    users: db.users.map(({ id, username, createdAt, revoked }) => ({
      id, username, createdAt, revoked
    }))
  });
});

// Admin: revoke key
app.post("/admin/revoke", adminAuth, (req, res) => {
  const id = String(req.body.id || "");
  const db = readDb();
  const user = db.users.find(item => item.id === id);
  if (!user) return res.status(404).json({ success: false, message: "User tidak ditemukan." });
  user.revoked = true;
  writeDb(db);
  res.json({ success: true, message: "API Key berhasil dicabut." });
});

// Admin: delete user
app.post("/admin/delete", adminAuth, (req, res) => {
  const id = String(req.body.id || "");
  const db = readDb();
  const before = db.users.length;
  db.users = db.users.filter(item => item.id !== id);
  if (db.users.length === before) return res.status(404).json({ success: false, message: "User tidak ditemukan." });
  writeDb(db);
  res.json({ success: true, message: "User berhasil dihapus." });
});

// Verify API key
app.get("/api/test", requireApiKey, (req, res) => {
  res.json({
    success: true,
    owner: req.apiOwner,
    message: "API Key valid.",
    timestamp: new Date().toISOString()
  });
});

// Fake Call image API: GET /fakecall?url=...&nama=...&waktu=...&key=...
app.get("/fakecall", requireApiKey, async (req, res) => {
  try {
    const photoUrl = String(req.query.url || "");
    const name = String(req.query.nama || "");
    const duration = String(req.query.waktu || "");

    if (!photoUrl || !name.trim() || !duration.trim()) {
      return res.status(400).json({
        success: false,
        message: "Parameter wajib: url, nama, waktu. API key melalui header x-api-key atau query key."
      });
    }
    if (photoUrl.length > 2048 || name.length > MAX_NAME_LENGTH || duration.length > MAX_TIME_LENGTH) {
      return res.status(400).json({ success: false, message: "Ada parameter yang terlalu panjang." });
    }

    console.log(`[FAKECALL] Request dari ${req.apiOwner}: ${name}`);
    const png = await makeFakeCall(photoUrl, name, duration);

    res.set({
      "Content-Type": "image/png",
      "Content-Length": String(png.length),
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    });
    res.send(png);
  } catch (err) {
    console.error("[FAKECALL ERROR]", err.message);
    res.status(400).json({ success: false, message: err.message || "Gagal membuat gambar." });
  }
});

app.use((req, res) => {
  res.status(404).json({ success: false, message: "Endpoint tidak ditemukan." });
});

app.listen(PORT, HOST, () => {
  console.log("");
  console.log("======================================");
  console.log("       MAX-X'TREEM API ONLINE");
  console.log("======================================");
  console.log(` SERVER  : http://${HOST}:${PORT}`);
  console.log(` HEALTH  : http://localhost:${PORT}/health`);
  console.log(" FAKECALL: /fakecall");
  console.log(` STORAGE : ${DATA_DIR}`);
  console.log(` DEMO KEY: ${DEMO_API_KEY ? "enabled" : "disabled"}`);
  console.log("======================================");
});
