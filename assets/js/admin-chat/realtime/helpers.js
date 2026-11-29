/**
 * admin-chat/47-realtime-helpers.js — Realtime helpers
 */
    if (attachBtn && fileInput) {
        attachBtn.addEventListener('click', function () {
            if (!selectedId) return;
            fileInput.click();
        });
        fileInput.addEventListener('change', function () {
            var batch = fileInput.files && fileInput.files.length
                ? Array.prototype.slice.call(fileInput.files)
                : [];
            fileInput.value = '';
            if (batch.length) queueAgentFiles(batch);
        });
    }

    if (replyInput) {
        replyInput.addEventListener('paste', function (e) {
            var items = e.clipboardData && e.clipboardData.items;
            if (!items || !selectedId) return;
            for (var i = 0; i < items.length; i++) {
                if (items[i].type && items[i].type.indexOf('image') !== -1) {
                    var pasted = items[i].getAsFile();
                    if (pasted) {
                        e.preventDefault();
                        queueAgentFile(pasted);
                    }
                    break;
                }
            }
        });
    }

    if (window.Notification && Notification.permission === 'default') {
        document.addEventListener('click', function lcAskNotifyOnce() {
            document.removeEventListener('click', lcAskNotifyOnce, true);
            try { Notification.requestPermission(); } catch (e) { /* ignore */ }
        }, true);
    }

    function isRealtimeWsLive() {
        return !!(realtimeClient && typeof realtimeClient.isConnected === 'function' && realtimeClient.isConnected());
    }

    var subscribedConvChannel = '';
    var subscribedStaffChannel = '';
    var staffSubHeartbeat = null;

    function syncRealtimeConversationChannel(conversationId) {
        conversationId = parseInt(conversationId, 10) || 0;
        var nextConv = conversationId > 0 ? ('conv:' + conversationId) : '';
        var nextStaff = conversationId > 0 ? ('staff:conv:' + conversationId) : '';

        function subOne(prev, next) {
            if (!realtimeClient || typeof realtimeClient.subscribe !== 'function') {
                return next;
            }
            if (prev && prev !== next) {
                try { realtimeClient.unsubscribe(prev); } catch (eUn) {}
            }
            if (next) {
                try { realtimeClient.subscribe(next); } catch (eSub) {}
            }
            return next;
        }

        if (!realtimeClient || typeof realtimeClient.subscribe !== 'function') {
            subscribedConvChannel = nextConv;
            subscribedStaffChannel = nextStaff;
            return;
        }
        subscribedConvChannel = subOne(subscribedConvChannel, nextConv);
        subscribedStaffChannel = subOne(subscribedStaffChannel, nextStaff);

        if (staffSubHeartbeat) {
            clearInterval(staffSubHeartbeat);
            staffSubHeartbeat = null;
        }
        // Keep staff room joined — reconnects / auth races used to drop supervisor live feed
        if (nextStaff || nextConv) {
            staffSubHeartbeat = setInterval(function () {
                if (!realtimeClient || typeof realtimeClient.subscribe !== 'function') return;
                if (!realtimeClient.isConnected || !realtimeClient.isConnected()) return;
                var has = typeof realtimeClient.hasChannel === 'function'
                    ? realtimeClient.hasChannel.bind(realtimeClient)
                    : function () { return false; };
                if (subscribedConvChannel && !has(subscribedConvChannel)) {
                    try { realtimeClient.subscribe(subscribedConvChannel); } catch (e1) {}
                }
                if (subscribedStaffChannel && !has(subscribedStaffChannel)) {
                    try { realtimeClient.subscribe(subscribedStaffChannel); } catch (e2) {}
                }
            }, 15000);
        }
    }
