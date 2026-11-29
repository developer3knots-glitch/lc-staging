/**
 * chat/agent-state.js — Agent join/leave/waiting header state
 */
    function isAgentCloseSystemMessage(text) {
        var t = String(text || '').replace(/\s+/g, ' ').trim();
        if (!t) return false;
        return /chat closed by agent/i.test(t)
            || /closed the chat\.?$/i.test(t)
            || /closed automatically due to inactivity/i.test(t)
            || /left the page — chat closed/i.test(t)
            || /^IP blocked/i.test(t)
            || /chat moved to history/i.test(t);
    }

    function isAgentJoinMessage(m) {
        if (!m) return false;
        if (m.event === 'agent_join' || m.event === 'agent_rejoin') return true;
        if (m.sender_type !== 'system') return false;
        var t = String(m.message || '').trim();
        // Never treat close lines as join/reopen continue signals.
        if (isAgentCloseSystemMessage(t)) return false;
        return /re-?joined the (?:chat|conversation)\.?$/i.test(t)
            || /joined the (?:chat|conversation)\.?$/i.test(t);
    }

    function isAgentRejoinMessage(m) {
        if (!m) return false;
        if (m.event === 'agent_rejoin') return true;
        if (m.sender_type !== 'system') return false;
        return /re-?joined the (?:chat|conversation)\.?$/i.test(String(m.message || '').trim());
    }

    function isAgentLeaveMessage(m) {
        if (!m) return false;
        if (m.event === 'agent_leave') return true;
        if (m.sender_type !== 'system') return false;
        return /left the (?:chat|conversation)\.?$/i.test(String(m.message || '').trim());
    }

    function isTakeoverMessage(m) {
        if (!m) return false;
        if (m.sender_type !== 'system') return false;
        return /took over the chat from/i.test(String(m.message || '').trim());
    }

    function applyAgentConnectionState(data) {
        if (!data) return;
        if (ticketResumeAwaitingAgent) {
            if (data.status === 'active' && (parseInt(data.agent_id, 10) || 0) > 0 && (data.is_assigned || (data.agent && data.agent.name))) {
                ticketResumeAwaitingAgent = false;
            } else {
                setWaitingState(true);
                updateHeaderAgent(null);
                currentAgent = { name: '', avatar: null };
                updateStatus('Connecting to live agent...', agentsOnline > 0);
                return;
            }
        }
        // Waiting / unassigned must win over stale agent fields — otherwise the
        // previous agent name (e.g. Isabelle) sticks after close → new/resume.
        if (data.status === 'waiting') {
            setWaitingState(true);
            updateHeaderAgent(null);
            currentAgent = { name: '', avatar: null };
            updateStatus('Connecting to live agent...', agentsOnline > 0);
            return;
        }
        var assigned = !!(data.is_assigned || (parseInt(data.agent_id, 10) || 0) > 0);
        var agentObj = data.agent && data.agent.name ? data.agent : null;
        var agentName = agentObj ? agentObj.name : (data.agent_name || '');

        if (assigned || agentName || data.status === 'active') {
            setWaitingState(false);
            if (agentObj) {
                updateHeaderAgent(agentObj);
                updateStatus('Chatting with ' + agentObj.name, true);
            } else if (agentName) {
                updateHeaderAgent({ name: agentName, avatar: currentAgent.avatar });
                updateStatus('Chatting with ' + agentName, true);
            } else if (data.status === 'active') {
                var liveRoleOnly = document.getElementById('lc-panel-agent-role');
                if (liveRoleOnly && /connecting/i.test(liveRoleOnly.textContent || '')) {
                    liveRoleOnly.textContent = 'Live agent';
                }
                updateStatus('Chatting with an agent', true);
            }
            return;
        }

        if (agentsOnline > 0) {
            updateStatus('Team online', true);
        }
    }

    function setWaitingState(waiting, opts) {

/* LC widget module: 08-chat-ui.js — Waiting, typing, avatars, reactions */
        opts = opts || {};
        if (waiting && resumeDraft) return;
        isWaitingForAgent = waiting;
        var soft = !!opts.soft;
        var bar = document.getElementById('lc-waiting-bar');
        if (bar) bar.classList.toggle('is-visible', !!waiting);
        var card = document.getElementById('lc-connecting-card');
        var text = document.getElementById('lc-waiting-text');
        if (text) {
            text.textContent = waiting
                ? (soft ? 'Waiting for an agent...' : 'Connecting to live agent...')
                : text.textContent;
        }
        if (card) {
            // The waiting bar already says connecting. Don't repeat it as a card.
            card.hidden = true;
        }
        if (waiting) {
            // Unassigned queue — never keep the previous agent name in the header.
            // Role is the line the visitor actually sees. Status is screen-reader only.
            updateHeaderAgent(null);
            currentAgent = { name: '', avatar: null };
            var waitLabel = soft ? 'Waiting for an agent...' : 'Connecting to live agent...';
            var waitRole = document.getElementById('lc-panel-agent-role');
            if (waitRole) {
                waitRole.textContent = waitLabel;
                waitRole.hidden = false;
            }
            if (!chatClosed) {
                updateStatus(waitLabel, agentsOnline > 0);
            }
        }
    }
