<?php
require_once __DIR__ . '/../includes/auth.php';
$agent = lc_require_auth();
$selectedId = (int) ($_GET['id'] ?? 0);
$pageTitle = 'Chats';
$activeNav = 'chats';
$extraScripts = ['lc-chat-attachments.js', 'admin-chat.js'];
require __DIR__ . '/includes/header.php';
?>
<script>window.LC_CHAT_PAGE = true;</script>

<div class="lc-chats-pro">
    <div class="lc-chat-layout lc-chat-layout-pro lc-chat-desk" id="lc-chat-app" data-agent-id="<?= (int)$agent['id'] ?>" data-agent-role="<?= lc_sanitize($agent['role']) ?>" data-selected="<?= $selectedId ?>">
        <aside class="lc-chat-list lc-chat-inbox-pro">
            <div class="lc-chat-inbox-head">
                <div class="lc-chat-inbox-title">
                    <strong>Chats</strong>
                    
                </div>
                <span id="lc-waiting-badge" class="lc-chat-inbox-waiting" style="display:none">0</span>
            </div>
            <div class="lc-inbox-return-bar">
                <button type="button" class="lc-inbox-return" id="lc-inbox-return" aria-label="Close chat list"><i class="ti ti-x"></i></button>
            </div>
            <div class="lc-chat-inbox-search-wrap">
                <i class="ti ti-search"></i>
                <input type="search" id="lc-inbox-search" placeholder="Search name, email, phone, ticket (incl. closed)..." autocomplete="off" aria-label="Search conversations">
            </div>
            <?php
            $requestedTab = (string) ($_GET['tab'] ?? '');
            $defaultTab = (($agent['role'] ?? '') === 'admin') ? 'all' : 'waiting';
            if ($requestedTab !== '' && in_array($requestedTab, ['all', 'waiting', 'active'], true)) {
                $defaultTab = $requestedTab;
            }
            $isSuperviseReq = !empty($_GET['supervise']);
            if ($selectedId > 0) {
                try {
                    $cStmt = lc_db()->prepare('SELECT status, agent_id FROM conversations WHERE id = ? LIMIT 1');
                    $cStmt->execute([$selectedId]);
                    $selConv = $cStmt->fetch(PDO::FETCH_ASSOC);
                    $cAgentId = (int) ($selConv['agent_id'] ?? 0);
                    if ($selConv && ($selConv['status'] ?? '') === 'active') {
                        if ($cAgentId === (int) $agent['id']) {
                            $defaultTab = 'active';
                        } elseif ($isSuperviseReq && function_exists('lc_record_agent_supervising')) {
                            lc_record_agent_supervising($selectedId, (int) $agent['id']);
                            $defaultTab = 'all';
                        }
                    }
                } catch (Throwable $e) {}
            }
            ?>
            <div class="lc-chat-tabs lc-chat-tabs-pro" role="tablist">
                <?php if (($agent['role'] ?? '') === 'admin'): ?>
                    <button type="button" class="lc-chat-tab <?= $defaultTab === 'all' ? 'active' : '' ?>" data-tab="all" role="tab">All</button>
                    <button type="button" class="lc-chat-tab <?= $defaultTab === 'waiting' ? 'active' : '' ?>" data-tab="waiting" role="tab">Unassigned</button>
                    <button type="button" class="lc-chat-tab <?= $defaultTab === 'active' ? 'active' : '' ?>" data-tab="active" role="tab">My chats</button>
                <?php else: ?>
                    <button type="button" class="lc-chat-tab <?= $defaultTab === 'all' ? 'active' : '' ?>" data-tab="all" role="tab">All</button>
                    <button type="button" class="lc-chat-tab <?= $defaultTab === 'waiting' ? 'active' : '' ?>" data-tab="waiting" role="tab">Unassigned</button>
                    <button type="button" class="lc-chat-tab <?= $defaultTab === 'active' ? 'active' : '' ?>" data-tab="active" role="tab">My chats</button>
                <?php endif; ?>
            </div>
            <div class="lc-chat-items" id="lc-conversation-list"></div>
        </aside>

        <div class="lc-chat-panel lc-chat-panel-pro">
            <div class="lc-chat-panel-empty" id="lc-chat-empty">
                <div class="lc-chat-empty-art">
                    <span class="lc-chat-empty-ring"></span>
                    <span class="lc-chat-empty-icon"><i class="ti ti-message-circle"></i></span>
                </div>
                <h3>Select a chat</h3>
                <p>Pick a conversation from the list to reply, transfer, or close.</p>
            </div>

            <div id="lc-chat-active" class="lc-chat-active-pro" style="display:none">
                <div class="lc-chat-header lc-chat-header-pro">
                    <button type="button" class="lc-chat-back" id="lc-chat-back" aria-label="Back to chats">
                        <i class="ti ti-arrow-left"></i>
                    </button>
                    <div class="lc-chat-header-visitor">
                        <div class="lc-chat-header-av" id="lc-chat-header-av" aria-hidden="true">V</div>
                        <div class="lc-chat-header-info">
                            <div class="lc-chat-header-title-row">
                                <strong id="lc-chat-visitor-name">Visitor</strong>
                                <span id="lc-chat-visitor-kind" class="lc-visitor-kind-badge" hidden></span>
                                <span id="lc-chat-transfer-badge" class="lc-visitor-kind-badge is-transferred" hidden title="This chat is active. It was transferred to you.">Active · Transferred to you</span>
                                <div class="lc-chat-ref" id="lc-chat-ref" hidden>
                                    <span class="lc-chat-ref-icon" title="Ticket reference" aria-hidden="true"><i class="ti ti-ticket"></i></span>
                                    <code class="lc-chat-ref-code" id="lc-chat-ref-code"> - </code>
                                    <button type="button" class="lc-chat-ref-copy" id="lc-chat-ref-copy" title="Copy ticket reference" aria-label="Copy ticket reference"><i class="ti ti-copy"></i></button>
                                </div>
                            </div>
                            <div class="lc-visitor-details lc-visitor-details-pro lc-visitor-details-inline" id="lc-chat-visitor-details"></div>
                        </div>
                    </div>
                    <div class="lc-chat-header-actions">
                        <button type="button" class="lc-btn lc-btn-primary lc-btn-sm" id="lc-accept-chat" style="display:none" hidden aria-hidden="true">Assign to me</button>
                        <button type="button" class="lc-chat-details-toggle" id="lc-details-toggle" title="Customer details" aria-label="Customer details" aria-expanded="false" aria-controls="lc-chat-details">
                            <i class="ti ti-user-circle"></i>
                            <span>Details</span>
                        </button>
                        <div class="lc-chat-more-wrap" id="lc-chat-more-wrap">
                            <button type="button" class="lc-chat-more-btn" id="lc-chat-more-btn" aria-label="Chat actions" aria-haspopup="true" aria-expanded="false" title="More actions">
                                <i class="ti ti-dots-vertical"></i>
                            </button>
                            <div class="lc-chat-more-menu" id="lc-chat-more-menu" role="menu" hidden>
                                <div class="lc-transfer-wrap" id="lc-transfer-wrap" style="display:none" role="none">
                                    <button type="button" class="lc-chat-more-item" id="lc-transfer-chat" role="menuitem" aria-expanded="false">
                                        <i class="ti ti-arrows-exchange"></i> Transfer
                                    </button>
                                </div>
                                <button type="button" class="lc-chat-more-item lc-chat-more-takeover" id="lc-takeover-chat" role="menuitem" hidden>
                                    <i class="ti ti-arrow-right-circle"></i> Take over chat
                                </button>
                                <button type="button" class="lc-chat-more-item" id="lc-email-transcript-btn" role="menuitem">
                                    <i class="ti ti-mail"></i> Email chat to customer
                                </button>
                                <button type="button" class="lc-chat-more-item lc-chat-more-block" id="lc-block-ip-btn" role="menuitem" hidden>
                                    <i class="ti ti-ban"></i> <span id="lc-block-ip-label">Block IP</span>
                                </button>
                                <button type="button" class="lc-chat-more-item is-danger" id="lc-close-chat" role="menuitem">
                                    <i class="ti ti-x"></i> Close chat
                                </button>
                            </div>
                            <div class="lc-transfer-panel" id="lc-transfer-panel" hidden>
                                <div class="lc-transfer-panel-head">
                                    <strong><i class="ti ti-arrows-exchange"></i> Transfer chat</strong>
                                    <button type="button" class="lc-transfer-close" id="lc-transfer-close" title="Close"><i class="ti ti-x"></i></button>
                                </div>
                                <p class="lc-transfer-hint">Select an online agent. Ticket reference stays the same.</p>
                                <div class="lc-transfer-ref" id="lc-transfer-ref" hidden>
                                    <span class="lc-transfer-ref-label"><i class="ti ti-ticket"></i></span>
                                    <code id="lc-transfer-ref-code"> - </code>
                                </div>
                                <div class="lc-transfer-agents" id="lc-transfer-agents">
                                    <div class="lc-transfer-loading"><i class="ti ti-loader-2"></i> Loading agents...</div>
                                </div>
                                <label class="lc-transfer-note-label" for="lc-transfer-note">Note for the next agent (optional)</label>
                                <textarea id="lc-transfer-note" rows="2" maxlength="500" placeholder="Brief context..."></textarea>
                                <button type="button" class="lc-btn lc-btn-primary lc-btn-sm lc-transfer-submit" id="lc-transfer-submit" disabled>
                                    <i class="ti ti-send"></i> Transfer
                                </button>
                            </div>
                            <div class="lc-email-panel" id="lc-email-panel" hidden>
                                <div class="lc-email-panel-head">
                                    <strong><i class="ti ti-mail"></i> Email chat transcript</strong>
                                    <button type="button" class="lc-transfer-close" id="lc-email-panel-close" title="Close"><i class="ti ti-x"></i></button>
                                </div>
                                <p class="lc-transfer-hint">Choose what to email, then send to the customer.</p>
                                <div class="lc-email-scope" role="radiogroup" aria-label="Transcript scope">
                                    <label class="lc-email-scope-option">
                                        <input type="radio" name="lc-email-scope" id="lc-email-scope-current" value="current" checked>
                                        <span><strong>This chat only</strong><small>Just the current conversation</small></span>
                                    </label>
                                    <label class="lc-email-scope-option">
                                        <input type="radio" name="lc-email-scope" id="lc-email-scope-overall" value="overall">
                                        <span><strong>Overall history</strong><small>All related chats for this visitor</small></span>
                                    </label>
                                </div>
                                <label class="lc-transfer-note-label" for="lc-email-transcript-to">Customer email</label>
                                <input type="email" id="lc-email-transcript-to" class="lc-email-transcript-input" placeholder="customer@email.com" autocomplete="email">
                                <p class="lc-email-panel-status" id="lc-email-panel-status" hidden></p>
                                <button type="button" class="lc-btn lc-btn-primary lc-btn-sm" id="lc-email-transcript-send">
                                    <i class="ti ti-send"></i> Send transcript
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Kept for JS hooks; content mirrored to right details rail -->
                <div class="lc-chat-context-bar" id="lc-chat-visitor-meta" hidden></div>

                <div id="lc-visitor-presence-bar" class="lc-visitor-presence-bar" hidden role="status" aria-live="polite">
                    <span class="lc-visitor-presence-dot" aria-hidden="true"></span>
                    <span id="lc-visitor-presence-text">Visitor status unknown</span>
                </div>
