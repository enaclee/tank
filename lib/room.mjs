// The same handler runs on a D1 binding and on a SQLite adapter in tests.
// The bearer key is sent only to its own player. Player data is never queried by room code alone.
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const roomLifetime = 180_000;
const maxBody = 24 * 1024;
const encoder = new TextEncoder();
const roomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => alphabet[b & 31]).join("");
async function digest(key) {
  const bytes = await crypto.subtle.digest("SHA-256", encoder.encode(key));
  return Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, "0")).join("");
}

function respond(status, payload) {
  return Response.json(payload, { status, headers: { "Cache-Control": "private, no-store" } });
}

async function parseBody(request) {
  if (Number(request.headers.get("content-length")) > maxBody || !request.body) return null;
  const reader = request.body.getReader();
  const utf8 = new TextDecoder("utf-8", { fatal: true });
  let size = 0, text = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBody) {
      await reader.cancel();
      return null;
    }
    text += utf8.decode(value, { stream: true });
  }
  return JSON.parse(text + utf8.decode());
}

function isDescription(value) {
  if (typeof value !== "string" || value.length > 8192 || !value.startsWith("v=0")) return false;
  const media = value.split(/\r?\n/).filter(line => line.startsWith("m="));
  return media.length === 1 && media[0].startsWith("m=application ");
}

export async function handleRoom(request, db) {
  if (request.method !== "POST") return respond(405, { error: "method" });
  if (request.headers.get("sec-fetch-site") === "cross-site" ||
      !/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") || "")) {
    return respond(403, { error: "origin" });
  }
  const msg = await parseBody(request).catch(() => null);
  const invalid = () => respond(400, { error: "invalid" });
  const closed = () => respond(410, { error: "closed" });
  if (!msg || typeof msg !== "object") return invalid();
  const { op, code, key, side, frame, sdp } = msg;
  const now = Date.now();
  const cutoff = now - roomLifetime;
  const until = now + roomLifetime;
  const codeValid = typeof code === "string" && /^[A-HJ-NP-Z2-9]{6}$/.test(code);
  if (op !== "create" && !codeValid) return invalid();

  try {
    if (op === "create") {
      // Bounded garbage collection. Expired codes are unusable even before the next cleanup.
      await db.prepare(`DELETE FROM duel_rooms WHERE code IN
        (SELECT code FROM duel_rooms WHERE expires <= ? ORDER BY expires LIMIT 32)`).bind(now).run();
      const token = crypto.randomUUID();
      const hash = await digest(token);
      for (let attempt = 0; attempt < 4; attempt++) {
        const name = roomCode();
        const saved = await db.prepare(`INSERT OR IGNORE INTO duel_rooms
          (code, host_key, host_seen, expires) VALUES (?, ?, ?, ?) RETURNING code`)
          .bind(name, hash, now, until).first();
        if (saved) return respond(201, { code: name, key: token, side: 0 });
      }
      return respond(503, { error: "busy" });
    }

    if (op === "join") {
      // The compare-and-set claim prevents two visitors from taking the same seat.
      const token = crypto.randomUUID();
      const claimed = await db.prepare(`UPDATE duel_rooms SET guest_key = ?, guest_seen = ?, expires = ?
        WHERE code = ? AND guest_key IS NULL AND expires > ? AND host_seen > ? RETURNING code`)
        .bind(await digest(token), now, until, code, now, cutoff).first();
      if (claimed) return respond(200, { code, key: token, side: 1 });
      const room = await db.prepare(`SELECT code FROM duel_rooms
        WHERE code = ? AND expires > ? AND host_seen > ? AND guest_seen > ?`)
        .bind(code, now, cutoff, cutoff).first();
      return room ? respond(409, { error: "full" }) : respond(404, { error: "missing" });
    }

    if ((side !== 0 && side !== 1) || typeof key !== "string" || !/^[a-f0-9-]{36}$/.test(key)) return invalid();
    const [me, peer] = side === 0 ? ["host", "guest"] : ["guest", "host"];
    const hash = await digest(key);
    if (op === "leave") {
      await db.prepare(`DELETE FROM duel_rooms WHERE code = ? AND ${me}_key = ?`).bind(code, hash).run();
      return respond(200, { ok: true });
    }
    if (op !== "sync") return invalid();
    if (sdp != null && !isDescription(sdp)) return invalid();
    let data = null, seq = 0;
    if (frame != null) {
      if (!Number.isSafeInteger(frame.n) || frame.n <= 0 ||
          !frame.d || typeof frame.d !== "object" || Array.isArray(frame.d)) return invalid();
      seq = frame.n;
      data = JSON.stringify({ n: seq, d: frame.d });
      if (encoder.encode(data).byteLength > 12 * 1024) return invalid();
    }

    // One atomic request stores only the latest snapshot and reads the other seat.
    // Ignore superseded packets even if an earlier HTTP request completed late.
    // Avoid rewriting the expiry index during high-rate relay frames.
    const renewal = msg.renew === true;
    const direct = msg.direct === true ? 1 : 0;
    const row = await db.prepare(`UPDATE duel_rooms SET
      ${me}_seen = max(${me}_seen, ?),
      ${me}_data = CASE WHEN ? > ${me}_seq THEN ? ELSE ${me}_data END,
      ${me}_seq = max(${me}_seq, ?),
      ${me}_sdp = CASE WHEN ? THEN NULL ELSE coalesce(?, ${me}_sdp) END
      ${renewal ? ", expires = ?" : ""}
      WHERE code = ? AND ${me}_key = ? AND expires > ? AND host_seen > ?
        AND (guest_seen IS NULL OR guest_seen > ?)
      RETURNING guest_key IS NOT NULL AS joined, ${peer}_seen AS seen,
        CASE WHEN ? THEN NULL ELSE ${peer}_data END AS data,
        CASE WHEN ? THEN ${peer}_sdp ELSE NULL END AS sdp`)
      .bind(now, seq, data, seq, msg.clearSdp === true ? 1 : direct, sdp ?? null, ...(renewal ? [until] : []),
        code, hash, now, cutoff, cutoff, direct, msg.needSdp === true ? 1 : 0).first();
    if (!row) return closed();
    return respond(200, {
      joined: Boolean(row.joined),
      age: row.seen == null ? null : Math.max(0, now - row.seen),
      data: row.data, sdp: row.sdp,
    });
  } catch {
    // Don't expose SQL or bearer keys from database exceptions.
    return respond(503, { error: "busy" });
  }
}
