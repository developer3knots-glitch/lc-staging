/**
 * admin-chat/25-message-render.js — Render message + session dividers
 */
    function renderMessage(m, opts) {
        opts = opts || {};
        var sender = m.sender_type || 'system';
        var cls = sender;
        if (sender === 'system' && (m.message || '').indexOf('support ticket reference') !== -1) {
            cls += ' is-ticket-ref';
        }
        if (sender === 'system' && (m.message || '').indexOf('transferred this chat') !== -1) {
            cls += ' is-transfer';
        }
        if (sender === 'system' && /closed the live chat/i.test(String(m.message || ''))) {
            cls += ' is-visitor-close';
        }
        if (sender === 'system' && isHiddenChatPresenceLog(m.message || '')) {
            return '';
        }
        var presenceAttr = '';
        if (sender === 'system' && isPresenceLogText(m.message || '')) {
            cls += ' is-presence';
            presenceAttr = ' data-presence="minimized" data-presence-at="' + Date.now() + '"';
        }
        if (opts.history) {
            cls += ' is-history';
        }
        var label = sender === 'agent' ? (m.agent_name || 'Agent') : (sender === 'visitor' ? 'Visitor' : '');
        var rawText = String(m.message || '').replace(/\s+/g, ' ').trim();
        if (!rawText && !m.attachment) return '';
        var bodyHtml = (window.LCChatFiles && m.attachment)
            ? window.LCChatFiles.renderAttachmentHtml(m.attachment, m.message)
            : (window.LCChatFiles && window.LCChatFiles.linkifyText
                ? window.LCChatFiles.linkifyText(m.message)
                : esc(m.message));
        var html = '<div class="lc-msg ' + cls + (m.attachment ? ' has-attachment' : '') + '" data-id="' + m.id + '"' +
            presenceAttr + (opts.history ? ' data-history="1"' : '') + '>';
        html += '<div class="lc-msg-body">' + bodyHtml + '</div>';
        html += '<div class="lc-msg-foot">';
        html += '<span class="lc-msg-time">';
        html += timeHtml(m.created_at);
        if (label && sender !== 'system' && sender !== 'agent') {
            html += '<span class="lc-meta-sep" aria-hidden="true"></span>' + esc(label);
        }
        html += '</span>';
        if (sender === 'agent' && !opts.history) {
            var status = m.delivery_status || (m.is_read ? 'read' : (m.is_delivered ? 'delivered' : 'sent'));
            html += msgTicksHtml(status);
        }
        html += '</div>';
        if ((sender === 'visitor' || sender === 'agent') && (parseInt(m.id, 10) || 0) > 0) {
            html += reactionBarHtml(m.reactions || [], iAmChatAssignee && sender === 'visitor' && !opts.history);
        }
        html += '</div>';
        return html;
    }

    function formatSessionWhen(ts) {
        if (!ts || !window.LCTime) return '';
        try {
            var d = window.LCTime.parseTimestamp ? window.LCTime.parseTimestamp(ts) : null;
            if (d && window.LCTime.formatAbsolute) {
                return window.LCTime.formatAbsolute(d);
            }
            return window.LCTime.formatRelative ? window.LCTime.formatRelative(ts) : '';
        } catch (e) {
            return '';
        }
    }

    function metaSep() {
        return '<span class="lc-meta-sep" aria-hidden="true"></span>';
    }

    function sessionPart(html) {
        return '<span class="lc-session-part">' + html + '</span>';
    }

    function joinSessionParts(parts) {
        var out = '';
        parts.forEach(function (p, i) {
            if (i) out += metaSep();
            out += p;
        });
        return out;
    }

    /** LiveChat-style session marker - centered plain text */

    function renderSessionDivider(kind, threadOrConv) {
        threadOrConv = threadOrConv || {};
        var ref = threadOrConv.reference || (threadOrConv.id ? ('#' + threadOrConv.id) : '');
        var status = (threadOrConv.status || '').toLowerCase();
        var when = formatSessionWhen(threadOrConv.ended_at || threadOrConv.last_message_at || threadOrConv.started_at);
        var parts = [];
        var extraClass = kind || '';

        if (kind === 'archive-note') {
            parts.push(sessionPart('Chat history (agent only)'));
        } else if (kind === 'start') {
            parts.push(sessionPart('Previous chat'));
            if (ref) parts.push(sessionPart('<span class="lc-session-divider-ref">' + esc(ref) + '</span>'));
            if (when) parts.push(sessionPart(esc(when)));
        } else if (kind === 'ended') {
            extraClass = 'is-ended';
            var endLabel = status === 'closed' ? 'Chat ended' : (status === 'waiting' ? 'Waiting chat' : 'Open chat');
            parts.push(sessionPart(esc(endLabel)));
            if (status) parts.push(sessionPart('<span class="lc-session-divider-status">' + esc(status.toUpperCase()) + '</span>'));
            if (ref) parts.push(sessionPart('<span class="lc-session-divider-ref">' + esc(ref) + '</span>'));
            if (when) parts.push(sessionPart(esc(when)));
        } else if (kind === 'current') {
            extraClass = 'is-current';
            parts.push(sessionPart('Current chat'));
            if (ref) parts.push(sessionPart('<span class="lc-session-divider-ref">' + esc(ref) + '</span>'));
        } else {
            parts.push(sessionPart(esc(String(kind || 'Session'))));
        }

        return '<div class="lc-session-divider ' + extraClass + '" role="separator">' +
            '<div class="lc-session-divider-inner">' + joinSessionParts(parts) + '</div></div>';
    }

    /**
     * Paint prior closed threads + markers into a string (not clickable cards).
     * lastMsgId is intentionally left alone - only current conversation drives polling.
     */

    function buildPriorThreadsHtml(threads, currentConv) {
        if (!threads || !threads.length) return '';
        var html = renderSessionDivider('archive-note', {});
        threads.forEach(function (thread) {
            html += renderSessionDivider('start', thread);
            (thread.messages || []).forEach(function (m) {
                html += renderMessage(m, { history: true });
            });
            html += renderSessionDivider('ended', thread);
        });
        if (currentConv) {
            html += renderSessionDivider('current', currentConv);
        }
        return html;
    }

    function formatDuration(seconds) {
        if (!seconds && seconds !== 0) return '';
        if (seconds < 60) return seconds + 's';
        if (seconds < 3600) return Math.floor(seconds / 60) + 'm ' + (seconds % 60) + 's';
        return Math.floor(seconds / 3600) + 'h ' + Math.floor((seconds % 3600) / 60) + 'm';
    }
