        var urls = [];
        if (c) {
            urls.push(c.visitor_page || '', c.page_url || '');
            var stats = c.visitor_stats || {};
            urls.push(stats.entry_referrer || '');
        }
        (journeyViewsRaw || []).forEach(function (view) {
            urls.push((view && view.page_url) || '', (view && view.referrer) || '');
        });
        for (var i = 0; i < urls.length; i++) {
            var gclid = readUrlParam(urls[i], 'gclid');
            if (gclid) return gclid;
        }
        return '';
    }

