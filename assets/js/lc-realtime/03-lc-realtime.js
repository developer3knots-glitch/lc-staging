/* assets/js/lc-realtime/03-lc-realtime.js — part 3 of lc-realtime.js */
                self.ws.onclose = function () {
                    self.connected = false;
                    if (self.pingTimer) {
                        clearInterval(self.pingTimer);
                        self.pingTimer = null;
                    }
                    self._opening = false;
                    self.scheduleReconnect();
                    finish();
                };

                self.ws.onerror = function () {
                    /* onclose handles reconnect */
                };
            });
        }

        // Optional async token refresh (widget/admin can pass getToken)
        if (typeof self.opts.getToken === 'function') {
            try {
                return Promise.resolve(self.opts.getToken()).then(function (token) {
                    return beginWithToken(token || self.opts.token || '');
                }).catch(function () {
                    return beginWithToken(self.opts.token || '');
                });
            } catch (e) {
                return beginWithToken(self.opts.token || '');
            }
        }

        return beginWithToken(self.opts.token || '');
    };

    function create(opts) {
        opts = opts || {};
        var mode = (opts.mode || 'poll').toLowerCase();
        if (mode === 'ws' && opts.wsUrl) {
            return new WebSocketDriver(opts);
        }
        return new PollDriver(opts);
    }

    global.LCRealtime = {
        create: create,
        PollDriver: PollDriver,
        WebSocketDriver: WebSocketDriver
    };
})(typeof window !== 'undefined' ? window : this);
