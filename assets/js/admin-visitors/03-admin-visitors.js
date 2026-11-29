/**
 * assets/js/admin-visitors/03-admin-visitors.js — split from admin-visitors.js
 */
    function hostFromUrl(url) {
        try {
            var host = new URL(url).hostname;
            return host ? host.replace(/^www\./, '') : '';
        } catch (e) {
            return '';
        }
    }

    function showArchiveState(state) {
        if (archiveLoading) archiveLoading.hidden = state !== 'loading';
        if (archiveMessages) archiveMessages.hidden = state !== 'ready';
        if (archiveEmpty) archiveEmpty.hidden = state !== 'empty';
        if (archiveError) archiveError.hidden = state !== 'error';
    }

    function paintMap(geo) {
        var wrap = document.getElementById('lc-vis-map-wrap');
        var iframe = document.getElementById('lc-vis-map');
        if (!wrap || !iframe) return;
        geo = geo || {};
        var lat = geo.lat;
        var lon = geo.lon;
        var label = String(geo.label || geo.country || '').trim();
        var src = '';
        var hasPoint = lat && lon && isFinite(parseFloat(lat)) && isFinite(parseFloat(lon));
        if (String(geo.source || '').toLowerCase() === 'browser' && hasPoint) {
            src = 'https://www.google.com/maps?q=' + encodeURIComponent(lat + ',' + lon) + '&z=16&output=embed';
        } else if (hasPoint) {
            src = 'https://www.google.com/maps?q=' + encodeURIComponent(lat + ',' + lon) + '&z=11&output=embed';
        } else if (label && label !== 'Unknown') {
            src = 'https://www.google.com/maps?q=' + encodeURIComponent(label) + '&z=10&output=embed';
        }
        if (!src) {
            wrap.hidden = true;
            iframe.removeAttribute('src');
            return;
        }
        wrap.hidden = false;
        if (iframe.getAttribute('src') !== src) iframe.src = src;
    }

    function paintPages(pages) {
        var list = document.getElementById('lc-vis-pages');
        var empty = document.getElementById('lc-vis-pages-empty');
        if (!list) return;
        pages = pages || [];
        if (!pages.length) {
            list.innerHTML = '';
            if (empty) empty.hidden = false;
            return;
        }
        if (empty) empty.hidden = true;
        var html = '';
        for (var i = 0; i < pages.length; i++) {
            var page = pages[i] || {};
            var href = page.page_url || '';
            var title = page.page_title || page.page_path || href || 'Page';
            var when = timeLabel(page.visited_at);
            html += '<li class="lc-details-page-item' + (i === pages.length - 1 ? ' is-current' : '') + '">';
            html += '<span class="lc-details-page-dot" aria-hidden="true"></span>';
            html += '<div class="lc-details-page-body">';
            html += '<span class="lc-details-page-title">' + esc(title) + '</span>';
            if (href) {
                html += '<a class="lc-details-page-link" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + esc(page.page_path || href) + '</a>';
            }
            if (when) html += '<span class="lc-details-page-time">' + esc(when) + '</span>';
            html += '</div></li>';
        }
        list.innerHTML = html;
    }

    function paintNotes(notes) {
        var box = document.getElementById('lc-vis-notes');
        var countEl = document.getElementById('lc-vis-notes-count');
        notes = notes || [];
        if (countEl) countEl.textContent = String(notes.length);
        if (!box) return;
        if (!notes.length) {
            box.innerHTML = '<p class="lc-hx-archive-empty-line">No internal notes yet</p>';
            return;
        }
        box.innerHTML = notes.map(function (n) {
            return '<article class="lc-hx-note">' +
                '<strong>' + esc(n.agent_name || 'Agent') + '</strong>' +
                '<time>' + esc(timeLabel(n.created_at) || n.time_label || '') + '</time>' +
                '<p>' + esc(n.note || '') + '</p></article>';
        }).join('');
    }

    function renderArchiveMessage(m) {
        var sender = m.sender_type || 'system';
        var cls = 'lc-msg ' + sender;
        var text = m.message || '';
        if (sender === 'system' && text.indexOf('support ticket reference') !== -1) cls += ' is-ticket-ref';
        if (sender === 'system' && text.indexOf('transferred this chat') !== -1) cls += ' is-transfer';
        if (sender === 'system' && text.indexOf('Visitor closed the live chat') !== -1) cls += ' is-visitor-close';
        var label = sender === 'agent' ? (m.agent_name || 'Agent') : (sender === 'visitor' ? 'Visitor' : '');
        var bodyHtml = (window.LCChatFiles && m.attachment)
            ? window.LCChatFiles.renderAttachmentHtml(m.attachment, text)
            : (window.LCChatFiles && window.LCChatFiles.linkifyText
                ? window.LCChatFiles.linkifyText(text)
                : esc(text));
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

    function paintArchive(row, visitor) {
        visitor = visitor || {};
        var name = (visitor.name || (row && row.name) || 'Visitor').trim() || 'Visitor';
        var ip = (visitor.ip || (row && row.ip) || '').trim();
        var statusRaw = (visitor.conversation_status || '').trim();
        var status = statusRaw ? statusRaw.charAt(0).toUpperCase() + statusRaw.slice(1) : (visitor.conversation_id ? 'Chat' : 'No chat');
        var geo = visitor.geo || {};
        var location = (geo.label || visitor.country || (row && row.country) || '').trim();
        if (location && location !== 'Unknown' && String(geo.source || '').toLowerCase() === 'browser') {
            location += ' (device GPS)';
        }
        var chats = parseInt(visitor.chat_count, 10) || 0;
        var pages = parseInt(visitor.page_count, 10) || ((visitor.pages || []).length);
        var returningLine = visitor.conversation_id || visitor.returning
            ? ((visitor.returning ? 'Returning' : 'New visitor') + (chats ? ', ' + chats + ' chat' + (chats === 1 ? '' : 's') : ''))
            : '';
        if (pages > 0 && returningLine) returningLine += ', ' + pages + ' page' + (pages === 1 ? '' : 's');
        var date = timeLabel(visitor.started_at);
        var agent = visitor.agent_name || '';
        if (archiveTitle) archiveTitle.textContent = name;
        if (archiveSub) {
            var bits = [];
            if (date) bits.push(date);
            if (agent) bits.push('Agent: ' + agent);
            if (!visitor.conversation_id) bits.push('No chat yet');
            archiveSub.textContent = bits.join(' · ');
        }
        if (archiveTicket) archiveTicket.textContent = visitor.ticket || '';
        setDetail('lc-vis-d-name', name === 'Visitor' ? '' : name);
        setDetail('lc-vis-d-email', visitor.email || '');
        setDetail('lc-vis-d-phone', visitor.phone || '');
        setDetail('lc-vis-d-clicks', (row && row.clicks) || visitor.clicks || '');
        setDetail('lc-vis-d-location', location);
        setDetail('lc-vis-d-returning', returningLine);
        setDetail('lc-vis-d-chats', chats + ' chat' + (chats === 1 ? '' : 's'));
        setDetail('lc-vis-d-seen', timeLabel(visitor.last_seen));
        setDetail('lc-vis-d-from', hostFromUrl(visitor.referrer || '') || visitor.referrer || '');
        setDetail('lc-vis-d-page', visitor.page_url || (row && row.page_url) || '');
        setDetail('lc-vis-d-device', visitor.device || '');
        setDetail('lc-vis-d-group', visitor.brand_name || '');
        setDetail('lc-vis-d-ticket', visitor.ticket || '');
        setDetail('lc-vis-d-agent', agent);
        setDetail('lc-vis-d-ip', ip);
        setDetail('lc-vis-d-date', date);
        setDetail('lc-vis-d-status', status);
        paintMap(geo);
        paintPages(visitor.pages || []);
        paintNotes(visitor.notes || []);
        var messages = visitor.messages || [];
        if (!visitor.conversation_id) {
            if (archiveMessages) archiveMessages.innerHTML = '';
            if (archiveEmpty) archiveEmpty.textContent = 'No chat for this visitor.';
            showArchiveState('empty');
            return;
        }
        if (!messages.length) {
            if (archiveMessages) archiveMessages.innerHTML = '';
            if (archiveEmpty) archiveEmpty.textContent = 'No messages in this chat.';
            showArchiveState('empty');
            return;
        }
        if (archiveMessages) archiveMessages.innerHTML = messages.map(renderArchiveMessage).join('');
        showArchiveState('ready');
        if (archiveFeed) archiveFeed.scrollTop = archiveFeed.scrollHeight;
    }

    function closeArchive() {
        openVisitorId = 0;
        openMetaToken++;
        if (archiveEl) archiveEl.hidden = true;
        document.body.classList.remove('lc-hx-archive-open');
        if (bodyEl) {
            bodyEl.querySelectorAll('.lc-visitors-row').forEach(function (tr) {
                tr.classList.remove('is-meta-open');
            });
        }
    }
