/**
 * assets/js/admin-history/04-admin-history.js — split from admin-history.js
 */
        function paintArchiveMeta(meta, conversation, notes) {
            meta = meta || {};
            var c = conversation || {};
            var name = (c.visitor_name || meta.name || 'Visitor').trim() || 'Visitor';
            var email = (c.visitor_email || meta.email || '').trim();
            var phone = (c.visitor_phone || meta.phone || '').trim();
            var ip = (c.visitor_ip || c.visitor_ipv4 || meta.ip || '').trim();
            var agent = (c.agent_name || meta.agent || '').trim();
            var ticket = (c.reference || meta.ticket || '').trim();
            var date = meta.date || timeLabel(c.started_at) || '';
            var duration = chatDuration(c, meta.duration || '');
            var status = (c.status || 'closed');
            status = status.charAt(0).toUpperCase() + status.slice(1);
            var geo = c.visitor_geo || {};
            var location = (geo.label || (c.visitor_country || '')).trim();
            if (location && location !== 'Unknown' && String(geo.source || '').toLowerCase() === 'browser') {
                location += ' (device GPS)';
            }
            var stats = c.visitor_stats || {};
            var chats = parseInt(stats.chat_count, 10) || ((parseInt(c.prior_chat_count, 10) || 0) + (c.id ? 1 : 0));
            var pages = parseInt(stats.page_count, 10) || 0;
            var returning = parseInt(c.is_returning, 10) === 1 || (parseInt(c.prior_chat_count, 10) || 0) > 0;
            var returningLine = '';
            if (c.id) {
                returningLine = (returning ? 'Returning' : 'New visitor') + ', ' + chats + ' chat' + (chats === 1 ? '' : 's');
                if (pages > 0) returningLine += ', ' + pages + ' page' + (pages === 1 ? '' : 's');
            }
            setDetail('lc-hx-d-chats', chats + ' chat' + (chats === 1 ? '' : 's'));
            archiveConv = c;
            var came = hostFromUrl(stats.referrer || '') || hostFromUrl(c.visitor_page || c.page_url || '');
            var device = c.visitor_device || {};
            var deviceLabel = device.label || [device.device, device.os, device.browser].filter(Boolean).join(' · ');

            if (archiveTitle) archiveTitle.textContent = name;
            if (archiveSub) {
                var bits = [];
                if (date) bits.push(date);
                if (duration) bits.push(duration);
                if (agent) bits.push('Agent: ' + agent);
                archiveSub.textContent = bits.join(' · ') || 'Archived chat';
            }
            if (archiveTicket) archiveTicket.textContent = ticket;

            setDetail('lc-hx-d-name', name);
            setDetail('lc-hx-d-email', email);
            setDetail('lc-hx-d-phone', phone);
            setDetail('lc-hx-d-location', location);
            setDetail('lc-hx-d-returning', returningLine);
            setDetail('lc-hx-d-seen', timeLabel(c.visitor_last_seen || c.last_message_at));
            setDetail('lc-hx-d-from', came);
            setDetail('lc-hx-d-page', stripUrlParam(c.page_url || c.visitor_page || '', 'gclid'));
            paintArchiveGclid();
            setDetail('lc-hx-d-device', deviceLabel);
            setDetail('lc-hx-d-group', c.brand_name || '');
            setDetail('lc-hx-d-ticket', ticket);
            setDetail('lc-hx-d-ip', ip);
            setDetail('lc-hx-d-agent', agent);
            setDetail('lc-hx-d-date', date);
            setDetail('lc-hx-d-duration', duration);
            setDetail('lc-hx-d-status', status);
            paintArchiveMap(geo);
            if (notes) paintArchiveNotes(notes);
        }

        function timeLabel(ts) {
            if (!ts) return '';
            try {
                if (window.LCTime && window.LCTime.formatAbsolute) {
                    var d = window.LCTime.parseTimestamp ? window.LCTime.parseTimestamp(ts) : null;
                    if (d) return window.LCTime.formatAbsolute(d);
                }
                if (window.LCTime && window.LCTime.formatRelative) {
                    return window.LCTime.formatRelative(ts);
                }
            } catch (e) {}
            return String(ts);
        }

        function renderArchiveMessage(m) {
            var sender = m.sender_type || 'system';
            var cls = 'lc-msg ' + sender;
            if (sender === 'system' && (m.message || '').indexOf('support ticket reference') !== -1) {
                cls += ' is-ticket-ref';
            }
            if (sender === 'system' && (m.message || '').indexOf('transferred this chat') !== -1) {
                cls += ' is-transfer';
            }
            if (sender === 'system' && (m.message || '').indexOf('Visitor closed the live chat') !== -1) {
                cls += ' is-visitor-close';
            }
            var label = sender === 'agent' ? (m.agent_name || 'Agent') : (sender === 'visitor' ? 'Visitor' : '');
            var bodyHtml = (window.LCChatFiles && m.attachment)
                ? window.LCChatFiles.renderAttachmentHtml(m.attachment, m.message)
                : (window.LCChatFiles && window.LCChatFiles.linkifyText
                    ? window.LCChatFiles.linkifyText(m.message || '')
                    : esc(m.message || ''));
            var html = '<div class="' + cls + (m.attachment ? ' has-attachment' : '') + '" data-id="' + esc(String(m.id || '')) + '">';
            html += '<div class="lc-msg-body">' + bodyHtml + '</div>';
            html += '<div class="lc-msg-foot"><span class="lc-msg-time">';
            html += esc(timeLabel(m.created_at));
            if (label && sender !== 'system') {
                html += '<span class="lc-meta-sep" aria-hidden="true"></span>' + esc(label);
            }
            html += '</span></div></div>';
            return html;
        }

        function showArchiveState(state) {
            if (archiveLoading) archiveLoading.hidden = state !== 'loading';
            if (archiveMessages) archiveMessages.hidden = state !== 'ready';
            if (archiveEmpty) archiveEmpty.hidden = state !== 'empty';
            if (archiveError) archiveError.hidden = state !== 'error';
        }

        function markActiveRow(id) {
            bodyEl.querySelectorAll('tr.lc-rpt-closed-row.is-active').forEach(function (tr) {
                tr.classList.remove('is-active');
            });
            if (!id) return;
            var active = bodyEl.querySelector('tr.lc-rpt-closed-row[data-conversation-id="' + id + '"]');
            if (active) active.classList.add('is-active');
        }

        function closeArchive() {
            activeArchiveId = 0;
            if (archiveFetchCtrl) {
                try { archiveFetchCtrl.abort(); } catch (eAbort) {}
                archiveFetchCtrl = null;
            }
            if (archiveEl) archiveEl.hidden = true;
            document.body.classList.remove('lc-hx-archive-open');
            markActiveRow(0);
        }

        function openArchive(conversationId, meta) {
            conversationId = parseInt(conversationId, 10) || 0;
            if (conversationId < 1 || !archiveEl) return;
            activeArchiveId = conversationId;
            markActiveRow(conversationId);
            paintArchiveMeta(meta || {}, null, []);
            paintArchivePages(null);
            showArchiveState('loading');
            if (archiveMessages) archiveMessages.innerHTML = '';
            archiveEl.hidden = false;
            document.body.classList.add('lc-hx-archive-open');
            if (archiveClose) archiveClose.focus();

            if (archiveFetchCtrl) {
                try { archiveFetchCtrl.abort(); } catch (eAbort2) {}
            }
            archiveFetchCtrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
            var url = base + '/api/agent-poll.php?conversation_id=' + encodeURIComponent(conversationId) + '&last_id=0';
            fetch(url, {
                credentials: 'same-origin',
                signal: archiveFetchCtrl ? archiveFetchCtrl.signal : undefined
            })
                .then(function (r) { return r.json(); })
                .then(function (data) {
                    if (activeArchiveId !== conversationId) return;
                    if (!data || !data.success) throw new Error((data && data.error) || 'Failed');
                    paintArchiveMeta(meta || {}, data.conversation || {}, data.notes || []);
                    fetch(base + '/api/agent-pageviews.php?conversation_id=' + encodeURIComponent(conversationId) + '&since_id=0', {
                        credentials: 'same-origin'
                    })
                        .then(function (r) { return r.json(); })
                        .then(function (pages) {
                            if (activeArchiveId !== conversationId) return;
                            paintArchivePages((pages && pages.page_views) || []);
                        })
                        .catch(function () {});
                    var msgs = data.messages || [];
                    if (!msgs.length) {
                        showArchiveState('empty');
                        return;
                    }
                    if (archiveMessages) {
                        archiveMessages.innerHTML = msgs.map(renderArchiveMessage).join('');
                    }
                    showArchiveState('ready');
                    if (archiveFeed) archiveFeed.scrollTop = 0;
                })
                .catch(function (err) {
