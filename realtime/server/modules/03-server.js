/* realtime/server/modules/03-server.js — part 3 of server.js */
/** Touch agents.last_seen via PHP so browser never polls agent-status.php. */
function forwardAgentPresenceTouch(claims) {
  if (!AGENT_TOUCH_URL || !SECRET) return;
  const role = String((claims && claims.role) || '');
  if (role !== 'agent') return;
  const agentId = parseInt((claims && claims.agent_id) || 0, 10) || 0;
  if (agentId < 1) return;
  const now = Date.now();
  const prev = agentTouchAt.get(agentId) || 0;
  if (now - prev < AGENT_TOUCH_MIN_MS) return;
  agentTouchAt.set(agentId, now);
  const ts = Math.floor(now / 1000);
  const sig = crypto.createHmac('sha256', SECRET).update(String(agentId) + '|' + String(ts)).digest('hex');
  const body = JSON.stringify({ agent_id: agentId, ts: ts, sig: sig });
  try {
    const u = new URL(AGENT_TOUCH_URL);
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
        ...(AGENT_TOUCH_HOST ? { Host: AGENT_TOUCH_HOST } : {}),
      },
      timeout: 2500,
    }, function (res) {
      res.resume();
    });
    req.on('error', function () { /* ignore */ });
    req.on('timeout', function () {
      try { req.destroy(); } catch (eT) { /* ignore */ }
    });
    req.write(body);
    req.end();
  } catch (eFwd) { /* ignore */ }
}

/**
 * Instant agent-desk ticks over WS (no poll). PHP ack still persists DB + authoritative republish.
 * Covers the gap when LC_VISITOR_ACK_URL hairpins/fails — message already on visitor screen.
 */
function publishOptimisticAgentReceipts(claims, data) {
  const cid = parseInt((data && data.conversation_id) || (claims && claims.conversation_id) || 0, 10) || 0;
  if (cid < 1) return;
  const mid = parseInt((data && (data.message_id || data.id)) || 0, 10) || 0;
  const viewing = !!(data && (data.viewing === 1 || data.viewing === '1' || data.viewing === true));
  const status = viewing ? 'read' : 'delivered';
  const agentId = parseInt((claims && claims.agent_id) || (data && data.agent_id) || 0, 10) || 0;
  const receipts = [];
  if (mid > 0) {
    receipts.push({
      id: mid,
      delivery_status: status,
      is_read: status === 'read',
      is_delivered: true,
    });
  }
  // Cascading high-water: also include any message_ids array from widget
  const extraIds = Array.isArray(data && data.message_ids) ? data.message_ids : [];
  extraIds.forEach(function (raw) {
    const id = parseInt(raw, 10) || 0;
    if (id < 1 || id === mid) return;
    receipts.push({
      id: id,
      delivery_status: status,
      is_read: status === 'read',
      is_delivered: true,
    });
  });
  if (!receipts.length) return;
  const payload = {
    conversation_id: cid,
    for: 'agent',
    receipts: receipts,
  };
  const channels = ['staff:conv:' + cid, 'conv:' + cid];
  if (agentId > 0) channels.push('agent:' + agentId);
  try {
    publishMany(channels, 'message.receipts', payload);
  } catch (ePub) { /* ignore */ }
}

/** Bridge visitor receipt ack → PHP (marks delivered/read + publishes message.receipts). */
function forwardVisitorReceiptAck(claims, data) {
  // Always paint agent ticks first over WS — never wait on PHP/HTTP bridge.
  try { publishOptimisticAgentReceipts(claims, data); } catch (eOpt) { /* ignore */ }
  if (!VISITOR_ACK_URL) return;
  const uid = String((claims && claims.visitor_uid) || (data && data.visitor_uid) || '');
  const cid = parseInt((data && data.conversation_id) || (claims && claims.conversation_id) || 0, 10) || 0;
  if (!uid || cid < 1) return;
  const viewing = (data && (data.viewing === 1 || data.viewing === '1' || data.viewing === true)) ? '1' : '0';
  const body = JSON.stringify({
    conversation_id: cid,
    visitor_uid: uid,
    chat_token: String((data && data.chat_token) || (claims && claims.chat_token) || ''),
    viewing: viewing,
  });
  try {
    const u = new URL(VISITOR_ACK_URL);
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
        ...(VISITOR_ACK_HOST ? { Host: VISITOR_ACK_HOST } : {}),
      },
      timeout: 2500,
    }, function (res) {
      res.resume();
    });
    req.on('error', function () { /* ignore */ });
    req.on('timeout', function () {
      try { req.destroy(); } catch (eT) { /* ignore */ }
    });
    req.write(body);
    req.end();
  } catch (eFwd) { /* ignore */ }
}

function visitorIpFromRequest(req) {
  const headers = (req && req.headers) || {};
  const fwd = String(headers['x-forwarded-for'] || headers['x-real-ip'] || '');
  const parts = fwd.split(',');
  for (let i = 0; i < parts.length; i++) {
    const ip = parts[i].trim().replace(/^::ffff:/, '');
    if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) continue;
    if (ip === '127.0.0.1' || ip.indexOf('10.') === 0 || ip.indexOf('192.168.') === 0) continue;
    if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) continue;
    return ip;
  }
  return '';
}

function replyVisitorSend(ws, payload) {
  if (!ws || ws.readyState !== 1) return;
  try {
    ws.send(JSON.stringify({
      type: 'event',
      event: 'visitor.message_result',
      data: payload || {},
    }));
  } catch (eSend) { /* ignore */ }
}
