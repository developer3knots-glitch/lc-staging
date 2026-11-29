/* widget/src/chat/send/01-send.js — part 1 of send.js */
/**
 * chat/send.js — Send chat message (WS) + retry / finish
 */
    function publishVisitorMessage(msg, tempId) {
        if (!realtimeClient || typeof realtimeClient.publishClientEvent !== 'function') return false;
        return !!realtimeClient.publishClientEvent('visitor.message', {
            temp_id: tempId,
            conversation_id: parseInt(conversationId, 10) || 0,
            chat_token: chatToken || getStoredChatToken() || '',
            brand_key: brandKey,
            message: msg,
            public_ipv4: publicIpv4 || '',
            lc_hp: readHoneypotField('lc-honeypot') || ''
        });
    }

    function failVisitorSendLocal(tempId, sendBtn) {
        visitorTextInFlight = Math.max(0, visitorTextInFlight - 1);
        if (sendBtn && visitorTextInFlight === 0) sendBtn.classList.remove('is-sending');
        if (resumeDraftSend) {
            resumeDraftSend = false;
            showResumeComposer();
            return;
        }
        markVisitorSendFailed(tempId);
    }

    function handleVisitorMessageResult(data) {
        data = data || {};
        var tempId = String(data.temp_id || '');
        var pending = tempId ? visitorSendPending[tempId] : null;
        if (!pending || pending.settled) return;
        pending.settled = true;
        if (pending.timer) clearTimeout(pending.timer);
        delete visitorSendPending[tempId];
        if (data.success) {
            finishVisitorSend(data, tempId, pending.wasClosed, pending.sendBtn);
            return;
        }
        var err = data.error ? String(data.error) : '';
        if (!pending.isRetry && /invalid session/i.test(err)) {
            refreshChatToken().then(function () {
                postVisitorMessage(pending.msg, tempId, pending.wasClosed, pending.sendBtn, true);
            });
            return;
        }
        finishVisitorSend({ success: false, error: err || 'Could not send. Please try again.' }, tempId, pending.wasClosed, pending.sendBtn);
    }

    function postVisitorMessage(msg, tempId, wasClosed, sendBtn, isRetry) {

/* LC widget module: 10-send-boot.js — Send path + bootWidget */
        function arm() {
            if (visitorSendPending[tempId] && visitorSendPending[tempId].timer) {
                clearTimeout(visitorSendPending[tempId].timer);
            }
            visitorSendPending[tempId] = {
                msg: msg,
                wasClosed: wasClosed,
                sendBtn: sendBtn,
                isRetry: !!isRetry,
                settled: false,
                timer: setTimeout(function () {
                    var row = visitorSendPending[tempId];
                    if (!row || row.settled) return;
                    row.settled = true;
                    delete visitorSendPending[tempId];
                    failVisitorSendLocal(tempId, sendBtn);
                }, 12000)
            };
        }
        if (publishVisitorMessage(msg, tempId)) {
            arm();
            return;
        }
        loadRealtimeScript(function () {
            try { initVisitorRealtime(); } catch (eInit) {}
            var tries = 0;
            var wait = setInterval(function () {
                tries += 1;
                if (publishVisitorMessage(msg, tempId)) {
                    clearInterval(wait);
                    arm();
                    return;
                }
                if (tries >= 8) {
                    clearInterval(wait);
                    failVisitorSendLocal(tempId, sendBtn);
                }
            }, 250);
        });
    }

    function markVisitorSendFailed(tempId) {
        var pending = document.querySelector('#lc-panel-messages [data-msg-id="' + tempId + '"]');
        if (!pending) return;
        var body = pending.querySelector('.lcw-msg-body');
        var text = body ? String(body.textContent || '').replace(/\s+/g, ' ').trim() : '';
        if (text) {
            var nodes = document.querySelectorAll('#lc-panel-messages [data-msg-id]');
            for (var i = 0; i < nodes.length; i++) {
                var id = nodes[i].getAttribute('data-msg-id') || '';
                if (!/^\d+$/.test(id) || nodes[i] === pending) continue;
                var other = nodes[i].querySelector('.lcw-msg-body');
                if (other && String(other.textContent || '').replace(/\s+/g, ' ').trim() === text) {
                    pending.remove();
                    return;
                }
            }
        }
        pending.classList.remove('lcw-msg-pending');
        pending.classList.add('lcw-msg-failed');
        pending.removeAttribute('data-retrying');
        updateVisitorTicks(String(tempId), 'failed');
    }

    function retryVisitorMessage(wrap) {
        if (!wrap || wrap.getAttribute('data-retrying') === '1') return;
        if (Date.now() < sendCooldownUntil) return;
        var tempId = wrap.getAttribute('data-msg-id') || '';
        var body = wrap.querySelector('.lcw-msg-body');
        var msg = body ? String(body.textContent || '').trim() : '';
        if (!tempId || !msg) return;
        wrap.setAttribute('data-retrying', '1');
        wrap.classList.remove('lcw-msg-failed');
        wrap.classList.add('lcw-msg-pending');
        updateVisitorTicks(tempId, 'pending');
        var sendBtn = document.getElementById('lc-send');
        if (sendBtn) sendBtn.classList.add('is-sending');
        var wasClosed = chatClosed;
        visitorTextInFlight += 1;
        refreshChatToken().then(function () {
            return postVisitorMessage(msg, tempId, wasClosed, sendBtn, true);
        }).catch(function () {
            visitorTextInFlight = Math.max(0, visitorTextInFlight - 1);
            if (sendBtn) sendBtn.classList.remove('is-sending');
            markVisitorSendFailed(tempId);
        });
    }
