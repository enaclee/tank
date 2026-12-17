import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as sleep } from "node:timers/promises";
import { handleRoom } from "../lib/room.mjs";
import { connect } from "../public/game/net.js";

const root = new URL("../drizzle/", import.meta.url);

function setup(t) {
  const sql = new DatabaseSync(":memory:");
  t.after(() => sql.close());
  for (const file of readdirSync(root).filter(n => n.endsWith(".sql")).sort()) {
    sql.exec(readFileSync(new URL(file, root), "utf8"));
  }
  const db = {
    prepare(text) {
      const stmt = sql.prepare(text);
      return {
        bind(...args) {
          return { first: () => stmt.get(...args) ?? null, run: () => stmt.run(...args) };
        },
      };
    },
  };
  const fetcher = (url, init) => handleRoom(new Request(new URL(url, "https://game.test"), init), db);
  const post = async (data, status = 200) => {
    const response = await fetcher("/api/room", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    });
    const body = await response.json();
    assert.equal(response.status, status, JSON.stringify(body));
    assert.match(response.headers.get("cache-control"), /no-store/);
    return body;
  };
  return { sql, db, post, fetcher };
}

test("A room has one guest seat and separate keys, even when two users join concurrently", async t => {
  const { post, fetcher, sql } = setup(t);
  const host = await post({ op: "create" }, 201);
  assert.match(host.code, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.equal(host.side, 0);
  assert.notEqual(sql.prepare("SELECT host_key FROM duel_rooms").get().host_key, host.key);
  assert.equal((await post({ op: "sync", ...host })).joined, false);
  const claim = () => fetcher("/api/room", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ op: "join", code: host.code }),
  });
  const result = await Promise.all([claim(), claim()]);
  assert.deepEqual(result.map(r => r.status).sort(), [200, 409]);
  const guest = await result.find(r => r.ok).json();
  assert.equal(guest.side, 1);
  assert.notEqual(guest.key, host.key);
  await post({ op: "sync", ...guest, side: 0 }, 410);
  await post({ op: "leave", ...host, side: 1 });
  const linked = await post({ op: "sync", ...host });
  assert.equal(linked.joined, true);
  assert.equal(JSON.stringify(linked).includes(guest.key), false);
  await post({ op: "leave", ...guest });
  await post({ op: "sync", ...host }, 410);
});

test("Snapshots are ordered, isolated, bidirectional and bounded. SDP is only requested when negotiating", async t => {
  const { post, sql } = setup(t);
  const a = await post({ op: "create" }, 201);
  const b = await post({ op: "join", code: a.code });
  const other = await post({ op: "create" }, 201);
  const sdp = "v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n";
  const frame = { n: 9, d: { tick: 85, fighters: [{ hp: 100 }, { hp: 60 }] } };
  await post({ op: "sync", ...a, frame, sdp, renew: true });
  await post({ op: "sync", ...a, frame: { n: 8, d: { tick: 12 } } });
  assert.equal((await post({ op: "sync", ...other })).data, null);
  const r = await post({ op: "sync", ...b, frame: { n: 4, d: { keys: 17 } }, needSdp: true });
  assert.deepEqual(JSON.parse(r.data), frame);
  assert.equal(r.sdp, sdp);
  assert.equal((await post({ op: "sync", ...b })).sdp, null);
  assert.deepEqual(JSON.parse((await post({ op: "sync", ...a })).data), { n: 4, d: { keys: 17 } });
  await post({ op: "sync", ...a, frame: { n: 10, d: { huge: "x".repeat(13000) } } }, 400);
  await post({ op: "sync", ...a, frame: { n: -1, d: {} } }, 400);
  await post({ op: "sync", ...a, sdp: sdp + "m=audio 9 UDP 111\r\n" }, 400);
  assert.equal((await post({ op: "sync", ...a, direct: true })).data, null);
  assert.equal(sql.prepare("SELECT host_sdp FROM duel_rooms WHERE code = ?").get(a.code).host_sdp, null);
  await post({ op: "sync", ...b, sdp });
  await post({ op: "sync", ...b, clearSdp: true });
  assert.equal((await post({ op: "sync", ...a, needSdp: true })).sdp, null);
});

test("Expired rooms are unusable and reclaimed. Reject cross-site or oversized traffic", async t => {
  const { post, fetcher, sql } = setup(t);
  const a = await post({ op: "create" }, 201);
  sql.exec("UPDATE duel_rooms SET expires = 1");
  await post({ op: "join", code: a.code }, 404);
  await post({ op: "sync", ...a, renew: true }, 410);
  await post({ op: "create" }, 201);
  assert.equal(sql.prepare("SELECT count(*) AS n FROM duel_rooms").get().n, 1);
  await post({ op: "create", huge: "Ж".repeat(13000) }, 400);
  const foreign = await fetcher("/api/room", {
    method: "POST", headers: { "content-type": "application/json", "sec-fetch-site": "cross-site" },
    body: '{"op":"create"}',
  });
  assert.equal(foreign.status, 403);
});

async function until(fn, timeout = 3500) {
  const end = Date.now() + timeout;
  while (!fn()) {
    if (Date.now() >= end) throw new Error("Transport timeout");
    await sleep(20);
  }
}

function install(t, name, value) {
  const original = globalThis[name];
  globalThis[name] = value;
  t.after(() => {
    if (original === undefined) delete globalThis[name];
    else globalThis[name] = original;
  });
}

test("Two clients relay live input, recover from a failed poll and detect exit", async t => {
  const { fetcher } = setup(t);
  let failed = false, failNext = false;
  install(t, "RTCPeerConnection", undefined);
  install(t, "fetch", (url, init) => {
    if (failNext && !failed && JSON.parse(init.body).side === 1) {
      failed = true;
      throw new Error("offline");
    }
    return fetcher(url, init);
  });
  const a = [], b = [], states = [];
  await assert.rejects(connect("NO"), /шести/);
  const host = await connect("", d => a.push(d));
  host.send({ tick: 1 });
  await sleep(20);
  const guest = await connect(host.code.toLowerCase(), d => b.push(d), s => states.push(s));
  try {
    await assert.rejects(connect(host.code), /два игрока/);
    guest.send({ keys: 512 });
    await until(() => b.some(d => d.tick === 1) && a.some(d => d.keys === 512));
    failNext = true;
    guest.send({ keys: 0 });
    await until(() => states.includes("retrying"));
    await until(() => states.at(-1) === "connected" && a.some(d => d.keys === 0));
    host.close();
    await until(() => states.at(-1) === "closed");
  } finally { host.close(); guest.close(); }
});

test("A data channel can take over from HTTP and a silent one-way loss recovers via relay", async t => {
  const { fetcher } = setup(t);
  install(t, "fetch", fetcher);
  let offer, answer, muted = false;
  const sdp = "v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n";
  function wire(to, block) {
    return {
      label: "kage-1", readyState: "connecting", bufferedAmount: 0,
      send(data) { if (!block()) queueMicrotask(() => to().onmessage?.({ data })); },
      close() { this.readyState = "closed"; },
    };
  }
  class Peer {
    iceGatheringState = "complete";
    createOffer() { return { type: "offer", sdp }; }
    createAnswer() { return { type: "answer", sdp }; }
    createDataChannel() { return offer = wire(() => answer, () => muted); }
    setLocalDescription(desc) { this.localDescription = desc; }
    setRemoteDescription(desc) {
      if (desc.type === "offer") {
        answer = wire(() => offer, () => false);
        answer.readyState = "open"; // Incoming channel already open at delivery.
        this.ondatachannel({ channel: answer });
      } else {
        offer.readyState = "open";
        offer.onopen();
      }
    }
    close() {}
  }
  install(t, "RTCPeerConnection", Peer);
  const statesA = [], statesB = [], atGuest = [];
  const host = await connect("", () => {}, s => statesA.push(s));
  const guest = await connect(host.code, d => atGuest.push(d), s => statesB.push(s));
  try {
    host.send({ tick: 1 });
    guest.send({ keys: 1 });
    await until(() => statesA.at(-1) === "direct" && statesB.at(-1) === "direct");
    host.send({ tick: 2 });
    await until(() => atGuest.some(d => d.tick === 2), 500);
    muted = true;
    host.send({ tick: 3 });
    await until(() => statesA.at(-1) === "connected" && statesB.at(-1) === "connected" && atGuest.some(d => d.tick === 3));
    muted = false;
    await until(() => statesA.at(-1) === "direct" && statesB.at(-1) === "direct");
  } finally { host.close(); guest.close(); await sleep(20); }
});
