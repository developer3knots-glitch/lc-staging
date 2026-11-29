    <div class="lc-brands-workspace">
        <aside class="lc-brands-list" id="lc-brands-grid">
            <div class="lc-brands-search-wrap">
                <i class="ti ti-search"></i>
                <input type="search" id="lc-brands-search" placeholder="Search brands..." autocomplete="off">
            </div>
            <button type="button" class="lc-brand-pick lc-brand-pick-new" id="lc-brand-new-side" data-pick="new">
                <i class="ti ti-plus"></i>
                <span><strong>New brand</strong><small>Add another website</small></span>
            </button>
            <?php if (!$brands): ?>
                <p class="lc-brands-list-empty">No brands yet. Create the first one.</p>
            <?php endif; ?>
            <?php foreach ($brands as $b):
                $color = $b['widget_color'] ?? '#6FD943';
                $bid = (int) $b['id'];
                $isSelected = $selectedBrandId === $bid;
            ?>
            <button type="button" class="lc-brand-pick<?= $isSelected ? ' is-active' : '' ?><?= empty($b['is_active']) ? ' is-inactive' : '' ?>" data-pick="<?= $bid ?>" data-search="<?= lc_sanitize(strtolower($b['name'] . ' ' . $b['brand_key'])) ?>" style="--brand-color: <?= lc_sanitize($color) ?>">
                <span class="lc-brand-pick-dot"></span>
                <span class="lc-brand-pick-copy">
                    <strong><?= lc_sanitize($b['name']) ?></strong>
                    <small><?= lc_sanitize($b['brand_key']) ?></small>
                </span>
                <?php if (empty($b['is_active'])): ?>
                    <span class="lc-brand-pick-flag">Off</span>
                <?php elseif (lc_brand_prechat_enabled($b)): ?>
                    <span class="lc-brand-pick-flag is-form">Form</span>
                <?php endif; ?>
            </button>
            <?php endforeach; ?>
        </aside>

        <div class="lc-brands-stage">
            <section class="lc-brand-editor lc-brand-create" id="lc-brand-create" data-brand-panel="new"<?= $brands ? ' hidden' : '' ?>>
                <header class="lc-brand-editor-head">
                    <div>
                        <p class="lc-brand-kicker">New brand</p>
                        <h2>Create a widget</h2>
                        <p>Name the site, choose a color, then add messages or a pre-chat form if you want them.</p>
                    </div>
                </header>
                <form method="post" class="lc-form lc-brand-create-form">
                    <input type="hidden" name="action" value="add">
                    <div class="lc-brand-editor-body">
                        <div class="lc-brand-tabs" role="tablist">
                            <button type="button" class="is-active" data-brand-tab="widget">Widget</button>
                            <button type="button" data-brand-tab="messages">Messages</button>
                            <button type="button" data-brand-tab="prechat">Pre-chat</button>
                        </div>
                        <section class="lc-brand-pane is-active" data-brand-pane="widget">
                            <p class="lc-brand-pane-lead">This is what visitors see on the chat bubble.</p>
                            <div class="lc-brand-edit-grid">
                                <div>
                                    <label>Brand name</label>
                                    <input type="text" name="name" required placeholder="e.g. 3Knots Digital">
                                </div>
                                <div>
                                    <label>Brand key <small>(optional)</small></label>
                                    <input type="text" name="brand_key" placeholder="Auto-generated from the name">
                                </div>
                                <div class="lc-brand-color-field">
                                    <label>Widget color</label>
                                    <div class="lc-brand-color-input">
                                        <input type="color" name="widget_color" value="#6FD943" id="lc-new-brand-color">
                                        <span id="lc-new-brand-color-val">#6FD943</span>
                                    </div>
                                </div>
                                <div>
                                    <label>Widget theme</label>
                                    <select name="widget_theme">
                                        <option value="dark" selected>Dark</option>
                                        <option value="light">Light</option>
                                    </select>
                                </div>
                            </div>
                        </section>
                        <section class="lc-brand-pane" data-brand-pane="messages">
                            <p class="lc-brand-pane-lead">Welcome shows when a new chat starts. Offline shows when every agent is away.</p>
                            <label>Welcome message</label>
                            <textarea name="welcome_message" rows="3" placeholder="Leave blank if you do not want a greeting"></textarea>
                            <label>Offline message</label>
                            <textarea name="offline_message" rows="3" placeholder="We are away right now. Leave a message and we will reply."></textarea>
                            <label class="lc-settings-toggle">
                                <input type="checkbox" name="start_chat_greeting" checked>
                                <span class="lc-settings-toggle-ui"></span>
                                <span class="lc-settings-toggle-text">
                                    <strong>Send a message when an agent starts a chat</strong>
                                    <small>Only this brand. On: Traffic “Start chat” sends the message below. Off: the chat still opens, without that message.</small>
                                </span>
                            </label>
                            <label>Start chat message</label>
                            <textarea name="start_chat_greeting_message" rows="2" maxlength="1000">Hello How are you doing?</textarea>
                            <label class="lc-settings-toggle">
                                <input type="checkbox" name="minimize_confirm_enabled" checked>
                                <span class="lc-settings-toggle-ui"></span>
                                <span class="lc-settings-toggle-text">
                                    <strong>Ask before minimizing the chat</strong>
                                    <small>On: visitor sees “Keep chatting in this window?” before the widget hides. Off: minimize happens immediately.</small>
                                </span>
                            </label>
                        </section>
                        <section class="lc-brand-pane" data-brand-pane="prechat">
                            <p class="lc-brand-pane-lead">Turn this on only for this brand. Other brands keep their own forms.</p>
                            <?= lc_prechat_builder_markup(lc_prechat_form_defaults(), false) ?>
                        </section>
                    </div>
                    <div class="lc-brand-editor-foot">
                        <button type="submit" class="lc-btn lc-btn-primary"><i class="ti ti-plus"></i> Create brand</button>
                    </div>
                </form>
            </section>
