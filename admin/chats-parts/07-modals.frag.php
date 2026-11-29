<div class="lc-ip-modal" id="lc-ip-modal" hidden aria-hidden="true">
    <div class="lc-ip-modal-backdrop" id="lc-ip-modal-backdrop"></div>
    <div class="lc-ip-modal-card" role="dialog" aria-modal="true" aria-labelledby="lc-ip-modal-title">
        <div class="lc-ip-modal-icon" id="lc-ip-modal-icon"><i class="ti ti-ban"></i></div>
        <h4 id="lc-ip-modal-title">Block IP</h4>
        <p id="lc-ip-modal-msg"></p>
        <div class="lc-ip-modal-actions">
            <button type="button" class="lc-btn lc-btn-secondary lc-btn-sm" id="lc-ip-modal-cancel">Cancel</button>
            <button type="button" class="lc-btn lc-btn-danger lc-btn-sm" id="lc-ip-modal-ok">OK</button>
        </div>
    </div>
</div>
<div class="lc-canned-modal" id="lc-canned-create" hidden>
    <div class="lc-canned-modal-backdrop" id="lc-canned-create-backdrop"></div>
    <div class="lc-canned-modal-card" role="dialog" aria-modal="true" aria-labelledby="lc-canned-create-title">
        <div class="lc-canned-modal-head">
            <h3 id="lc-canned-create-title">Create canned response</h3>
            <button type="button" class="lc-canned-modal-x" id="lc-canned-create-close" aria-label="Close"><i class="ti ti-x"></i></button>
        </div>
        <div class="lc-canned-vis" role="tablist" aria-label="Who can use this response">
            <button type="button" class="lc-canned-vis-btn is-active" id="lc-canned-vis-shared" data-visibility="shared">
                <i class="ti ti-users"></i> Shared
            </button>
            <button type="button" class="lc-canned-vis-btn" id="lc-canned-vis-private" data-visibility="private">
                <i class="ti ti-user"></i> Private
            </button>
        </div>
        <p class="lc-canned-vis-hint" id="lc-canned-vis-hint">All group members will have access to this canned response</p>
        <label class="lc-canned-modal-label" for="lc-canned-create-message">Response text</label>
        <textarea id="lc-canned-create-message" rows="6" maxlength="2000" placeholder="Frequently used response..."></textarea>
        <p class="lc-canned-create-error" id="lc-canned-create-error" hidden>Enter your response.</p>
        <div class="lc-canned-shortcut-label">Shortcuts</div>
        <div class="lc-canned-shortcut-chips" id="lc-canned-shortcut-chips"></div>
        <input type="text" id="lc-canned-create-shortcut" maxlength="40" placeholder="#Type shortcut..." autocomplete="off">
        <p class="lc-canned-shortcut-hint">Hit enter to add a new one</p>
        <div class="lc-canned-modal-actions">
            <button type="button" class="lc-btn lc-btn-secondary" id="lc-canned-create-cancel">Cancel</button>
            <button type="button" class="lc-btn lc-btn-primary" id="lc-canned-create-save">Save</button>
        </div>
    </div>
</div>

<?php require __DIR__ . '/includes/force-read-blue.php'; ?>
<?php require __DIR__ . '/includes/footer.php'; ?>
