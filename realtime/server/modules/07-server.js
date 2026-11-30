/* realtime/server/modules/07-server.js — part 7 of server.js */
  if ((req.method === 'GET' || req.method === 'HEAD') && urlPath === '/health') {
    const channels = [];
    channelSubs.forEach(function (set, name) {
      let live = 0;
      set.forEach(function (client) {
        if (client.readyState === 1) live += 1;
      });
      channels.push({ channel: name, subscribers: set.size, live: live });
    });
    const body = JSON.stringify({
      ok: true,
      build: REALTIME_BUILD,
      pid: process.pid,
      visitorSockets: visitorSockets.size,
      visitorSse: visitorSse.size,
      visitorPending: visitorPending.size,
      channels: channels.length,
      lastMessageNew: lastMessageNew,
      detail: channels,
    });
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(body),
    });
    if (req.method === 'HEAD') {
      res.end();
    } else {
      res.end(body);
    }
    return;
  }

  res.writeHead(404);
  res.end();
};

function wireWebSocket(server) {
  const wss = new WebSocketServer({ server });

  wss.on('connection', function (ws, req) {
    ws._lcAuthed = false;
    ws._lcUa = String((req && req.headers && req.headers['user-agent']) || '').slice(0, 400);
    ws._lcIp = visitorIpFromRequest(req);
    allSockets.add(ws);

    ws.on('message', function (raw) {
      let msg;
      try { msg = JSON.parse(String(raw)); } catch (e) { return; }
      if (!msg || !msg.type) return;

      if (msg.type === 'ping') {
        if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'pong' }));
        if (ws._lcAuthed && ws._lcClaims && String(ws._lcClaims.role || '') === 'visitor') {
          touchVisitorSocket(ws);
          // Re-register as tip + replay missed message.new (ghost delivery recovery)
          registerVisitorSocket(ws);
          refreshVisitorSocket(ws);
        } else if (ws._lcAuthed && ws._lcClaims && String(ws._lcClaims.role || '') === 'agent') {
          forwardAgentPresenceTouch(ws._lcClaims);
        }
        return;
      }

      if (msg.type === 'pong') {
        if (ws._lcAuthed && ws._lcClaims && String(ws._lcClaims.role || '') === 'visitor') {
          touchVisitorSocket(ws);
          registerVisitorSocket(ws);
          refreshVisitorSocket(ws);
        } else if (ws._lcAuthed && ws._lcClaims && String(ws._lcClaims.role || '') === 'agent') {
          forwardAgentPresenceTouch(ws._lcClaims);
        }
        return;
      }

      if (msg.type === 'auth') {
        const claims = verifyToken(String(msg.token || ''));
        if (!claims) {
          ws.send(JSON.stringify({ type: 'auth.error', error: 'Invalid token' }));
          ws.close();
          return;
        }
        ws._lcAuthed = true;
        ws._lcClaims = claims;
        touchVisitorSocket(ws);
        registerVisitorSocket(ws);
        if (String(claims.role || '') === 'agent') {
          forwardAgentPresenceTouch(claims);
        }
        const channels = Array.isArray(claims.channels) ? claims.channels : [];
        channels.forEach(function (ch) { subscribe(ws, String(ch)); });
        ws.send(JSON.stringify({ type: 'auth.ok', channels: Array.from(ws._lcChannels || []) }));
        // Replay recent chat frames for rooms in this token (covers publish-before-join).
        // Agents get agent:/staff:conv: replay too — no HTTP poll catch-up.
        channels.forEach(function (ch) {
          const name = String(ch || '');
          if (/^(conv|visitor|staff:conv|agent):/.test(name)) {
            replayMessageNew(ws, name);
            replayVisitorPresence(ws, name);
          } else if (/^brand:\d+:inbox$/.test(name)) {
            // Supervisor login — catch up Active before they open a chat.
            replayVisitorPresence(ws, name);
          }
        });
        flushVisitorPending(String(claims.visitor_uid || ''));
        return;
      }

      if (!ws._lcAuthed) {
        ws.close();
        return;
      }

      // Any authenticated visitor traffic flushes queued agent messages
      if (ws._lcClaims && String(ws._lcClaims.role || '') === 'visitor') {
        touchVisitorSocket(ws);
        flushVisitorPending(String(ws._lcClaims.visitor_uid || ''));
      }

      // Dynamic channel join (open chat → conv:ID / staff:conv:ID)
      if (msg.type === 'subscribe') {
        const ch = String(msg.channel || '');
        if (!/^(conv|agent|brand|visitor|staff):/.test(ch)) return;
        const claims = ws._lcClaims || {};
        const allowed = Array.isArray(claims.channels)
          ? claims.channels.map(function (c) { return String(c); })
          : [];
        // conv/staff are joined when a chat is opened. Brand and agent rooms stay inside the login token.
        if (!/^(conv|staff):/.test(ch) && allowed.indexOf(ch) === -1) return;
        const already = !!(ws._lcChannels && ws._lcChannels.has(ch));
        subscribe(ws, ch);
        // Repeat subscribe (admin 1s heartbeat, visitor catch-up) must not
        // replay history. That backlog was delaying typing frames.
        if (already) return;
        if (ws.readyState === 1) {
          ws.send(JSON.stringify({ type: 'subscribed', channel: ch }));
          if (/^(conv|visitor|staff:conv|agent):/.test(ch)) {
            replayMessageNew(ws, ch);
            // Supervisor/agent open chat late — catch up live Active (DB often stale).
            replayVisitorPresence(ws, ch);
            nudgeVisitorPresenceRefresh(ch);
          } else if (/^brand:\d+:inbox$/.test(ch)) {
            replayVisitorPresence(ws, ch);
          }
        }
        return;
      }

      if (msg.type === 'unsubscribe') {
        const ch = String(msg.channel || '');
        if (ch && ws._lcChannels && ws._lcChannels.has(ch)) {
          const set = channelSubs.get(ch);
          if (set) {
            set.delete(ws);
            if (!set.size) channelSubs.delete(ch);
          }
          ws._lcChannels.delete(ch);
          if (ws.readyState === 1) {
            ws.send(JSON.stringify({ type: 'unsubscribed', channel: ch }));
          }
        }
        return;
      }

      // Authenticated client → server events (visitor + agent)
      if (msg.type === 'client_event') {
        const claims = ws._lcClaims || {};
        const event = String(msg.event || '');
        const role = String(claims.role || '');

        // Agent typing → visitor + staff rooms (no HTTP typing.php)
        if (role === 'agent' && event === 'agent.typing') {
          const data = (msg.data && typeof msg.data === 'object') ? msg.data : {};
          let cid = parseInt(data.conversation_id, 10) || 0;
          if (cid < 1) return;
          const agentId = parseInt(claims.agent_id, 10) || 0;
          const convCh = 'conv:' + cid;
          const staffCh = 'staff:conv:' + cid;
          const channels = [convCh, staffCh];
          if (agentId > 0) channels.push('agent:' + agentId);
          const typingOn = !(data.typing === false || data.typing === 0 || data.typing === '0' || data.typing === 'false');
          publishMany(channels, 'typing', {
            conversation_id: cid,
            role: 'agent',
            typing: typingOn,
            name: String(data.name || claims.name || ''),
          });
          return;
        }
