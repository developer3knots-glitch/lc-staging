/* widget/src/dom/05-dom.js — part 5 of 03-widget-dom.js */
    function openTicketResumeEntry() {
        if (!ticketResumeEnabled) {
            return;
        }
        hideHeadMenu();
        hideToolbarMenu();
        hideIdleIntro();
        showPrechatForm(true, true);
        if (!prechatFormEnabled) {
            var startPanel = document.getElementById('lc-prechat-start-panel');
            if (startPanel) startPanel.style.display = 'none';
            var directStart = document.getElementById('lc-direct-chat-start');
            if (directStart) directStart.style.display = 'none';
            var statusCard = document.getElementById('lc-prechat-status');
            if (statusCard) {
                statusCard.hidden = true;
                statusCard.style.display = 'none';
            }
        }
        showTicketResumePanel();
    }

    function updateEndedResumeButton() {
        var resumeBtn = document.getElementById('lc-resume-ticket');
        if (!resumeBtn) return;
        if (conversationId) {
            resumeBtn.textContent = 'Resume chat';
            resumeBtn.hidden = false;
            resumeBtn.disabled = false;
        } else if (ticketResumeEnabled) {
            resumeBtn.textContent = 'Continue with ticket';
            resumeBtn.hidden = false;
            resumeBtn.disabled = false;
        } else {
            resumeBtn.hidden = true;
        }
    }

    function resumeFromEnded() {
        if (conversationId) {
            resumeSameChat();
            return;
        }
        openTicketResumeFromEnded();
    }

    function showResumeComposer() {
