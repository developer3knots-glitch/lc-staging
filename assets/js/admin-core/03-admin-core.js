/**
 * assets/js/admin-core/03-admin-core.js — split from admin-core.js
 */
        function dismissPermissionBanner() {
            var gen = loginGen();
            if (gen) {
                try { localStorage.setItem('lc_notify_banner_for', gen); } catch (eS) {}
            }
            try { sessionStorage.removeItem('lc_notify_banner_dismiss'); } catch (eOld) {}
            hidePermissionBanner();
        }

        function showPermissionBanner() {
            if (bannerDismissed()) return;
            if (permissionState() === 'granted' || permissionState() === 'unsupported') {
                hidePermissionBanner();
                return;
            }
            if (document.getElementById('lc-notify-perm-banner')) return;

            var el = document.createElement('div');
            el.id = 'lc-notify-perm-banner';
            el.className = 'lc-notify-perm-banner';
            el.setAttribute('role', 'region');
            el.setAttribute('aria-label', 'Desktop notifications');
            var denied = permissionState() === 'denied';
            el.innerHTML =
                '<i class="ti ti-bell" aria-hidden="true"></i>' +
                '<div class="lc-notify-perm-copy">' +
                    '<strong>Desktop notifications</strong>' +
                    '<span>' + (denied
                        ? 'Blocked by browser. Click the lock / tune icon left of the URL → Site settings → Notifications → Allow, then refresh this page.'
                        : 'Turn on browser alerts for new visitors — works even if your status is Away or Offline.') +
                    '</span>' +
                '</div>' +
                (denied
                    ? '<button type="button" class="lc-notify-perm-btn is-primary" data-action="recheck">I allowed it</button>'
                    : '<button type="button" class="lc-notify-perm-btn is-primary" data-action="enable">Enable</button>') +
                '<button type="button" class="lc-notify-perm-close" data-action="dismiss" aria-label="Close">&times;</button>';
            document.body.appendChild(el);

            el.addEventListener('click', function (e) {
                var btn = e.target.closest('[data-action]');
                if (!btn) return;
                var action = btn.getAttribute('data-action');
                if (action === 'enable') {
                    requestPermission(true);
                } else if (action === 'recheck') {
                    if (permissionState() === 'granted') {
                        hidePermissionBanner();
                    } else {
                        window.location.reload();
                    }
                } else {
                    dismissPermissionBanner();
                }
            });
        }

        function requestPermission(fromUser) {
            if (!window.Notification) return Promise.resolve('unsupported');
            if (Notification.permission === 'granted') {
                hidePermissionBanner();
                return Promise.resolve('granted');
            }
            if (Notification.permission === 'denied') {
                showPermissionBanner();
                return Promise.resolve('denied');
            }
            if (!fromUser) {
                showPermissionBanner();
                return Promise.resolve('default');
            }
            return Notification.requestPermission().then(function (p) {
                if (p === 'granted') {
                    hidePermissionBanner();
                    subscribeWebPush();
                } else showPermissionBanner();
                return p;
            }).catch(function () {
                showPermissionBanner();
                return 'default';
            });
        }

        function urlBase64ToUint8Array(base64String) {
            var padding = '='.repeat((4 - base64String.length % 4) % 4);
            var base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
            var raw = atob(base64);
            var out = new Uint8Array(raw.length);
            for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
            return out;
        }

        function subscribeWebPush() {
            if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
            if (permissionState() !== 'granted') return;
            navigator.serviceWorker.ready.then(function (reg) {
                swReg = reg;
                return fetch(base + '/api/agent-push-subscribe.php', { credentials: 'same-origin' })
                    .then(function (r) { return r.json(); })
                    .then(function (cfg) {
                        if (!cfg || !cfg.success || !cfg.publicKey) return null;
                        return reg.pushManager.getSubscription().then(function (existing) {
                            if (existing) return existing;
                            return reg.pushManager.subscribe({
                                userVisibleOnly: true,
                                applicationServerKey: urlBase64ToUint8Array(cfg.publicKey)
                            });
                        });
                    })
                    .then(function (sub) {
                        if (!sub || !sub.toJSON) return;
                        return fetch(base + '/api/agent-push-subscribe.php', {
                            method: 'POST',
                            credentials: 'same-origin',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(sub.toJSON())
                        });
                    });
            }).catch(function () {});
        }

        function notifyHostOk() {
            return window.location.hostname === 'livechat.360cloud.site';
        }

        function registerNotifySW() {
            if (!('serviceWorker' in navigator)) return Promise.resolve(null);
            if (!notifyHostOk()) {
                navigator.serviceWorker.getRegistrations().then(function (regs) {
                    (regs || []).forEach(function (reg) {
                        reg.unregister();
                    });
                }).catch(function () {});
                return Promise.resolve(null);
            }
            return navigator.serviceWorker.register(base + '/sw-admin.js?v=6', { scope: base + '/admin/' })
                .then(function (reg) {
                    swReg = reg;
                    return reg;
                })
                .catch(function () {
                    return null;
                });
        }

        function showLandToast(name, detail, titleText) {
            var el = document.getElementById('lc-land-toast');
            if (!el) {
                el = document.createElement('div');
                el.id = 'lc-land-toast';
                el.className = 'lc-return-toast lc-land-toast';
                el.setAttribute('role', 'status');
                document.body.appendChild(el);
            }
            el.innerHTML =
                '<i class="ti ti-world" aria-hidden="true"></i>' +
                '<div><strong>' + esc(titleText || 'Visitor on site') + '</strong><span>' +
                esc(name || 'Visitor') + (detail ? ' · ' + esc(detail) : '') +
                '</span></div>';
            el.classList.add('is-visible');
            clearTimeout(showLandToast._t);
            showLandToast._t = setTimeout(function () {
                el.classList.remove('is-visible');
            }, 8000);
            el.onclick = function () {
                window.location.href = trafficUrl;
            };
        }

        function showIncomingToast(name, detail, chatUrl, title) {
            var el = document.getElementById('lc-incoming-toast');
            if (!el) {
                el = document.createElement('div');
                el.id = 'lc-incoming-toast';
                el.className = 'lc-return-toast lc-land-toast';
                el.setAttribute('role', 'status');
                document.body.appendChild(el);
            }
            el.innerHTML =
                '<i class="ti ti-message-circle" aria-hidden="true"></i>' +
                '<div><strong>' + esc(title || 'Incoming chat') + '</strong><span>' +
                esc(name || 'Visitor') + (detail ? ' · ' + esc(detail) : '') +
                '</span></div>';
            el.classList.add('is-visible');
            clearTimeout(showIncomingToast._t);
            showIncomingToast._t = setTimeout(function () {
                el.classList.remove('is-visible');
            }, 10000);
            el.onclick = function () {
                window.location.href = chatUrl || (notifyBase + '/admin/chats.php');
            };
        }
