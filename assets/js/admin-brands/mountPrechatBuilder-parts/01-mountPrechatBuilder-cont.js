                top.className = 'lc-prechat-field-top';
                var summary = document.createElement('button');
                summary.type = 'button';
                summary.className = 'lc-prechat-field-summary';
                var name = document.createElement('strong');
                name.textContent = field.label || typeNames[field.type] || 'Field';
                var badge = document.createElement('span');
                badge.className = 'lc-prechat-type';
                badge.textContent = typeNames[field.type] || 'Field';
                summary.appendChild(name);
                summary.appendChild(badge);
                if (field.required) {
                    var req = document.createElement('span');
                    req.className = 'lc-prechat-req';
                    req.textContent = 'Required';
                    summary.appendChild(req);

