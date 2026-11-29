/* realtime/server/modules/08-server.js — part 8 of server.js */
        // Agent has the thread open — visitor ticks go to Read without an HTTP poll.
        if (role === 'agent' && event === 'agent.receipt_ack') {
          const data = (msg.data && typeof msg.data === 'object') ? msg.data : {};
          let cid = parseInt(data.conversation_id, 10) || 0;
          const mid = parseInt(data.message_id || data.up_to, 10) || 0;
          if (cid < 1 || mid < 1) return;
          const visitorUid = String(data.visitor_uid || '');
          const receipts = [{
            id: mid,
            delivery_status: 'read',
            is_read: true,
            is_delivered: true,
          }];
          const payload = {
            conversation_id: cid,
            for: 'visitor',
            up_to: mid,
            visitor_uid: visitorUid,
            receipts: receipts,
          };
          const channels = ['conv:' + cid];
          if (visitorUid) channels.push('visitor:' + visitorUid);
          publishMany(channels, 'message.receipts', payload);
          return;
        }

        if (role !== 'visitor') return;

        // Visitor text rides the socket. PHP is only the save behind Node.
        if (event === 'visitor.message') {
          const sendData = (msg.data && typeof msg.data === 'object') ? msg.data : {};
          touchVisitorSocket(ws);
          registerVisitorSocket(ws);
          forwardVisitorMessage(ws, claims, sendData);
          return;
        }

        // Echo proves browser can RECEIVE frames on this socket (no PHP hop)
        if (event === 'visitor.ws_probe') {
          if (ws.readyState === 1) {
            try {
              ws.send(JSON.stringify({
                type: 'event',
                event: 'ws.probe',
                data: {
                  ok: true,
                  ts: Date.now(),
                  channels: Array.from(ws._lcChannels || []),
                  pid: process.pid,
                },
              }));
            } catch (eProbe) { /* ignore */ }
          }
          return;
        }

        // Browser painted message.new — stop retransmit storm for this id
        if (event === 'message.ack') {
          const ackData = (msg.data && typeof msg.data === 'object') ? msg.data : {};
          const mid = parseInt(ackData.message_id, 10) || 0;
          const uidAck = String(claims.visitor_uid || '');
          if (uidAck && mid > 0) clearVisitorMsgAck(uidAck, mid);
          touchVisitorSocket(ws);
          registerVisitorSocket(ws);
          // Paint ack can also carry viewing → PHP delivered/read + staff ticks
          if (ackData.viewing !== undefined || ackData.conversation_id) {
            forwardVisitorReceiptAck(claims, ackData);
          }
          return;
        }

        // Explicit receipt ack (WS-only path — no HTTP visitor-ack from widget)
        if (event === 'visitor.receipt_ack') {
          const ackData = (msg.data && typeof msg.data === 'object') ? msg.data : {};
          touchVisitorSocket(ws);
          registerVisitorSocket(ws);
          forwardVisitorReceiptAck(claims, ackData);
          return;
        }

        // Visitor typing over WS — no HTTP typing.php / CORS dependency
        if (event === 'visitor.typing') {
          const data = (msg.data && typeof msg.data === 'object') ? msg.data : {};
          const claimCid = parseInt(claims.conversation_id, 10) || 0;
          let cid = parseInt(data.conversation_id, 10) || 0;
          if (cid < 1) cid = claimCid;
          if (cid < 1) return;
          touchVisitorSocket(ws);
          registerVisitorSocket(ws);
          const convCh = 'conv:' + cid;
          const staffCh = 'staff:conv:' + cid;
          const brandId = parseInt(claims.brand_id, 10) || parseInt(data.brand_id, 10) || 0;
          const agentId = parseInt(claims.agent_id, 10) || parseInt(data.agent_id, 10) || 0;
          if (!(ws._lcChannels && ws._lcChannels.has(convCh))) {
            subscribe(ws, convCh);
          }
          const channels = [convCh, staffCh];
          if (brandId > 0) channels.push('brand:' + brandId + ':inbox');
          if (agentId > 0) channels.push('agent:' + agentId);
          const draft = String(data.draft || data.preview || '').slice(0, 2000);
          const cleared = data.cleared === true || data.cleared === 1 || data.cleared === '1';
          const typingOn = !cleared && !(data.typing === false || data.typing === 0 || data.typing === '0' || data.typing === 'false');
          publishMany(channels, 'typing', {
            conversation_id: cid,
            role: 'visitor',
            typing: typingOn,
            cleared: cleared ? 1 : 0,
            preview: typingOn ? draft : '',
            draft: typingOn ? draft : '',
            name: String(data.name || ''),
          });
          return;
        }

        if (event !== 'visitor.presence') return;
        const claimCid = parseInt(claims.conversation_id, 10) || 0;
        const data = (msg.data && typeof msg.data === 'object') ? msg.data : {};
        // Prefer live payload cid — token can lag after reopen / continue
        let cid = parseInt(data.conversation_id, 10) || 0;
        if (cid < 1) cid = claimCid;
        if (cid < 1) return;
        const convCh = 'conv:' + cid;
        const staffCh = 'staff:conv:' + cid;
        const brandId = parseInt(claims.brand_id, 10) || parseInt(data.brand_id, 10) || 0;
        const agentId = parseInt(claims.agent_id, 10) || parseInt(data.agent_id, 10) || 0;
        // Auto-join so early presence isn't dropped pre-subscribe
        if (!(ws._lcChannels && ws._lcChannels.has(convCh))) {
          subscribe(ws, convCh);
          if (ws.readyState === 1) {
            try {
              ws.send(JSON.stringify({ type: 'subscribed', channel: convCh }));
            } catch (eSubAck) { /* ignore */ }
            replayMessageNew(ws, convCh);
          }
        }
        const presence = data.visitor_presence || data || {};
        const statusNow = String((presence && presence.status) || '').toLowerCase();
        if (statusNow) {
          ws._lcLastPresenceStatus = statusNow;
        }
        // Live presence from browser — cancel any pending socket-gone Left.
        cancelVisitorSocketGoneLeft(String(claims.visitor_uid || ''));
        // Fan to every staff surface that can paint the badge without waiting on poll
        const channels = [convCh, staffCh];
        if (brandId > 0) channels.push('brand:' + brandId + ':inbox');
        if (agentId > 0) channels.push('agent:' + agentId);
        publishMany(
          channels,
          'visitor.presence',
          {
            conversation_id: cid,
            visitor_presence: presence,
          }
        );
        return;
      }
    });

    ws.on('close', function () {
      // Snapshot before unsubscribe clears claims from tip maps.
      try { scheduleVisitorSocketGoneLeft(ws); } catch (eLeft) { /* ignore */ }
      allSockets.delete(ws);
      unsubscribeAll(ws);
    });
  });

  return wss;
}

// Server-side ping keeps the proxy from closing an idle socket when a
// background tab stops sending its own pings.
// Also replay recent message.new to visitors — same path that makes
// `pm2 restart` suddenly show missed bubbles (auth/subscribe replay).
setInterval(function () {
  allSockets.forEach(function (ws) {
    if (!ws._lcAuthed || ws.readyState !== 1) return;
    try { ws.send(JSON.stringify({ type: 'ping' })); } catch (e) { /* ignore */ }
    if (String((ws._lcClaims && ws._lcClaims.role) || '') === 'visitor') {
      try { refreshVisitorSocket(ws); } catch (eRef) { /* ignore */ }
    }
  });
  visitorPending.forEach(function (_list, uid) {
    flushVisitorPending(uid);
  });
}, 8000);

const httpServer = http.createServer(requestHandler);
wireWebSocket(httpServer);
httpServer.listen(PORT, HOST, function () {
  console.log('[livechat-realtime] HTTP listening on ' + HOST + ':' + PORT);
});

if (SSL_CERT && SSL_KEY && fs.existsSync(SSL_CERT) && fs.existsSync(SSL_KEY)) {
  const httpsServer = https.createServer({
    cert: fs.readFileSync(SSL_CERT),
    key: fs.readFileSync(SSL_KEY),
  }, requestHandler);
  wireWebSocket(httpsServer);
  httpsServer.listen(SSL_PORT, SSL_HOST, function () {
    console.log('[livechat-realtime] HTTPS/WSS listening on ' + SSL_HOST + ':' + SSL_PORT);
  });
} else if (SSL_CERT || SSL_KEY) {
  console.warn('[livechat-realtime] SSL_CERT/SSL_KEY set but file missing — WSS disabled');
}
