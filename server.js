'use strict';

/**
 * Cashwright Construction, static site server.
 * Zero dependencies. Serves ./public and binds to Railway's PORT.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const ROOT = path.join(__dirname, 'public');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.pdf': 'application/pdf'
};

function securityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
}

/* ------------------------------------------------------------------
   Lead intake: POST /api/inspection

   Emails the submission to LEAD_TO through Cloudflare Email Sending, and
   ALWAYS writes it to the server log first. If the mail send fails or no
   token is set, the lead still exists in the Railway logs, so a submission
   can never vanish silently.

   Sender domain send.cashwrightconstruction.com is onboarded in
   Cloudflare Email Sending with its own SPF and DKIM, kept separate from
   the apex records that Cloudflare Email Routing uses for inbound mail.

   Set these in Railway > Variables:

     CLOUDFLARE_API_TOKEN   token with the Email Sending: Edit permission
     CF_ACCOUNT_ID          Cloudflare account id (defaults below)
     LEAD_TO                where leads are delivered
     LEAD_FROM              sender on the verified subdomain
------------------------------------------------------------------- */

const CF_API_TOKEN = process.env.CLOUDFLARE_API_TOKEN || '';
const CF_ACCOUNT_ID = process.env.CF_ACCOUNT_ID || 'a0cd635ecb0fa4d0f7f77824c7777c1d';
const LEAD_TO = process.env.LEAD_TO || 'calebcash4k@gmail.com';
const LEAD_FROM = process.env.LEAD_FROM || 'Cashwright Site <leads@send.cashwrightconstruction.com>';

const MAX_BODY = 20 * 1024;          // 20KB
const RATE_MAX = 5;                  // submissions
const RATE_WINDOW = 10 * 60 * 1000;  // per 10 minutes per IP
const hits = new Map();

function clientIp(req) {
  const f = req.headers['x-forwarded-for'];
  return (f ? String(f).split(',')[0] : req.socket.remoteAddress || '').trim();
}

// read-only check, so a visitor who mistypes the form is never locked out
function rateLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(t => now - t < RATE_WINDOW);
  hits.set(ip, list);
  return list.length >= RATE_MAX;
}

// only counted once a submission actually passes validation
function recordHit(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(t => now - t < RATE_WINDOW);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
}

const esc = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const clean = (s, max) => String(s == null ? '' : s).replace(/[\r\n]+/g, ' ').trim().slice(0, max);

// Cloudflare's REST API does not accept "Name <addr@example.com>" strings.
// Named addresses must be {address, name} objects; plain addresses stay strings.
function addr(value) {
  const v = String(value || '').trim();
  const m = v.match(/^(.*?)\s*<([^>]+)>$/);
  if (m && m[2]) {
    const name = m[1].replace(/^["']|["']$/g, '').trim();
    return name ? { address: m[2].trim(), name } : m[2].trim();
  }
  return v;
}

function jsonRes(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

async function sendLead(lead) {
  if (!CF_API_TOKEN) {
    console.warn('[lead] NO CLOUDFLARE_API_TOKEN SET, lead logged only, not emailed');
    return { sent: false, reason: 'no_api_token' };
  }

  const rows = [
    ['Name', lead.first_name + ' ' + lead.last_name],
    ['Phone', lead.phone],
    ['Email', lead.email],
    ['Address', lead.address],
    ['Service', lead.service],
    ['Timeline', lead.urgency],
    ['Notes', lead.message || '(none)']
  ];

  const html =
    '<h2 style="font-family:sans-serif;margin:0 0 14px">New inspection request</h2>' +
    '<table style="font-family:sans-serif;font-size:15px;border-collapse:collapse">' +
    rows.map(([k, v]) =>
      `<tr><td style="padding:6px 16px 6px 0;color:#666;vertical-align:top"><b>${esc(k)}</b></td>` +
      `<td style="padding:6px 0">${esc(v)}</td></tr>`).join('') +
    '</table>' +
    `<p style="font-family:sans-serif;font-size:13px;color:#888;margin-top:18px">Submitted ${esc(lead.submitted_at)} from cashwrightconstruction.com. Reply to this email to answer the customer directly.</p>`;

  const text = rows.map(([k, v]) => k + ': ' + v).join('\n');

  const url = 'https://api.cloudflare.com/client/v4/accounts/' + CF_ACCOUNT_ID + '/email/sending/send';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    const r = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: { Authorization: 'Bearer ' + CF_API_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: addr(LEAD_TO),
        from: addr(LEAD_FROM),
        reply_to: lead.email,
        subject: `New inspection request: ${lead.first_name} ${lead.last_name}, ${lead.service}`,
        html,
        text
      })
    });

    // NOTE: the Cloudflare v4 API returns HTTP 200 even when the call fails,
    // with success:false and an errors array. Checking r.ok alone is not enough.
    const bodyText = await r.text().catch(() => '');
    let payload = null;
    try { payload = JSON.parse(bodyText); } catch { /* non JSON response */ }

    const failed = !r.ok || (payload && payload.success === false);
    if (failed) {
      const detail = payload && Array.isArray(payload.errors) && payload.errors.length
        ? payload.errors.map(e => `${e.code}: ${e.message}`).join('; ')
        : bodyText.slice(0, 500);
      console.error('[lead] cloudflare send FAILED', r.status, detail);
      return { sent: false, reason: 'cf_' + r.status, detail };
    }

    const id = payload && payload.result
      ? (payload.result.message_id || payload.result.id || '')
      : '';
    console.log('[lead] cloudflare accepted' + (id ? ', message id ' + id : ''));
    return { sent: true, id };
  } catch (e) {
    console.error('[lead] cloudflare send error', e && e.name, e && e.message);
    return { sent: false, reason: 'network' };
  } finally {
    clearTimeout(timer);
  }
}

function handleLead(req, res) {
  const ip = clientIp(req);
  if (rateLimited(ip)) return jsonRes(res, 429, { ok: false, error: 'Too many requests. Please call us instead.' });

  let size = 0;
  const chunks = [];
  req.on('data', c => {
    size += c.length;
    if (size > MAX_BODY) { req.destroy(); return; }
    chunks.push(c);
  });

  req.on('end', async () => {
    let body;
    try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
    catch { return jsonRes(res, 400, { ok: false, error: 'Malformed request.' }); }

    // honeypot: pretend success, drop it
    if (body.company) { console.log('[lead] honeypot triggered, dropped'); return jsonRes(res, 200, { ok: true }); }

    const lead = {
      first_name: clean(body.first_name, 80),
      last_name: clean(body.last_name, 80),
      phone: clean(body.phone, 40),
      email: clean(body.email, 160),
      address: clean(body.address, 240),
      service: clean(body.service, 80),
      urgency: clean(body.urgency, 80),
      message: clean(body.message, 2000),
      submitted_at: new Date().toISOString()
    };

    const missing = ['first_name', 'last_name', 'phone', 'email', 'address', 'service'].filter(k => !lead[k]);
    if (missing.length) return jsonRes(res, 400, { ok: false, error: 'Missing: ' + missing.join(', ') });
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(lead.email)) return jsonRes(res, 400, { ok: false, error: 'Invalid email.' });

    recordHit(ip);

    // log first, so the lead survives any mail failure
    console.log('[lead] ' + JSON.stringify(lead));

    let result = { sent: false, reason: 'error' };
    try { result = await sendLead(lead); }
    catch (e) { console.error('[lead] send threw', e && e.message); }

    // the submission is captured either way, so the visitor sees success
    jsonRes(res, 200, { ok: true, emailed: result.sent });
  });

  req.on('error', () => { if (!res.headersSent) jsonRes(res, 400, { ok: false, error: 'Request error.' }); });
}

const server = http.createServer((req, res) => {
  securityHeaders(res);

  // health check for Railway
  if (req.url === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    return res.end('ok');
  }

  if (req.url === '/api/inspection') {
    if (req.method !== 'POST') {
      res.writeHead(405, { 'Content-Type': 'text/plain', Allow: 'POST' });
      return res.end('Method not allowed');
    }
    return handleLead(req, res);
  }

  let urlPath;
  try {
    urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain' });
    return res.end('Bad request');
  }

  if (urlPath.endsWith('/')) urlPath += 'index.html';

  // resolve and confine to ROOT, blocks ../ traversal
  const filePath = path.resolve(ROOT, '.' + urlPath);
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    return res.end('Forbidden');
  }

  fs.stat(filePath, (err, stat) => {
    // unknown path falls back to the single page
    if (err || !stat.isFile()) return sendFile(res, path.join(ROOT, 'index.html'), 200);
    sendFile(res, filePath, 200, stat);
  });
});

function sendFile(res, filePath, status, stat) {
  const ext = path.extname(filePath).toLowerCase();
  const type = TYPES[ext] || 'application/octet-stream';
  const cache = ext === '.html'
    ? 'public, max-age=0, must-revalidate'
    : 'public, max-age=31536000, immutable';

  res.writeHead(status, {
    'Content-Type': type,
    'Cache-Control': cache,
    ...(stat ? { 'Content-Length': stat.size } : {})
  });

  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain' });
    res.end('Server error');
  });
  stream.pipe(res);
}

server.listen(PORT, '0.0.0.0', () => {
  console.log('Cashwright site listening on ' + PORT);
});

// let Railway restart cleanly
process.on('SIGTERM', () => server.close(() => process.exit(0)));
process.on('SIGINT', () => server.close(() => process.exit(0)));
