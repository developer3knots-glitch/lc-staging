        html += '<span>' + timeCell(r.last_message_at) + '</span>';
        html += '</div></div>';
        html += '</a>';
        html += '<div class="lc-conv-item-actions">';
        if (r.can_supervise) {
            var convId = parseInt(r.id, 10) || 0;
            var supervising = !!r.is_supervising || !!supervisingIds[convId];
            html += '<button type="button" class="lc-btn lc-btn-secondary lc-btn-xs lc-conv-supervise' + (supervising ? ' is-on' : '') + '" data-supervise-id="' + convId + '"' + (supervising ? ' aria-pressed="true"' : '') + ' title="' + (supervising ? 'You are supervising this chat' : 'Supervise this chat') + '">';
            html += '<i class="ti ti-shield-check"></i> ' + (supervising ? 'Supervised' : 'Supervise') + '</button>';
        }
        html += '<a href="' + esc(r.chat_url) + '" class="lc-conv-item-arrow-link" aria-label="Open conversation">';
        html += '<i class="ti ti-chevron-right lc-conv-item-arrow"></i>';
        html += '</a>';
        html += '</div>';
        html += '</div>';
        return html;
    }

