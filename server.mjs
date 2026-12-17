import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { extname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Readable } from "node:stream";
import { handleRoom } from "./lib/room.mjs";
import { documentHTML } from "./lib/shell.mjs";

// Single-process hosting. A restart discards transient sessions and lobby keys.
const sqlite = new DatabaseSync(":memory:");
sqlite.exec(readFileSync(new URL("./drizzle/0000_minor_silk_fever.sql", import.meta.url), "utf8"));
const statements = new Map();
const db = {
  prepare(query) {
    if (!statements.has(query)) statements.set(query, sqlite.prepare(query));
    const stmt = statements.get(query);
    return {
      bind(...args) {
        return { first: () => stmt.get(...args) ?? null, run: () => stmt.run(...args) };
      },
    };
  },
};

const mime = {
  ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".html": "text/html; charset=utf-8",
  ".webmanifest": "application/manifest+json", ".json": "application/json",
  ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".ico": "image/x-icon",
  ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8", ".mp3": "audio/mpeg", ".ogg": "audio/ogg",
};

// Cache this small asset bundle once. No user-supplied path reaches the filesystem.
const assets = new Map();
function add(path, type, body) {
  const etag = '"' + createHash("sha256").update(body).digest("base64url") + '"';
  assets.set(path, { type, body, etag });
}
function loadAssets(dir, prefix = "") {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const file = join(dir, entry.name);
    const path = prefix + "/" + entry.name;
    if (entry.isDirectory()) loadAssets(file, path);
    if (entry.isFile()) add(path, mime[extname(file).toLowerCase()] || "application/octet-stream", readFileSync(file));
  }
}
loadAssets(fileURLToPath(new URL("./public/", import.meta.url)));
add("/", mime[".html"], Buffer.from(documentHTML));
assets.set("/index.html", assets.get("/"));

export async function serve(req, res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  try {
    let path;
    try { path = decodeURIComponent(new URL(req.url, "http://localhost").pathname); }
    catch { return res.writeHead(400).end(); }
    if (path === "/api/room") {
      if (req.method !== "POST") return res.writeHead(405, { Allow: "POST" }).end();
      const request = new Request("http://localhost/api/room", {
        method: "POST", headers: req.headers, body: Readable.toWeb(req), duplex: "half",
      });
      const reply = await handleRoom(request, db);
      const body = Buffer.from(await reply.arrayBuffer());
      return res.writeHead(reply.status, Object.fromEntries(reply.headers)).end(body);
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      return res.writeHead(405, { Allow: "GET, HEAD" }).end();
    }
    const asset = assets.get(path);
    if (!asset) return res.writeHead(404).end();
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("ETag", asset.etag);
    if (req.headers["if-none-match"] === asset.etag) return res.writeHead(304).end();
    res.writeHead(200, { "Content-Type": asset.type, "Content-Length": asset.body.length });
    res.end(req.method === "HEAD" ? undefined : asset.body);
  } catch {
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || "0.0.0.0";
  createServer({ requestTimeout: 15000 }, serve).listen(port, host, () => {
    console.log("KAGE  http://localhost:" + port);
  });
}
