/**
 * assets/js/admin-core/04-admin-core.js — split from admin-core.js
 */
        function showTransferToast(title, detail, chatUrl) {
            var el = document.getElementById('lc-transfer-toast');
            if (!el) {
                el = document.createElement('div');
                el.id = 'lc-transfer-toast';
                el.className = 'lc-return-toast lc-land-toast';
                el.setAttribute('role', 'status');
                document.body.appendChild(el);
            }
            el.innerHTML =
                '<i class="ti ti-arrows-exchange" aria-hidden="true"></i>' +
                '<div><strong>Chat transferred to you</strong><span>' +
                esc(title || 'A chat was transferred to you') + (detail ? ' · ' + esc(detail) : '') +
                '</span></div>';
            el.classList.add('is-visible');
            clearTimeout(showTransferToast._t);
            showTransferToast._t = setTimeout(function () {
                el.classList.remove('is-visible');
            }, 12000);
            el.onclick = function () {
                window.location.href = chatUrl || (notifyBase + '/admin/chats.php');
            };
        }

        function fireBrowserPush(name, detail, visitorKey, options) {
            options = options || {};
            if (!notifyHostOk()) return;
            if (!window.Notification || Notification.permission !== 'granted') {
                showPermissionBanner();
                return;
            }
            var title = options.title || 'Visitor on site';
            var body = options.body || ((name || 'Visitor') + (detail ? ' — ' + detail : ' is browsing your website'));
            // Stable tag (no Date.now) so OS/browser coalesces if two tabs race
            var tag = String(options.tag || ('lc-visitor-land-' + String(visitorKey || name || 'alert'))).slice(0, 120);
            var targetUrl = options.url || trafficUrl;
            var opts = {
                body: body,
                tag: tag,
                renotify: false,
                requireInteraction: false,
                data: { url: targetUrl }
            };

            function autoCloseSwNotification(reg, closeTag) {
                if (!reg || typeof reg.getNotifications !== 'function') return;
                setTimeout(function () {
                    try {
                        reg.getNotifications({ tag: closeTag }).then(function (list) {
                            (list || []).forEach(function (item) {
                                try { item.close(); } catch (eC) {}
                            });
                        }).catch(function () {});
                    } catch (eGet) { /* ignore */ }
                }, 10000);
            }

            var showViaSw = function (reg) {
                if (!reg || typeof reg.showNotification !== 'function') return false;
                try {
                    var shown = reg.showNotification(title, opts);
                    if (shown && typeof shown.then === 'function') {
                        shown.then(function () { autoCloseSwNotification(reg, tag); }).catch(function () {
                            fallbackNotification(title, opts, targetUrl);
                        });
                    } else {
                        autoCloseSwNotification(reg, tag);
                    }
                    return true;
                } catch (eSw) {
                    return false;
                }
            };

            var viaSw = swReg && showViaSw(swReg);
            if (!viaSw && navigator.serviceWorker && navigator.serviceWorker.ready) {
                navigator.serviceWorker.ready.then(function (reg) {
                    swReg = reg;
                    if (!showViaSw(reg)) fallbackNotification(title, opts, targetUrl);
                }).catch(function () {
                    fallbackNotification(title, opts, targetUrl);
                });
            } else if (!viaSw) {
                fallbackNotification(title, opts, targetUrl);
            }
        }

        function fallbackNotification(title, opts, targetUrl) {
            try {
                var n = new Notification(title, opts);
                n.onclick = function () {
                    try { window.focus(); } catch (eF) {}
                    window.location.href = targetUrl || trafficUrl;
                    try { n.close(); } catch (eC) {}
                };
                setTimeout(function () {
                    try { n.close(); } catch (eAuto) {}
                }, 10000);
            } catch (eN) { /* ignore */ }
        }

        function notifyLeft(payload) {
            payload = payload || {};
            if (window.LCNotifyEnabled && !window.LCNotifyEnabled('visitor_left')) {
                return false;
            }
            var leftId = String(payload.visitor_id || payload.visitor_uid || payload.conversation_id || '');
            if (!leftId) {
                leftId = String(payload.name || 'visitor') + '|' + String(payload.page_path || payload.ip || '');
            }
            if (!canNotifyVisitor('left:' + leftId)) return false;
            if (payload.visitor_id) unmarkKnown(payload.visitor_id);
            if (payload.visitor_uid) unmarkKnown(payload.visitor_uid);
            var name = payload.name || 'Visitor';
            var detail = payload.page_path || payload.ip || '';
            showLandToast(name, detail, 'Visitor left');
            fireBrowserPush(name, detail, 'left:' + leftId, {
                title: 'Visitor left',
                body: (name || 'Visitor') + ' left the website' + (detail ? ' — ' + detail : ''),
                tag: 'lc-visitor-left-' + leftId,
                url: trafficUrl
            });
            if (window.LCNotifySound && typeof window.LCNotifySound.play === 'function') {
                window.LCNotifySound.play({ force: true, event: 'visitor_left' });
            }
            if (window.LCTabNotify && typeof window.LCTabNotify.pulse === 'function') {
                window.LCTabNotify.pulse(1);
            }
            return true;
        }

        function notifyLand(payload, source) {
            payload = payload || {};
            if (payload.notify === false || payload.notify === 0 || payload.notify === '0') {
                return false;
            }
            var presence = String(payload.presence || 'browsing').toLowerCase();
            if (presence === 'left') {
                return notifyLeft(payload);
            }

            var vid = payload.visitor_id || payload.visitor_uid || '';
            var landReturningEarly = payload.returning === true || payload.returning === 1 || payload.returning === '1'
                || payload.is_new === false || payload.is_new === 0 || payload.is_new === '0';
            if (window.LCNotifyEnabled && !window.LCNotifyEnabled(landReturningEarly ? 'visitor_return' : 'visitor_new')) {
                return false;
            }
            if (!canNotifyVisitor(vid)) return false;

            markKnown(vid, payload);

            var name = payload.name || 'Visitor';
            var detail = payload.page_path || payload.ip || '';
            showLandToast(name, detail);
            fireBrowserPush(name, detail, vid);
            if (window.LCNotifySound && typeof window.LCNotifySound.play === 'function') {
                var landReturning = payload.returning === true || payload.returning === 1 || payload.returning === '1'
                    || payload.is_new === false || payload.is_new === 0 || payload.is_new === '0';
                window.LCNotifySound.play({ force: true, event: landReturning ? 'visitor_return' : 'visitor_new' });
            }
            if (window.LCTabNotify && typeof window.LCTabNotify.pulse === 'function') {
                window.LCTabNotify.pulse(1);
            }
            return true;
        }
