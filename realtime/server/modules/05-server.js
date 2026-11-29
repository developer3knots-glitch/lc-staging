/* realtime/server/modules/05-server.js — part 5 of server.js */
function visitorUidsFromChannels(channels) {
  const uids = [];
  (channels || []).forEach(function (ch) {
    const name = String(ch || '');
    if (name.indexOf('visitor:') === 0) {
      const uid = name.slice('visitor:'.length);
      if (uid && uids.indexOf(uid) === -1) uids.push(uid);
    }
  });
  return uids;
}

function unsubscribeAll(ws) {
  unregisterVisitorSocket(ws);
  if (!ws._lcChannels) return;
  ws._lcChannels.forEach(function (ch) {
    const set = channelSubs.get(ch);
    if (set) {
      set.delete(ws);
      if (!set.size) channelSubs.delete(ch);
    }
  });
  ws._lcChannels.clear();
}

function publish(channel, event, data) {
  const set = channelSubs.get(channel);
  if (!set || !set.size) return 0;
  const payload = JSON.stringify({ type: 'event', channel, event, data: data || {} });
  let n = 0;
  set.forEach(function (client) {
    if (client.readyState === 1) {
      client.send(payload);
      n += 1;
    }
  });
  return n;
}

/**
 * Fan out once per WebSocket client (agents often sit on brand + agent + conv + staff).
 * Prevents duplicate handler races and guarantees every subscriber gets the event.
 */
/** Recent message.new frames — replay on late subscribe (missed live publish). */
const recentMessageNew = new Map(); // key: conv:ID | visitor:UID → [{payload, ts}]
const RECENT_MAX = 25;
const RECENT_TTL_MS = 120000;

function rememberMessageNew(channels, data) {
  const payload = {
    type: 'event',
    event: 'message.new',
    data: data || {},
  };
  const raw = JSON.stringify(payload);
  const ts = Date.now();
  const keys = [];
  const cid = parseInt(data && data.conversation_id, 10) || 0;
  if (cid > 0) {
    keys.push('conv:' + cid);
    keys.push('staff:conv:' + cid);
  }
  (channels || []).forEach(function (ch) {
    const name = String(ch || '');
    // Remember on every room that may join late (agent reconnect / open chat).
    // Staff replay replaces HTTP catch-up poll.
    if (
      name.indexOf('visitor:') === 0 ||
      name.indexOf('conv:') === 0 ||
      name.indexOf('staff:conv:') === 0 ||
      name.indexOf('agent:') === 0
    ) {
      if (keys.indexOf(name) === -1) keys.push(name);
    }
  });
  keys.forEach(function (key) {
    let list = recentMessageNew.get(key) || [];
    list.push({ raw: raw, ts: ts });
    if (list.length > RECENT_MAX) list = list.slice(-RECENT_MAX);
    recentMessageNew.set(key, list);
  });
}

function replayMessageNew(ws, channel) {
  const list = recentMessageNew.get(String(channel || '')) || [];
  if (!list.length || !ws || ws.readyState !== 1) return 0;
  const now = Date.now();
  let n = 0;
  list.forEach(function (item) {
    if (!item || (now - (item.ts || 0)) > RECENT_TTL_MS) return;
    try {
      ws.send(item.raw);
      n += 1;
    } catch (e) { /* ignore */ }
  });
  return n;
}

function publishMany(channels, event, data) {
  data = slimEventData(event, data || {});
  const payload = JSON.stringify({
    type: 'event',
    channel: String((channels && channels[0]) || ''),
    event: event,
    data: data,
  });
  const seenClients = new Set();
  let n = 0;
  let visitorDelivered = 0;
  (channels || []).forEach(function (ch) {
    const name = String(ch || '');
    if (!name) return;
    const set = channelSubs.get(name);
    if (!set || !set.size) return;
    set.forEach(function (client) {
      if (client.readyState !== 1 || seenClients.has(client)) return;
      const role = String((client._lcClaims && client._lcClaims.role) || '');
      // Stale visitor ghosts: skip normal message.new. Close frames always land —
      // freshness skip was why "Chat closed by agent" only appeared after reload.
      if (event === 'message.new' && role === 'visitor'
        && !isVisitorLifecyclePayload(event, data) && !isVisitorSocketFresh(client)) {
        return;
      }
      seenClients.add(client);
      try {
        client.send(payload);
        n += 1;
        if (role === 'visitor') visitorDelivered += 1;
      } catch (e) {
        try { set.delete(client); } catch (eDel) { /* ignore */ }
      }
    });
  });
  // Also deliver via uid map (fresh sockets + pending retransmit)
  if (event === 'message.new' || event === 'typing' || event === 'message.receipts'
    || event === 'conversation.updated' || event === 'chat.closed') {
    const uids = visitorUidsFromChannels(channels);
    const dataUid = String((data && data.visitor_uid) || '');
    if (dataUid && uids.indexOf(dataUid) === -1) uids.push(dataUid);
    // Also any visitor sitting on conv:ID (even if visitor: channel missing from publish list)
    (channels || []).forEach(function (ch) {
      const name = String(ch || '');
      const m = /^conv:(\d+)$/.exec(name);
      if (!m) return;
      const set = channelSubs.get(name);
      if (!set) return;
      set.forEach(function (client) {
        const claims = client._lcClaims || {};
        if (String(claims.role || '') !== 'visitor') return;
        const uid = String(claims.visitor_uid || '');
        if (uid && uids.indexOf(uid) === -1) uids.push(uid);
      });
    });
    // Fallback: every currently mapped visitor socket when publishing conv traffic
    if (event === 'message.new') {
      (channels || []).forEach(function (ch) {
        if (!/^conv:\d+$/.test(String(ch || ''))) return;
        visitorSockets.forEach(function (sock, uid) {
          if (!sock || sock.readyState !== 1) return;
          if (sock._lcChannels && sock._lcChannels.has(String(ch)) && uids.indexOf(uid) === -1) {
            uids.push(uid);
          }
        });
      });
    }
    uids.forEach(function (uid) {
      // Pass seenClients so uid path does not re-send the same socket this hop.
      const extra = deliverToVisitorUid(uid, event, data, seenClients);
      if (extra > 0) {
        n += extra;
        visitorDelivered += extra;
      }
      // SSE path — independent of WS ghosts (EventSource is the reliable visitor pipe)
      if (event === 'message.new' || event === 'typing' || event === 'message.receipts'
        || event === 'conversation.updated') {
        const sseN = sseDeliverToVisitorUid(uid, event, data);
        if (sseN > 0) {
          n += sseN;
          visitorDelivered += sseN;
        }
      }
    });
  }
  return { delivered: n, visitorDelivered: visitorDelivered };
}

function readJson(req) {
  return new Promise(function (resolve, reject) {
    let raw = '';
    req.on('data', function (chunk) { raw += chunk; });
    req.on('end', function () {
      try { resolve(raw ? JSON.parse(raw) : {}); } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}
