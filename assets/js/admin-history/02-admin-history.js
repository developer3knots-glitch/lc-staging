/**
 * assets/js/admin-history/02-admin-history.js — split from admin-history.js
 */
        cell.addEventListener('mouseenter', paint);
        cell.addEventListener('mousemove', paint);
        cell.addEventListener('mouseleave', hideTip);
        cell.addEventListener('focus', function () { paint(); });
        cell.addEventListener('blur', hideTip);
    });

    /* ── Closed chats: search + pagination ── */
    (function initClosedChats() {
        var section = document.getElementById('lc-rpt-closed');
        var bodyEl = document.getElementById('lc-closed-body');
        var emptyEl = document.getElementById('lc-closed-empty');
        var tableWrap = section ? section.querySelector('.lc-rpt-table-wrap') : null;
        var searchInput = document.getElementById('lc-closed-q');
        var pagerEl = document.getElementById('lc-closed-pager');
        var pagerMeta = document.getElementById('lc-closed-pager-meta');
        var pagerPages = document.getElementById('lc-closed-pager-pages');
        var prevBtn = document.getElementById('lc-closed-prev');
        var nextBtn = document.getElementById('lc-closed-next');
        var pageSizeSelect = document.getElementById('lc-closed-page-size');
        if (!section || !bodyEl) return;

        var base = window.LC_BASE_URL || '';
        var period = section.getAttribute('data-period') || 'week';
        var brand = section.getAttribute('data-brand') || '0';
        var agentId = section.getAttribute('data-agent') || '0';
        var page = 1;
        var pageSize = 10;
        var totalPages = 1;
        var searchQ = '';
        var searchTimer = null;
        var loading = false;
        var pending = false;

        function esc(s) {
            return String(s == null ? '' : s)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;');
        }

        function buildUrl() {
            var url = base + '/api/agent-history-closed.php?period=' + encodeURIComponent(period)
                + '&page=' + encodeURIComponent(page)
                + '&page_size=' + encodeURIComponent(pageSize);
            if (brand && brand !== '0') url += '&brand=' + encodeURIComponent(brand);
            if (agentId && agentId !== '0') url += '&agent=' + encodeURIComponent(agentId);
            if (searchQ) url += '&q=' + encodeURIComponent(searchQ);
            return url;
        }

        function paintRows(rows) {
            if (!rows.length) {
                bodyEl.innerHTML = '';
                if (tableWrap) tableWrap.hidden = true;
                if (emptyEl) {
                    emptyEl.hidden = false;
                    emptyEl.textContent = searchQ
                        ? 'No closed chats match your search.'
                        : 'No closed chats in this period.';
                }
                return;
            }
            if (tableWrap) tableWrap.hidden = false;
            if (emptyEl) emptyEl.hidden = true;
            bodyEl.innerHTML = rows.map(function (r) {
                var blocked = !!r.ip_blocked;
                var nameHtml = '<strong>' + esc(r.name || 'Visitor') + '</strong>';
                if (blocked) {
                    nameHtml += ' <span class="lc-badge lc-badge-blocked" title="Visitor IP is blocked">Blocked</span>';
                }
                var ipHtml = r.ip ? esc(r.ip) : '—';
                if (blocked && r.ip) {
                    ipHtml = '<span class="lc-rpt-ip-blocked">' + esc(r.ip) + '</span>';
                }
                var actions =
                    '<div class="lc-hx-actions">' +
                    '<button type="button" class="lc-hx-go-chat" data-hx-open="' + esc(String(r.id || '')) + '">View chat</button>';
                if (blocked && r.ip) {
                    actions +=
                        '<button type="button" class="lc-hx-unblock" data-conversation-id="' + esc(String(r.id || '')) + '"' +
                        ' data-ip="' + esc(r.ip) + '" title="Unblock this IP">Unblock</button>';
                }
                actions += '</div>';
                return (
                    '<tr class="lc-rpt-closed-row' + (blocked ? ' is-ip-blocked' : '') + '"' +
                        ' data-conversation-id="' + esc(String(r.id || '')) + '"' +
                        (r.ip ? ' data-ip="' + esc(r.ip) + '"' : '') +
                        ' data-name="' + esc(r.name || 'Visitor') + '"' +
                        ' data-email="' + esc(r.email || '') + '"' +
                        ' data-phone="' + esc(r.phone || '') + '"' +
                        ' data-agent="' + esc(r.agent_name || '') + '"' +
                        ' data-date="' + esc(r.date_label || '') + '"' +
                        ' data-duration="' + esc(r.duration_label || '') + '"' +
                        ' data-ticket="' + esc(r.ticket || '') + '">' +
                        '<td>' + nameHtml + '</td>' +
                        '<td>' + (r.email ? esc(r.email) : '—') + '</td>' +
                        '<td>' + (r.phone ? esc(r.phone) : '—') + '</td>' +
                        '<td>' + esc(r.date_label || '—') + '</td>' +
                        '<td>' + ipHtml + '</td>' +
                        '<td>' + (r.agent_name ? esc(r.agent_name) : '—') + '</td>' +
                        '<td>' + esc(r.duration_label || '—') + '</td>' +
                        '<td><button type="button" class="lc-rpt-ticket-link" data-hx-open="' + esc(String(r.id || '')) + '">' + esc(r.ticket || '') + '</button></td>' +
                        '<td>' + actions + '</td>' +
                    '</tr>'
                );
            }).join('');
        }

        function clearBlockedUiForIp(ip) {
            if (!ip) return;
            bodyEl.querySelectorAll('tr.lc-rpt-closed-row[data-ip]').forEach(function (tr) {
                if ((tr.getAttribute('data-ip') || '') !== ip) return;
                tr.classList.remove('is-ip-blocked');
                var badge = tr.querySelector('.lc-badge-blocked');
                if (badge) badge.remove();
                var ipCell = tr.querySelector('.lc-rpt-ip-blocked');
                if (ipCell) {
                    ipCell.replaceWith(document.createTextNode(ipCell.textContent || ip));
                }
                var btn = tr.querySelector('.lc-hx-unblock');
                if (btn) btn.remove();
            });
        }

        function unblockIp(btn) {
            var ip = (btn.getAttribute('data-ip') || '').trim();
            var conversationId = parseInt(btn.getAttribute('data-conversation-id'), 10) || 0;
            if (!ip && conversationId < 1) return;
            if (!window.confirm('Unblock ' + (ip || 'this IP') + '? The visitor will be able to use the chat widget again.')) {
                return;
            }
            btn.disabled = true;
            var prevLabel = btn.textContent;
            btn.textContent = '…';
            var body = conversationId > 0
                ? { conversation_id: conversationId }
                : { ip_address: ip };
            fetch(base + '/api/agent-unblock-ip.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify(body)
            })
                .then(function (r) { return r.json(); })
                .then(function (data) {
                    if (!data || !data.success) {
                        throw new Error((data && data.error) || 'Unable to unblock');
                    }
                    clearBlockedUiForIp(data.ip_address || ip);
                })
                .catch(function (err) {
                    btn.disabled = false;
                    btn.textContent = prevLabel || 'Unblock';
                    window.alert(err && err.message ? err.message : 'Unable to unblock this IP.');
                });
        }

        bodyEl.addEventListener('click', function (e) {
            var unblockBtn = e.target && e.target.closest ? e.target.closest('.lc-hx-unblock') : null;
            if (unblockBtn && bodyEl.contains(unblockBtn)) {
                e.preventDefault();
                unblockIp(unblockBtn);
                return;
            }
            var openBtn = e.target && e.target.closest ? e.target.closest('[data-hx-open]') : null;
            if (openBtn && bodyEl.contains(openBtn)) {
                e.preventDefault();
                var id = parseInt(openBtn.getAttribute('data-hx-open'), 10) || 0;
                var row = openBtn.closest('tr.lc-rpt-closed-row');
                openArchive(id, rowMetaFromTr(row));
                return;
            }
            var rowClick = e.target && e.target.closest ? e.target.closest('tr.lc-rpt-closed-row') : null;
            if (rowClick && bodyEl.contains(rowClick) && !(e.target.closest('button, a, input'))) {
                var rid = parseInt(rowClick.getAttribute('data-conversation-id'), 10) || 0;
                if (rid > 0) openArchive(rid, rowMetaFromTr(rowClick));
            }
        });

        /* ── Archive transcript drawer (LiveChat-style) ── */
        var archiveEl = document.getElementById('lc-hx-archive');
        var archiveBackdrop = document.getElementById('lc-hx-archive-backdrop');
        var archiveClose = document.getElementById('lc-hx-archive-close');
        var archiveTitle = document.getElementById('lc-hx-archive-title');
        var archiveSub = document.getElementById('lc-hx-archive-sub');
        var archiveTicket = document.getElementById('lc-hx-archive-ticket');
        var archiveLoading = document.getElementById('lc-hx-archive-loading');
        var archiveMessages = document.getElementById('lc-hx-archive-messages');
        var archiveEmpty = document.getElementById('lc-hx-archive-empty');
        var archiveError = document.getElementById('lc-hx-archive-error');
        var archiveFetchCtrl = null;
        var activeArchiveId = 0;
