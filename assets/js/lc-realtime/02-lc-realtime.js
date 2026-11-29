/* assets/js/lc-realtime/02-lc-realtime.js — part 2 of lc-realtime.js */
    WebSocketDriver.prototype._clearSocket = function (suppressReconnect) {
        if (this.pingTimer) {
            clearInterval(this.pingTimer);
            this.pingTimer = null;
        }
        if (this.ws) {
            var old = this.ws;
            this.ws = null;
            try {
                old.onmessage = null;
                old.onerror = null;
                old.onclose = function () {};
                // Closing a CONNECTING socket triggers Chrome:
                // "WebSocket is closed before the connection is established"
                if (old.readyState === 0) {
                    old.onopen = function () {
                        try { old.close(); } catch (e2) { /* ignore */ }
                    };
                } else {
                    old.onopen = null;
                    if (old.readyState === 1) {
                        old.close();
                    }
                }
            } catch (e) { /* ignore */ }
        }
    };

    WebSocketDriver.prototype.disconnect = function () {
        this.shouldRun = false;
        this.connected = false;
        this._opening = false;
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }
        this._clearSocket(true);
        emitAll(this.handlers, 'disconnected', { mode: 'ws' });
    };

    WebSocketDriver.prototype.scheduleReconnect = function () {
        var self = this;
        if (!self.shouldRun) return;
        self.connected = false;
        emitAll(self.handlers, 'disconnected', { mode: 'ws' });
        if (typeof self.opts.fallbackPoll === 'function') {
            try { self.opts.fallbackPoll(); } catch (e) { /* ignore */ }
        }
        if (self.reconnectTimer) clearTimeout(self.reconnectTimer);
        // Fast reconnect: 200ms, 400ms, 800ms... cap 5s (was 30s — caused missed msgs)
        var delay = Math.min(5000, 200 * Math.pow(2, Math.min(self.retries, 5)));
        self.retries += 1;
        self.reconnectTimer = setTimeout(function () {
            self.reconnectTimer = null;
            self.openSocket();
        }, delay);
    };

    WebSocketDriver.prototype.openSocket = function () {
        var self = this;
        var wsUrl = self.opts.wsUrl || '';
        if (!wsUrl || !global.WebSocket) {
            return Promise.resolve();
        }
        // A token fetch that never returns used to leave _opening stuck and
        // swallow every later reconnect.
        if (self._opening && self._openingSince && (Date.now() - self._openingSince) < 8000) {
            return Promise.resolve();
        }
        self._opening = true;
        self._openingSince = Date.now();

        // Drop prior socket without double-reconnect
        self._clearSocket(true);

        function beginWithToken(token) {
            if (!token || !self.shouldRun) {
                self._opening = false;
                if (self.shouldRun) self.scheduleReconnect();
                return Promise.resolve();
            }
            self.opts.token = token;

            return new Promise(function (resolve) {
                var settled = false;
                function finish() {
                    if (settled) return;
                    settled = true;
                    self._opening = false;
                    resolve();
                }

                try {
                    self.ws = new WebSocket(wsUrl);
                } catch (e) {
                    self._opening = false;
                    self.scheduleReconnect();
                    finish();
                    return;
                }

                self.ws.onopen = function () {
                    try {
                        // Always use latest opts.token (may have been refreshed mid-handshake)
                        var authToken = self.opts.token || token || '';
                        self.ws.send(JSON.stringify({ type: 'auth', token: authToken }));
                    } catch (e) {
                        self.scheduleReconnect();
                        finish();
                    }
                };

                self.ws.onmessage = function (ev) {
                    var msg;
                    try { msg = JSON.parse(ev.data); } catch (e) { return; }
                    if (!msg || !msg.type) return;
                    // Raw counter — proves frames reached THIS browser socket
                    self._frameCount = (self._frameCount || 0) + 1;
                    self._lastFrameAt = Date.now();
                    self._lastFrameType = String(msg.type || '') + (msg.event ? (':' + msg.event) : '');
                    try {
                        global.__lcWsFrameCount = (global.__lcWsFrameCount || 0) + 1;
                        global.__lcWsLastFrameAt = self._lastFrameAt;
                        global.__lcWsLastFrameType = self._lastFrameType;
                    } catch (eDbg) {}

                    if (msg.type === 'auth.ok') {
                        self.connected = true;
                        self.retries = 0;
                        self._lastPongAt = Date.now();
                        self._authedChannels = {};
                        (msg.channels || []).forEach(function (ch) {
                            self._authedChannels[String(ch)] = true;
                        });
                        // Re-join dynamic channels (e.g. conv:ID) after every auth/reconnect
                        self._flushWantedChannels();
                        emitAll(self.handlers, 'connected', { mode: 'ws', channels: msg.channels || [] });
                        if (self.pingTimer) clearInterval(self.pingTimer);
                        self._lastPingTick = Date.now();
                        self.pingTimer = setInterval(function () {
                            if (!self.ws || self.ws.readyState !== 1) return;
                            var now = Date.now();
                            var gap = now - (self._lastPingTick || now);
                            self._lastPingTick = now;
                            // Background tabs freeze timers. A late tick is not a dead socket.
                            if (gap > 30000) {
                                self._lastPongAt = now;
                                try { self.ws.send(JSON.stringify({ type: 'ping' })); } catch (e2) {}
                                return;
                            }
                            // Dead / half-open watchdog: require ~3 missed ping rounds (~15s).
                            // A 5s cutoff raced the 5s ping interval and caused reconnect storms
                            // (admin then spammed agent-conversations.php on every connected).
                            var lastIn = self._lastFrameAt || self._lastPongAt || 0;
                            if (lastIn && (now - lastIn) > 15000) {
                                self.connected = false;
                                self._clearSocket(true);
                                self.scheduleReconnect();
                                return;
                            }
                            try { self.ws.send(JSON.stringify({ type: 'ping' })); } catch (e2) {}
                        }, 5000);
                        finish();
                        return;
                    }

                    if (msg.type === 'subscribed') {
                        if (msg.channel) self._authedChannels[String(msg.channel)] = true;
                        return;
                    }

                    if (msg.type === 'auth.error') {
                        self.connected = false;
                        // Force token refresh path on next open
                        self.opts.token = '';
                        self.scheduleReconnect();
                        finish();
                        return;
                    }

                    if (msg.type === 'pong' || msg.type === 'ping') {
                        self._lastPongAt = Date.now();
                        if (msg.type === 'ping' && self.ws && self.ws.readyState === 1) {
                            try { self.ws.send(JSON.stringify({ type: 'pong' })); } catch (e3) { /* ignore */ }
