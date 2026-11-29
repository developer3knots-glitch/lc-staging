                    <div class="lc-agent-edit-panel" id="<?= lc_sanitize($editPanelId) ?>"<?= $isEditing ? '' : ' hidden' ?>>
                        <form method="post" class="lc-form lc-agent-edit-form" enctype="multipart/form-data" data-agent-form>
                            <input type="hidden" name="action" value="edit">
                            <input type="hidden" name="id" value="<?= (int) $a['id'] ?>">

                            <?= lc_render_avatar_picker([
                                'selected' => $presetId,
                                'preview_url' => $previewUrl,
                                'hint' => 'Click Upload photo to open the gallery, or upload your own (optional).',
                            ]) ?>

                            <label>Name</label>
                            <input type="text" name="name" required value="<?= lc_sanitize($a['name']) ?>" placeholder="Full name">
                            <label>Tagline <span class="lc-muted-text">(under name in chat widget)</span></label>
                            <input type="text" name="tagline" maxlength="120" value="<?= lc_sanitize((string) ($a['tagline'] ?? '')) ?>" placeholder="e.g. Sales Specialist · Here to help">
                            <label>Email (login)</label>
                            <input type="email" name="email" required value="<?= lc_sanitize($a['email']) ?>" placeholder="agent@company.com">

                            <?php if ($isSelf): ?>
                                <input type="hidden" name="role" value="admin">
                                <p class="lc-agent-brand-hint"><i class="ti ti-lock"></i> Your role stays Admin so you keep full access.</p>
                            <?php else: ?>
                            <label>Role</label>
                            <select name="role" data-role-select>
                                <option value="agent"<?= $a['role'] === 'agent' ? ' selected' : '' ?>>Agent - handles chats</option>
                                <option value="admin"<?= $a['role'] === 'admin' ? ' selected' : '' ?>>Admin - full access</option>
                            </select>
                            <div data-brand-wrap<?= $a['role'] === 'admin' ? ' style="display:none"' : '' ?>>
                                <label>Assign brand</label>
                                <select name="brand_id">
                                    <option value="">All brands (any inbox)</option>
                                    <?php foreach ($brands as $b): ?>
                                        <option value="<?= (int) $b['id'] ?>"<?= (int) ($a['brand_id'] ?? 0) === (int) $b['id'] ? ' selected' : '' ?>><?= lc_sanitize($b['name']) ?> only</option>
                                    <?php endforeach; ?>
                                </select>
                                <p class="lc-agent-brand-hint">Brand limits inbox visibility. Transfers work across all brands.</p>
                            </div>
                            <?php endif; ?>

                            <label>New password <span class="lc-muted-text">(optional)</span></label>
                            <input type="password" name="password" minlength="6" autocomplete="new-password" placeholder="Leave blank to keep current">
                            <label>Confirm new password</label>
                            <input type="password" name="password_confirm" minlength="6" autocomplete="new-password" placeholder="Repeat new password">

                            <div class="lc-agent-edit-actions">
                                <button type="submit" class="lc-btn lc-btn-primary lc-btn-sm"><i class="ti ti-device-floppy"></i> Save changes</button>
                                <button type="button" class="lc-btn lc-btn-secondary lc-btn-sm lc-agent-edit-close" data-target="<?= lc_sanitize($editPanelId) ?>">Cancel</button>
                            </div>
                        </form>
                    </div>
                </article>
                <?php endforeach; ?>
            </div>
        </div>

        <aside class="lc-agents-aside" id="lc-agent-create">
            <div class="lc-card lc-card-pro lc-agents-compose">
                <div class="lc-card-head">
                    <h3><i class="ti ti-user-plus"></i> Add Team Member</h3>
                </div>
                <div class="lc-card-body">
                    <form method="post" class="lc-form lc-agent-create-form" enctype="multipart/form-data" data-agent-form>
                        <input type="hidden" name="action" value="add">

                        <label>Profile avatar</label>
                        <?= lc_render_avatar_picker([
                            'selected' => '31',
                            'hint' => 'Click Upload photo to open People / Abstract gallery (JPG/PNG/WebP, max 2MB).',
                        ]) ?>

                        <label>Name</label>
                        <input type="text" name="name" required placeholder="Full name">
                        <label>Tagline <span class="lc-muted-text">(under name in chat widget)</span></label>
                        <input type="text" name="tagline" maxlength="120" placeholder="e.g. Sales Specialist · Here to help">
                        <label>Email</label>
                        <input type="email" name="email" required placeholder="agent@company.com">
                        <label>Password</label>
                        <input type="password" name="password" required placeholder="Min. 6 characters" minlength="6">
                        <label>Role</label>
                        <select name="role" id="lc-agent-role" data-role-select>
                            <option value="agent">Agent - handles chats</option>
                            <option value="admin">Admin - full access</option>
                        </select>
                        <div id="lc-agent-brand-wrap" data-brand-wrap>
                            <label>Assign brand</label>
                            <select name="brand_id">
                                <option value="">All brands (any inbox)</option>
                                <?php foreach ($brands as $b): ?>
                                    <option value="<?= (int) $b['id'] ?>"><?= lc_sanitize($b['name']) ?> only</option>
                                <?php endforeach; ?>
                            </select>
                            <p class="lc-agent-brand-hint">Brand limits inbox visibility. Transfers work across all brands.</p>
                        </div>
                        <button type="submit" class="lc-btn lc-btn-primary lc-btn-block"><i class="ti ti-user-plus"></i> Add agent</button>
                    </form>
                </div>
            </div>

            <div class="lc-card lc-card-pro">
                <div class="lc-card-body">
                    <div class="lc-agents-tip">
                        <i class="ti ti-shield-check"></i>
                        <div>
                            <strong>Roles explained</strong>
                            <p><strong>Admin</strong> - brands, agents, settings, all chats.<br><strong>Agent</strong> - live inbox only, scoped to assigned brand if set.<br><strong>Tagline</strong> - shown under the agent name in the visitor widget.<br><strong>Edit</strong> - name, tagline, email, role, brand, avatar; leave password blank to keep current.</p>
                        </div>
                    </div>
                </div>
            </div>
        </aside>
    </div>
</div>

<?php require __DIR__ . '/includes/footer.php'; ?>
