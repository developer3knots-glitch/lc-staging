/**
 * admin-chat/13-details-panel.js — Details panel / drawer / copy
 */
    function paintDetailsPagesList() {
        var list = document.getElementById('lc-details-pages-list');
        var empty = document.getElementById('lc-details-pages-empty');
        if (!list) return;

        var steps = consolidateJourney(journeyViewsRaw);
        if (!steps.length) {
            if (list.dataset.paint !== '') {
                list.dataset.paint = '';
                list.innerHTML = '';
            }
            if (empty) empty.hidden = false;
            return;
        }
        if (empty) empty.hidden = true;

        var html = '';
        for (var i = steps.length - 1; i >= 0; i--) {
            var step = steps[i];
            var view = step.last_view || {};
            var label = journeyStepLabel(step);
            var pageLink = stripUrlParam(journeyPageLinkText(view), 'gclid');
            var pageHref = stripUrlParam(journeyPageHref(view), 'gclid');
            var dur = view.duration_label || '';
            if (!dur && view.duration_seconds) {
                dur = formatDurationSeconds(view.duration_seconds);
            }
            html += '<li class="lc-details-page-item' + (i === steps.length - 1 ? ' is-current' : '') + '">';
            html += '<span class="lc-details-page-dot" aria-hidden="true"></span>';
            html += '<div class="lc-details-page-body">';
            var copyUrl = pageHref || pageLink;
            html += '<div class="lc-details-page-title-row">';
            if (pageHref) {
                html += '<a class="lc-details-page-title" href="' + esc(pageHref) + '" target="_blank" rel="noopener noreferrer" title="' + esc(pageLink || label) + '">' + esc(label) + '</a>';
            } else {
                html += '<span class="lc-details-page-title">' + esc(label) + '</span>';
            }
            if (copyUrl) {
                html += '<button type="button" class="lc-meta-copy" data-copy="' + esc(copyUrl) + '" aria-label="Copy page link"><i class="ti ti-copy"></i></button>';
            }
            html += '</div>';
            if (pageLink && pageLink.toLowerCase() !== String(label || '').toLowerCase()) {
                if (pageHref) {
                    html += '<a class="lc-details-page-link" href="' + esc(pageHref) + '" target="_blank" rel="noopener noreferrer" title="' + esc(pageLink) + '">' + esc(pageLink) + '</a>';
                } else {
                    html += '<span class="lc-details-page-link is-text" title="' + esc(pageLink) + '">' + esc(pageLink) + '</span>';
                }
            }
            var when = step.last_visited_at || view.visited_at;
            if (when) {
                html += '<span class="lc-details-page-time">' + timeHtml(when) + '</span>';
            } else if (dur) {
                html += '<span class="lc-details-page-time">' + esc(dur) + '</span>';
            }
            html += '</div></li>';
        }
        if (list.dataset.paint === html) return;
        list.dataset.paint = html;
        list.innerHTML = html;
        if (window.LCTime) {
            window.LCTime.scan(list);
        }
    }

    function bindDetailsAccordions() {
        document.querySelectorAll('.lc-details-acc-head').forEach(function (btn) {
            if (btn.dataset.bound) return;
            btn.dataset.bound = '1';
            btn.addEventListener('click', function () {
                var acc = btn.closest('.lc-details-acc');
                if (!acc) return;
                var open = acc.classList.toggle('is-open');
                btn.setAttribute('aria-expanded', open ? 'true' : 'false');
            });
        });
    }

    function showDetailsPanel(show) {
        var empty = document.getElementById('lc-chat-details-empty');
        var body = document.getElementById('lc-chat-details-body');
        if (empty) {
            empty.hidden = !!show;
        }
        if (body) {
            body.hidden = !show;
        }
    }

    var detailsToggleBtn = document.getElementById('lc-details-toggle');
    var detailsCloseBtn = document.getElementById('lc-details-close');
    var detailsBackdrop = document.getElementById('lc-details-backdrop');

    function isDetailsDrawerMode() {
        return window.matchMedia && window.matchMedia('(max-width: 1100px)').matches;
    }

    function setDetailsDrawerOpen(open) {
        document.body.classList.toggle('lc-details-drawer-open', !!open);
        if (detailsToggleBtn) {
            detailsToggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        }
        if (detailsBackdrop) {
            detailsBackdrop.hidden = !open;
        }
    }

    function toggleDetailsDrawer() {
        if (!isDetailsDrawerMode()) return;
        setDetailsDrawerOpen(!document.body.classList.contains('lc-details-drawer-open'));
    }
