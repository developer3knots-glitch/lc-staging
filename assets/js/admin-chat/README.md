# Admin chat modules

Backup: `assets/js/backup/admin-chat.js.bak`

Load: `admin-chat.js` → `admin-chat-bundle.php` (concat from `modules.json`)

## Folders

| Folder | Feature |
|--------|---------|
| `boot/` | State, thread shell, URL sync |
| `header/` | Sounds, more menu, visitor meta |
| `typing/` | Agent typing + seen ack |
| `presence/` | Active / Minimized / Tab / Left |
| `details/` | Right rail, journey, visitor paint |
| `inbox/` | List filter, order, paint, load |
| `messages/` | Transcript, poll, receipts, reactions |
| `actions/` | Open, assign, transfer, archive, close |
| `tags/` | Chat tags |
| `notes/` | Conversation notes |
| `canned/` | Canned replies + `#` shortcuts |
| `security/` | Block / unblock IP |
| `contact/` | Visitor contact fields |
| `email/` | Email transcript |
| `compose/` | Drafts, send, emoji, attachments |
| `realtime/` | WebSocket connect + handlers |
| `wire/` | DOM event wiring |

Edit the small file for that feature, then hard-refresh Chats.
