/**
 * admin-chat/22-receipts.js — Receipts / read ticks
 */
    function cascadeAgentTicksFromHighWater() {
        if (!messagesEl) return;
        messagesEl.querySelectorAll('.lc-msg.agent').forEach(function (msgEl) {
            var raw = String(msgEl.getAttribute('data-id') || '');
            if (raw.indexOf('temp_') === 0) return;
            var mid = parseInt(raw, 10) || 0;
            if (mid < 1) return;
            if (maxKnownReadAgentMsgId > 0 && mid <= maxKnownReadAgentMsgId) {
                setAgentMsgTickStatus(msgEl, 'read');
            } else if (maxKnownDeliveredAgentMsgId > 0 && mid <= maxKnownDeliveredAgentMsgId) {
                setAgentMsgTickStatus(msgEl, 'delivered');
            }
        });
    }

    function applyReceipts(receipts) {
        if (!receipts || !receipts.length || !messagesEl) return;
        var maxRead = maxKnownReadAgentMsgId;
        var maxDel = maxKnownDeliveredAgentMsgId;
        // Highest ids first so temp promote binds the newest send correctly
        var sorted = receipts.slice().sort(function (a, b) {
            return (parseInt(b && b.id, 10) || 0) - (parseInt(a && a.id, 10) || 0);
        });
        sorted.forEach(function (r) {
            var rid = parseInt(r && r.id, 10) || 0;
            if (rid < 1) return;
            var status = receiptStatusOf(r);
            if (status === 'read' && rid > maxRead) maxRead = rid;
            if ((status === 'read' || status === 'delivered') && rid > maxDel) maxDel = rid;
            var msgEl = resolveAgentMsgEl(rid);
            if (!msgEl) {
                var prev = pendingReceiptsById[rid];
                if (!prev || receiptRank(status) >= receiptRank(receiptStatusOf(prev))) {
                    pendingReceiptsById[rid] = r;
                }
                return;
            }
            delete pendingReceiptsById[rid];
            setAgentMsgTickStatus(msgEl, status);
        });
        maxKnownReadAgentMsgId = Math.max(maxKnownReadAgentMsgId, maxRead);
        maxKnownDeliveredAgentMsgId = Math.max(maxKnownDeliveredAgentMsgId, maxDel);
        cascadeAgentTicksFromHighWater();
    }

    function flushPendingReceiptForId(messageId) {
        messageId = parseInt(messageId, 10) || 0;
        if (messageId < 1) return;
        if (pendingReceiptsById[messageId]) {
            applyReceipts([pendingReceiptsById[messageId]]);
        }
        if (maxKnownReadAgentMsgId > 0 || maxKnownDeliveredAgentMsgId > 0) {
            cascadeAgentTicksFromHighWater();
        }
        if (typeof window.__lcSyncReceiptsNow === 'function') {
            window.__lcSyncReceiptsNow();
        }
        scheduleReceiptSyncBursts();
    }

    /** Visitor replied -> prior agent bubbles were seen (same as WhatsApp). */

    function markPriorAgentTicksRead(beforeMsgId) {
        beforeMsgId = parseInt(beforeMsgId, 10) || 0;
        if (!messagesEl) return;
        var bumpTo = 0;
        var nodes = messagesEl.querySelectorAll('.lc-msg');
        var reachedVisitor = beforeMsgId < 1;
        // Walk top→bottom: everything before this visitor message was on screen
        for (var i = 0; i < nodes.length; i++) {
            var msgEl = nodes[i];
            var raw = String(msgEl.getAttribute('data-id') || '');
            var mid = parseInt(raw, 10) || 0;
            if (!reachedVisitor && beforeMsgId > 0 && mid === beforeMsgId) {
                reachedVisitor = true;
                continue;
            }
            if (reachedVisitor && beforeMsgId > 0) continue;
            if (!msgEl.classList.contains('agent')) continue;
            setAgentMsgTickStatus(msgEl, 'read');
            if (mid > bumpTo) bumpTo = mid;
        }
        if (bumpTo > maxKnownReadAgentMsgId) maxKnownReadAgentMsgId = bumpTo;
        if (bumpTo > maxKnownDeliveredAgentMsgId) maxKnownDeliveredAgentMsgId = bumpTo;
        if (typeof window.__lcSyncReceiptsNow === 'function') {
            window.__lcSyncReceiptsNow();
        }
    }

    var receiptSyncTimers = [];

    function clearReceiptSyncBursts() {
        receiptSyncTimers.forEach(function (t) { clearTimeout(t); });
        receiptSyncTimers = [];
    }

    function scheduleReceiptSyncBursts() {
        if (!selectedId) return;
        clearReceiptSyncBursts();
        [80, 250, 800].forEach(function (ms) {
            receiptSyncTimers.push(setTimeout(function () {
                if (selectedId && typeof window.__lcSyncReceiptsNow === 'function') {
                    window.__lcSyncReceiptsNow();
                }
            }, ms));
        });
    }
