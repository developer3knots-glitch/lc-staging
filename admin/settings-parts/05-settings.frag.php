                                        <input type="checkbox" name="ticket_display_enabled" <?= $ticketDisplayEnabled ? 'checked' : '' ?>>
                                        <span class="lc-settings-toggle-ui"></span>
                                        <span class="lc-settings-toggle-text">
                                            <strong>Show tickets to visitors</strong>
                                            <small>Ticket ID in widget header, system chat message, and closed screen. Off = visitors never see ticket numbers</small>
                                        </span>
                                    </label>
                                </div>
                            </div>
                            <div class="lc-settings-tile">
                                <div class="lc-settings-tile-icon amber"><i class="ti ti-login-2"></i></div>
                                <div class="lc-settings-tile-body">
                                    <label class="lc-settings-toggle">
                                        <input type="checkbox" name="ticket_resume_enabled" <?= $ticketResumeEnabled ? 'checked' : '' ?>>
                                        <span class="lc-settings-toggle-ui"></span>
                                        <span class="lc-settings-toggle-text">
                                            <strong>Resume chat by ticket</strong>
                                            <small>Visitor enters ticket + email → both visitor and agent open the <em>same</em> old conversation. Off = no resume form</small>
                                        </span>
                                    </label>
                                </div>
                            </div>
                        </div>
                        <button type="submit" class="lc-btn lc-btn-primary"><i class="ti ti-device-floppy"></i> Save ticket settings</button>
                    </form>
                </div>
            </section>

            <section class="lc-card lc-card-pro lc-settings-section lc-settings-geo-pro" id="lc-settings-geo">
                <div class="lc-card-head">
                    <h3><i class="ti ti-world-off"></i> Country Blocking</h3>
                    <span class="lc-card-sub"><?= count($blockedCountries) ?> blocked</span>
                </div>
                <div class="lc-card-body">
                    <p class="lc-settings-desc">Visitors from selected countries will <strong>not see the chat widget</strong> on your site. Existing chats are not affected.</p>
                    <form method="post" class="lc-form" id="lc-country-block-form">
                        <input type="hidden" name="action" value="save_countries">
                        <div class="lc-country-picker lc-country-picker-pro" id="lc-country-picker">
                            <div class="lc-country-tags" id="lc-country-tags">
                                <?php if (empty($blockedCountries)): ?>
                                    <span class="lc-country-tags-empty">No countries blocked yet - select below</span>
                                <?php endif; ?>
                                <?php foreach ($blockedCountries as $code): ?>
                                    <span class="lc-country-tag" data-code="<?= lc_sanitize($code) ?>">
                                        <?= lc_sanitize(lc_country_name($code)) ?> (<?= lc_sanitize($code) ?>)
                                        <button type="button" class="lc-country-tag-remove" aria-label="Remove">&times;</button>
                                    </span>
                                <?php endforeach; ?>
                            </div>
                            <div class="lc-country-search-wrap">
                                <i class="ti ti-search"></i>
                                <input type="search" class="lc-country-search" id="lc-country-search" placeholder="Search countries..." autocomplete="off">
                            </div>
                            <div class="lc-country-options" id="lc-country-options">
                                <?php foreach ($allCountries as $code => $name): ?>
                                    <label class="lc-country-option<?= in_array($code, $blockedCountries, true) ? ' is-selected' : '' ?>" data-name="<?= lc_sanitize(strtolower($name . ' ' . $code)) ?>">
                                        <span class="lc-country-option-main">
                                            <span class="lc-country-code"><?= lc_sanitize($code) ?></span>
                                            <span class="lc-country-name"><?= lc_sanitize($name) ?></span>
                                        </span>
                                        <span class="lc-country-check">
                                            <input type="checkbox" name="blocked_countries[]" value="<?= lc_sanitize($code) ?>"<?= in_array($code, $blockedCountries, true) ? ' checked' : '' ?>>
                                            <span class="lc-country-check-ui" aria-hidden="true"><i class="ti ti-check"></i></span>
                                        </span>
                                    </label>
                                <?php endforeach; ?>
                            </div>
                        </div>
                        <button type="submit" class="lc-btn lc-btn-primary lc-country-save-btn"><i class="ti ti-shield-off"></i> Save country blocks</button>
                    </form>
                </div>
            </section>

            <section class="lc-card lc-card-pro lc-settings-section" id="lc-settings-security">
                <div class="lc-card-head">
                    <h3><i class="ti ti-ban"></i> IP Blocking</h3>
                    <span class="lc-card-sub"><?= count($blockedIps) ?> blocked</span>
                </div>
                <div class="lc-card-body">
                    <p class="lc-settings-desc">Block a specific visitor IP - widget hidden for that network. You can also block from the live chat screen.</p>
                    <form method="post" class="lc-form lc-ip-block-form-pro">
                        <input type="hidden" name="action" value="block_ip">
                        <label>IP address</label>
                        <input type="text" name="ip_address" placeholder="e.g. 203.0.113.45" required>
                        <label>Reason <small>(optional)</small></label>
                        <input type="text" name="ip_reason" placeholder="Spam / abuse" maxlength="255">
                        <button type="submit" class="lc-btn lc-btn-danger lc-btn-block"><i class="ti ti-ban"></i> Block this IP</button>
                    </form>

                    <div class="lc-blocked-ip-list">
                        <div class="lc-blocked-ip-head"><i class="ti ti-list"></i> Blocked list</div>
                        <?php if (empty($blockedIps)): ?>
                            <div class="lc-blocked-ip-empty">
                                <i class="ti ti-shield-check"></i>
                                <p>No blocked IPs</p>
                                <span>Your block list is empty - all visitors can see the widget.</span>
                            </div>
                        <?php else: foreach ($blockedIps as $row): ?>
                            <div class="lc-blocked-ip-item">
                                <div class="lc-blocked-ip-main">
                                    <code><?= lc_sanitize($row['ip_address']) ?></code>
                                    <span><?= lc_sanitize($row['reason'] ?: 'No reason') ?></span>
                                    <small>
                                        <?= lc_sanitize($row['blocked_by_name'] ?: 'System') ?> - <?= lc_time_span($row['created_at']) ?>
                                    </small>
                                </div>
                                <form method="post" onsubmit="return confirm('Unblock this IP?');">
                                    <input type="hidden" name="action" value="unblock_ip">
                                    <input type="hidden" name="ip_address" value="<?= lc_sanitize($row['ip_address']) ?>">
                                    <button type="submit" class="lc-btn lc-btn-secondary lc-btn-sm" title="Unblock"><i class="ti ti-lock-open"></i></button>
                                </form>
                            </div>
                        <?php endforeach; endif; ?>
                    </div>
                </div>
            </section>
        </div>
    </div>
    </div>
</div>

<script>
(function () {
  var toggle = document.getElementById('lc-auto-assign');
  var hint = document.getElementById('lc-auto-assign-hint');
  if (!toggle || !hint) return;
  function sync() {
    hint.textContent = toggle.checked
      ? 'Enabled — new chats auto-assign to an online agent (least busy). If nobody is online, the chat stays Unassigned until an agent comes online.'
      : 'Disabled — every new chat goes to Unassigned, whether agents are online or not. An agent must click Assign to me.';
  }
  toggle.addEventListener('change', sync);
})();
</script>

<?php require __DIR__ . '/includes/footer.php'; ?>
