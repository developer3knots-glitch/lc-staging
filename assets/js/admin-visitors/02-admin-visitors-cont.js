        var text = String(value || '').trim();
        el.textContent = text || '—';
    }

    function timeLabel(ts) {
        if (!ts) return '';
        try {
            if (window.LCTime && window.LCTime.formatAbsolute) {
                var d = window.LCTime.parseTimestamp ? window.LCTime.parseTimestamp(ts) : null;
                if (d) return window.LCTime.formatAbsolute(d);
            }
            if (window.LCTime && window.LCTime.formatRelative) return window.LCTime.formatRelative(ts);
        } catch (e) {}
        return String(ts);
    }

