/**
 * admin-chat/26-journey.js — Page journey track
 */
    var journeyViewsRaw = [];

    function journeyPathKey(view) {
        var path = (view.page_path || '').trim();
        if (path) {
            return path.toLowerCase();
        }
        var url = view.page_url || '';
        if (!url) {
            return '/';
        }
        try {
            var parsed = new URL(url, window.location.origin);
            return (parsed.pathname || '/').toLowerCase();
        } catch (e) {
            return url.toLowerCase();
        }
    }

    function consolidateJourney(views) {
        var steps = [];
        views.forEach(function (view) {
            var key = journeyPathKey(view);
            var last = steps[steps.length - 1];
            if (last && last.key === key) {
                last.visit_count += 1;
                last.last_view = view;
                last.last_visited_at = view.visited_at;
                if (view.id > last.id) {
                    last.id = view.id;
                }
                return;
            }
            steps.push({
                key: key,
                first_view: view,
                last_view: view,
                visit_count: 1,
                id: view.id,
                last_visited_at: view.visited_at
            });
        });
        return steps;
    }

    function mergeJourneyViews(views) {
        views.forEach(function (view) {
            var exists = journeyViewsRaw.some(function (item) {
                return parseInt(item.id, 10) === parseInt(view.id, 10);
            });
            if (!exists) {
                journeyViewsRaw.push(view);
            }
        });
        journeyViewsRaw.sort(function (a, b) {
            return parseInt(a.id, 10) - parseInt(b.id, 10);
        });
    }

    function journeyStepLabel(step) {
        var view = step.last_view;
        var path = (view.page_path || '').trim() || '/';
        var title = (view.page_title || '').trim();
        if (title && title !== '/' && title.toLowerCase() !== path.toLowerCase() && title.length < 42) {
            return title;
        }
        if (!path || path === '/') {
            return 'Home';
        }
        if (path.length > 32) {
            return path.slice(0, 30) + '...';
        }
        return path;
    }

    function renderJourneyStep(step, isCurrent) {
        var view = step.last_view;
        var fullPath = view.page_url || view.page_path || '/';
        var html = '<div class="lc-journey-step' + (isCurrent ? ' is-current' : '') + '" data-id="' + step.id + '" title="' + esc(fullPath) + '">';
        html += '<span class="lc-journey-step-path">' + esc(journeyStepLabel(step)) + '</span>';
        if (step.visit_count > 1) {
            html += '<span class="lc-journey-step-repeat" title="' + step.visit_count + ' visits on this page">x' + step.visit_count + '</span>';
        }
        html += '<span class="lc-journey-step-time">' + timeHtml(step.last_visited_at) + '</span>';
        html += '</div>';
        return html;
    }

    function paintJourneyTrack() {
        if (!journeyListEl) {
            return;
        }
        var steps = consolidateJourney(journeyViewsRaw);
        if (!steps.length) {
            journeyListEl.innerHTML = '<div class="lc-journey-empty">No page visits recorded yet</div>';
            if (journeyCountEl) {
                journeyCountEl.textContent = '0 pages';
            }
            updateJourneySummary();
            return;
        }

        var html = '';
        steps.forEach(function (step, idx) {
            if (idx > 0) {
                html += '<span class="lc-journey-sep" aria-hidden="true">&gt;</span>';
            }
            html += renderJourneyStep(step, idx === steps.length - 1);
        });
        journeyListEl.innerHTML = html;

        var uniqueCount = steps.length;
        var totalVisits = journeyViewsRaw.length;
        if (journeyCountEl) {
            if (uniqueCount === totalVisits) {
                journeyCountEl.textContent = uniqueCount + (uniqueCount === 1 ? ' page' : ' pages');
            } else {
                journeyCountEl.textContent = uniqueCount + ' pages  |  ' + totalVisits + ' visits';
            }
        }
        updateJourneySummary();
        scrollJourneyToEnd();
        if (window.LCTime) {
            window.LCTime.scan(journeyListEl);
        }
        paintDetailsPagesList();
        var gclid = findVisitorGclid(currentConversationMeta);
        var gclidRow = document.getElementById('lc-details-gclid-row');
        setText('lc-details-gclid', gclid || '-');
        if (gclidRow) gclidRow.hidden = !gclid;
        refreshMetaCopyButtons(document.getElementById('lc-chat-details'));
    }

    function updateJourneySummary() {
        var summaryEl = document.getElementById('lc-journey-summary');
        if (!summaryEl || !journeyListEl) {
            return;
        }
        var steps = consolidateJourney(journeyViewsRaw);
        if (!steps.length) {
            summaryEl.textContent = 'No pages recorded yet';
            return;
        }
        var current = steps[steps.length - 1];
        var label = journeyStepLabel(current);
        var timeEl = journeyListEl.querySelector('.lc-journey-step.is-current .lc-journey-step-time');
        var timeText = timeEl ? timeEl.textContent.trim() : '';
        var repeat = current.visit_count > 1 ? '  |  x' + current.visit_count : '';
        summaryEl.textContent = label + repeat + (timeText ? '  |  ' + timeText : '');
    }

    function scrollJourneyToEnd() {
        if (!journeyListEl) {
            return;
        }
        journeyListEl.scrollLeft = journeyListEl.scrollWidth;
    }

    function loadPageJourney(reset) {
        if (!selectedId || !journeyEl) return;
        var since = reset ? 0 : lastJourneyId;
        fetch(base + '/api/agent-pageviews.php?conversation_id=' + selectedId + '&since_id=' + since, { credentials: 'same-origin' })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (!data.success) return;
                var views = data.page_views || [];
                if (reset) {
                    lastJourneyId = 0;
                    journeyViewsRaw = [];
                    journeyListEl.innerHTML = '';
                }
                if (!views.length && reset) {
                    journeyEl.style.display = 'block';
                    paintJourneyTrack();
                    return;
                }
                if (!views.length) {
                    return;
                }

                journeyEl.style.display = 'block';
                mergeJourneyViews(views);
                views.forEach(function (view) {
                    if (view.id > lastJourneyId) {
                        lastJourneyId = view.id;
                    }
                });
                paintJourneyTrack();
            });
    }
