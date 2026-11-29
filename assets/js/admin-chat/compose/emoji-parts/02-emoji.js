/* assets/js/admin-chat/compose/emoji-parts/02-emoji.js — part 2 of emoji.js.splitting */
    function closeComposeEmoji() {
        if (!emojiPicker || !emojiBtn) return;
        emojiPicker.hidden = true;
        emojiBtn.setAttribute('aria-expanded', 'false');
    }
