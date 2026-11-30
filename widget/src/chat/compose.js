/**
 * chat/compose.js — Compose helpers, emoji, teaser, linkify
 */
    function esc(s) {
        var d = document.createElement('div');
        d.textContent = s || '';
        return d.innerHTML;
    }

    function trimLinkTail(url) {
        var trail = '';
        while (url.length) {
            var ch = url.charAt(url.length - 1);
            if (ch === ')') {
                var open = (url.match(/\(/g) || []).length;
                var close = (url.match(/\)/g) || []).length;
                if (close <= open) break;
            } else if ('.,!?;:'.indexOf(ch) === -1) {
                break;
            }
            trail = ch + trail;
            url = url.slice(0, -1);
        }
        return { url: url, trail: trail };
    }

    function linkHref(url) {
        var href = /^https?:\/\//i.test(url) ? url : ('https://' + url);
        if (!/^https?:\/\//i.test(href)) return '';
        if (/^https?:\/\/(?:www\.)?$/i.test(href)) return '';
        return href;
    }

    function linkifyMessage(text) {
        var raw = String(text || '');
        if (!raw) return '';
        var re = /(?:https?:\/\/|www\.)[^\s<>"']+/gi;
        var html = '';
        var last = 0;
        var match;
        while ((match = re.exec(raw)) !== null) {
            html += esc(raw.slice(last, match.index));
            var trimmed = trimLinkTail(match[0]);
            var href = linkHref(trimmed.url);
            if (!href) {
                html += esc(match[0]);
            } else {
                html += '<a class="lc-msg-link" href="' + esc(href) + '" data-lc-url="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + esc(trimmed.url) + '</a>' + esc(trimmed.trail);
            }
            last = match.index + match[0].length;
        }
        html += esc(raw.slice(last));
        return html;
    }

    function autoResizeTextarea(el) {
        if (!el) return;
        el.style.overflow = 'hidden';
        el.style.height = '34px';
        var next = Math.min(Math.max(el.scrollHeight, 34), 88);
        el.style.height = next + 'px';
        // Keep scrollbar hidden even when multi-line; grow the field instead.
        el.style.overflow = next >= 88 ? 'auto' : 'hidden';
    }

    function hideEmojiPicker() {
        var picker = document.getElementById('lc-emoji-picker');
        var btn = document.getElementById('lc-emoji-btn');
        if (picker) picker.hidden = true;
        if (btn) btn.setAttribute('aria-expanded', 'false');
    }

    function insertEmoji(emoji) {
        var input = document.getElementById('lc-input');
        if (!input || input.disabled) return;
        var start = typeof input.selectionStart === 'number' ? input.selectionStart : input.value.length;
        var end = typeof input.selectionEnd === 'number' ? input.selectionEnd : start;
        input.value = input.value.slice(0, start) + emoji + input.value.slice(end);
        var pos = start + emoji.length;
        try {
            input.setSelectionRange(pos, pos);
        } catch (e) {}
        input.focus();
        autoResizeTextarea(input);
        if (typeof onVisitorComposeActivity === 'function') onVisitorComposeActivity();
    }

    function bindEmojiPicker() {
        var picker = document.getElementById('lc-emoji-picker');
        var btn = document.getElementById('lc-emoji-btn');
        if (!picker || !btn) return;
        if (!picker.dataset.ready) {
            picker.innerHTML = EMOJI_LIST.map(function (emoji) {
                return '<button type="button" class="lcw-emoji-item" data-emoji="' + emoji + '">' + emoji + '</button>';
            }).join('');
            picker.dataset.ready = '1';
            picker.addEventListener('click', function (e) {
                var item = e.target.closest('[data-emoji]');
                if (!item) return;
                insertEmoji(item.getAttribute('data-emoji') || '');
            });
        }
        btn.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            var open = picker.hidden;
            picker.hidden = !open;
            btn.setAttribute('aria-expanded', open ? 'true' : 'false');
            if (open) {
                var input = document.getElementById('lc-input');
                if (input) input.focus();
            }
        });
        document.addEventListener('click', function (e) {
            if (!picker.hidden && !e.target.closest('#lc-emoji-picker') && !e.target.closest('#lc-emoji-btn')) {
                hideEmojiPicker();
            }
        });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') hideEmojiPicker();
        });
    }

    function formatMsgTime(ts) {
        if (window.LCTime) {
            return window.LCTime.formatRelative(ts);
        }
        return '';
    }

    function msgTimeHtml(ts) {
        var iso = window.LCTime ? window.LCTime.toIso(ts || new Date().toISOString()) : '';
        if (!iso) {
            return '';
        }
        var label = window.LCTime ? window.LCTime.formatRelative(iso) : '';
        return '<span class="lc-time" data-timestamp="' + esc(iso) + '">' + esc(label) + '</span>';
    }

    function formatDateLabel(ts) {
        if (window.LCTime) {
            return window.LCTime.formatDateLabel(ts);
        }
        return '';
    }

    function maybeAppendDateDivider(ts) {
        var label = formatDateLabel(ts);
        if (!label || label === lastDateLabel) return;
        // A new chat is all from today. Don't stamp "Today" above the first message.
        // A later day (or a chat that already has an older day) still gets a centered date.
        if (!lastDateLabel && label === 'Today') {
            lastDateLabel = label;
            return;
        }
        lastDateLabel = label;
        var box = document.getElementById('lc-panel-messages');
        if (!box) return;
        var div = document.createElement('div');
        div.className = 'lcw-date-divider';
        div.innerHTML = '<span>' + esc(label) + '</span>';
        box.appendChild(div);
    }

    function scheduleTeaser() {
        scheduleWelcomeEngagement();
    }

    function showTeaser() {
        var el = document.getElementById('lc-teaser');
        if (!el) return;
        var name = (settings && settings.site_name) ? settings.site_name : 'Our team';
        document.getElementById('lc-teaser-title').textContent = 'Questions? ' + name + ' is here.';
        document.getElementById('lc-teaser-text').textContent = agentsOnline > 0
            ? 'Our team is online - typical reply within a few minutes.'
            : 'Leave a message and we\'ll get back to you shortly.';
        el.style.display = 'block';
    }

    function hideTeaser(persist) {
        var el = document.getElementById('lc-teaser');
        if (el) el.style.display = 'none';
        if (teaserTimer) { clearTimeout(teaserTimer); teaserTimer = null; }
        if (welcomeTimer) { clearTimeout(welcomeTimer); welcomeTimer = null; }
        if (persist) markWelcomeSeen();
    }

    function setBubbleOnline(online) {
        var bubble = document.getElementById('lc-bubble');
        if (bubble) bubble.classList.toggle('lcw-bubble-online', !!online);
    }
