// Latest-state transport. One channel, no gameplay queue. The host simulates the match.
// HTTP works on its own. If both browsers can form a WebRTC data channel, HTTP then
// carries only occasional room heartbeats. No camera, microphone or user accounts.
const errors = {
  missing: "Лобби не найдено. Проверьте код или попросите новый.",
  full: "В лобби уже два игрока.",
  closed: "Лобби закрыто. Создайте новое.",
  invalid: "Некорректный запрос. Обновите игру.",
  busy: "Сервер временно занят. Попробуйте ещё раз.",
  origin: "Откройте игру по прямой ссылке.",
};
const noNetwork = "Не удалось связаться с сервером игры. Проверьте подключение.";

async function request(payload, timeout = 7000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch("/api/room", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify(payload),
      signal: controller.signal,
      keepalive: payload.op === "leave",
    });
    const data = await response.json();
    if (!response.ok) {
      const error = new Error(errors[data.error] || noNetwork);
      error.terminal = response.status >= 400 && response.status < 500 && response.status !== 429;
      throw error;
    }
    return data;
  } catch (error) {
    if (error.terminal || error.message === errors.busy) throw error;
    throw new Error(noNetwork);
  } finally {
    clearTimeout(timer);
  }
}

async function gather(pc, description) {
  await pc.setLocalDescription(description);
  if (pc.iceGatheringState !== "complete") {
    await new Promise(resolve => {
      const timer = setTimeout(done, 2400);
      function done() {
        clearTimeout(timer);
        pc.onicegatheringstatechange = null;
        resolve();
      }
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === "complete") done();
      };
    });
  }
  const sdp = pc.localDescription?.sdp;
  if (!sdp || sdp.length > 8192) throw new Error("SDP");
  return sdp;
}

export async function connect(code = "", onMessage = () => {}, onStatus = () => {}) {
  const create = code === "";
  code = String(code).toUpperCase().replace(/[\s-]/g, "");
  if (!create && !/^[A-HJ-NP-Z2-9]{6}$/.test(code)) throw new Error("Код лобби состоит из шести знаков.");
  const auth = await request({ op: create ? "create" : "join", code });
  if (!auth.key || !auth.code || auth.side !== (create ? 0 : 1)) throw new Error(noNetwork);

  let closed = false, joined = !create, status = "";
  let latest = null, seq = 0, received = 0, revision = 0;
  let lastCall = 0, fastUntil = 0, renewedAt = Date.now(), failures = 0;
  let timer, syncing = false, wakePending = false;
  let pc, channel, rtcTimer, negotiationTimer, started = false, accepted = false, pendingSdp;
  let peerHearsUs = false, lastDirect = 0, lastDirectSeq = 0, lastSent = 0, sentRevision = -1;
  const hearsPeer = () => Date.now() - lastDirect < 800;
  const isDirect = () => channel?.readyState === "open" && hearsPeer() && peerHearsUs;
  const supportsRtc = typeof RTCPeerConnection !== "undefined";
  const report = value => {
    if (value === status || closed) return;
    status = value;
    onStatus(value);
  };

  function receive(text, viaRtc) {
    if (closed || typeof text !== "string" || text.length > 12500) return;
    let packet;
    try { packet = JSON.parse(text); } catch { return; }
    if (!packet || !Number.isSafeInteger(packet.n) || packet.n <= 0 ||
        !packet.d || typeof packet.d !== "object" || Array.isArray(packet.d)) return;
    if (viaRtc) {
      if (packet.n <= lastDirectSeq) return;
      lastDirectSeq = packet.n;
      lastDirect = Date.now();
      peerHearsUs = packet.r === true;
      if (isDirect()) report("direct");
    }
    if (packet.n <= received) return;
    if (packet.n > received + 1) fastUntil = Date.now() + 700;
    received = packet.n;
    onMessage(packet.d);
  }

  function schedule(ms) {
    if (closed) return;
    clearTimeout(timer);
    timer = setTimeout(sync, ms);
  }
  function wake() {
    if (syncing) wakePending = true;
    else schedule(0);
  }
  function dropRtc() {
    clearTimeout(negotiationTimer);
    clearInterval(rtcTimer);
    if (channel) {
      channel.onclose = channel.onmessage = channel.onopen = null;
      channel.close();
      channel = null;
    }
    if (pc) {
      pc.onconnectionstatechange = pc.ondatachannel = null;
      pc.close();
      pc = null;
    }
    pendingSdp = undefined;
    if (status === "direct" && !closed) {
      report("connected");
      wake();
    }
  }

  function flush() {
    if (closed || channel?.readyState !== "open") return;
    const now = Date.now();
    // Require recent receipt in BOTH directions. A one-way outage is also a relay case.
    if (!isDirect() && status === "direct") {
      report("connected");
      wake();
    }
    if (!latest || channel.bufferedAmount > 16 * 1024 || (sentRevision === revision && now - lastSent < 220)) return;
    try {
      channel.send(JSON.stringify({ n: ++seq, d: latest, r: hearsPeer() }));
      lastSent = now;
      sentRevision = revision;
    } catch { dropRtc(); }
  }
  function attach(dc) {
    if (closed || channel || dc.label !== "kage-1") { dc.close(); return; }
    channel = dc;
    dc.onclose = dropRtc;
    dc.onmessage = e => receive(e.data, true);
    let active = false;
    dc.onopen = () => {
      if (active || closed) return;
      active = true;
      clearTimeout(negotiationTimer);
      rtcTimer = setInterval(flush, 33);
      flush();
    };
    // On the receiving side some browsers already report "open" at datachannel.
    if (dc.readyState === "open") dc.onopen();
  }
  async function negotiate(sdp) {
    if (!supportsRtc || closed) return;
    if (!started) {
      started = true;
      // STUN only resolves the network path. Signalling and relay stay on this game's origin.
      pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.cloudflare.com:3478" }] });
      negotiationTimer = setTimeout(dropRtc, 18000);
      pc.onconnectionstatechange = () => { if (pc?.connectionState === "failed") dropRtc(); };
      if (create) {
        attach(pc.createDataChannel("kage-1", { ordered: false, maxRetransmits: 0 }));
        const offer = await gather(pc, await pc.createOffer());
        if (pc) { pendingSdp = offer; wake(); }
      } else {
        pc.ondatachannel = e => attach(e.channel);
      }
    }
    if (!sdp || accepted || !pc) return;
    accepted = true;
    await pc.setRemoteDescription({ type: create ? "answer" : "offer", sdp });
    if (!create && pc) {
      const answer = await gather(pc, await pc.createAnswer());
      if (pc) { pendingSdp = answer; wake(); }
    }
  }

  async function sync() {
    if (closed || syncing) return;
    syncing = true;
    const begin = Date.now();
    const direct = isDirect();
    const sdp = pendingSdp;
    const renew = begin - renewedAt > 45000;
    let delay = 0;
    try {
      const response = await request({
        op: "sync", ...auth, direct, renew, sdp, clearSdp: started && !pc,
        needSdp: supportsRtc && (!started || !!pc) && !accepted,
        frame: !direct && joined && latest ? { n: ++seq, d: latest } : undefined,
      }, 3200);
      if (closed) return;
      failures = 0;
      if (renew) renewedAt = begin;
      if (pendingSdp === sdp) pendingSdp = undefined;
      if (!joined && response.joined) {
        joined = true;
        fastUntil = Date.now() + 900;
        wakePending = true;
      }
      if (!joined) {
        report("waiting");
        delay = 720;
      } else {
        if (!started || response.sdp) negotiate(response.sdp).catch(dropRtc);
        if (isDirect()) {
          report("direct");
          delay = 5500;
        } else {
          const stale = response.age > 3500;
          report(stale ? "retrying" : "connected");
          if (!stale && response.data) receive(response.data, false);
          const interval = stale ? 500 : Date.now() < fastUntil ? 70 : 260;
          delay = Math.max(12, interval - (Date.now() - begin));
        }
      }
    } catch (error) {
      if (closed) return;
      if (error.terminal) {
        report("closed");
        stop(false);
        return;
      }
      failures++;
      if (!isDirect()) report("retrying");
      delay = Math.min(3500, 250 * 2 ** Math.min(failures - 1, 4));
    } finally {
      syncing = false;
      schedule(wakePending && !failures ? 0 : delay);
      wakePending = false;
    }
  }

  function stop(notify) {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    dropRtc();
    globalThis.removeEventListener?.("pagehide", hide);
    if (notify) request({ op: "leave", ...auth }, 2500).catch(() => {});
  }
  function hide(e) { if (!e.persisted) stop(true); }
  globalThis.addEventListener?.("pagehide", hide);
  schedule(0);
  return {
    code: auth.code, side: auth.side,
    send(data) {
      if (closed || !data || typeof data !== "object" || Array.isArray(data)) return;
      const now = Date.now();
      latest = data;
      revision++;
      if (now - lastCall < 150) fastUntil = now + 500;
      else if (joined && !isDirect() && !failures) wake();
      lastCall = now;
    },
    close() { stop(true); },
  };
}
