/* assets/js/admin-brands/mountPrechatBuilder-parts/01-mountPrechatBuilder.js — part 1 of 02-mountPrechatBuilder.js.splitting */
/**
 * assets/js/admin-brands/02-mountPrechatBuilder.js — split from admin-brands.js
 */
    function mountPrechatBuilder(root) {
        var dataNode = root.querySelector('.lc-prechat-config-data');
        var titleInput = root.querySelector('.lc-prechat-title');
        var subtitleInput = root.querySelector('.lc-prechat-subtitle');
        var buttonInput = root.querySelector('.lc-prechat-button');
        var fieldList = root.querySelector('.lc-prechat-field-list');
        var preview = root.querySelector('.lc-prechat-preview');
        var hiddenConfig = root.querySelector('.lc-prechat-config-input');
        var enableInput = root.parentElement ? root.parentElement.querySelector('.lc-prechat-enable-input') : null;
        if (!dataNode || !fieldList) return;

        var typeNames = {
            name: 'Name', email: 'Email', phone: 'Phone', message: 'Message',
            text: 'Short text', textarea: 'Long text', select: 'Dropdown', checkbox: 'Checkbox'
        };
        var builtinIds = { name: 1, email: 1, phone: 1, message: 1 };
        var cfg = null;
        try { cfg = JSON.parse(dataNode.textContent || ''); } catch (e) { cfg = null; }
        if (!cfg || !cfg.fields) {
            cfg = { title: 'Start a conversation', subtitle: '', button: 'Start conversation', fields: [] };
        }

        function sync() {
            if (hiddenConfig) hiddenConfig.value = JSON.stringify(cfg);
        }
        function widgetAccent() {
            var form = root.closest('form');
            var color = form && form.querySelector('input[name="widget_color"]');
            return (color && color.value) || '#0f172a';
        }
        function paintPreview() {
            if (!preview) return;
            preview.textContent = '';
            var stage = document.createElement('div');
            stage.className = 'lc-pc-stage';
            var phone = document.createElement('div');
            phone.className = 'lc-pc-phone';
            var bar = document.createElement('div');
            bar.className = 'lc-pc-phone-bar';
            bar.textContent = 'Visitor preview';
            var widget = document.createElement('div');
            widget.className = 'lc-pc-widget';
            widget.style.setProperty('--pc-accent', widgetAccent());
            var head = document.createElement('div');
            head.className = 'lc-pc-widget-head';
            head.innerHTML = '<span></span><strong>Chat</strong>';
            var body = document.createElement('div');
            body.className = 'lc-pc-widget-body';
            var heading = document.createElement('h4');
            heading.textContent = titleInput && titleInput.value.trim() ? titleInput.value.trim() : 'Start a conversation';
            var sub = document.createElement('p');
            sub.textContent = subtitleInput ? subtitleInput.value.trim() : '';
            body.appendChild(heading);
            if (sub.textContent) body.appendChild(sub);
            var any = false;
            (cfg.fields || []).forEach(function (field) {
                if (!field.enabled) return;
                any = true;
                if (field.type === 'checkbox') {
                    var check = document.createElement('div');
                    check.className = 'lc-pc-check';
                    check.textContent = (field.required ? '* ' : '') + (field.label || 'Confirm');
                    body.appendChild(check);
                    return;
                }
                var lab = document.createElement('label');
                lab.textContent = (field.label || 'Field') + (field.required ? ' *' : '');
                body.appendChild(lab);
                var fake = document.createElement('div');
                fake.className = 'lc-prechat-preview-input' + (field.type === 'textarea' || field.type === 'message' ? ' is-tall' : '');
                var sample = field.placeholder || '';
                if (field.type === 'select') sample = (field.options && field.options[0]) || field.placeholder || 'Select';
                fake.textContent = sample || ' ';
                body.appendChild(fake);
            });
            if (!any) {
                var empty = document.createElement('p');
                empty.className = 'lc-pc-empty';
                empty.textContent = 'Turn on a field to see it here.';
                body.appendChild(empty);
            }
            var btn = document.createElement('div');
            btn.className = 'lc-prechat-preview-btn';
            btn.textContent = buttonInput && buttonInput.value.trim() ? buttonInput.value.trim() : 'Start conversation';
            body.appendChild(btn);
            widget.appendChild(head);
            widget.appendChild(body);
            phone.appendChild(bar);
            phone.appendChild(widget);
            stage.appendChild(phone);
            preview.appendChild(stage);
        }
        function bindText(input, key) {
            if (!input) return;
            input.value = cfg[key] || '';
            input.addEventListener('input', function () {
                cfg[key] = input.value;
                paintPreview();
                sync();
            });
        }
        var openFieldId = null;
        var presets = {
            name: { id: 'name', type: 'name', enabled: true, required: true, label: 'Full name', placeholder: 'John Smith', options: [] },
            email: { id: 'email', type: 'email', enabled: true, required: true, label: 'Work email', placeholder: 'you@company.com', options: [] },
            phone: { id: 'phone', type: 'phone', enabled: true, required: false, label: 'Phone', placeholder: '+1 555 0100', options: [] },
            message: { id: 'message', type: 'message', enabled: true, required: true, label: 'How can we help?', placeholder: 'Describe your question or request...', options: [] }
        };
        cfg.fields = (cfg.fields || []).filter(function (field) { return field && field.enabled; });
        function customCount() {
            return (cfg.fields || []).filter(function (field) { return !builtinIds[field.id]; }).length;
        }
        function updateAddButtons() {
            var count = root.querySelector('.lc-prechat-field-count');
            if (count) count.textContent = (cfg.fields || []).length + ' on this form';
            root.querySelectorAll('[data-add-field]').forEach(function (btn) {
                var kind = btn.getAttribute('data-add-field') || '';
                var used = !!builtinIds[kind] && (cfg.fields || []).some(function (field) { return field.id === kind; });
                var full = !used && (customCount() >= 8 || (cfg.fields || []).length >= 12);
                if (builtinIds[kind]) full = used || (cfg.fields || []).length >= 12;
                btn.disabled = !!(used || full);
                btn.classList.toggle('is-used', used);
                var hint = btn.querySelector('small');
                if (hint) hint.textContent = used ? 'Already added' : (full ? 'Limit reached' : (btn.getAttribute('data-add-hint') || ''));
            });
        }
        function addField(kind) {
            if ((cfg.fields || []).length >= 12) {
                window.alert('This form can have up to 12 fields.');
                return;
            }
            if (builtinIds[kind]) {
                if ((cfg.fields || []).some(function (field) { return field.id === kind; })) return;
                if (!presets[kind]) return;
                cfg.fields.push(JSON.parse(JSON.stringify(presets[kind])));
                openFieldId = kind;
            } else {
                if (customCount() >= 8) {
                    window.alert('You can add up to 8 custom fields.');
                    return;
                }
                var id = 'c' + Math.random().toString(36).slice(2, 10);
                cfg.fields.push({
                    id: id,
                    type: kind,
                    enabled: true,
                    required: false,
                    label: kind === 'checkbox' ? 'I agree' : 'Question',
                    placeholder: kind === 'select' ? 'Select' : '',
                    options: kind === 'select' ? ['Option 1', 'Option 2'] : []
                });
                openFieldId = id;
            }
            renderFields();
            paintPreview();
            sync();
            var fresh = fieldList.querySelector('.lc-prechat-field.is-open');
            if (fresh && fresh.scrollIntoView) fresh.scrollIntoView({ block: 'nearest' });
        }
        function moveField(index, dir) {
            var next = index + dir;
            if (next < 0 || next >= cfg.fields.length) return;
            var item = cfg.fields.splice(index, 1)[0];
            cfg.fields.splice(next, 0, item);
            renderFields();
            paintPreview();
            sync();
        }
        function renderFields() {
            fieldList.textContent = '';
            if (!cfg.fields.length) {
                var empty = document.createElement('div');
                empty.className = 'lc-prechat-field-empty';
                empty.textContent = 'No fields yet. Use Add a field below.';
                fieldList.appendChild(empty);
            }
            cfg.fields.forEach(function (field, index) {
                var open = openFieldId === field.id;
                var row = document.createElement('div');
                row.className = 'lc-prechat-field' + (open ? ' is-open' : '');
                var top = document.createElement('div');
