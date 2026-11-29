                    if (err && err.name === 'AbortError') return;
                    if (activeArchiveId !== conversationId) return;
                    showArchiveState('error');
                });
        }

        var archiveFeed = document.getElementById('lc-hx-archive-feed');

        if (archiveClose) archiveClose.addEventListener('click', closeArchive);
        if (archiveBackdrop) archiveBackdrop.addEventListener('click', closeArchive);
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && archiveEl && !archiveEl.hidden) {
                closeArchive();
            }
        });

