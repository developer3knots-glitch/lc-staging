# Widget source modules

Backup: `widget/backup/embed-app.js.bak`

Load: `embed.js` → `embed-app.js` → `src-bundle.php` (concat from `modules.json`)

## `src/chat/` — visitor chat

| File | Role |
|------|------|
| `state.js` | Shared vars |
| `fetch.js` | Poll / fetch history |
| `send.js` | Send message + retry |
| `paint.js` | Paint bubbles / ticks |
| `handlers.js` | WS `message.new` / closed / invite |
| `attachments.js` | File queue / upload |
| `typing.js` | Typing indicator |
| `reactions.js` | Reactions |
| `panel.js` | Open / close / `initChat` |
| `ended.js` | Ended / reopen |
| `routing.js` | Entry / start chat / prechat |
| `settings.js` | Settings sync |
| `ui.js` | Loading, avatars, status |
| `compose.js` | Emoji, linkify |
| `notify.js` | Browser notifications |
| `transcript-email.js` | Email transcript |
| `agent-state.js` | Waiting / join header |
| `boot.js` | `bootWidget` |

## `src/presence/`

Active · Minimized · Tab change · Tab closed · Site left

## `src/realtime/`

| File | Role |
|------|------|
| `connection.js` | WS connect / token / channels |

## Other

| File | Role |
|------|------|
| `01-boot-core.js` | Boot / identity |
| `03-widget-dom.js` | DOM shell |
| `04-screens.js` | Idle / prechat screens |
