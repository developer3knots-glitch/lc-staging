/* assets/js/admin-brands/mountPrechatBuilder-parts/02-mountPrechatBuilder.js — part 2 of 02-mountPrechatBuilder.js.splitting */
                }
                var chevron = document.createElement('i');
                chevron.className = 'ti ' + (open ? 'ti-chevron-up' : 'ti-chevron-down');
                summary.appendChild(chevron);
                summary.addEventListener('click', function () {
                    openFieldId = open ? null : field.id;
                    renderFields();
                });
                top.appendChild(summary);
                var moves = document.createElement('div');
                moves.className = 'lc-prechat-field-moves';
                function iconBtn(icon, label, fn, disabled) {
                    var b = document.createElement('button');
                    b.type = 'button';
                    b.className = 'lc-prechat-icon';
                    b.title = label;
                    b.setAttribute('aria-label', label);
                    b.disabled = !!disabled;
                    b.innerHTML = '<i class="ti ' + icon + '"></i>';
                    b.addEventListener('click', fn);
                    return b;
                }
                moves.appendChild(iconBtn('ti-arrow-up', 'Move up', function () { moveField(index, -1); }, index === 0));
                moves.appendChild(iconBtn('ti-arrow-down', 'Move down', function () { moveField(index, 1); }, index === cfg.fields.length - 1));
                var remove = document.createElement('button');
                remove.type = 'button';
                remove.className = 'lc-prechat-remove';
                remove.innerHTML = '<i class="ti ti-trash"></i> Remove';
                remove.addEventListener('click', function () {
                    if (openFieldId === field.id) openFieldId = null;
                    cfg.fields.splice(index, 1);
                    renderFields();
                    paintPreview();
                    sync();
                });
                moves.appendChild(remove);
                top.appendChild(moves);
                row.appendChild(top);
                if (!open) {
                    fieldList.appendChild(row);
                    return;
                }
                function textField(caption, value, max, onInput) {
                    var lab = document.createElement('label');
                    lab.appendChild(document.createTextNode(caption));
                    var input = document.createElement('input');
                    input.type = 'text';
                    input.value = value || '';
                    input.maxLength = max;
                    input.autocomplete = 'off';
                    input.addEventListener('input', function () { onInput(input.value); });
                    lab.appendChild(input);
                    return lab;
                }
                row.appendChild(textField('Label', field.label, 80, function (value) {
                    field.label = value;
                    name.textContent = value.trim() || typeNames[field.type] || 'Field';
                    paintPreview();
                    sync();
                }));
                if (field.type !== 'checkbox') {
                    row.appendChild(textField('Placeholder', field.placeholder, 120, function (value) {
                        field.placeholder = value;
                        paintPreview();
                        sync();
                    }));
                }
                if (field.type === 'select') {
                    var optLab = document.createElement('label');
                    optLab.appendChild(document.createTextNode('Options'));
                    var hint = document.createElement('small');
                    hint.textContent = 'One option per line';
                    optLab.appendChild(hint);
                    var area = document.createElement('textarea');
                    area.rows = 4;
                    area.value = (field.options || []).join('\n');
                    area.addEventListener('input', function () {
                        field.options = area.value.split(/\n/).map(function (line) { return line.trim(); }).filter(Boolean).slice(0, 20);
                        paintPreview();
                        sync();
                    });
                    optLab.appendChild(area);
                    row.appendChild(optLab);
                }
                var toggles = document.createElement('div');
                toggles.className = 'lc-prechat-toggles';
                function toggle(caption, checked, onChange) {
                    var lab = document.createElement('label');
                    lab.className = 'lc-prechat-switch-row';
                    var text = document.createElement('span');
                    text.textContent = caption;
                    var sw = document.createElement('span');
                    sw.className = 'lc-prechat-switch';
                    var box = document.createElement('input');
                    box.type = 'checkbox';
                    box.checked = !!checked;
                    var ui = document.createElement('span');
                    box.addEventListener('change', function () { onChange(box.checked); });
                    sw.appendChild(box);
                    sw.appendChild(ui);
                    lab.appendChild(text);
                    lab.appendChild(sw);
                    return lab;
                }
                toggles.appendChild(toggle('Required', field.required, function (on) {
                    field.required = on;
                    field.enabled = true;
                    renderFields();
                    paintPreview();
                    sync();
                }));
                row.appendChild(toggles);
                fieldList.appendChild(row);
            });
            updateAddButtons();
        }

        bindText(titleInput, 'title');
        bindText(subtitleInput, 'subtitle');
        bindText(buttonInput, 'button');
        renderFields();
        paintPreview();
        sync();

        root.querySelectorAll('[data-add-field]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                if (btn.disabled) return;
                addField(btn.getAttribute('data-add-field') || 'text');
            });
        });

        if (enableInput) {
            enableInput.addEventListener('change', function () {
                root.hidden = !enableInput.checked;
            });
        }
        var colorInput = root.closest('form') && root.closest('form').querySelector('input[name="widget_color"]');
        if (colorInput) colorInput.addEventListener('input', paintPreview);
        var form = root.closest('form');
        if (form) form.addEventListener('submit', sync);
    }
