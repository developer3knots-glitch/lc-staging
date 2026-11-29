            <?php foreach ($brands as $b):
                $color = $b['widget_color'] ?? '#6FD943';
                $embed = lc_brand_embed_code($b);
                $bid = (int) $b['id'];
                $isDefault = ($b['brand_key'] ?? '') === 'default';
                $theme = strtolower((string) ($b['widget_theme'] ?? 'dark'));
                $isSelected = $selectedBrandId === $bid;
            ?>
            <section class="lc-brand-editor" id="lc-brand-edit-<?= $bid ?>" data-brand-panel="<?= $bid ?>"<?= $isSelected ? '' : ' hidden' ?>>
                <header class="lc-brand-editor-head">
                    <div>
                        <p class="lc-brand-kicker"><?= !empty($b['is_active']) ? 'Active brand' : 'Inactive brand' ?></p>
                        <h2><?= lc_sanitize($b['name']) ?></h2>
                        <p>Changes here apply only to <code><?= lc_sanitize($b['brand_key']) ?></code>.</p>
                    </div>
                    <div class="lc-brand-editor-tools">
                        <a href="<?= LC_BASE_URL ?>/demo.html?brand=<?= urlencode($b['brand_key']) ?>" target="_blank" class="lc-btn lc-btn-secondary lc-btn-sm">
                            <i class="ti ti-external-link"></i> Test
                        </a>
                        <?php if (!$isDefault): ?>
                        <form method="post" onsubmit="return confirm('Change brand status?');">
                            <input type="hidden" name="action" value="toggle">
                            <input type="hidden" name="id" value="<?= $bid ?>">
                            <button type="submit" class="lc-btn lc-btn-secondary lc-btn-sm">
                                <i class="ti ti-power"></i> <?= !empty($b['is_active']) ? 'Deactivate' : 'Activate' ?>
                            </button>
                        </form>
                        <?php endif; ?>
                    </div>
                </header>
                <form method="post" class="lc-form lc-brand-edit-form">
                    <input type="hidden" name="action" value="edit">
                    <input type="hidden" name="id" value="<?= $bid ?>">
                    <div class="lc-brand-editor-body">
                        <div class="lc-brand-tabs" role="tablist">
                            <button type="button" class="is-active" data-brand-tab="widget">Widget</button>
                            <button type="button" data-brand-tab="messages">Messages</button>
                            <button type="button" data-brand-tab="prechat">Pre-chat</button>
                            <button type="button" data-brand-tab="install">Install</button>
                        </div>
                        <section class="lc-brand-pane is-active" data-brand-pane="widget">
                            <p class="lc-brand-pane-lead">Name, color, and theme for this website only.</p>
                            <div class="lc-brand-edit-grid">
                                <div>
                                    <label>Brand name</label>
                                    <input type="text" name="name" value="<?= lc_sanitize($b['name']) ?>" required>
                                </div>
                                <div>
                                    <label>Brand key</label>
                                    <input type="text" name="brand_key" value="<?= lc_sanitize($b['brand_key']) ?>" required>
                                </div>
                                <div class="lc-brand-color-field">
                                    <label>Widget color</label>
                                    <div class="lc-brand-color-input">
                                        <input type="color" name="widget_color" value="<?= lc_sanitize($color) ?>">
                                        <span><?= lc_sanitize($color) ?></span>
                                    </div>
                                </div>
                                <div>
                                    <label>Widget theme</label>
                                    <select name="widget_theme">
                                        <option value="dark" <?= $theme === 'dark' ? 'selected' : '' ?>>Dark</option>
                                        <option value="light" <?= $theme === 'light' ? 'selected' : '' ?>>Light</option>
                                    </select>
                                </div>
                            </div>
                            <label class="lc-brand-check">
                                <input type="checkbox" name="is_active" <?= !empty($b['is_active']) ? 'checked' : '' ?>> Brand is active
                            </label>
                        </section>
                        <section class="lc-brand-pane" data-brand-pane="messages">
                            <p class="lc-brand-pane-lead">Welcome is the first line in a new chat. Leave it blank for no greeting. Offline is the away note.</p>
                            <label>Welcome message</label>
                            <textarea name="welcome_message" rows="3"><?= lc_sanitize($b['welcome_message']) ?></textarea>
                            <label>Offline message</label>
                            <textarea name="offline_message" rows="3"><?= lc_sanitize($b['offline_message']) ?></textarea>
                            <label class="lc-settings-toggle">
                                <input type="checkbox" name="start_chat_greeting" <?= !isset($b['start_chat_greeting']) || (int) $b['start_chat_greeting'] === 1 ? 'checked' : '' ?>>
                                <span class="lc-settings-toggle-ui"></span>
                                <span class="lc-settings-toggle-text">
                                    <strong>Send a message when an agent starts a chat</strong>
                                    <small>Only this brand. On: Traffic “Start chat” sends the message below. Off: the chat still opens, without that message.</small>
                                </span>
                            </label>
                            <label>Start chat message</label>
                            <textarea name="start_chat_greeting_message" rows="2" maxlength="1000"><?= lc_sanitize((string) ($b['start_chat_greeting_message'] ?? 'Hello How are you doing?')) ?></textarea>
                            <label class="lc-settings-toggle">
                                <input type="checkbox" name="minimize_confirm_enabled" <?= !isset($b['minimize_confirm_enabled']) || (int) $b['minimize_confirm_enabled'] === 1 ? 'checked' : '' ?>>
                                <span class="lc-settings-toggle-ui"></span>
                                <span class="lc-settings-toggle-text">
                                    <strong>Ask before minimizing the chat</strong>
                                    <small>On: visitor sees “Keep chatting in this window?” before the widget hides. Off: minimize happens immediately.</small>
                                </span>
                            </label>
                        </section>
                        <section class="lc-brand-pane" data-brand-pane="prechat">
                            <p class="lc-brand-pane-lead">Ask for details before a new chat. This form is not shared with other brands.</p>
                            <?= lc_prechat_builder_markup(lc_brand_prechat_config($b), lc_brand_prechat_enabled($b)) ?>
                        </section>
                        <section class="lc-brand-pane" data-brand-pane="install">
                            <p class="lc-brand-pane-lead">Paste this before <code>&lt;/body&gt;</code> on this brand's website.</p>
                            <div class="lc-brand-embed-block">
                                <div class="lc-brand-embed-head">
                                    <span><i class="ti ti-code"></i> Embed code</span>
                                    <button type="button" class="lc-btn lc-btn-secondary lc-btn-sm lc-brand-copy" data-embed-id="lc-embed-<?= $bid ?>">
                                        <i class="ti ti-copy"></i> Copy
                                    </button>
                                </div>
                                <pre class="lc-brand-embed" id="lc-embed-<?= $bid ?>"><?= lc_sanitize($embed) ?></pre>
                            </div>
                        </section>
                    </div>
                    <div class="lc-brand-editor-foot">
                        <button type="submit" class="lc-btn lc-btn-primary"><i class="ti ti-device-floppy"></i> Save this brand</button>
                    </div>
                </form>
            </section>
            <?php endforeach; ?>
        </div>
    </div>
</div>

<?php require __DIR__ . '/includes/footer.php'; ?>
