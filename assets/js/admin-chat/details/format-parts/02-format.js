/* assets/js/admin-chat/details/format-parts/02-format.js — part 2 of format.js.splitting */
    function journeyPageLinkText(view) {
        var url = String((view && view.page_url) || '').trim();
        if (url) {
            return url;
        }
        return String((view && view.page_path) || '').trim();
    }
