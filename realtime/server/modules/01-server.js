/* realtime/server/modules/01-server.js — part 1 of server.js */
'use strict';

const fs = require('fs');
const path = require('path');

(function loadDotEnv() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  fs.readFileSync(envPath, 'utf8').split(/\r?\n/).forEach(function (line) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.charAt(0) === '#') return;
    const idx = trimmed.indexOf('=');
    if (idx < 1) return;
    const key = trimmed.slice(0, idx).trim();
    let val = trimmed.slice(idx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  });
})();

const http = require('http');
const https = require('https');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = parseInt(process.env.PORT || '6001', 10);
const HOST = process.env.HOST || '127.0.0.1';
const SSL_PORT = parseInt(process.env.SSL_PORT || '6002', 10);
const SSL_HOST = process.env.SSL_HOST || '0.0.0.0';
const SSL_CERT = process.env.SSL_CERT || '';
const SSL_KEY = process.env.SSL_KEY || '';
const SECRET = process.env.LC_REALTIME_SECRET || '';

if (!SECRET) {
  console.error('[livechat-realtime] LC_REALTIME_SECRET is required');
  process.exit(1);
}

/** @type {Map<string, Set<import('ws').WebSocket>>} */
const channelSubs = new Map();
/** @type {Set<import('ws').WebSocket>} */
const allSockets = new Set();
/** @type {Map<string, import('ws').WebSocket>} visitor_uid → newest live socket */
const visitorSockets = new Map();
/** @type {Map<string, string[]>} visitor_uid → pending raw event frames */
const visitorPending = new Map();
const VISITOR_PENDING_MAX = 40;
/** @type {Map<string, Set<import('http').ServerResponse>>} visitor_uid → SSE responses */
const visitorSse = new Map();
/** @type {Map<string, {uid:string, raw:string, tries:number, timer:NodeJS.Timeout|null}>} */
const visitorMsgAcks = new Map();
/** Last message.new publish — exposed on /health for live debugging */
let lastMessageNew = null;
const REALTIME_BUILD = 40;
/** Optional PHP visitor-ack bridge (e.g. http://127.0.0.1/api/visitor-ack.php or full https URL). */
const VISITOR_ACK_URL = String(process.env.LC_VISITOR_ACK_URL || '').trim();
/** Browser never POSTs visitor-send. Node saves the row, then replies on the same socket. */
const VISITOR_SEND_URL = String(process.env.LC_VISITOR_SEND_URL || '').trim()
  || (VISITOR_ACK_URL ? VISITOR_ACK_URL.replace(/visitor-ack\.php/i, 'visitor-send.php') : '');
const VISITOR_ACK_HOST = String(process.env.LC_VISITOR_ACK_HOST || '').trim();
/** PHP presence bridge — used for socket-gone deferred Left when browser beacon never arrives. */
const VISITOR_PRESENCE_URL = String(process.env.LC_VISITOR_PRESENCE_URL || '').trim()
  || (VISITOR_ACK_URL ? VISITOR_ACK_URL.replace(/visitor-ack\.php/i, 'visitor-presence.php') : '')
  || (VISITOR_SEND_URL ? VISITOR_SEND_URL.replace(/visitor-send\.php/i, 'visitor-presence.php') : '');
/** Optional PHP agent last_seen touch — replaces browser agent-status.php ping polling. */
const AGENT_TOUCH_URL = String(process.env.LC_AGENT_TOUCH_URL || '').trim();
const AGENT_TOUCH_HOST = String(process.env.LC_AGENT_TOUCH_HOST || '').trim();
/** @type {Map<number, number>} agent_id → last touch ms */
const agentTouchAt = new Map();
const AGENT_TOUCH_MIN_MS = 15000;
/** @type {Map<string, NodeJS.Timeout>} visitor_uid → deferred Left after last socket gone */
const visitorSocketGoneLeftTimers = new Map();
/** Short delay when last presence was active (force-kill mid-chat). */
const VISITOR_SOCKET_GONE_LEFT_MS = 2500;
/** Longer delay when last presence was away/minimized (mobile background WS drop). */
const VISITOR_SOCKET_GONE_LEFT_SOFT_MS = 45000;

/** Keep compact avatar meta; drop only huge base64 data-URI blobs. */
function slimAvatarField(value) {
  if (!value) return undefined;
  if (typeof value === 'string') {
    if (value.indexOf('data:') === 0) return undefined;
    return value;
  }
  if (typeof value !== 'object') return undefined;
  const url = String(value.url || '');
  if (url.indexOf('data:') === 0) {
    return {
      url: '',
      initials: String(value.initials || ''),
      color: String(value.color || ''),
    };
  }
  const out = {};
  if (url) out.url = url;
  if (value.initials) out.initials = String(value.initials);
  if (value.color) out.color = String(value.color);
  return Object.keys(out).length ? out : undefined;
}

/** Strip fat fields (base64 avatars) so WS frames always fit proxy/browser limits. */
function slimEventData(event, data) {
  if (!data || typeof data !== 'object') return data || {};
  if (event !== 'message.new' && event !== 'staff.message') return data;
  const out = Object.assign({}, data);
  if (out.message && typeof out.message === 'object') {
    const m = Object.assign({}, out.message);
    const av = slimAvatarField(m.agent_avatar || m.avatar || m.agentAvatar);
    delete m.avatar;
    delete m.agentAvatar;
    if (av) m.agent_avatar = av;
    else delete m.agent_avatar;
    out.message = m;
  }
  const topAv = slimAvatarField(out.agent_avatar || out.avatar);
  delete out.avatar;
  if (topAv) out.agent_avatar = topAv;
  else delete out.agent_avatar;
  return out;
}

function verifyToken(token) {
  if (!token || !token.includes('.')) return null;
  const [body, sig] = token.split('.', 2);
  const expected = crypto
    .createHmac('sha256', SECRET)
    .update(body)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  if (expected !== sig) return null;
  let json;
  try {
    const pad = body.length % 4 ? '='.repeat(4 - (body.length % 4)) : '';
    const raw = Buffer.from(body.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64').toString('utf8');
    json = JSON.parse(raw);
  } catch (e) {
    return null;
  }
  if (!json || typeof json.exp !== 'number' || json.exp < Math.floor(Date.now() / 1000)) {
    return null;
  }
  return json;
}

function subscribe(ws, channel) {
  if (!channelSubs.has(channel)) channelSubs.set(channel, new Set());
  const set = channelSubs.get(channel);
  // Keep every live visitor socket on the channel. Removing "duplicates" used to
  // drop the real chat tab when a second connection briefly subscribed.
  // Dead sockets are pruned on send failure / close.
  set.add(ws);
  if (!ws._lcChannels) ws._lcChannels = new Set();
  ws._lcChannels.add(channel);
}

function touchVisitorSocket(ws) {
  if (!ws) return;
  ws._lcLastClientAt = Date.now();
}

function detachVisitorSocket(ws) {
  if (!ws) return;
  if (ws._lcChannels) {
    ws._lcChannels.forEach(function (ch) {
      const set = channelSubs.get(ch);
      if (set) {
        set.delete(ws);
        if (!set.size) channelSubs.delete(ch);
      }
    });
    ws._lcChannels.clear();
  }
}

function registerVisitorSocket(ws) {
  const role = String((ws._lcClaims && ws._lcClaims.role) || '');
  const uid = String((ws._lcClaims && ws._lcClaims.visitor_uid) || '');
  if (role !== 'visitor' || !uid) return;
  touchVisitorSocket(ws);
  cancelVisitorSocketGoneLeft(uid);
  // Prefer chat sockets (conversation_id > 0) as map tip. NEVER terminate the
  // previous socket — killing the live chat tab while presence/reconnect races
  // was the main reason visitorDelivered>0 but the browser never painted.
  const convId = parseInt((ws._lcClaims && ws._lcClaims.conversation_id) || 0, 10) || 0;
  const prev = visitorSockets.get(uid);
  if (!prev || prev === ws || prev.readyState !== 1) {
    visitorSockets.set(uid, ws);
  } else {
    const prevConv = parseInt((prev._lcClaims && prev._lcClaims.conversation_id) || 0, 10) || 0;
    if (convId > 0 || prevConv < 1) {
      visitorSockets.set(uid, ws);
    }
  }
  flushVisitorPending(uid);
}

function unregisterVisitorSocket(ws) {
  const uid = String((ws._lcClaims && ws._lcClaims.visitor_uid) || '');
  if (!uid) return;
  if (visitorSockets.get(uid) === ws) {
    visitorSockets.delete(uid);
  }
}
