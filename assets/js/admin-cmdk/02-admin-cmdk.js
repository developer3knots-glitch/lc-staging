/**
 * assets/js/admin-cmdk/02-admin-cmdk.js — split from admin-cmdk.js
 */
    function open() {
        root.hidden = false;
        if (backdrop) backdrop.hidden = false;
        if (center) center.classList.add('is-open');
        if (openBtn) openBtn.setAttribute('aria-expanded', 'true');
        document.body.classList.add('lc-cmdk-open');
        input.value = '';
        activeIndex = 0;
        render(filterCommands(''));
        setTimeout(function () { input.focus(); }, 10);
    }

    function close() {
        root.hidden = true;
        if (backdrop) backdrop.hidden = true;
        if (center) center.classList.remove('is-open');
        if (openBtn) openBtn.setAttribute('aria-expanded', 'false');
        document.body.classList.remove('lc-cmdk-open');
        if (searchTimer) clearTimeout(searchTimer);
    }

    function refreshFromQuery() {
        var q = (input.value || '').trim();
        var local = filterCommands(q);
        if (q.length < 2) {
            render(local);
            return;
        }

        var seq = ++searchSeq;
        render(local.concat([{
            id: 'loading',
            icon: 'ti-loader-2',
            title: 'Searching chats & visitors…',
            subtitle: q,
            disabled: true
        }]));

        fetch(base + '/api/agent-search.php?q=' + encodeURIComponent(q), { credentials: 'same-origin' })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (seq !== searchSeq) return;
                var remote = [];
                if (data && data.success && Array.isArray(data.results)) {
                    remote = data.results.map(function (row, i) {
                        return {
                            id: 'remote-' + i,
                            icon: row.icon || 'ti-search',
                            title: row.title,
                            subtitle: row.subtitle || '',
                            href: row.href,
                            remote: true
                        };
                    });
                }
                render(local.concat(remote));
            })
            .catch(function () {
                if (seq !== searchSeq) return;
                render(local);
            });
    }

    if (openBtn) {
        openBtn.addEventListener('click', function (e) {
            e.preventDefault();
            open();
        });
    }

    if (closeBtn) {
        closeBtn.addEventListener('click', function (e) {
            e.preventDefault();
            close();
        });
    }

    var walkBtn = document.getElementById('lc-cmdk-walkthrough');
    if (walkBtn) {
        walkBtn.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            close();
            if (openBtn) {
                openBtn.classList.add('is-walkthrough');
                openBtn.focus();
                setTimeout(function () {
                    openBtn.classList.remove('is-walkthrough');
                    open();
                }, 450);
            } else {
                open();
            }
        });
    }

    root.querySelectorAll('[data-cmdk-close]').forEach(function (el) {
        el.addEventListener('click', function () { close(); });
    });

    list.addEventListener('click', function (e) {
        var btn = e.target.closest('.lc-cmdk-item');
        if (!btn) return;
        var idx = parseInt(btn.getAttribute('data-index'), 10);
        if (!isNaN(idx) && items[idx] && !items[idx].disabled) {
            runItem(items[idx]);
        }
    });

    list.addEventListener('mousemove', function (e) {
        var btn = e.target.closest('.lc-cmdk-item');
        if (!btn) return;
        var idx = parseInt(btn.getAttribute('data-index'), 10);
        if (!isNaN(idx) && idx !== activeIndex) {
            activeIndex = idx;
            list.querySelectorAll('.lc-cmdk-item').forEach(function (el, i) {
                el.classList.toggle('is-active', i === activeIndex);
            });
        }
    });

    input.addEventListener('input', function () {
        if (searchTimer) clearTimeout(searchTimer);
        searchTimer = setTimeout(refreshFromQuery, 180);
    });

    document.addEventListener('keydown', function (e) {
        var key = e.key;
        var isMod = e.ctrlKey || e.metaKey;

        if (isMod && (key === 'k' || key === 'K')) {
            e.preventDefault();
            if (root.hidden) open();
            else close();
            return;
        }

        if (root.hidden) return;

        if (key === 'Escape') {
            e.preventDefault();
            close();
            return;
        }
        if (key === 'ArrowDown') {
            e.preventDefault();
            highlight(1);
            return;
        }
        if (key === 'ArrowUp') {
            e.preventDefault();
            highlight(-1);
            return;
        }
        if (key === 'Enter') {
            e.preventDefault();
            if (items[activeIndex] && !items[activeIndex].disabled) runActive();
        }
    });
