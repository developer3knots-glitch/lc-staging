/* realtime/server/modules/05b-presence-cache.js — last visitor.presence catch-up */
/** Last visitor.presence per staff room — replay when supervisor/agent joins late. */
const recentVisitorPresence = new Map(); // channel → { raw, ts }
const PRESENCE_REPLAY_TTL_MS = 300000;

function presenceReplayKeys(channels, data) {
  const keys = [];
  const cid = parseInt(data && data.conversation_id, 10) || 0;
  if (cid > 0) {
    keys.push('conv:' + cid);
    keys.push('staff:conv:' + cid);
  }
  (channels || []).forEach(function (ch) {
    const name = String(ch || '');
    if (
      /^conv:\d+$/.test(name)
      || /^staff:conv:\d+$/.test(name)
      || /^agent:\d+$/.test(name)
      || /^brand:\d+:inbox$/.test(name)
    ) {
      if (keys.indexOf(name) === -1) keys.push(name);
    }
  });
  return keys;
}

function rememberVisitorPresence(channels, data) {
  data = data || {};
  const presence = data.visitor_presence || null;
  if (!presence || typeof presence !== 'object') return;
  const status = String(presence.status || '').toLowerCase();
  if (!status) return;
  const cid = parseInt(data.conversation_id, 10) || 0;
  if (cid < 1) return;
  const body = {
    conversation_id: cid,
    visitor_presence: presence,
  };
  const ts = Date.now();
  presenceReplayKeys(channels, body).forEach(function (key) {
    recentVisitorPresence.set(key, {
      raw: JSON.stringify({
        type: 'event',
        channel: key,
        event: 'visitor.presence',
        data: body,
      }),
      ts: ts,
    });
  });
}

function replayVisitorPresence(ws, channel) {
  const key = String(channel || '');
  if (!ws || ws.readyState !== 1) return 0;
  if (
    !/^conv:\d+$/.test(key)
    && !/^staff:conv:\d+$/.test(key)
    && !/^agent:\d+$/.test(key)
    && !/^brand:\d+:inbox$/.test(key)
  ) {
    return 0;
  }
  const item = recentVisitorPresence.get(key);
  if (!item || (Date.now() - (item.ts || 0)) > PRESENCE_REPLAY_TTL_MS) return 0;
  try {
    ws.send(item.raw);
    return 1;
  } catch (eReplay) {
    return 0;
  }
}
