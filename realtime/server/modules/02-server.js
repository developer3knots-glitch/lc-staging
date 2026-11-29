/* realtime/server/modules/02-server.js — part 2 of server.js */
function queueVisitorPending(uid, rawPayload) {
  uid = String(uid || '');
  if (!uid || !rawPayload) return;
  let list = visitorPending.get(uid) || [];
  list.push(rawPayload);
  if (list.length > VISITOR_PENDING_MAX) list = list.slice(-VISITOR_PENDING_MAX);
  visitorPending.set(uid, list);
}

function isVisitorSocketFresh(client) {
  if (!client || client.readyState !== 1) return false;
  const last = client._lcLastClientAt || 0;
  // No traffic yet (just authed) — allow. Stale half-open ghosts — skip.
  if (!last) return true;
  return (Date.now() - last) <= 60000;
}

/** Collect live sockets that should get visitor traffic for this uid. */
function socketsForVisitorUid(uid, opts) {
  uid = String(uid || '');
  opts = opts || {};
  const allowStale = !!opts.allowStale;
  const out = [];
  const seen = new Set();
  function add(client) {
    if (!client || seen.has(client)) return;
    if (!allowStale && !isVisitorSocketFresh(client)) return;
    if (client.readyState !== 1) return;
    seen.add(client);
    out.push(client);
  }
  // 1) Map tip
  add(visitorSockets.get(uid));
  // 2) Fresh channel subscribers (live tab may not be map tip yet)
  const vSet = channelSubs.get('visitor:' + uid);
  if (vSet) vSet.forEach(add);
  // 3) Fresh sockets claiming this uid on any conv: room
  allSockets.forEach(function (client) {
    const claims = client._lcClaims || {};
    if (String(claims.role || '') !== 'visitor') return;
    if (String(claims.visitor_uid || '') !== uid) return;
    add(client);
  });
  return out;
}

function ackKey(uid, messageId) {
  return String(uid || '') + '#' + String(messageId || '');
}

function clearVisitorMsgAck(uid, messageId) {
  const key = ackKey(uid, messageId);
  const entry = visitorMsgAcks.get(key);
  if (!entry) return;
  if (entry.timer) {
    try { clearTimeout(entry.timer); } catch (eT) { /* ignore */ }
  }
  visitorMsgAcks.delete(key);
}

/** Kill half-open visitor pipes so the browser opens a fresh WS (same effect as pm2 restart, scoped). */
function forceVisitorReconnect(uid) {
  uid = String(uid || '');
  if (!uid) return;
  const victims = [];
  const tip = visitorSockets.get(uid);
  if (tip) victims.push(tip);
  allSockets.forEach(function (client) {
    const claims = client._lcClaims || {};
    if (String(claims.role || '') !== 'visitor') return;
    if (String(claims.visitor_uid || '') !== uid) return;
    if (victims.indexOf(client) === -1) victims.push(client);
  });
  victims.forEach(function (client) {
    try { detachVisitorSocket(client); } catch (eD) { /* ignore */ }
    try { allSockets.delete(client); } catch (eA) { /* ignore */ }
    try { client.terminate(); } catch (eT) { /* ignore */ }
  });
  if (visitorSockets.get(uid) && victims.indexOf(visitorSockets.get(uid)) !== -1) {
    visitorSockets.delete(uid);
  }
}

/** If browser never ACKs message.new, retransmit then force reconnect (half-open recovery). */
function armVisitorMsgAck(uid, messageId, raw) {
  uid = String(uid || '');
  messageId = String(messageId || '');
  if (!uid || !messageId || !raw) return;
  const key = ackKey(uid, messageId);
  const existing = visitorMsgAcks.get(key);
  if (existing) {
    existing.raw = raw;
    return;
  }
  const entry = { uid: uid, raw: raw, tries: 0, timer: null };
  function tick() {
    if (!visitorMsgAcks.has(key)) return;
    entry.tries += 1;
    flushVisitorPending(uid);
    socketsForVisitorUid(uid, { allowStale: true }).forEach(function (client) {
      try { client.send(entry.raw); } catch (eS) { /* ignore */ }
    });
    // After 2 misses: pipe is half-open (client→server ok, server→client dead).
    // Terminate so browser reconnects — same recovery as pm2 restart, one visitor only.
    if (entry.tries === 2) {
      forceVisitorReconnect(uid);
    }
    if (entry.tries >= 4) {
      visitorMsgAcks.delete(key);
      return;
    }
    entry.timer = setTimeout(tick, entry.tries === 1 ? 350 : (entry.tries === 2 ? 700 : 1200));
  }
  visitorMsgAcks.set(key, entry);
  entry.timer = setTimeout(tick, 400);
}

/** Deliver to every FRESH visitor socket for this uid.
 * @param {Set<import('ws').WebSocket>|null} [skipClients] already got channel fanout this hop
 */
function isVisitorClosePayload(event, data) {
  if (event === 'chat.closed') return true;
  if (event === 'conversation.updated' && data && String(data.status || '') === 'closed') return true;
  if (event === 'message.new' && data) {
    const text = String((data.message && data.message.message) || data.message || '');
    return /chat closed by agent|closed the chat|closed automatically due to inactivity|IP blocked|chat moved to history/i.test(text);
  }
  return false;
}

/** Close, join, and rejoin must hit the open widget even if its presence pulse looks idle. */
function isVisitorLifecyclePayload(event, data) {
  if (isVisitorClosePayload(event, data)) return true;
  if (event === 'conversation.updated' && data) {
    const by = String(data.reopened_by || '');
    if (by === 'agent' || by === 'assign' || data.proactive) return true;
  }
  if (event === 'message.new' && data) {
    const text = String((data.message && data.message.message) || '');
    if (/re-?joined the (?:chat|conversation)|joined the (?:chat|conversation)/i.test(text)) return true;
  }
  return false;
}

function deliverToVisitorUid(uid, event, data, skipClients) {
  uid = String(uid || '');
  if (!uid) return 0;
  data = slimEventData(event, data || {});
  const raw = JSON.stringify({
    type: 'event',
    event: event,
    data: data,
  });
  const closePayload = isVisitorLifecyclePayload(event, data);
  // Keep message.new / close frames queued even after send() — TCP can accept
  // bytes on a half-open socket while the browser never gets the frame.
  if (event === 'message.new' || closePayload) {
    queueVisitorPending(uid, raw);
    [20, 80, 200, 600, 1500].forEach(function (ms) {
      setTimeout(function () { flushVisitorPending(uid); }, ms);
    });
    const mid = (data && data.message && data.message.id) || (data && data.message_id) || 0;
    if (event === 'message.new' && mid) armVisitorMsgAck(uid, mid, raw);
    // Hold until the widget acks or the visitor reconnects. A 5s drop was why
    // Assign's join only appeared after a full page reload.
    setTimeout(function () {
      const list = visitorPending.get(uid) || [];
      const remain = list.filter(function (item) { return item !== raw; });
      if (remain.length) visitorPending.set(uid, remain);
      else visitorPending.delete(uid);
    }, 120000);
  }
  let n = 0;
  // Close must reach even "stale" live sockets (no recent presence pulse).
  socketsForVisitorUid(uid, { allowStale: closePayload }).forEach(function (client) {
    // Skip sockets that already received this frame via channel fanout
    if (skipClients && skipClients.has(client)) return;
    try {
      client.send(raw);
      n += 1;
      if (skipClients) skipClients.add(client);
    } catch (e) { /* ignore */ }
  });
  return n;
}
