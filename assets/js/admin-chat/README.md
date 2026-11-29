# Admin chat modules

Backup: `assets/js/backup/admin-chat.js.bak`

Load: `admin-chat.js` → `admin-chat-bundle.php` (concat from `modules.json`)

**Important:** `modules.json` is dependency order (boot → features → wire). Do **not** re-sort alphabetically.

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
| `wire/` | DOM event wiring (**always last**) |

## PHP page components

Edit `admin/chats-parts/*.frag.php`, then:

```bash
node tools/build-php-from-parts.mjs admin/chats.php
```

| Frag | UI |
|------|-----|
| `01-boot` | Auth + shell open |
| `02-inbox` | Search, tabs, conversation list |
| `03-thread-header` | Empty state + chat header / menus |
| `04-thread-body` | Messages + presence / bars |
| `05-compose` | Reply compose |
| `06-details-rail` | Customer details |
| `07-modals` | IP block + canned create |
| `08-footer` | Page footer includes |

Edit the small file for that feature, then hard-refresh Chats.
