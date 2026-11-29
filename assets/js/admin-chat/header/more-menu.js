/**
 * admin-chat/07-more-menu.js — Header more menu
 */
    function closeMoreMenu() {
        if (!moreMenu || !moreBtn) return;
        moreMenu.hidden = true;
        moreBtn.setAttribute('aria-expanded', 'false');
        if (moreWrap) moreWrap.classList.remove('is-open');
    }

    function openMoreMenu() {
        if (!moreMenu || !moreBtn) return;
        moreMenu.hidden = false;
        moreBtn.setAttribute('aria-expanded', 'true');
        if (moreWrap) moreWrap.classList.add('is-open');
    }

    function toggleMoreMenu() {
        if (!moreMenu) return;
        if (moreMenu.hidden) {
            openMoreMenu();
        } else {
            closeMoreMenu();
        }
    }
