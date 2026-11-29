/* realtime/server/modules/04-server.js — part 4 of server.js */
/** Persist a visitor bubble via PHP, then return message_id on this socket only. */
function forwardVisitorMessage(ws, claims, data) {
  const tempId = String((data && data.temp_id) || '').replace(/[^\w.-]/g, '').slice(0, 80);
  const uid = String((claims && claims.visitor_uid) || '');
  const cid = parseInt((data && data.conversation_id) || 0, 10) || 0;
  const message = String((data && data.message) || '').trim();
  if (!uid || cid < 1 || !message || !VISITOR_SEND_URL) {
    replyVisitorSend(ws, { temp_id: tempId, success: false, error: 'Could not send. Please try again.' });
    return;
  }
  if (message.length > 2000) {
    replyVisitorSend(ws, { temp_id: tempId, success: false, error: 'Message too long.' });
    return;
  }
  const ip = String((ws && ws._lcIp) || (data && data.public_ipv4) || '');
  const bodyObj = {
    conversation_id: cid,
    visitor_uid: uid,
    chat_token: String((data && data.chat_token) || ''),
    brand_key: String((data && data.brand_key) || ''),
    message: message,
    lc_hp: String((data && data.lc_hp) || ''),
    presence_ts: Date.now(),
  };
  if (ip) bodyObj.public_ipv4 = ip;
  const body = JSON.stringify(bodyObj);
  let u;
  try { u = new URL(VISITOR_SEND_URL); } catch (eUrl) {
    replyVisitorSend(ws, { temp_id: tempId, success: false, error: 'Could not send. Please try again.' });
    return;
  }
  const lib = u.protocol === 'https:' ? https : http;
  const req = lib.request({
    protocol: u.protocol,
    hostname: u.hostname,
    port: u.port || (u.protocol === 'https:' ? 443 : 80),
    path: u.pathname + (u.search || ''),
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(body),
      'User-Agent': String((ws && ws._lcUa) || 'LiveChat-Realtime').slice(0, 400),
      ...(VISITOR_ACK_HOST ? { Host: VISITOR_ACK_HOST } : {}),
    },
    timeout: 8000,
  }, function (res) {
    let raw = '';
    res.on('data', function (chunk) {
      raw += chunk;
      if (raw.length > 100000) raw = raw.slice(0, 100000);
    });
    res.on('end', function () {
      let parsed = null;
      try { parsed = raw ? JSON.parse(raw) : null; } catch (eParse) { parsed = null; }
      if (!parsed || !parsed.success) {
        replyVisitorSend(ws, {
          temp_id: tempId,
          success: false,
          error: (parsed && parsed.error) ? String(parsed.error) : 'Could not send. Please try again.',
        });
        return;
      }
      replyVisitorSend(ws, {
        temp_id: tempId,
        success: true,
        message_id: parseInt(parsed.message_id, 10) || 0,
        status: String(parsed.status || ''),
        reopened: !!parsed.reopened,
      });
    });
  });
  req.on('error', function () {
    replyVisitorSend(ws, { temp_id: tempId, success: false, error: 'Could not send. Please try again.' });
  });
  req.on('timeout', function () {
    try { req.destroy(); } catch (eT) { /* ignore */ }
    replyVisitorSend(ws, { temp_id: tempId, success: false, error: 'Could not send. Please try again.' });
  });
  req.write(body);
  req.end();
}

/** Replay recent chat frames + pending to a live visitor socket. */
function refreshVisitorSocket(ws) {
  if (!ws || ws.readyState !== 1) return;
  // Pending queue only. Replaying the last 25 messages on every ping was
  // filling the socket so live typing frames sat behind old bubbles.
  const uid = String((ws._lcClaims && ws._lcClaims.visitor_uid) || '');
  if (!uid) return;
  flushVisitorPending(uid);
  // Join/agent frames the widget never acked. A ping is enough to land Assign
  // without a page reload, without replaying the whole recent backlog.
  const prefix = uid + '#';
  visitorMsgAcks.forEach(function (entry, key) {
    if (String(key).indexOf(prefix) !== 0 || !entry || !entry.raw) return;
    try { ws.send(entry.raw); } catch (eAck) { /* ignore */ }
  });
  replayVisitorJoinFrames(ws, uid);
}

/** Resend recent "joined the chat" frames. Later agent text can arrive on a
 * socket that missed Assign; the widget dedupes by message id. */
function replayVisitorJoinFrames(ws, uid) {
  if (!ws || ws.readyState !== 1) return;
  const cid = parseInt((ws._lcClaims && ws._lcClaims.conversation_id) || 0, 10) || 0;
  const keys = ['visitor:' + String(uid || '')];
  if (cid > 0) keys.push('conv:' + cid);
  const now = Date.now();
  const seen = {};
  keys.forEach(function (key) {
    const list = recentMessageNew.get(key) || [];
    list.forEach(function (item) {
      if (!item || !item.raw || (now - (item.ts || 0)) > RECENT_TTL_MS) return;
      let text = '';
      try {
        const parsed = JSON.parse(item.raw);
        text = String((parsed && parsed.data && parsed.data.message && parsed.data.message.message) || '');
        const mid = (parsed && parsed.data && parsed.data.message && parsed.data.message.id) || 0;
        if (mid && seen[mid]) return;
        if (mid) seen[mid] = 1;
      } catch (eParse) { return; }
      if (!/joined the (?:chat|conversation)/i.test(text)) return;
      try { ws.send(item.raw); } catch (eSend) { /* ignore */ }
    });
  });
}

function registerVisitorSse(uid, res) {
  uid = String(uid || '');
  if (!uid || !res) return;
  if (!visitorSse.has(uid)) visitorSse.set(uid, new Set());
  visitorSse.get(uid).add(res);
  res.on('close', function () {
    const set = visitorSse.get(uid);
    if (!set) return;
    set.delete(res);
    if (!set.size) visitorSse.delete(uid);
  });
}

/** Push event to all SSE clients for a visitor uid. Returns how many got it. */
function sseDeliverToVisitorUid(uid, event, data) {
  uid = String(uid || '');
  if (!uid) return 0;
  const set = visitorSse.get(uid);
  if (!set || !set.size) return 0;
  // Default `message` event (most compatible). Also named event for listeners.
  const payload = JSON.stringify({
    event: String(event || 'message'),
    data: data || {},
  });
  const frame = 'data: ' + payload + '\n\n'
    + 'event: ' + String(event || 'message') + '\n'
    + 'data: ' + JSON.stringify(data || {}) + '\n\n';
  let n = 0;
  set.forEach(function (res) {
    try {
      res.write(frame);
      if (typeof res.flush === 'function') {
        try { res.flush(); } catch (eF) { /* ignore */ }
      }
      n += 1;
    } catch (e) {
      try { set.delete(res); } catch (eDel) { /* ignore */ }
    }
  });
  return n;
}

function flushVisitorPending(uid) {
  uid = String(uid || '');
  if (!uid) return 0;
  const list = visitorPending.get(uid) || [];
  if (!list.length) return 0;
  const targets = socketsForVisitorUid(uid);
  if (!targets.length) return 0;
  let n = 0;
  const remain = [];
  list.forEach(function (raw) {
    let sent = 0;
    targets.forEach(function (client) {
      try {
        client.send(raw);
        sent += 1;
        n += 1;
      } catch (e) { /* ignore */ }
    });
    if (!sent) remain.push(raw);
  });
  if (remain.length) visitorPending.set(uid, remain);
  else visitorPending.delete(uid);
  return n;
}

function cancelVisitorSocketGoneLeft(uid) {
  uid = String(uid || '');
  if (!uid) return;
  const t = visitorSocketGoneLeftTimers.get(uid);
  if (t) {
    clearTimeout(t);
    visitorSocketGoneLeftTimers.delete(uid);
  }
}

function countLiveVisitorSockets(uid, exceptWs) {
  uid = String(uid || '');
  if (!uid) return 0;
  let n = 0;
  allSockets.forEach(function (client) {
    if (!client || client === exceptWs) return;
    if (client.readyState !== 0 && client.readyState !== 1) return;
    const claims = client._lcClaims || {};
    if (String(claims.role || '') !== 'visitor') return;
    if (String(claims.visitor_uid || '') !== uid) return;
    n += 1;
  });
  return n;
}

/** Persist Left via PHP so DB + staff poll match WS fanout. */
function persistVisitorLeftHttp(claims, presence) {
  if (!VISITOR_PRESENCE_URL) return;
  const uid = String((claims && claims.visitor_uid) || '');
  const cid = parseInt((claims && claims.conversation_id) || 0, 10) || 0;
  if (!uid) return;
  const bodyObj = {
    visitor_uid: uid,
    conversation_id: cid > 0 ? cid : undefined,
    chat_open: 0,
    page_visible: 0,
    window_focused: 0,
    status: 'left',
    left_site: 1,
    left_reason: (presence && presence.left_reason) || 'socket_gone',
    presence_ts: (presence && presence.presence_ts) || Date.now(),
    event: 'presence',
  };
  if (!bodyObj.conversation_id) delete bodyObj.conversation_id;
  const body = JSON.stringify(bodyObj);
  let u;
  try { u = new URL(VISITOR_PRESENCE_URL); } catch (eUrl) { return; }
  const lib = u.protocol === 'https:' ? https : http;
  try {
    const req = lib.request({
      protocol: u.protocol,
      hostname: u.hostname,
      port: u.port || (u.protocol === 'https:' ? 443 : 80),
      path: u.pathname + (u.search || ''),
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
        'User-Agent': 'LiveChat-Realtime-SocketGone',
        ...(VISITOR_ACK_HOST ? { Host: VISITOR_ACK_HOST } : {}),
      },
      timeout: 5000,
    }, function (res) {
      res.on('data', function () {});
      res.on('end', function () {});
    });
    req.on('error', function () {});
    req.on('timeout', function () {
      try { req.destroy(); } catch (eT) { /* ignore */ }
    });
    req.write(body);
    req.end();
  } catch (eReq) { /* ignore */ }
}

/**
 * Last visitor socket gone — if browser never beacons Left (force-kill),
 * stamp Left after a short grace. Soft delay when Away/Minimized already set
 * so mobile background WS drops do not instantly flip to Left.
 */
function scheduleVisitorSocketGoneLeft(ws) {
  const claims = (ws && ws._lcClaims) || {};
  const role = String(claims.role || '');
  const uid = String(claims.visitor_uid || '');
  if (role !== 'visitor' || !uid) return;
  if (countLiveVisitorSockets(uid, ws) > 0) return;

  const lastStatus = String((ws._lcLastPresenceStatus || claims._lcLastPresenceStatus || '')).toLowerCase();
  if (lastStatus === 'left') return;

  cancelVisitorSocketGoneLeft(uid);
  const soft = (lastStatus === 'away' || lastStatus === 'minimized' || lastStatus === 'tab' || lastStatus === 'window');
  const wait = soft ? VISITOR_SOCKET_GONE_LEFT_SOFT_MS : VISITOR_SOCKET_GONE_LEFT_MS;
  const snapClaims = {
    visitor_uid: uid,
    conversation_id: parseInt(claims.conversation_id, 10) || 0,
    brand_id: parseInt(claims.brand_id, 10) || 0,
    agent_id: parseInt(claims.agent_id, 10) || 0,
  };

  const timer = setTimeout(function () {
    visitorSocketGoneLeftTimers.delete(uid);
    if (countLiveVisitorSockets(uid, null) > 0) return;
    if (visitorSockets.get(uid)) return;

    const cid = parseInt(snapClaims.conversation_id, 10) || 0;
    if (cid < 1) return;

    const presence = {
      status: 'left',
      label: 'Left website',
      widget_open: false,
      page_visible: false,
      window_focused: false,
      left_site: true,
      left_reason: 'socket_gone',
      presence_ts: Date.now(),
      from_status: lastStatus || '',
    };
    const channels = ['conv:' + cid, 'staff:conv:' + cid];
    if (snapClaims.brand_id > 0) channels.push('brand:' + snapClaims.brand_id + ':inbox');
    if (snapClaims.agent_id > 0) channels.push('agent:' + snapClaims.agent_id);
    try {
      publishMany(channels, 'visitor.presence', {
        conversation_id: cid,
        visitor_presence: presence,
      });
    } catch (ePub) { /* ignore */ }
    persistVisitorLeftHttp(snapClaims, presence);
  }, wait);

  visitorSocketGoneLeftTimers.set(uid, timer);
}
