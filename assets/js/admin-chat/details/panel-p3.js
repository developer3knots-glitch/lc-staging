/**
 * admin-chat/13-details-panel-p3.js — Details panel / drawer / copy (part 3)
 */
    document.addEventListener('click', function (e) {
        var btn = e.target.closest('.lc-meta-copy');
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        var text = btn.getAttribute('data-copy') || '';
        var inputId = btn.getAttribute('data-copy-input');
        if (inputId) {
            var input = document.getElementById(inputId);
            text = input ? input.value : '';
        } else if (!text) {
            var targetId = btn.getAttribute('data-copy-target');
            var target = targetId ? document.getElementById(targetId) : null;
            text = target ? target.textContent : '';
        }
        copyPlainText(text, btn);
    });

    function copyChatReference() {
        if (!currentReference) {
            return;
        }
        var done = function () {
            if (chatRefCopyBtn) {
                chatRefCopyBtn.classList.add('is-copied');
                setTimeout(function () {
                    chatRefCopyBtn.classList.remove('is-copied');
                }, 1600);
            }
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(currentReference).then(done).catch(function () {});
        }
    }
