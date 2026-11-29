            <section class="lc-card lc-card-pro lc-settings-section" id="lc-settings-sidebar">
                <div class="lc-card-head">
                    <h3><i class="ti ti-layout-sidebar-right"></i> Customer sidebar</h3>
                    <span class="lc-card-sub">This order is used on Chats, Traffic, Visitors, and History</span>
                </div>
                <div class="lc-card-body">
                    <form method="post" class="lc-form" id="lc-rail-order-form">
                        <input type="hidden" name="action" value="save_rail_order">
                        <div class="lc-rail-editor">
                            <div>
                                <p class="lc-settings-desc">Drag a block, or use the arrows. Under each block, turn off anything that should stay hidden. The same choices apply on Chats, Traffic, Visitors, and History.</p>
                                <ol class="lc-rail-sort" id="lc-rail-sort">
                                    <?php
                                    $railMeta = function_exists('lc_details_rail_sections') ? lc_details_rail_sections() : [];
                                    $railOrder = function_exists('lc_details_rail_order') ? lc_details_rail_order($accountId) : array_keys($railMeta);
                                    $railFields = function_exists('lc_details_rail_field_groups') ? lc_details_rail_field_groups() : [];
                                    $railVis = function_exists('lc_details_rail_visibility') ? lc_details_rail_visibility($accountId) : [];
                                    foreach ($railOrder as $railKey):
                                        $railRow = $railMeta[$railKey] ?? null;
                                        if (!$railRow) {
                                            continue;
                                        }
                                        $railSectionFields = $railFields[$railKey] ?? [];
                                    ?>
                                    <li class="lc-rail-sort-item" data-rail-key="<?= lc_sanitize($railKey) ?>">
                                        <button type="button" class="lc-rail-drag" aria-label="Drag <?= lc_sanitize($railRow[0]) ?>"><i class="ti ti-grip-vertical"></i></button>
                                        <span class="lc-rail-sort-icon"><i class="ti <?= lc_sanitize($railRow[1]) ?>"></i></span>
                                        <span class="lc-rail-sort-copy">
                                            <strong><?= lc_sanitize($railRow[0]) ?></strong>
                                            <span><?= lc_sanitize($railRow[2]) ?></span>
                                        </span>
                                        <span class="lc-rail-sort-move">
                                            <button type="button" class="lc-rail-move" data-rail-move="up" aria-label="Move <?= lc_sanitize($railRow[0]) ?> up"><i class="ti ti-chevron-up"></i></button>
                                            <button type="button" class="lc-rail-move" data-rail-move="down" aria-label="Move <?= lc_sanitize($railRow[0]) ?> down"><i class="ti ti-chevron-down"></i></button>
                                        </span>
                                        <input type="hidden" name="rail_order[]" value="<?= lc_sanitize($railKey) ?>">
                                        <?php if ($railSectionFields): ?>
                                        <div class="lc-rail-fields">
                                            <?php foreach ($railSectionFields as $fieldKey => $fieldLabel):
                                                $fieldOn = !isset($railVis[$railKey][$fieldKey]) || !empty($railVis[$railKey][$fieldKey]);
                                            ?>
                                            <label class="lc-rail-switch">
                                                <input type="checkbox" name="rail_field[<?= lc_sanitize($railKey) ?>][<?= lc_sanitize($fieldKey) ?>]" value="1"<?= $fieldOn ? ' checked' : '' ?>>
                                                <span><?= lc_sanitize($fieldLabel) ?></span>
                                            </label>
                                            <?php endforeach; ?>
                                        </div>
                                        <?php endif; ?>
                                    </li>
                                    <?php endforeach; ?>
                                </ol>
                            </div>
                            <aside class="lc-rail-preview" aria-hidden="true">
                                <span class="lc-rail-preview-label">Preview</span>
                                <div class="lc-rail-preview-card" id="lc-rail-preview"></div>
                            </aside>
                        </div>
                        <div class="lc-rail-editor-actions">
                            <button type="submit" class="lc-btn lc-btn-primary"><i class="ti ti-device-floppy"></i> Save sidebar</button>
                            <button type="submit" class="lc-btn lc-btn-secondary" name="rail_reset" value="1">Reset</button>
                        </div>
                    </form>
                </div>
            </section>

            <section class="lc-card lc-card-pro lc-settings-section" id="lc-settings-email">
                <div class="lc-card-head">
                    <h3><i class="ti ti-mail"></i> Email / SMTP</h3>
                    <span class="lc-card-sub">Chat transcript delivery</span>
                </div>
                <div class="lc-card-body">
                    <p class="lc-settings-desc">Gmail often blocks plain PHP <code>mail()</code>. Use your <strong>cPanel email</strong> over SMTP (recommended) so transcript emails actually arrive.</p>
                    <form method="post" class="lc-form lc-settings-system-form">
                        <input type="hidden" name="action" value="save_email">
                        <div class="lc-form-row">
                            <label for="lc-mail-from">From email</label>
                            <input type="email" id="lc-mail-from" name="mail_from" value="<?= lc_sanitize($mailFrom) ?>" placeholder="noreply@yourdomain.com" autocomplete="off">
                        </div>
                        <div class="lc-form-row">
                            <label for="lc-mail-from-name">From name (fallback)</label>
                            <input type="text" id="lc-mail-from-name" name="mail_from_name" value="<?= lc_sanitize($mailFromName) ?>" placeholder="LiveChat Support">
                            <small class="lc-settings-desc" style="margin-top:0.35rem;display:block">Chat transcripts use the <strong>brand name</strong> of the widget/conversation as the From name. This field is only used when brand is missing.</small>
                        </div>
                        <label class="lc-settings-toggle" style="margin:1rem 0">
                            <input type="checkbox" name="smtp_enabled" <?= $smtpEnabled ? 'checked' : '' ?>>
                            <span class="lc-settings-toggle-ui"></span>
                            <span class="lc-settings-toggle-text">
                                <strong>Use SMTP (recommended)</strong>
                                <small>Send via cPanel mailbox - host often <code>mail.yourdomain.com</code>, port <code>587</code>, encryption <code>TLS</code></small>
                            </span>
                        </label>
                        <div class="lc-form-row">
                            <label for="lc-smtp-host">SMTP host</label>
                            <input type="text" id="lc-smtp-host" name="smtp_host" value="<?= lc_sanitize($smtpHost) ?>" placeholder="mail.yourdomain.com">
                        </div>
                        <div class="lc-form-row" style="display:grid;grid-template-columns:1fr 1fr;gap:0.75rem">
                            <div>
                                <label for="lc-smtp-port">Port</label>
                                <input type="number" id="lc-smtp-port" name="smtp_port" value="<?= lc_sanitize($smtpPort) ?>" min="1" max="65535">
                            </div>
                            <div>
                                <label for="lc-smtp-enc">Encryption</label>
                                <select id="lc-smtp-enc" name="smtp_encryption">
                                    <option value="tls" <?= $smtpEnc === 'tls' ? 'selected' : '' ?>>TLS (587)</option>
                                    <option value="ssl" <?= $smtpEnc === 'ssl' ? 'selected' : '' ?>>SSL (465)</option>
                                    <option value="none" <?= $smtpEnc === 'none' ? 'selected' : '' ?>>None</option>
                                </select>
                            </div>
                        </div>
                        <div class="lc-form-row">
                            <label for="lc-smtp-user">SMTP username</label>
                            <input type="text" id="lc-smtp-user" name="smtp_user" value="<?= lc_sanitize($smtpUser) ?>" placeholder="noreply@yourdomain.com" autocomplete="off">
                        </div>
                        <div class="lc-form-row">
                            <label for="lc-smtp-pass">SMTP password</label>
                            <input type="password" id="lc-smtp-pass" name="smtp_pass" value="" placeholder="<?= $smtpPassSet ? '-------- (saved - leave blank to keep)' : 'Mailbox password' ?>" autocomplete="new-password">
                        </div>
                        <button type="submit" class="lc-btn lc-btn-primary"><i class="ti ti-device-floppy"></i> Save email settings</button>
                    </form>
                    <hr style="margin:1.25rem 0;border:none;border-top:1px solid var(--lc-border)">
                    <div class="lc-smtp-test-block">
                        <h4 style="margin:0 0 0.35rem;font-size:0.95rem">Test mode - SMTP connection</h4>
                        <p class="lc-settings-desc" style="margin-bottom:0.75rem">Checks connect → TLS → login only (does not send mail). Uses the fields above; password can be typed here without saving first.</p>
                        <form method="post" class="lc-form" id="lc-smtp-test-form" style="display:flex;gap:0.6rem;align-items:center;flex-wrap:wrap;margin-bottom:0.75rem">
                            <input type="hidden" name="action" value="test_smtp">
                            <input type="hidden" name="smtp_host" id="lc-test-smtp-host" value="">
                            <input type="hidden" name="smtp_port" id="lc-test-smtp-port" value="">
                            <input type="hidden" name="smtp_user" id="lc-test-smtp-user" value="">
                            <input type="hidden" name="smtp_pass" id="lc-test-smtp-pass" value="">
                            <input type="hidden" name="smtp_encryption" id="lc-test-smtp-enc" value="">
                            <button type="submit" class="lc-btn lc-btn-secondary"><i class="ti ti-plug-connected"></i> Test SMTP connection</button>
                        </form><?php if (!empty($smtpTestSteps)): ?>
                        <ul class="lc-smtp-test-steps" style="list-style:none;margin:0;padding:0.5rem 0.75rem;border:1px solid var(--lc-border);border-radius:8px;font-size:0.85rem;background:var(--lc-surface-2, #f8fafc)">
<?php foreach ($smtpTestSteps as $st): ?>
                            <li style="padding:0.2rem 0;display:flex;gap:0.5rem;align-items:baseline">
                                <span style="font-weight:600;min-width:5.5rem;color:<?= !empty($st['ok']) ? '#15803d' : '#b91c1c' ?>"><?= !empty($st['ok']) ? '✓' : '✗' ?> <?= lc_sanitize((string) ($st['step'] ?? '')) ?></span>
                                <span style="color:var(--lc-muted, #64748b)"><?= lc_sanitize((string) ($st['detail'] ?? '')) ?></span>
                            </li>
<?php endforeach; ?>
                        </ul>
<?php endif; ?>
                    </div>
                    <hr style="margin:1.25rem 0;border:none;border-top:1px solid var(--lc-border)">                    <form method="post" class="lc-form" style="display:flex;gap:0.6rem;align-items:flex-end;flex-wrap:wrap">
                        <input type="hidden" name="action" value="test_email">
                        <div class="lc-form-row" style="flex:1;min-width:220px;margin:0">
                            <label for="lc-test-email">Send test email to</label>
                            <input type="email" id="lc-test-email" name="test_email_to" required placeholder="you@gmail.com" value="<?= lc_sanitize($agent['email'] ?? '') ?>">
                        </div>
                        <button type="submit" class="lc-btn lc-btn-secondary"><i class="ti ti-send"></i> Send test email</button>
                    </form>
                    <script>
(function () {
  var form = document.getElementById('lc-smtp-test-form');
  if (!form) return;
  form.addEventListener('submit', function () {
    var g = function (id) { var el = document.getElementById(id); return el ? el.value : ''; };
    document.getElementById('lc-test-smtp-host').value = g('lc-smtp-host');
    document.getElementById('lc-test-smtp-port').value = g('lc-smtp-port');
    document.getElementById('lc-test-smtp-user').value = g('lc-smtp-user');
    document.getElementById('lc-test-smtp-pass').value = g('lc-smtp-pass');
    document.getElementById('lc-test-smtp-enc').value = g('lc-smtp-enc');
  });
})();
                    </script>
                </div>
            </section>
            <section class="lc-card lc-card-pro lc-settings-section" id="lc-settings-tickets">
                <div class="lc-card-head">
                    <h3><i class="ti ti-ticket"></i> Support Tickets</h3>
                    <span class="lc-card-sub">Visitor widget features</span>
                </div>
                <div class="lc-card-body">
                    <p class="lc-settings-desc">Visitor-facing ticket features only. Tickets are always saved for agents. Returning visitors do <strong>not</strong> see old chats automatically - only via ticket resume when enabled below.</p>
                    <form method="post" class="lc-form lc-settings-system-form">
                        <input type="hidden" name="action" value="save_tickets">
                        <div class="lc-settings-tiles">
                            <div class="lc-settings-tile">
                                <div class="lc-settings-tile-icon violet"><i class="ti ti-hash"></i></div>
                                <div class="lc-settings-tile-body">
                                    <label class="lc-settings-toggle">
