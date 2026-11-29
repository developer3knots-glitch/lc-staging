/**
 * assets/js/admin-history/05-admin-history.js — split from admin-history.js
 */
        function paintPager(data) {
            var total = parseInt(data.total, 10) || 0;
            totalPages = Math.max(1, parseInt(data.total_pages, 10) || 1);
            page = Math.max(1, parseInt(data.page, 10) || 1);
            if (!pagerEl) return;
            if (total < 1) {
                pagerEl.hidden = true;
                return;
            }
            pagerEl.hidden = false;
            var from = (page - 1) * pageSize + 1;
            var to = Math.min(page * pageSize, total);
            if (pagerMeta) pagerMeta.textContent = 'Showing ' + from + '–' + to + ' of ' + total;
            if (pagerPages) pagerPages.textContent = page + ' / ' + totalPages;
            if (prevBtn) prevBtn.disabled = page <= 1;
            if (nextBtn) nextBtn.disabled = page >= totalPages;
        }

        function load() {
            if (loading) {
                pending = true;
                return;
            }
            loading = true;
            bodyEl.innerHTML =
                '<tr><td colspan="9" class="lc-rpt-loading-cell">' +
                '<span class="lc-rpt-loading"><i class="ti ti-loader-2" aria-hidden="true"></i> Loading closed chats…</span>' +
                '</td></tr>';
            if (emptyEl) emptyEl.hidden = true;
            if (tableWrap) tableWrap.hidden = false;

            fetch(buildUrl(), { credentials: 'same-origin' })
                .then(function (r) { return r.json(); })
                .then(function (data) {
                    if (!data || !data.success) throw new Error((data && data.error) || 'Failed');
                    pageSize = parseInt(data.page_size, 10) || pageSize;
                    paintRows(data.rows || []);
                    paintPager(data);
                })
                .catch(function () {
                    bodyEl.innerHTML =
                        '<tr><td colspan="9" class="lc-rpt-loading-cell">Could not load closed chats. Try again.</td></tr>';
                    if (pagerEl) pagerEl.hidden = true;
                })
                .finally(function () {
                    loading = false;
                    if (pending) {
                        pending = false;
                        load();
                    }
                });
        }

        if (searchInput) {
            searchInput.addEventListener('input', function () {
                if (searchTimer) clearTimeout(searchTimer);
                searchTimer = setTimeout(function () {
                    searchQ = (searchInput.value || '').trim();
                    page = 1;
                    load();
                }, 280);
            });
        }
        if (pageSizeSelect) {
            pageSizeSelect.addEventListener('change', function () {
                pageSize = Math.max(5, parseInt(pageSizeSelect.value, 10) || 10);
                page = 1;
                load();
            });
        }
        if (prevBtn) {
            prevBtn.addEventListener('click', function () {
                if (page > 1) {
                    page--;
                    load();
                }
            });
        }
        if (nextBtn) {
            nextBtn.addEventListener('click', function () {
                if (page < totalPages) {
                    page++;
                    load();
                }
            });
        }

        load();
    })();
