/**
 * admin-chat/11-presence-badge.js — Presence badge + returning toast
 */
    /**
     * @param {object} presenceOrConv
     * @param {{source?:string,force?:boolean}} opts source: ws|poll|inbox
     */

    function setVisitorPresenceBadge(presenceOrConv, opts) {
        opts = opts || {};
        var source = String(opts.source || 'poll');
        var bar = document.getElementById('lc-visitor-presence-bar');
        var textEl = document.getElementById('lc-visitor-presence-text');
        var presence = null;
        if (presenceOrConv && presenceOrConv.visitor_presence) {
            presence = normalizeVisitorPresence(presenceOrConv.visitor_presence);
        } else {
            presence = normalizeVisitorPresence(presenceOrConv);
        }
        if (!presence) {
            if (opts.force) {
                if (bar) {
                    bar.hidden = true;
                    bar.className = 'lc-visitor-presence-bar';
                }
                if (textEl) textEl.textContent = 'Visitor status unknown';
                lastPresenceStatusKey = '';
                agentSawWidgetOpen = null;
                livePresenceTs = 0;
                livePresenceSource = '';
            }
            return;
        }

        var incomingTs = presence.presence_ts || 0;
        // An older or undated Left must not cover a visitor who is already back on site.
        if (presenceMeansLeft(presence) && lastPresenceStatusKey && lastPresenceStatusKey !== 'left') {
            if (!(incomingTs > livePresenceTs)) {
                return;
            }
        }
        // Stale frames must never overwrite a newer status — even when force:true
        // (force used to let an older Active stomp a fresh Minimized).
        if (livePresenceTs > 0) {
            if (incomingTs > 0 && incomingTs < livePresenceTs) {
                return;
            }
            // Undated WS frames after we already have a timed status: ignore
            if (source === 'ws' && !incomingTs && !opts.force) {
                return;
            }
        }
        // HTTP/inbox must NEVER overwrite a newer live WS status — even with force
        // (supervise open used force+stale DB Minimized to stomp WS Active).
        if (source !== 'ws') {
            if (livePresenceSource === 'ws' && livePresenceTs > 0) {
                if (!incomingTs || incomingTs <= livePresenceTs) {
                    return;
                }
            }
            if (!opts.force && incomingTs > 0 && livePresenceTs > 0 && incomingTs < livePresenceTs) {
                return;
            }
        }

        if (incomingTs > livePresenceTs) {
            livePresenceTs = incomingTs;
        }
        if (source === 'ws') {
            livePresenceSource = 'ws';
            if (selectedId) wsPresenceByCid[selectedId] = presence;
        } else if (!livePresenceSource || opts.force) {
            livePresenceSource = source;
        }

        var next = String(presence.status || '').toLowerCase();
        var leftNow = next === 'left' || presence.left_site === true || presence.left_site === 1 || presence.left_site === '1';
        // Stale clients may send minimized while the tab is hidden — Tab wins.
        var pageHidden = presence.page_visible === false || presence.page_visible === 0 || presence.page_visible === '0';
        if (!leftNow && pageHidden && (next === 'minimized' || next === 'active')) {
            next = 'away';
            presence.status = 'away';
            presence.label = 'Tab';
        }
        // Minimized only when status says so (or Active with widget_open false).
        // Never collapse Tab/Away into Minimized — that hid realtime tab switches.
        var panelClosed = !leftNow && next !== 'away' && (next === 'minimized' || (next === 'active' && presence.widget_open === false));
        if (panelClosed) {
            next = 'minimized';
            presence.status = 'minimized';
            presence.label = 'Chat minimized';
            presence.widget_open = false;
        }
        if (panelClosed && lastPresenceStatusKey && lastPresenceStatusKey !== 'minimized') {
            appendPresenceSystemMessage({ status: 'minimized' }, lastPresenceStatusKey);
        }
        agentSawWidgetOpen = panelClosed ? false : !leftNow;
        lastPresenceStatusKey = leftNow ? 'left' : next;
        // Live header strip — inbox badge alone felt "stuck" while this stayed hidden.
        var barLabel = presence.label
            || (leftNow ? 'Left website'
                : (next === 'minimized' ? 'Chat minimized'
                    : (next === 'away' ? 'Tab' : 'Active')));
        if (next === 'away') barLabel = 'Tab';
        // Closed thread + visitor still on site: don't flash "Active" like the chat is live
        if (selectedId && conversationRowStatus(selectedId) === 'closed' && !leftNow && next === 'active') {
            barLabel = 'Browsing site';
        }
        if (bar) {
            bar.hidden = false;
            bar.className = 'lc-visitor-presence-bar is-' + (leftNow ? 'left' : next);
        }
        if (textEl) textEl.textContent = barLabel;
        if (selectedId) {
            applyVisitorPresenceToInbox(selectedId, presence);
        }
    }

    var lastReturningWaiting = 0;

    function showReturningVisitorToast(name) {
        var el = document.getElementById('lc-return-toast');
        if (!el) {
            el = document.createElement('div');
            el.id = 'lc-return-toast';
            el.className = 'lc-return-toast';
            el.setAttribute('role', 'status');
            document.body.appendChild(el);
        }
        el.innerHTML = '<i class="ti ti-user-check" aria-hidden="true"></i><div><strong>Returning visitor</strong><span>' +
            esc(name || 'Someone') + ' started a chat again</span></div>';
        el.classList.add('is-visible');
        clearTimeout(showReturningVisitorToast._t);
        showReturningVisitorToast._t = setTimeout(function () {
            el.classList.remove('is-visible');
        }, 6500);
        if (window.Notification && Notification.permission === 'granted') {
            try {
                var retN = new Notification('Returning visitor', {
                    body: (name || 'Visitor') + ' started a chat again',
                    tag: 'lc-return-visitor',
                    requireInteraction: false
                });
                retN.onclick = function () {
                    try { window.focus(); } catch (eF) {}
                    window.location.href = 'https://livechat.360cloud.site/admin/chats.php';
                    try { retN.close(); } catch (eC) {}
                };
                setTimeout(function () {
                    try { retN.close(); } catch (eAuto) {}
                }, 10000);
            } catch (e) { /* ignore */ }
        }
    }
