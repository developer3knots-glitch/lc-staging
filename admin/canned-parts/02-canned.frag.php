        <aside class="lc-canned-aside" id="lc-canned-compose">
            <div class="lc-card lc-card-pro lc-canned-compose-card">
                <div class="lc-card-head">
                    <h3><i class="ti ti-plus"></i> Add Canned Reply</h3>
                </div>
                <div class="lc-card-body">
                    <form method="post" class="lc-form lc-canned-form" id="lc-canned-form">
                        <input type="hidden" name="action" value="add">
                        <label for="lc-canned-title">Title</label>
                        <input type="text" id="lc-canned-title" name="title" required maxlength="120" placeholder="e.g. Greeting, Pricing, Follow-up">
                        <label for="lc-canned-message">Message</label>
                        <textarea id="lc-canned-message" name="message" rows="6" required maxlength="2000" placeholder="Type the full message agents will send..."></textarea>
                        <div class="lc-canned-counter"><span id="lc-canned-char-count">0</span> / 2000</div>
                        <button type="submit" class="lc-btn lc-btn-primary lc-btn-block"><i class="ti ti-device-floppy"></i> Save Reply</button>
                    </form>

                    <div class="lc-canned-templates">
                        <div class="lc-canned-templates-head"><i class="ti ti-sparkles"></i> Starter templates</div>
                        <p class="lc-canned-templates-hint">Click to fill the form - then edit and save.</p>
                        <div class="lc-canned-template-list">
                            <?php foreach ($templates as $tpl): ?>
                                <button type="button" class="lc-canned-template-btn" data-title="<?= lc_sanitize($tpl['title']) ?>" data-message="<?= lc_sanitize($tpl['message']) ?>">
                                    <strong><?= lc_sanitize($tpl['title']) ?></strong>
                                    <span><?= lc_sanitize($strLen($tpl['message']) > 56 ? $strSub($tpl['message'], 0, 56) . '...' : $tpl['message']) ?></span>
                                </button>
                            <?php endforeach; ?>
                        </div>
                    </div>
                </div>
            </div>

            <div class="lc-card lc-card-pro lc-canned-tip-card">
                <div class="lc-card-body">
                    <div class="lc-canned-tip">
                        <i class="ti ti-bulb"></i>
                        <div>
                            <strong>Pro tip</strong>
                            <p>In live chats, pick a canned reply from the dropdown above the message box - it pastes instantly into your reply.</p>
                        </div>
                    </div>
                </div>
            </div>
        </aside>
    </div>
</div>

<?php require __DIR__ . '/includes/footer.php'; ?>
