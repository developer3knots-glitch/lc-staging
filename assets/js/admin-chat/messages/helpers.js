/**
 * admin-chat/21-msg-helpers.js — esc / time / ticks helpers
 */
    function esc(s) {
        var d = document.createElement('div');
        d.textContent = s || '';
        return d.innerHTML;
    }

    function timeHtml(ts) {
        if (!ts || !window.LCTime) {
            return '';
        }
        var iso = window.LCTime.toIso(ts);
        if (!iso) {
            return '';
        }
        return '<span class="lc-time" data-timestamp="' + esc(iso) + '">' + esc(window.LCTime.formatRelative(iso)) + '</span>';
    }

    /** Official dual-check SVGs - read uses hardcoded #53bdeb fill (CSS cannot wash to white). */

    function tickSvg(double, fillColor) {
        var fill = fillColor || 'currentColor';
        if (double) {
            return '<svg class="lc-tick-svg" viewBox="0 0 16 11" width="16" height="11" aria-hidden="true" focusable="false">' +
                '<path fill="' + fill + '" d="M11.071.653a.75.75 0 0 1 .076 1.057l-5.5 6.25a.75.75 0 0 1-1.106.027L1.4 4.95a.75.75 0 1 1 1.1-1.02l2.48 2.67L10.013.73A.75.75 0 0 1 11.07.653z"/>' +
                '<path fill="' + fill + '" d="M14.571.653a.75.75 0 0 1 .076 1.057l-5.5 6.25a.75.75 0 0 1-1.106.027l-.55-.53 1.06-1.2.04.04 4.92-5.59A.75.75 0 0 1 14.57.653z"/>' +
                '</svg>';
        }
        return '<svg class="lc-tick-svg" viewBox="0 0 12 11" width="12" height="11" aria-hidden="true" focusable="false">' +
            '<path fill="' + fill + '" d="M11.071.653a.75.75 0 0 1 .076 1.057l-5.5 6.25a.75.75 0 0 1-1.106.027L1.4 4.95a.75.75 0 1 1 1.1-1.02l2.48 2.67L10.013.73A.75.75 0 0 1 11.07.653z"/>' +
            '</svg>';
    }

    function msgTicksHtml(status) {
        status = status || 'sent';
        if (status === 'read') {
            return '<span class="lc-msg-ticks is-read" title="Seen" aria-label="Seen" style="color:#53bdeb!important">' + tickSvg(true, '#53bdeb') + '</span>';
        }
        if (status === 'delivered') {
            return '<span class="lc-msg-ticks is-delivered" title="Delivered" aria-label="Delivered" style="color:rgba(255,255,255,0.55)!important">' + tickSvg(true, 'rgba(255,255,255,0.55)') + '</span>';
        }
        return '<span class="lc-msg-ticks is-sent" title="Sent" aria-label="Sent" style="color:rgba(255,255,255,0.55)!important">' + tickSvg(false, 'rgba(255,255,255,0.55)') + '</span>';
    }

    var pendingReceiptsById = {};
    var lastAgentReceipts = null;
    var maxKnownReadAgentMsgId = 0;
    var maxKnownDeliveredAgentMsgId = 0;

    function receiptRank(status) {
        if (status === 'read') return 3;
        if (status === 'delivered') return 2;
        if (status === 'pending') return 0;
        return 1; // sent
    }

    function tickStatusFromEl(el) {
        if (!el) return 'sent';
        if (el.classList.contains('is-read')) return 'read';
        if (el.classList.contains('is-delivered')) return 'delivered';
        return 'sent';
    }

    function receiptStatusOf(r) {
        if (!r) return 'sent';
        return r.delivery_status || (r.is_read ? 'read' : (r.is_delivered ? 'delivered' : 'sent'));
    }

    /** WhatsApp-style: only upgrade sent -> delivered -> read. */

    function setAgentMsgTickStatus(msgEl, status) {
        if (!msgEl || !msgEl.classList.contains('agent')) return;
        status = status || 'sent';
        var allTicks = msgEl.querySelectorAll('.lc-msg-ticks');
        var ticks = allTicks.length ? allTicks[0] : null;
        // History / reconcile races used to leave dozens of tick nodes per bubble.
        if (allTicks.length > 1) {
            for (var ti = 1; ti < allTicks.length; ti++) {
                try { allTicks[ti].remove(); } catch (eDup) {}
            }
            ticks = msgEl.querySelector('.lc-msg-ticks');
        }
        if (ticks && receiptRank(status) < receiptRank(tickStatusFromEl(ticks))) {
            return;
        }
        var wrap = document.createElement('div');
        wrap.innerHTML = msgTicksHtml(status);
        if (!wrap.firstChild) return;
        if (ticks) {
            ticks.replaceWith(wrap.firstChild);
        } else {
            var foot = msgEl.querySelector('.lc-msg-foot');
            if (foot) foot.appendChild(wrap.firstChild);
        }
    }

    function maxNumericAgentMsgIdInDom() {
        var maxDom = 0;
        if (!messagesEl) return 0;
        messagesEl.querySelectorAll('.lc-msg.agent').forEach(function (node) {
            var id = parseInt(node.getAttribute('data-id'), 10) || 0;
            if (id > maxDom) maxDom = id;
        });
        return maxDom;
    }

    /**
     * Find agent bubble for a real message id. If still on temp_*, promote the newest
     * temp bubble when this id is newer than anything already in the DOM (send race).
     */

    function resolveAgentMsgEl(rid) {
        if (!messagesEl || rid < 1) return null;
        var el = messagesEl.querySelector('.lc-msg.agent[data-id="' + rid + '"]');
        if (el) return el;
        var temps = messagesEl.querySelectorAll('.lc-msg.agent[data-id^="temp_"]');
        if (!temps.length) return null;
        if (rid > maxNumericAgentMsgIdInDom()) {
            var t = temps[temps.length - 1];
            t.setAttribute('data-id', String(rid));
            return t;
        }
        return null;
    }
