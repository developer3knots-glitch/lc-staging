/**
 * assets/js/admin-core/05-admin-core.js — split from admin-core.js
 */
        function notifyIncomingChat(payload) {
            payload = payload || {};
            if (payload.notify === false || payload.notify === 0 || payload.notify === '0') {
                return false;
            }
            var cid = parseInt(payload.conversation_id, 10) || 0;
            var dedupeKey = 'incoming:' + (cid || payload.visitor_id || payload.visitor_uid || '');
            var name = payload.name || 'Visitor';
            var detail = payload.page_path || payload.ip || '';
            var incomingReturning = payload.returning === true || payload.returning === 1 || payload.returning === '1'
                || payload.is_returning === true || payload.is_returning === 1 || payload.is_returning === '1';
            var incomingContinued = payload.continued === true || payload.continued === 1 || payload.continued === '1';
            var incomingKnown = payload.returning !== undefined || payload.is_returning !== undefined || incomingContinued;
            var incomingEvent = incomingContinued
                ? 'chat_continued'
                : (incomingReturning ? 'chat_return' : (incomingKnown ? 'chat_new' : 'queue_waiting'));
            if (window.LCNotifyEnabled && !window.LCNotifyEnabled(incomingEvent)) {
                return false;
            }
            if (!canNotifyVisitor(dedupeKey)) return false;
            var incomingTitle = (incomingReturning || incomingContinued) ? 'Returning visitor' : 'Incoming chat';
            var incomingBody = (incomingReturning || incomingContinued)
                ? ((name || 'Visitor') + ' started a chat again')
                : ((name || 'Visitor') + ' is waiting' + (detail ? ' — ' + detail : ''));
            var chatUrl = cid
                ? (notifyBase + '/admin/chats.php?id=' + cid)
                : (notifyBase + '/admin/chats.php');
            showIncomingToast(name, detail, chatUrl, incomingTitle);
            fireBrowserPush(name, detail, dedupeKey, {
                title: incomingTitle,
                body: incomingBody,
                tag: 'lc-incoming-' + String(cid || dedupeKey),
                url: chatUrl
            });
            window.LC_INCOMING_AT = Date.now();
            if (window.LCNotifySound && typeof window.LCNotifySound.play === 'function') {
                window.LCNotifySound.play({ force: true, event: incomingEvent });
            }
            if (window.LCTabNotify && typeof window.LCTabNotify.pulse === 'function') {
                window.LCTabNotify.pulse(1);
            }
            return true;
        }

        function notifyChatTransfer(payload) {
            payload = payload || {};
            if (payload.notify === false || payload.notify === 0 || payload.notify === '0') {
                return false;
            }
            var myId = parseInt(window.LC_AGENT_ID, 10) || 0;
            var targetId = parseInt(payload.target_agent_id, 10) || 0;
            if (myId > 0 && targetId > 0 && targetId !== myId) return false;
            if (window.LCNotifyEnabled && !window.LCNotifyEnabled('chat_transfer')) return false;

            var cid = parseInt(payload.conversation_id, 10) || 0;
            var fromId = parseInt(payload.from_agent_id, 10) || 0;
            var dedupeKey = 'transfer:' + (cid || '0') + ':' + (fromId || payload.from_agent_name || '');
            if (!canNotifyVisitor(dedupeKey)) return false;

            var visitor = payload.name || 'Visitor';
            var fromName = payload.from_agent_name || 'An agent';
            var note = String(payload.note || '').replace(/\s+/g, ' ').trim();
            if (note.length > 90) note = note.slice(0, 87) + '...';
            var line = fromName + ' transferred ' + visitor;
            var chatUrl = cid
                ? (notifyBase + '/admin/chats.php?id=' + cid)
                : (notifyBase + '/admin/chats.php');
            showTransferToast(line, note, chatUrl);
            fireBrowserPush(visitor, note, dedupeKey, {
                title: 'Chat transferred to you',
                body: line + (note ? ' — ' + note : ''),
                tag: 'lc-transfer-' + String(cid || dedupeKey),
                url: chatUrl
            });
            if (window.LCNotifySound && typeof window.LCNotifySound.play === 'function') {
                window.LCNotifySound.play({ force: true, event: 'chat_transfer' });
            }
            if (window.LCTabNotify && typeof window.LCTabNotify.pulse === 'function') {
                window.LCTabNotify.pulse(1);
            }
            return true;
        }

        window.LCTransferNotify = notifyChatTransfer;
        window.LCNotifyLand = notifyLand;
        window.LCNotifyIncoming = notifyIncomingChat;
        window.LCNotifyLeft = notifyLeft;
        window.LCNotifyBrowser = function (opts) {
            opts = opts || {};
            var eventName = String(opts.event || '');
            if (eventName && window.LCNotifyEnabled && !window.LCNotifyEnabled(eventName)) return false;
            var key = String(opts.dedupe || opts.tag || '');
            if (key && !canNotifyVisitor(key)) return false;
            var cid = parseInt(opts.conversation_id, 10) || 0;
            var url = opts.url || (cid ? (notifyBase + '/admin/chats.php?id=' + cid) : (notifyBase + '/admin/chats.php'));
            fireBrowserPush(opts.name || 'Visitor', opts.detail || '', key || Date.now(), {
                title: opts.title || 'Live chat',
                body: opts.body || ((opts.name || 'Visitor') + (opts.detail ? ' — ' + opts.detail : '')),
                tag: String(opts.tag || key || 'lc-alert'),
                url: url
            });
            return true;
        };

        function notifyVisitorMessage(payload) {
            payload = payload || {};
            if (payload.alert !== 'message') return false;
            if (window.LCNotifyEnabled && !window.LCNotifyEnabled('message_other')) return false;
            var msg = payload.message || {};
            if (msg.sender_type && msg.sender_type !== 'visitor') return false;
            var cid = parseInt(payload.conversation_id, 10) || 0;
            var mid = parseInt(msg.id || payload.message_id, 10) || 0;
            if (!canNotifyVisitor('msg:' + (mid || cid || ''))) return false;
            var text = String(msg.message || '').replace(/\s+/g, ' ').trim();
            if (text.length > 140) text = text.slice(0, 137) + '...';
            var name = payload.name || 'Visitor';
            var chatUrl = cid ? (notifyBase + '/admin/chats.php?id=' + cid) : (notifyBase + '/admin/chats.php');
            fireBrowserPush(name, text, 'msg:' + (mid || cid), {
                title: 'New message',
                body: name + (text ? ' — ' + text : ' sent a message'),
                tag: 'lc-msg-' + String(mid || cid),
                url: chatUrl
            });
            if (window.LCNotifySound && typeof window.LCNotifySound.play === 'function') {
                window.LCNotifySound.play({ force: true, event: 'message_other' });
            }
            if (window.LCTabNotify && typeof window.LCTabNotify.pulse === 'function') {
                window.LCTabNotify.pulse(1);
            }
            return true;
        }

        function notifyConversationUpdate(payload) {
            payload = payload || {};
            var cid = parseInt(payload.conversation_id, 10) || 0;
            if (!cid || String(payload.status || '') !== 'closed') return;
            var by = String(payload.closed_by || '');
            var eventName = by === 'visitor' ? 'chat_closed' : (by === 'leave' ? 'visitor_left' : '');
            if (!eventName) return;
            if (window.LCNotifyEnabled && !window.LCNotifyEnabled(eventName)) return;
            if (by === 'leave') {
                notifyLeft({
                    visitor_id: payload.visitor_id || '',
                    visitor_uid: payload.visitor_uid || '',
                    conversation_id: cid,
                    name: payload.name || 'Visitor',
                    page_path: payload.page_path || '',
                    presence: 'left'
                });
                return;
            }
            if (!canNotifyVisitor('close:' + cid)) return;
            var closedName = payload.name || 'Visitor';
            var closedUrl = notifyBase + '/admin/chats.php?id=' + cid;
            fireBrowserPush(closedName, '', 'close:' + cid, {
                title: 'Chat closed',
                body: closedName + ' closed the chat',
                tag: 'lc-closed-' + cid,
                url: closedUrl
            });
            if (window.LCNotifySound && typeof window.LCNotifySound.play === 'function') {
                window.LCNotifySound.play({ force: true, event: 'chat_closed' });
            }
            if (window.LCTabNotify && typeof window.LCTabNotify.pulse === 'function') {
                window.LCTabNotify.pulse(1);
            }
        }

        function handleTrafficEvent(payload) {
            payload = payload || {};
            var presence = String(payload.presence || 'browsing').toLowerCase();
            if (presence === 'left') {
                notifyLeft(payload);
                return;
            }
            if (presence === 'queued' || payload.is_incoming || payload.status === 'waiting') {
                if (payload.notify === true || payload.notify === 1 || payload.notify === '1' || payload.is_incoming) {
                    notifyIncomingChat(payload);
                }
                return;
            }
            // Instant path — only when server says this is a land/return.
            if (payload.notify === true || payload.notify === 1 || payload.notify === '1' || payload.is_new) {
                notifyLand(Object.assign({}, payload, { notify: true, presence: presence || 'browsing' }), 'ws');
            }
        }
