        <aside class="lc-chat-list lc-chat-inbox-pro">
            <div class="lc-chat-inbox-head">
                <div class="lc-chat-inbox-title">
                    <strong>Chats</strong>
                    
                </div>
                <span id="lc-waiting-badge" class="lc-chat-inbox-waiting" style="display:none">0</span>
            </div>
            <div class="lc-inbox-return-bar" id="lc-inbox-return-bar" hidden>
                <button type="button" class="lc-inbox-return" id="lc-inbox-return" aria-label="Close chat list" hidden><i class="ti ti-x"></i></button>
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
