/**
 * admin-chat/13-details-panel-p2.js — Details panel / drawer / copy (part 2)
 */
    if (detailsToggleBtn) {
        detailsToggleBtn.addEventListener('click', function (e) {
            e.preventDefault();
            toggleDetailsDrawer();
        });
    }
    if (detailsCloseBtn) {
        detailsCloseBtn.addEventListener('click', function () {
            setDetailsDrawerOpen(false);
        });
    }
    if (detailsBackdrop) {
        detailsBackdrop.addEventListener('click', function () {
            setDetailsDrawerOpen(false);
        });
    }
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && document.body.classList.contains('lc-details-drawer-open')) {
            setDetailsDrawerOpen(false);
        }
    });
    window.addEventListener('resize', function () {
        if (!isDetailsDrawerMode()) {
            setDetailsDrawerOpen(false);
        }
    });

        function renderDetailsRail(c, extraNote) {
        if (!c) {
            showDetailsPanel(false);
            return;
        }
        showDetailsPanel(true);
        var name = (c.visitor_name || '').trim();
        var displayName = name || 'Unnamed customer';
        setText('lc-details-name', displayName);
        if (!isContactFieldActive()) {
            currentVisitorName = name;
            currentVisitorEmail = (c.visitor_email || '').trim();
            currentVisitorPhone = (c.visitor_phone || '').trim();
            populateContactFields(true);
        }
        setVisitorKindBadge(c);
        setTransferBadge(c);
        applyPolledVisitorPresence(c);

        var geo = c.visitor_geo || {};
        var location = (geo.label || (c.visitor_country || '').trim() || '-');
        if (location && location !== '-' && String(geo.source || '').toLowerCase() === 'browser') {
            location = location + ' (device GPS)';
        }
        setText('lc-details-location', location);
        var displayIp = formatDisplayIp(c.visitor_ip, c.visitor_ipv4);
        setText('lc-details-local-time', displayIp ? ('IP ' + displayIp) : '');

        var stats = c.visitor_stats || {};
        var visitCount = parseInt(stats.visit_count, 10);
        if (!visitCount && journeyViewsRaw.length) {
            visitCount = journeyViewsRaw.length;
        }
        var chatCount = parseInt(stats.chat_count, 10) || (parseInt(c.prior_chat_count, 10) || 0) + 1;
        var returningLine = isReturningVisitor(c)
            ? (Math.max(visitCount, 1) + ' visits, ' + chatCount + ' chat' + (chatCount === 1 ? '' : 's'))
            : ('New visitor, ' + chatCount + ' chat' + (chatCount === 1 ? '' : 's'));
        setText('lc-details-returning', returningLine);
        setText('lc-details-chats', chatCount + ' chat' + (chatCount === 1 ? '' : 's'));

        setHtmlTime('lc-details-last-seen', c.visitor_last_seen || c.last_message_at || '');

        var page = c.visitor_page || c.page_url || '';
        var ref = stats.entry_referrer || '';
        if (!ref && journeyViewsRaw.length && journeyViewsRaw[0].referrer) {
            ref = journeyViewsRaw[0].referrer;
        }
        var cameFrom = ref ? hostFromUrl(ref) : (page ? hostFromUrl(page) : '-');
        setText('lc-details-came-from', cameFrom || '-');
        var gclid = findVisitorGclid(c);
        var gclidRow = document.getElementById('lc-details-gclid-row');
        setText('lc-details-gclid', gclid || '-');
        if (gclidRow) gclidRow.hidden = !gclid;

        setText('lc-details-chat-duration', formatChatDuration(c));
        setText('lc-details-status', formatDetailStatus(c.status));
        setText('lc-details-time-on-site', formatTimeOnSite(c));
        setText('lc-details-current-page', pageDetailLabel(c.visitor_page || ''));
        setText('lc-details-chat-page', pageDetailLabel(c.page_url || c.visitor_page || ''));
        var pageCount = parseInt(stats.page_count, 10) || journeyViewsRaw.length || 0;
        setText('lc-details-clicks', pageCount > 0 ? String(pageCount) : '-');
        setText('lc-details-device', deviceDetailLabel(c.visitor_device));
        setHtmlTime('lc-details-date', c.started_at || c.created_at || '');

        var groupsEl = document.getElementById('lc-details-groups');
        if (groupsEl) {
            var brand = c.brand_name || 'General';
            var initial = brand.charAt(0).toUpperCase();
            var groupsHtml = '<span class="lc-details-group-pill"><span class="lc-details-group-icon">' + esc(initial) + '</span><span>' + esc(brand) + '</span></span>';
            if (groupsEl.dataset.paint !== groupsHtml) {
                groupsEl.dataset.paint = groupsHtml;
                groupsEl.innerHTML = groupsHtml;
            }
        }

        setText('lc-details-ip', formatDisplayIp(c.visitor_ip || currentVisitorIp, c.visitor_ipv4) || '-');
        setText('lc-details-agent', c.agent_name || (extraNote === 'Chat closed' ? '-' : 'Unassigned'));
        setText('lc-details-ticket', c.reference || currentReference || '-');
        refreshMetaCopyButtons(document.getElementById('lc-chat-details'));

        updateDetailsMap(geo);
        updateHeaderAvatar(displayName);
        paintDetailsPagesList();
    }

    function updateChatReference(ref) {
        if (!ref) {
            return;
        }
        currentReference = ref;
        if (chatRefEl && chatRefCodeEl) {
            chatRefCodeEl.textContent = ref;
            chatRefEl.hidden = false;
        }
        if (transferRefEl && transferRefCodeEl) {
            transferRefCodeEl.textContent = ref;
            transferRefEl.hidden = false;
        }
        setText('lc-details-ticket', ref);
    }

    function refreshMetaCopyButtons(root) {
        if (!root) return;
        root.querySelectorAll('.lc-meta-copy[data-copy-target]').forEach(function (btn) {
            var el = document.getElementById(btn.getAttribute('data-copy-target'));
            var shown = el ? String(el.textContent || '').replace(/\s+/g, ' ').trim() : '';
            var empty = !shown || shown === '-' || shown === ' - ';
            btn.hidden = empty;
            btn.setAttribute('data-copy', empty ? '' : shown);
        });
    }

    function copyPlainText(text, btn) {
        text = String(text || '').trim();
        if (!text || text === '-' || text === ' - ') return;
        var mark = function () {
            if (!btn) return;
            btn.classList.add('is-copied');
            var icon = btn.querySelector('i');
            if (icon) icon.className = 'ti ti-check';
            setTimeout(function () {
                btn.classList.remove('is-copied');
                if (icon) icon.className = 'ti ti-copy';
            }, 1200);
        };
        var fallback = function () {
            var ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.left = '-9999px';
            document.body.appendChild(ta);
            ta.select();
            try { document.execCommand('copy'); mark(); } catch (err) {}
            document.body.removeChild(ta);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(mark).catch(fallback);
        } else {
            fallback();
        }
    }
