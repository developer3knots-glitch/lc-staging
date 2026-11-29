/* realtime/server/modules/06-server.js — part 6 of server.js */
const requestHandler = async function (req, res) {
  // Nginx location /lc-realtime + proxy_pass .../ can produce //health — normalize.
  const urlPath = String(req.url || '/').split('?')[0].replace(/\/{2,}/g, '/') || '/';

  if (req.method === 'POST' && urlPath === '/publish') {
    if (req.headers['x-lc-secret'] !== SECRET) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: 'Unauthorized' }));
      return;
    }
    try {
      const body = await readJson(req);
      const event = String(body.event || '');
      const channels = Array.isArray(body.channels)
        ? body.channels.map(function (c) { return String(c || ''); }).filter(Boolean)
        : [];
      if (body.channel) {
        channels.unshift(String(body.channel));
      }
      if (!channels.length || !event) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Invalid payload' }));
        return;
      }
      const slimData = slimEventData(event, body.data || {});
      // Remember BEFORE fanout so an immediate refresh/replay includes this frame
      if (event === 'message.new') {
        rememberMessageNew(channels, slimData);
      }
      const result = publishMany(channels, event, slimData);
      // Backward compatible if an old publishMany returned a bare number
      const delivered = (result && typeof result === 'object')
        ? (result.delivered | 0)
        : (parseInt(result, 10) || 0);
      const visitorDelivered = (result && typeof result === 'object')
        ? (result.visitorDelivered | 0)
        : -1;
      // Diagnose cid / uid / channel mismatch for live debugging
      const visitorTargets = [];
      if (event === 'message.new') {
        const tipUids = visitorUidsFromChannels(channels);
        const dataUid = String((slimData && slimData.visitor_uid) || '');
        if (dataUid && tipUids.indexOf(dataUid) === -1) tipUids.push(dataUid);
        tipUids.forEach(function (uid) {
          socketsForVisitorUid(uid).forEach(function (sock) {
            const claims = sock._lcClaims || {};
            visitorTargets.push({
              uid: uid,
              claimCid: parseInt(claims.conversation_id, 10) || 0,
              channels: Array.from(sock._lcChannels || []).slice(0, 6),
              fresh: isVisitorSocketFresh(sock),
              buffered: typeof sock.bufferedAmount === 'number' ? sock.bufferedAmount : -1,
            });
            try { refreshVisitorSocket(sock); } catch (eR) { /* ignore */ }
          });
        });
        const next = {
          at: Date.now(),
          conversation_id: parseInt(slimData.conversation_id, 10) || 0,
          message_id: parseInt(slimData.message_id, 10)
            || parseInt(slimData.message && slimData.message.id, 10)
            || 0,
          delivered: delivered,
          visitorDelivered: visitorDelivered,
          channels: channels.slice(0, 8),
          visitorTargets: visitorTargets.slice(0, 8),
          bytes: Buffer.byteLength(JSON.stringify(slimData)),
        };
        // Same message: keep best visitorDelivered (inbox hop must not wipe visitor: success).
        // New message / stale: always replace.
        if (!lastMessageNew
          || next.message_id !== lastMessageNew.message_id
          || (next.at - (lastMessageNew.at || 0)) > 8000) {
          lastMessageNew = next;
        } else if (next.visitorDelivered >= (lastMessageNew.visitorDelivered || 0)) {
          lastMessageNew = next;
        }
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        ok: true,
        build: REALTIME_BUILD,
        pid: process.pid,
        delivered: delivered,
        visitorDelivered: visitorDelivered,
        visitorSockets: visitorSockets.size,
        visitorSse: visitorSse.size,
        visitorPending: visitorPending.size,
        channels: channels.length,
        visitorTargets: typeof visitorTargets !== 'undefined' ? visitorTargets.slice(0, 8) : [],
        publishCid: parseInt(slimData.conversation_id, 10) || 0,
      }));
    } catch (e) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: 'Bad JSON' }));
    }
    return;
  }

  // Visitor SSE — reliable agent→visitor delivery (avoids WS ghost sockets).
  // Browser: new EventSource(wssHost.replace('wss','https') + '/sse?token=...')
  if (req.method === 'GET' && (urlPath === '/sse' || urlPath === '/sse/')) {
    const q = String(req.url || '').split('?')[1] || '';
    const params = new URLSearchParams(q);
    const claims = verifyToken(String(params.get('token') || ''));
    if (!claims || String(claims.role || '') !== 'visitor') {
      res.writeHead(401, {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      });
      res.end(JSON.stringify({ ok: false, error: 'Unauthorized' }));
      return;
    }
    const uid = String(claims.visitor_uid || '');
    if (!uid) {
      res.writeHead(400, {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      });
      res.end(JSON.stringify({ ok: false, error: 'No visitor_uid' }));
      return;
    }
    // Do NOT set Connection — forbidden on HTTP/2 and causes
    // net::ERR_HTTP2_PROTOCOL_ERROR in Chrome EventSource.
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Access-Control-Allow-Origin': '*',
      'X-Accel-Buffering': 'no',
    });
    res.write(': connected\n\n');
    res.write('event: hello\ndata: ' + JSON.stringify({
      ok: true,
      uid: uid,
      build: REALTIME_BUILD,
      conversation_id: parseInt(claims.conversation_id, 10) || 0,
    }) + '\n\n');
    registerVisitorSse(uid, res);
    // Replay recent message.new for this visitor / conv
    const convId = parseInt(claims.conversation_id, 10) || 0;
    const replayKeys = ['visitor:' + uid];
    if (convId > 0) replayKeys.push('conv:' + convId);
    replayKeys.forEach(function (key) {
      const list = recentMessageNew.get(key) || [];
      const now = Date.now();
      list.forEach(function (item) {
        if (!item || (now - (item.ts || 0)) > RECENT_TTL_MS) return;
        try {
          const parsed = JSON.parse(item.raw);
          if (parsed && parsed.event && parsed.data) {
            res.write('event: ' + parsed.event + '\ndata: ' + JSON.stringify(parsed.data) + '\n\n');
          }
        } catch (eR) { /* ignore */ }
      });
    });
    const keepAlive = setInterval(function () {
      try { res.write(': ping\n\n'); } catch (eP) {
        clearInterval(keepAlive);
      }
    }, 15000);
    req.on('close', function () {
      clearInterval(keepAlive);
    });
    return;
  }

  if (req.method === 'OPTIONS' && (urlPath === '/sse' || urlPath === '/sse/')) {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
    });
    res.end();
    return;
  }
