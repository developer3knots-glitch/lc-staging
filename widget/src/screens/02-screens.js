/* widget/src/screens/02-screens.js — part 2 of 04-screens.js */
    function prechatFieldControl(field) {
        var type = field.type;
        var input;
        if (type === 'message' || type === 'textarea') {
            input = document.createElement('textarea');
            input.rows = 2;
        } else if (type === 'select') {
            input = document.createElement('select');
            var empty = document.createElement('option');
            empty.value = '';
            empty.textContent = field.placeholder || 'Select';
            input.appendChild(empty);
            (field.options || []).forEach(function (opt) {
                var option = document.createElement('option');
                option.value = String(opt);
                option.textContent = String(opt);
                input.appendChild(option);
            });
        } else if (type === 'checkbox') {
            input = document.createElement('input');
            input.type = 'checkbox';
            input.value = '1';
        } else {
            input = document.createElement('input');
            input.type = type === 'email' ? 'email' : 'text';
            if (type === 'email') input.setAttribute('inputmode', 'email');
            if (type === 'phone') input.setAttribute('inputmode', 'tel');
            if (type === 'name') input.setAttribute('autocapitalize', 'words');
        }
        if (type !== 'select' && type !== 'checkbox') {
            input.placeholder = field.placeholder || '';
        }
        input.autocomplete = 'off';
        input.spellcheck = false;
        input.setAttribute('data-lpignore', 'true');
        input.setAttribute('data-1p-ignore', 'true');
        input.setAttribute('data-bwignore', 'true');
        input.setAttribute('data-form-type', 'other');
        if (type === 'name') input.id = 'lc-prechat-name';
        else if (type === 'email') input.id = 'lc-prechat-email';
        else if (type === 'phone') input.id = 'lc-prechat-phone';
        else if (type === 'message') input.id = 'lc-prechat-message';
        else input.id = 'lc-prechat-field-' + field.id;
        input.setAttribute('data-prechat-id', field.id);
        if (field.required) input.required = true;
        return input;
    }

    function paintPrechatFields(force) {
        var host = document.getElementById('lc-prechat-fields');
        if (!host) return;
        var fields = (prechatConfig().fields || []).filter(function (field) { return field && field.enabled; });
        var key = fields.map(function (field) {
            return [field.id, field.type, field.required ? 1 : 0, field.label, field.placeholder, (field.options || []).join('|')].join('~');
        }).join('||');
        if (!force && key === prechatPaintKey && host.childElementCount) return;
        prechatPaintKey = key;
        host.textContent = '';
        fields.forEach(function (field) {
            var wrap = document.createElement('div');
            wrap.className = 'lcw-field' + (field.type === 'checkbox' ? ' is-check' : '');
            var control = prechatFieldControl(field);
            if (field.type === 'checkbox') {
                var label = document.createElement('label');
                label.className = 'lcw-check';
                label.appendChild(control);
                var text = document.createElement('span');
                text.textContent = field.label || 'Confirm';
                if (field.required) {
                    var star = document.createElement('span');
                    star.textContent = ' *';
                    text.appendChild(star);
                }
                label.appendChild(text);
                wrap.appendChild(label);
            } else {
                var lab = document.createElement('label');
                lab.htmlFor = control.id;
                lab.appendChild(document.createTextNode(field.label || 'Field'));
                if (field.required) {
                    var mark = document.createElement('span');
                    mark.textContent = ' *';
                    lab.appendChild(mark);
                }
                wrap.appendChild(lab);
                wrap.appendChild(control);
            }
            host.appendChild(wrap);
        });
        disablePrechatAutofill();
    }

    function readPrechatSubmission() {
        var cfg = prechatConfig();
        var out = { name: '', email: '', phone: '', message: '', fields: {}, error: '' };
        (cfg.fields || []).forEach(function (field) {
            if (!field || !field.enabled) return;
            var el = document.querySelector('#lc-prechat-fields [data-prechat-id="' + field.id + '"]');
            if (!el) return;
            var value = field.type === 'checkbox' ? (el.checked ? '1' : '') : String(el.value || '').trim();
            out.fields[field.id] = value;
            if (field.required && !value) {
                if (!out.error) out.error = (field.label || 'This field') + ' is required.';
            }
            if (field.type === 'email' && value && value.indexOf('@') < 1) {
                if (!out.error) out.error = 'Enter a valid email.';
            }
            if (field.type === 'name') out.name = value;
            else if (field.type === 'email') out.email = value;
            else if (field.type === 'phone') out.phone = value;
            else if (field.type === 'message') out.message = value;
        });
        return out;
    }

    function showAwayForm() {
        try { sessionStorage.removeItem(AWAY_THANKS_KEY); } catch (e) {}
        showPrechatForm(true, true);
        awayFormMode = true;
        var panel = document.getElementById('lc-panel-prechat');
        if (panel) panel.classList.add('is-away');
        var thanks = document.getElementById('lc-away-thanks');
        var formCard = document.getElementById('lc-prechat-start-panel');
        if (thanks) thanks.hidden = true;
        if (formCard) {
            formCard.hidden = false;
            formCard.style.display = '';
        }
        var statusCard = document.getElementById('lc-prechat-status');
        if (statusCard) {
            statusCard.hidden = true;
            statusCard.style.display = 'none';
        }
        var title = document.querySelector('#lc-prechat-start-panel .lcw-form-title');
        var sub = document.querySelector('#lc-prechat-start-panel .lcw-form-subtitle');
        var btnLabel = document.querySelector('#lc-prechat-submit .lcw-btn-label');
        if (title) title.textContent = 'We are away';
        if (sub) sub.textContent = awayMessageText();
        if (btnLabel) btnLabel.textContent = 'Send message';
        var resumeWrap = document.getElementById('lc-ticket-resume-wrap');
        if (resumeWrap) resumeWrap.style.display = 'none';
    }

    function showAwayThanks() {
        showPrechatForm(true, true);
        awayFormMode = true;
        var panel = document.getElementById('lc-panel-prechat');
        if (panel) panel.classList.add('is-away');
        var formCard = document.getElementById('lc-prechat-start-panel');
        var thanks = document.getElementById('lc-away-thanks');
        var statusCard = document.getElementById('lc-prechat-status');
        if (formCard) formCard.hidden = true;
        if (statusCard) {
            statusCard.hidden = true;
            statusCard.style.display = 'none';
        }
        if (thanks) thanks.hidden = false;
        var resumeWrap = document.getElementById('lc-ticket-resume-wrap');
        if (resumeWrap) resumeWrap.style.display = 'none';
        var text = document.getElementById('lc-away-thanks-text');
        if (text) {
            text.textContent = 'We have your message. A member of the team will reply when we are back online.';
        }
    }

    function showPrechatForm(skipSettingsFetch, skipTicketReset) {
        awayFormMode = false;
        hideIdleIntro();
        document.getElementById('lc-panel').classList.remove('lcw-chat-active');
        document.getElementById('lc-panel').classList.add('lcw-mode-prechat');
        var prechatPanel = document.getElementById('lc-panel-prechat');
        if (prechatPanel) prechatPanel.classList.remove('is-away');
        document.getElementById('lc-panel-prechat').style.display = 'flex';
        document.getElementById('lc-panel-messages').style.display = 'none';
        document.getElementById('lc-panel-compose').style.display = 'none';
        document.getElementById('lc-panel-ended').style.display = 'none';
        document.getElementById('lc-panel-head').style.display = 'none';
        document.getElementById('lc-panel-toolbar').style.display = 'flex';
        paintPrechatFields(true);
        paintPrechatChrome();
        var prechatHost = document.getElementById('lc-prechat-fields');
        if (prechatHost) {
            prechatHost.querySelectorAll('input, textarea, select').forEach(function (el) {
                if (el.type === 'checkbox') el.checked = false;
                else el.value = '';
            });
        }
        clearHoneypotFields();
        disablePrechatAutofill();
        if (!skipTicketReset) {
            hideTicketResumePanel(true);
        }
        syncPrechatGateUi();
        // Do not re-fetch settings here when already routing - avoids stealing form ΓåÆ active chat
        if (!skipSettingsFetch) {
            loadWidgetSettings();
        }
    }
