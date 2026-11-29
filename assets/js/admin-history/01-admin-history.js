/**
 * assets/js/admin-history/01-admin-history.js — split from admin-history.js
 */

    var form = document.getElementById('lc-history-form');
    var root = document.getElementById('lc-total-chats-report');
    if (!root) return;

    if (form) {
        form.querySelectorAll('select').forEach(function (sel) {
            sel.addEventListener('change', function () {
                form.submit();
            });
        });
    }

    var toggleFilters = document.getElementById('lc-rpt-toggle-filters');
    var filterControls = document.getElementById('lc-rpt-filter-controls');
    if (toggleFilters && filterControls) {
        toggleFilters.addEventListener('click', function () {
            var open = toggleFilters.getAttribute('aria-expanded') === 'true';
            toggleFilters.setAttribute('aria-expanded', open ? 'false' : 'true');
            filterControls.hidden = open;
        });
    }

    document.addEventListener('click', function (e) {
        var btn = e.target.closest('.lc-meta-copy');
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        var text = btn.getAttribute('data-copy') || '';
        if (!text) {
            var target = document.getElementById(btn.getAttribute('data-copy-target') || '');
            text = target ? target.textContent : '';
        }
        text = String(text || '').trim();
        if (!text || text === '—' || text === '-') return;
        var mark = function () {
            btn.classList.add('is-copied');
            var icon = btn.querySelector('i');
            if (icon) icon.className = 'ti ti-check';
            setTimeout(function () {
                btn.classList.remove('is-copied');
                if (icon) icon.className = 'ti ti-copy';
            }, 1200);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(mark).catch(function () {});
        }
    });

    document.querySelectorAll('.lc-rpt-collapse').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var id = btn.getAttribute('data-target');
            var body = id ? document.getElementById(id) : null;
            if (!body) return;
            var open = btn.getAttribute('aria-expanded') !== 'false';
            btn.setAttribute('aria-expanded', open ? 'false' : 'true');
            body.hidden = open;
            btn.classList.toggle('is-collapsed', open);
        });
    });

    function chartRows() {
        var el = document.getElementById('lc-rpt-chart-data');
        if (!el) return [];
        try {
            return JSON.parse(el.textContent || '[]') || [];
        } catch (e) {
            return [];
        }
    }

    function downloadCsv(filename, rows) {
        var csv = rows.map(function (line) {
            return line.map(function (cell) {
                var s = String(cell == null ? '' : cell);
                if (/[",\n]/.test(s)) {
                    return '"' + s.replace(/"/g, '""') + '"';
                }
                return s;
            }).join(',');
        }).join('\n');
        var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 500);
    }

    function exportBreakdown() {
        var rows = chartRows();
        var header = ['Series'].concat(rows.map(function (r) { return r.label; })).concat(['Total']);
        var total = 0;
        var counts = rows.map(function (r) {
            total += parseInt(r.count, 10) || 0;
            return r.count;
        });
        downloadCsv('total-chats-breakdown.csv', [header, ['Total chats'].concat(counts).concat([total])]);
    }

    function exportHeatmap() {
        var heat = document.getElementById('lc-rpt-heatmap');
        if (!heat) return;
        var cols = parseInt(heat.style.getPropertyValue('--heat-cols'), 10) || 7;
        var cells = heat.querySelectorAll('.lc-heat-cell');
        var xlabels = Array.prototype.map.call(heat.querySelectorAll('.lc-heat-xlabels span'), function (el) {
            return (el.textContent || '').trim();
        });
        var header = ['Hour'].concat(xlabels);
        var rows = [header];
        for (var h = 0; h < 24; h++) {
            var row = [String(h).padStart(2, '0') + ':00'];
            for (var c = 0; c < cols; c++) {
                var cell = cells[h * cols + c];
                row.push(cell ? (cell.getAttribute('data-count') || '0') : '0');
            }
            rows.push(row);
        }
        downloadCsv('total-chats-heatmap.csv', rows);
    }

    var exportBtn = document.getElementById('lc-rpt-export-csv');
    var exportBreakdownBtn = document.getElementById('lc-rpt-export-breakdown');
    var exportHeatmapBtn = document.getElementById('lc-rpt-export-heatmap');
    if (exportBtn) exportBtn.addEventListener('click', exportBreakdown);
    if (exportBreakdownBtn) exportBreakdownBtn.addEventListener('click', exportBreakdown);
    if (exportHeatmapBtn) exportHeatmapBtn.addEventListener('click', exportHeatmap);

    var tip = document.getElementById('lc-rpt-tip');

    function showTip(text, x, y) {
        if (!tip || !text) return;
        tip.hidden = false;
        tip.textContent = text;
        tip.style.left = Math.max(12, Math.min(window.innerWidth - 12, x)) + 'px';
        tip.style.top = Math.max(12, y) + 'px';
    }

    function hideTip() {
        if (tip) tip.hidden = true;
    }

    root.querySelectorAll('.lc-rpt-bar-wrap').forEach(function (wrap) {

        function paint(e) {
            var label = wrap.getAttribute('data-label') || '';
            var count = wrap.getAttribute('data-count') || '0';
            var x = e && e.clientX != null ? e.clientX : (wrap.getBoundingClientRect().left + wrap.offsetWidth / 2);
            var y = e && e.clientY != null ? e.clientY : wrap.getBoundingClientRect().top;
            showTip(label + ': ' + count + ' chat' + (count === '1' ? '' : 's'), x, y);
        }

        wrap.addEventListener('mouseenter', paint);
        wrap.addEventListener('mousemove', paint);
        wrap.addEventListener('mouseleave', hideTip);
        wrap.addEventListener('focus', function () { paint(); });
        wrap.addEventListener('blur', hideTip);
    });

    root.querySelectorAll('.lc-heat-cell').forEach(function (cell) {

        function paint(e) {
            var label = cell.getAttribute('data-label') || '';
            var count = cell.getAttribute('data-count') || '0';
            if (!label) return;
            var x = e && e.clientX != null ? e.clientX : (cell.getBoundingClientRect().left + cell.offsetWidth / 2);
            var y = e && e.clientY != null ? e.clientY : cell.getBoundingClientRect().top;
            showTip(label + ': ' + count + ' chat' + (count === '1' ? '' : 's'), x, y);
        }
