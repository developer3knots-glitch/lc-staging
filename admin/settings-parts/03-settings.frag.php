    <div class="lc-settings-layout">
        <div class="lc-settings-main">
            <section class="lc-card lc-card-pro lc-settings-section is-active" id="lc-settings-system">
                <div class="lc-card-head">
                    <h3><i class="ti ti-settings"></i> System Settings</h3>
                    <span class="lc-card-sub">Real-time &amp; routing</span>
                </div>
                <div class="lc-card-body">
                    <form method="post" class="lc-form lc-settings-system-form">
                        <input type="hidden" name="action" value="save_system">
                        <div class="lc-settings-tiles">
                            <div class="lc-settings-tile">
                                <div class="lc-settings-tile-icon blue"><i class="ti ti-refresh"></i></div>
                                <div class="lc-settings-tile-body">
                                    <label for="lc-poll-interval">Poll interval (ms)</label>
                                    <p class="lc-settings-tile-hint">How fast the inbox refreshes when HTTP poll is on. Lower = faster, more server load.</p>
                                    <input type="range" id="lc-poll-interval-range" min="800" max="5000" step="100" value="<?= $pollMs ?>"<?= $pollDisabled ? ' disabled' : '' ?>>
                                    <div class="lc-settings-range-val">
                                        <input type="number" name="poll_interval_ms" id="lc-poll-interval" min="800" max="5000" value="<?= $pollMs ?>">
                                        <span>ms</span>
                                    </div>
                                </div>
                            </div>
                            <div class="lc-settings-tile">
                                <div class="lc-settings-tile-icon red"><i class="ti ti-player-pause"></i></div>
                                <div class="lc-settings-tile-body">
                                    <label class="lc-settings-toggle">
                                        <input type="checkbox" name="poll_disabled" id="lc-poll-disabled" <?= $pollDisabled ? 'checked' : '' ?>>
                                        <span class="lc-settings-toggle-ui"></span>
                                        <span class="lc-settings-toggle-text">
                                            <strong>Disable HTTP polling</strong>
                                            <small>Stops repeated <code>agent-poll.php</code> calls. Use only with WebSocket (WS) live — messages then come via realtime only.</small>
                                        </span>
                                    </label>
                                </div>
                            </div>
                                                        <div class="lc-settings-tile">
                                <div class="lc-settings-tile-icon amber"><i class="ti ti-clock"></i></div>
                                <div class="lc-settings-tile-body">
                                    <label for="lc-admin-timezone">Admin timezone</label>
                                    <p class="lc-settings-tile-hint">All times in the admin panel and email transcripts use this timezone.</p>
                                    <select name="admin_timezone" id="lc-admin-timezone" class="lc-input">
                                        <?php foreach ($timezoneOptions as $tzValue => $tzLabel): ?>
                                            <option value="<?= lc_sanitize($tzValue) ?>" <?= $adminTimezone === $tzValue ? 'selected' : '' ?>><?= lc_sanitize($tzLabel) ?></option>
                                        <?php endforeach; ?>
                                    </select>
                                </div>
                            </div>
<div class="lc-settings-tile">
                                <div class="lc-settings-tile-icon green"><i class="ti ti-users"></i></div>
                                <div class="lc-settings-tile-body">
                                    <label class="lc-settings-toggle">
                                        <input type="checkbox" name="auto_assign" id="lc-auto-assign" <?= $autoAssign ? 'checked' : '' ?>>
                                        <span class="lc-settings-toggle-ui"></span>
                                        <span class="lc-settings-toggle-text">
                                            <strong>Auto-assign chats</strong>
                                            <small id="lc-auto-assign-hint"><?= $autoAssign
                                                ? 'Enabled — new chats auto-assign to an online agent (least busy). If nobody is online, the chat stays Unassigned until an agent comes online.'
                                                : 'Disabled — every new chat goes to Unassigned, whether agents are online or not. An agent must click Assign to me.' ?></small>
                                        </span>
                                    </label>
                                </div>
                            </div>
                            <div class="lc-settings-tile">
                                <div class="lc-settings-tile-icon blue"><i class="ti ti-forms"></i></div>
                                <div class="lc-settings-tile-body">
                                    <strong>Pre-chat form</strong>
                                    <p class="lc-settings-tile-hint">Each brand has its own form. Set the heading, button, and fields on that brand.</p>
                                    <a href="<?= lc_admin_url('brands') ?>" class="lc-btn lc-btn-secondary lc-btn-sm"><i class="ti ti-tags"></i> Open brands</a>
                                </div>
                            </div>
                            <div class="lc-settings-tile">
                                <div class="lc-settings-tile-icon violet"><i class="ti ti-hourglass"></i></div>
                                <div class="lc-settings-tile-body">
                                    <label class="lc-settings-toggle">
                                        <input type="checkbox" name="inactivity_close_enabled" <?= $inactivityCloseEnabled ? 'checked' : '' ?>>
                                        <span class="lc-settings-toggle-ui"></span>
                                        <span class="lc-settings-toggle-text">
                                            <strong>Auto-close inactive chats</strong>
                                            <small>Warn, then close waiting/active chats with no messages</small>
                                        </span>
                                    </label>
                                    <div class="lc-settings-inline-fields" style="display:flex;gap:0.75rem;flex-wrap:wrap;margin-top:0.75rem">
                                        <label style="display:flex;flex-direction:column;gap:0.25rem;font-size:0.85rem">
                                            Warn after (minutes)
                                            <input type="number" name="inactivity_warn_minutes" min="3" max="239" value="<?= (int) $inactivityWarnMinutes ?>">
                                        </label>
                                        <label style="display:flex;flex-direction:column;gap:0.25rem;font-size:0.85rem">
                                            Close after (minutes)
                                            <input type="number" name="inactivity_close_minutes" min="5" max="240" value="<?= (int) $inactivityCloseMinutes ?>">
                                        </label>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <button type="submit" class="lc-btn lc-btn-primary"><i class="ti ti-device-floppy"></i> Save system settings</button>
                    </form>
                </div>
            </section>

            <section class="lc-card lc-card-pro lc-settings-section" id="lc-settings-notify">
                <div class="lc-card-head">
                    <h3><i class="ti ti-bell"></i> Notifications</h3>
                    <span class="lc-card-sub">Turn each alert on or off for this account, and pick its sound. Off stops the popup, the chime, and the phone notification. Silent keeps the popup with no chime.</span>
                </div>
                <div class="lc-card-body">
                    <form method="post" class="lc-form" id="lc-notify-sounds-form">
                        <input type="hidden" name="action" value="save_notifications">
                        <div class="lc-notify-sound-list">
                            <?php
                            $notifySounds = lc_notify_sound_map($accountId);
                            $notifyEnabled = function_exists('lc_notify_enabled_map') ? lc_notify_enabled_map($accountId) : [];
                            foreach (lc_notify_sound_event_groups() as $eventGroupLabel => $eventGroup):
                            ?>
                            <h4 class="lc-notify-sound-group"><?= lc_sanitize($eventGroupLabel) ?></h4>
                            <?php
                                foreach ($eventGroup as $eventKey => $eventMeta):
                                $selectedSound = $notifySounds[$eventKey] ?? 'default';
                                $selectId = 'lc-sound-' . $eventKey;
                                $eventOn = !array_key_exists($eventKey, $notifyEnabled) || !empty($notifyEnabled[$eventKey]);
                            ?>
                            <div class="lc-notify-sound-row<?= $eventOn ? '' : ' is-off' ?>">
                                <label class="lc-notify-switch">
                                    <input type="checkbox" name="notify_on_<?= lc_sanitize($eventKey) ?>" value="1"<?= $eventOn ? ' checked' : '' ?> aria-label="<?= lc_sanitize($eventMeta[0]) ?> on or off">
                                    <span class="lc-notify-switch-ui" aria-hidden="true"></span>
                                    <span class="lc-notify-switch-label">On</span>
                                </label>
                                <div class="lc-notify-sound-copy">
                                    <strong><?= lc_sanitize($eventMeta[0]) ?></strong>
                                    <span><?= lc_sanitize($eventMeta[1]) ?></span>
                                </div>
                                <select name="sound_<?= lc_sanitize($eventKey) ?>" id="<?= lc_sanitize($selectId) ?>" aria-label="Sound for <?= lc_sanitize($eventMeta[0]) ?>">
                                    <?php foreach (lc_notify_sound_groups() as $groupLabel => $groupSounds): ?>
                                    <optgroup label="<?= lc_sanitize($groupLabel) ?>">
                                        <?php foreach ($groupSounds as $soundKey => $soundLabel): ?>
                                        <option value="<?= lc_sanitize($soundKey) ?>"<?= $selectedSound === $soundKey ? ' selected' : '' ?>><?= lc_sanitize($soundLabel) ?></option>
                                        <?php endforeach; ?>
                                    </optgroup>
                                    <?php endforeach; ?>
                                </select>
                                <button type="button" class="lc-btn lc-btn-secondary lc-btn-sm lc-notify-sound-preview" data-sound-for="<?= lc_sanitize($selectId) ?>">Preview</button>
                            </div>
                            <?php endforeach; ?>
                            <?php endforeach; ?>
                        </div>
                        <button type="submit" class="lc-btn lc-btn-primary"><i class="ti ti-device-floppy"></i> Save notifications</button>
                    </form>
                </div>
            </section>
