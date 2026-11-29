/**
 * admin-chat/45-compose-emoji-p2.js — Compose emoji picker (part 2)
 */
    function placeComposeEmoji() {
        if (!emojiPicker || !emojiBtn) return;
        var rect = emojiBtn.getBoundingClientRect();
        var width = 320;
        var height = 300;
        var left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
        var top = rect.top - height - 8;
        if (top < 8) top = Math.min(rect.bottom + 8, window.innerHeight - height - 8);
        emojiPicker.style.left = left + 'px';
        emojiPicker.style.top = top + 'px';
    }

    function openComposeEmoji() {
        if (!emojiPicker || !emojiBtn || !window.LCEmoji) return;
        if (!emojiPicker.innerHTML) {
            emojiPicker.innerHTML = window.LCEmoji.shell('lc-emoji-item');
            window.LCEmoji.bind(emojiPicker, 'lc-emoji-item');
        }
        emojiPicker.hidden = false;
        emojiBtn.setAttribute('aria-expanded', 'true');
        placeComposeEmoji();
    }
