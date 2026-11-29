/* widget/src/presence/core/02-core.js — part 2 of core.js */
            if (fields.left_site || force === 'left' || force === 'tab_closed' || force === 'site_left') {
                status = 'left';
                label = 'Left website';
            } else if (force === 'away' || force === 'tab') {
                status = 'away';
                label = 'Tab';
            } else if (force === 'minimized' || !fields.chat_open) {
                status = 'minimized';
                label = 'Chat minimized';
            } else if (force === 'active') {
                if (tabHidden) {
                    status = 'away';
                    label = 'Tab';
                } else {
                    status = 'active';
                    label = 'Active';
                }
            } else if (tabHidden) {
                status = 'away';
                label = 'Tab';
            }

            return {
                status: status,
                label: label,
                widget_open: !!fields.chat_open,
                page_visible: !tabHidden,
                window_focused: !!fields.window_focused && !tabHidden,
                left_site: status === 'left',
                left_reason: status === 'left' ? (leftReason || 'left') : '',
                presence_ts: ts || nextPresenceTs(),
                last_seen: new Date().toISOString()
            };
        }

        function pushPresenceOverWs(fields, ts, fromStatus) {
            var cid = parseInt(conversationId, 10) || 0;
            if (cid < 1) {
                try { cid = parseInt(getStoredConversationId(), 10) || 0; } catch (eCid) { cid = 0; }
            }
            if (cid < 1) return false;
            var payload = localPresencePayload(fields, ts);
            payload.from_status = fromStatus || '';
            payload.presence_ts = ts || nextPresenceTs();
            var eventData = {
                conversation_id: cid,
                visitor_presence: payload
            };
            var brandId = parseInt((settings && settings.brand_id) || 0, 10) || 0;
            if (brandId > 0) eventData.brand_id = brandId;
            var clients = [realtimeClient, presenceClient];
            for (var i = 0; i < clients.length; i++) {
                var client = clients[i];
                if (!(client && typeof client.publishClientEvent === 'function')) continue;
                try {
                    if (typeof client.subscribe === 'function') {
                        client.subscribe('conv:' + cid);
                    }
                } catch (eSub) {}
                try {
                    if (client.publishClientEvent('visitor.presence', eventData)) {
                        return true;
                    }
                } catch (ePub) {}
                try {
                    var sock = client.ws || (client.driver && client.driver.ws) || null;
                    if (sock && sock.readyState === 1) {
                        sock.send(JSON.stringify({
                            type: 'client_event',
                            event: 'visitor.presence',
                            data: eventData
                        }));
                        return true;
                    }
                } catch (eRaw) {}
            }
            return false;
        }

        function kickVisitorRealtimeForPresence() {
            try {
                if (typeof loadRealtimeScript === 'function') {
                    loadRealtimeScript(function () {
                        if (typeof initVisitorRealtime === 'function') {
                            initVisitorRealtime();
                        }
                    });
                }
            } catch (eKick) {}
        }

        function schedulePresenceWsRetry() {
            if (presenceFlushTimer) return;
            var wait = presenceRetryAttempt < 8 ? 30 : (presenceRetryAttempt < 20 ? 100 : 250);
            presenceFlushTimer = setTimeout(function () {
                presenceFlushTimer = null;
                if (!pendingPresenceFields) {
                    presenceRetryAttempt = 0;
                    return;
                }
                presenceRetryAttempt += 1;
                if (presenceRetryAttempt === 1 || presenceRetryAttempt === 4) {
                    kickVisitorRealtimeForPresence();
                }
                var ts = pendingPresenceFields._ts || nextPresenceTs();
                if (pushPresenceOverWs(pendingPresenceFields, ts, pendingPresenceFields._from || '')) {
                    lastPresenceKey = presenceKey(pendingPresenceFields);
                    pendingPresenceFields = null;
                    presenceRetryAttempt = 0;
                    return;
                }
                schedulePresenceWsRetry();
            }, wait);
        }

        function persistPresenceHttp(fields, useBeacon, ts, fromStatus) {
            var cid = parseInt(conversationId, 10) || 0;
            var local = localPresencePayload(fields, ts);
            var payload = {
                visitor_uid: visitorUid,
                brand_key: brandKey,
                conversation_id: cid > 0 ? cid : undefined,
                chat_open: fields.chat_open,
                page_visible: fields.page_visible,
                window_focused: fields.window_focused ? 1 : 0,
                status: local.status,
                from_status: fromStatus || '',
                left_site: (local.status === 'left' || fields.left_site) ? 1 : 0,
                left_reason: local.left_reason || fields.left_reason || '',
                presence_ts: ts || nextPresenceTs(),
                public_ipv4: publicIpv4,
                event: 'presence'
            };
            if (!payload.conversation_id) {
                delete payload.conversation_id;
            }
            if (!payload.left_reason) {
                delete payload.left_reason;
            }
            var body = JSON.stringify(payload);
            var endpoint = siteUrl + '/api/visitor-presence.php';
            // Beacon first on unload/Left — more reliable than fetch during teardown.
            if (useBeacon && navigator.sendBeacon) {
                try {
                    navigator.sendBeacon(endpoint, new Blob([body], { type: 'text/plain' }));
                } catch (err2) {}
            }
            try {
                fetch(endpoint, {
                    method: 'POST',
                    headers: apiHeaders({ 'Content-Type': 'application/json' }),
                    body: body,
                    keepalive: true
                }).catch(function () {});
            } catch (err) {}
        }

        function presenceKey(fields) {
            fields = fields || {};
            var st = localPresencePayload(fields, 1).status;
            return st + ':' + (fields.chat_open ? 1 : 0) + ':' + (fields.page_visible ? 1 : 0) +
                (fields.left_site ? ':left' : '');
        }

        reportEngagementPresence = function (useBeacon, force, extraFields) {
            if (!visitorUid) return;
            var fields = engagementFields();
            if (extraFields) {
                for (var ek in extraFields) {
                    if (Object.prototype.hasOwnProperty.call(extraFields, ek)) {
                        fields[ek] = extraFields[ek];
                    }
                }
            }
            var nextStatusPreview = localPresencePayload(fields, 1).status;
            var shippingLeft = nextStatusPreview === 'left' || !!fields.left_site;
            // Zero-tolerance: after Left stamp, never overwrite with Active/Minimized/Away.
            // Only emitPresenceBackOnTab / Active clear siteLeaveSent deliberately.
            if (siteLeaveSent && !shippingLeft) {
                return;
            }
            var ts = nextPresenceTs();
            var fromStatus = lastReportedStatus || '';
            var nextStatus = localPresencePayload(fields, ts).status;
            var key = presenceKey(fields);
            if (!force && key === lastPresenceKey && nextStatus === lastReportedStatus) {
                return;
            }
            fields._ts = ts;
            fields._from = fromStatus;
            var wsOk = pushPresenceOverWs(fields, ts, fromStatus);
            if (wsOk) {
                lastPresenceKey = key;
                pendingPresenceFields = null;
                presenceRetryAttempt = 0;
            } else {
                pendingPresenceFields = fields;
                presenceRetryAttempt = 0;
                kickVisitorRealtimeForPresence();
                schedulePresenceWsRetry();
            }
            // Always HTTP+beacon for Left — WS often dies before the frame lands.
            if (useBeacon || shippingLeft) {
                persistPresenceHttp(fields, true, ts, fromStatus);
            }
            lastReportedStatus = nextStatus;
        };
