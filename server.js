import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import pg from 'pg';
import nodemailer from 'nodemailer';
import net from 'net';
import tls from 'tls';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.use(cors());
app.use(express.json({ limit: '25mb' })); // 25mb: quote emails carry the full PDF as base64 (~1.37x binary size)

// Prefer the platform-standard PORT (Render/Railway/Fly inject this);
// PROXY_PORT remains for local setups that used it.
const PORT = process.env.PORT || process.env.PROXY_PORT || 3001;

const CT_CONFIG = {
  sandbox: {
    baseUrl: 'https://8031691-sb1.restlets.api.netsuite.com/app/site/hosting/restlet.nl',
    realm: '8031691_SB1',
  },
  production: {
    baseUrl: 'https://8031691.restlets.api.netsuite.com/app/site/hosting/restlet.nl',
    realm: '8031691',
  },
};

function getCredentials() {
  return {
    consumerKey: process.env.CT_CONSUMER_KEY || '',
    consumerSecret: process.env.CT_CONSUMER_SECRET || '',
    tokenId: process.env.CT_TOKEN_ID || '',
    tokenSecret: process.env.CT_TOKEN_SECRET || '',
    customerId: process.env.CT_CUSTOMER_ID || '',
    customerToken: process.env.CT_CUSTOMER_TOKEN || '',
    environment: process.env.CT_ENVIRONMENT || 'production',
  };
}

const GT_CONFIG = {
  qa: {
    baseUrl: 'https://api-qa.grtouchette.com/GTAPIPOS/v1',
  },
  production: {
    baseUrl: 'https://api.grtouchette.com/GTAPIPOS/v1',
  },
};

function getGTCredentials() {
  return {
    b2bId: (process.env.GT_B2B_ID || '').trim(),
    secretKey: (process.env.GT_SECRET_KEY || '').trim(),
    soldTo_id: (process.env.GT_SOLD_TO_ID || '').trim(),
    soldTo_key: (process.env.GT_SOLD_TO_KEY || '').trim(),
    environment: (process.env.GT_ENVIRONMENT || 'qa').trim().toLowerCase(),
  };
}

/**
 * Generate Groupe Touchette Signature & Timestamp
 * Signature = Base64(HMAC_SHA256(Base64Decode(secretKey), `${b2bId}_${UtcNow}_${soldTo_id}_${soldTo_key}_${b2bId}`))
 */
function generateGTSignature(creds) {
  const now = new Date();
  // Format: yyyy-MM-ddTHH:mm:ss.SSS (ISO string without trailing Z)
  const utcNow = now.toISOString().slice(0, 23);
  const plainText = `${creds.b2bId}_${utcNow}_${creds.soldTo_id}_${creds.soldTo_key}_${creds.b2bId}`;
  const keyBuffer = Buffer.from(creds.secretKey, 'base64');
  const signature = crypto
    .createHmac('sha256', keyBuffer)
    .update(plainText)
    .digest('base64');

  return { utcNow, signature };
}

/**
 * Resolve the NetSuite account/endpoint for the configured environment.
 * The account ID is read from CT_ACCOUNT_ID (defaults to 8031691) so it can be
 * corrected without editing code.
 */
function getAccountConfig(environment) {
  const accountId = (process.env.CT_ACCOUNT_ID || '8031691').trim();
  const isSandbox = environment === 'sandbox';
  const baseUrl = `https://${accountId}${isSandbox ? '-sb1' : ''}.restlets.api.netsuite.com/app/site/hosting/restlet.nl`;
  const realm = isSandbox ? `${accountId}_SB1` : accountId;
  return { baseUrl, realm, accountId };
}

// === CLOUD SYNC — SHARED DATA ACROSS DEVICES ================================
// What lives where:
//   - Canada Tire's synced catalog stays in each browser (it is reproducible
//     with the Sync button), so it is never uploaded.
//   - Everything the user creates or edits — manual tires (Star Tires,
//     Convenient, CSV imports, added tires), price/sale overrides on synced
//     tires, deleted-tire tombstones, and the warehouse list — is stored here
//     and shared with every device.
//
// Storage backend: Postgres when DATABASE_URL is set (required on Render's
// free tier, whose filesystem is ephemeral and wiped on every restart or
// redeploy). A local JSON file is used only as a development fallback.
const store = (() => {
  const file = path.join(__dirname, 'sync-state.json');
  const readFileFallback = () => {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
  };
  const writeFileFallback = (data) => {
    try { fs.writeFileSync(file, JSON.stringify(data, null, 2)); } catch {}
  };

  const dbUrl = process.env.DATABASE_URL;
  if (dbUrl) {
    const pool = new pg.Pool({
      connectionString: dbUrl,
      connectionTimeoutMillis: 10000,
      ssl: /localhost|127\.0\.0\.1/.test(dbUrl) ? false : { rejectUnauthorized: false },
    });
    pool.query(`CREATE TABLE IF NOT EXISTS sync_state (
      id integer PRIMARY KEY,
      data jsonb NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    )`).catch(err => console.error('sync_state table init failed (falling back to sync-state.json):', err.message));
    return {
      kind: 'postgres',
      async read() {
        try {
          const r = await pool.query('SELECT data FROM sync_state WHERE id = 1');
          if (r.rows[0]?.data) return r.rows[0].data;
        } catch (err) {
          console.warn('Postgres read failed, falling back to sync-state.json:', err.message);
        }
        return readFileFallback();
      },
      async write(data) {
        try {
          await pool.query(
            `INSERT INTO sync_state (id, data, updated_at) VALUES (1, $1, now())
             ON CONFLICT (id) DO UPDATE SET data = $1, updated_at = now()`,
            [JSON.stringify(data)]
          );
        } catch (err) {
          console.warn('Postgres write failed, saving locally to sync-state.json:', err.message);
        }
        writeFileFallback(data);
      },
      async ping() {
        try {
          await pool.query('SELECT 1');
          return true;
        } catch {
          return false;
        }
      },
    };
  }
  return {
    kind: 'file',
    async read() {
      return readFileFallback();
    },
    async write(data) { writeFileFallback(data); },
    async ping() { return true; },
  };
})();

// Light guard for the sync endpoints. Defaults make local dev zero-config;
// set APP_SYNC_KEY in production to a random string to lock them down.
const SYNC_KEY = process.env.APP_SYNC_KEY || 'quickrev-app';

function requireSyncKey(req, res, next) {
  if ((req.get('x-sync-key') || '') !== SYNC_KEY) {
    return res.status(401).json({ success: false, error: 'Invalid sync key.' });
  }
  next();
}

const EMPTY_SYNC = { manualTires: [], overrides: {}, deletedKeys: [], warehouseLocations: [], customDistributors: [], installServiceRates: {}, quoteHistory: [], customers: {}, fitments: [] };

// === QUOTE HISTORY ===
// Every generated quote is saved (items, totals, options, customer) so past
// quotes can be reopened, duplicated, and re-emailed from any device. Stored
// in the same Postgres/JSON store as the rest of the shared data.
app.get('/api/quote-history', requireSyncKey, async (req, res) => {
  try {
    const data = await store.read();
    res.json({ success: true, quotes: (data && Array.isArray(data.quoteHistory)) ? data.quoteHistory : [] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/quote-history', requireSyncKey, async (req, res) => {
  try {
    const quote = req.body || {};
    if (!quote.id) return res.status(400).json({ success: false, error: 'Missing quote id.' });
    const data = (await store.read()) || { ...EMPTY_SYNC };
    const history = Array.isArray(data.quoteHistory) ? data.quoteHistory : [];
    const idx = history.findIndex(q => q.id === quote.id);
    if (idx >= 0) history[idx] = quote; else history.unshift(quote);
    // Keep the most recent 200 quotes so the store never grows unbounded.
    data.quoteHistory = history.slice(0, 200);
    await store.write(data);
    res.json({ success: true, quotes: data.quoteHistory });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/quote-history/:id', requireSyncKey, async (req, res) => {
  try {
    const data = (await store.read()) || { ...EMPTY_SYNC };
    data.quoteHistory = (Array.isArray(data.quoteHistory) ? data.quoteHistory : []).filter(q => q.id !== req.params.id);
    await store.write(data);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// === CUSTOMER RECORDS ===
// Per-customer notes, contact details, and Calendly-derived info (vehicle,
// address, phone). Keyed by lowercase email-or-name so they merge with the
// history aggregation on the client.
app.get('/api/customers', requireSyncKey, async (req, res) => {
  try {
    const data = await store.read();
    res.json({ success: true, customers: (data && data.customers && typeof data.customers === 'object') ? data.customers : {} });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.put('/api/customers/:key', requireSyncKey, async (req, res) => {
  try {
    const key = String(req.params.key || '').toLowerCase().trim();
    if (!key) return res.status(400).json({ success: false, error: 'Missing customer key.' });
    const patch = req.body || {};
    const data = (await store.read()) || { ...EMPTY_SYNC };
    const customers = (data.customers && typeof data.customers === 'object') ? data.customers : {};
    const existing = customers[key] || {};
    customers[key] = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    data.customers = customers;
    await store.write(data);
    res.json({ success: true, customer: customers[key] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// === CALENDLY SYNC ===
// Pulls scheduled events + invitee Q&A from the Calendly API (personal access
// token in CALENDLY_TOKEN) and enriches customer records with vehicle,
// address, phone, and email details — the same parsing approach as the
// QuickRev messaging app. Merges by email (or name) into /api/customers.
function parseCalendlyAnswers(qas) {
  const out = { vehicle: '', tireSize: '', address: '', phone: '' };
  const textOf = (a) => String((a && (a.answer || a.value)) || '').trim();
  const labelOf = (a) => String((a && (a.question || a.label)) || '').toLowerCase();
  const joined = qas.map(textOf).join(' | ');
  for (const a of qas) {
    const label = labelOf(a);
    const text = textOf(a);
    if (!text) continue;
    if (!out.tireSize && /tire.*(size|width)|rim|wheel size/.test(label)) {
      const m = text.match(/\b\d{3}\s*[/ ]\s*\d{2}\s*[/ ]\s*\d{2}\b/) || text.match(/\b(\d{2}(?:\.\d)?)[xX\s]+(\d{1,2}(?:\.\d)?)\b/);
      if (m) out.tireSize = m[0];
    }
    if (!out.vehicle && /(vehicle|car|make|model|year of|what.*driving)/.test(label)) out.vehicle = text;
    if (!out.address && /(address|street|where.*(deliver|install)|city)/.test(label) && /\d|\b(st|street|ave|avenue|rd|road|dr|drive|cres|court|blvd|lane|way|unit)\b/i.test(text)) out.address = text;
    if (!out.phone && /(phone|mobile|cell|contact number)/.test(label)) out.phone = text.replace(/[^0-9+()\-\s]/g, '').trim();
  }
  // Free-text fallback for vehicles: year + make/model pattern.
  if (!out.vehicle) {
    const m = joined.match(/\b(19|20)\d{2}\s+[A-Za-z][A-Za-z0-9]*(?:\s+[A-Za-z0-9]+){0,3}/);
    if (m) out.vehicle = m[0];
  }
  return out;
}

app.post('/api/calendly-sync', requireSyncKey, async (req, res) => {
  const token = process.env.CALENDLY_TOKEN;
  if (!token) {
    return res.status(501).json({ success: false, error: 'CALENDLY_TOKEN is not set on the server. Add it in the Render environment settings (Calendly → Integrations → API & Webhooks → Personal access token), then redeploy.' });
  }
  const headers = { Authorization: `Bearer ${token}` };
  const H = (u) => fetch(u, { headers });
  try {
    const me = await (await H('https://api.calendly.com/users/me')).json();
    if (!me || !me.resource) return res.status(502).json({ success: false, error: 'Calendly rejected the token.', detail: me });
    const userUri = me.resource.uri;
    // Page through the most recent scheduled events (invitees only — completed or active).
    const events = [];
    let eventsUrl = `https://api.calendly.com/scheduled_events?user=${encodeURIComponent(userUri)}&count=100&sort=start_time:desc`;
    for (let page = 0; page < 5 && eventsUrl; page++) {
      const r = await (await H(eventsUrl)).json();
      events.push(...(r.collection || []));
      eventsUrl = r.pagination && r.pagination.next_page_url;
    }
    const data = (await store.read()) || { ...EMPTY_SYNC };
    const customers = (data.customers && typeof data.customers === 'object') ? data.customers : {};
    let fetched = 0, updated = 0;
    for (const ev of events) {
      if (ev.status === 'canceled') continue;
      const invRes = await (await H(`${ev.uri}/invitees`)).json();
      for (const inv of (invRes.collection || [])) {
        fetched++;
        const email = String(inv.email || '').toLowerCase().trim();
        const name = String(inv.name || '').trim();
        const key = email || name.toLowerCase();
        if (!key) continue;
        const parsed = parseCalendlyAnswers(inv.questions_and_answers || []);
        const rec = customers[key] || {};
        customers[key] = {
          ...rec,
          key,
          name: name || rec.name || '',
          email: email || rec.email || '',
          phone: parsed.phone || rec.phone || '',
          vehicle: parsed.vehicle || rec.vehicle || '',
          tireSize: parsed.tireSize || rec.tireSize || '',
          address: parsed.address || rec.address || '',
          calendlyEvent: ev.name || rec.calendlyEvent || '',
          calendlyEventTime: ev.start_time || rec.calendlyEventTime || '',
          calendlySyncedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        updated++;
      }
    }
    data.customers = customers;
    await store.write(data);
    res.json({ success: true, events: events.length, invitees: fetched, customersUpdated: updated });
  } catch (err) {
    console.error('calendly-sync failed:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// === SEND QUOTE EMAIL (server-side, PDF attached) ===
// Sends via the shop's own mailbox using Titan SMTP (smtp.titan.email:465,
// SSL) when EMAIL_USER + EMAIL_PASSWORD are set. Falls back to Resend's API
// if RESEND_API_KEY is present instead (alternative provider). The PDF
// arrives as a real attachment — no manual download/drag-and-drop needed.
app.post('/api/send-quote-email', requireSyncKey, async (req, res) => {
  const { to, subject, html, text, pdfBase64, filename } = req.body || {};
  if (!to || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) {
    return res.status(400).json({ success: false, error: 'A valid customer email address is required.' });
  }
  if (!pdfBase64) return res.status(400).json({ success: false, error: 'Missing PDF attachment.' });

  const emailUser = process.env.EMAIL_USER;
  const emailPass = process.env.EMAIL_PASSWORD;
  const resendKey = process.env.RESEND_API_KEY;
  const fromName = process.env.QUOTE_EMAIL_FROM_NAME || 'QuickRev Quotes';
  // QUOTE_EMAIL_FROM may be a bare address or a full "Name <addr>" string —
  // use it verbatim when it already contains the display-name form.
  const rawFrom = process.env.QUOTE_EMAIL_FROM || emailUser || 'quotes@quickrev.ca';
  const fromHeader = rawFrom.includes('<') ? rawFrom : `${fromName} <${rawFrom}>`;

  // Preferred provider: Resend API (no SMTP connection to stall on — the
  // reliable path from cloud hosts). Takes priority over Titan SMTP whenever
  // RESEND_API_KEY is set.
  if (resendKey) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: fromHeader,
          to: [to],
          subject: subject || 'Your QuickRev Quote',
          html: html || '<p>Please find your quote attached.</p>',
          attachments: [{ filename: filename || 'QuickRev-Quote.pdf', content: pdfBase64 }],
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        console.error('Resend send failed:', response.status, result);
        return res.status(response.status).json({ success: false, error: result.message || `Resend error (HTTP ${response.status})` });
      }
      console.log(`Quote email sent via Resend to ${to} (${result.id})`);
      return res.json({ success: true, id: result.id, provider: 'resend' });
    } catch (err) {
      console.error('send-quote-email failed:', err.message);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  if (!emailUser || !emailPass) {
    return res.status(501).json({
      success: false,
      error: 'Email sending is not configured on the server. Add RESEND_API_KEY (preferred) or EMAIL_USER + EMAIL_PASSWORD (Titan mailbox credentials) in the Render environment settings, then redeploy.',
    });
  }

  // Titan SMTP (also works for any standard SMTP provider by overriding the
  // EMAIL_HOST/EMAIL_PORT env vars). Titan stalls most connections from
  // datacenter IPs — sessions hang far beyond nodemailer's soft timeouts —
  // so each attempt is wrapped in a hard 20s timer and abandoned at the
  // socket level. The port order is 587 first (STARTTLS, more likely to
  // complete), then 465. Overall budget: ~45s, inside Render's limits.
  const host = process.env.EMAIL_HOST || 'smtp.titan.email';
  const ports = process.env.EMAIL_PORT
    ? [Number(process.env.EMAIL_PORT), Number(process.env.EMAIL_PORT)]
    : [587, 465, 587, 465];
  let lastErr = null;
  for (const port of ports) {
    try {
      const result = await Promise.race([
        (async () => {
          const transporter = nodemailer.createTransport({
            host,
            port,
            secure: port === 465,
            auth: { user: emailUser, pass: emailPass },
            connectionTimeoutMillis: 8000,
            greetingTimeout: 8000,
            socketTimeout: 10000,
          });
          const info = await transporter.sendMail({
            from: `"${fromName}" <${fromAddr}>`,
            to,
            subject: subject || 'Your QuickRev Quote',
            text: text || (html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''),
            html: html || '<p>Please find your quote attached.</p>',
            attachments: [{
              filename: filename || 'QuickRev-Quote.pdf',
              content: Buffer.from(pdfBase64, 'base64'),
              contentType: 'application/pdf',
            }],
          });
          return info;
        })(),
        new Promise((_, rej) => setTimeout(() => rej(new Error(`Hard timeout after 20s on ${host}:${port}`)), 20000)),
      ]);
      console.log(`Quote email sent via ${host}:${port} to ${to} (${result.messageId})`);
      return res.json({ success: true, id: result.messageId, provider: `${host}:${port}` });
    } catch (err) {
      console.error(`SMTP send failed via ${host}:${port}:`, err.message);
      lastErr = err;
      if (/timeout|ETIMEDOUT|ECONN|socket/i.test(err.message)) continue; // try the next port/attempt
      break; // auth/rejection errors won't improve on retry
    }
  }
  const blocked = /timeout|ETIMEDOUT|ECONNREFUSED|EHOSTUNREACH/i.test(lastErr && lastErr.message || '');
  res.status(blocked ? 504 : 502).json({
    success: false,
    error: blocked
      ? `Could not reach ${host} from the server (ports 465 and 587 both stalled). Titan is likely throttling connections from Render's datacenter IPs. The reliable fix is a free SMTP relay (SMTP2GO or Resend) which still sends from info@quickrev.ca — set EMAIL_HOST/EMAIL_PORT on Render to the relay's values.`
      : `Mail server rejected the send: ${lastErr && lastErr.message}`,
  });
});

// Pull the shared data (the app calls this on load).
app.get('/api/sync-data', requireSyncKey, async (req, res) => {
  try {
    const data = await store.read();
    res.json({ success: true, data: data || EMPTY_SYNC, storage: store.kind });
  } catch (err) {
    console.error('sync-data read failed:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Push the shared data (the app calls this after every local change,
// debounced). The server reconciles deletions: a tombstone key is kept only
// while the key is absent from the incoming manual tires, so a tire that is
// re-added stops being filtered out on every device.
app.put('/api/sync-data', requireSyncKey, async (req, res) => {
  const body = req.body || {};
  const manualTires = Array.isArray(body.manualTires) ? body.manualTires : [];
  const overrides = body.overrides && typeof body.overrides === 'object' ? body.overrides : {};
  const deletedKeys = Array.isArray(body.deletedKeys) ? body.deletedKeys : [];
  const warehouseLocations = Array.isArray(body.warehouseLocations) ? body.warehouseLocations : [];
  const customDistributors = Array.isArray(body.customDistributors) ? body.customDistributors : [];
  const installServiceRates = body.installServiceRates && typeof body.installServiceRates === 'object' ? body.installServiceRates : null;
  const fitments = Array.isArray(body.fitments) ? body.fitments : null;
  try {
    const prev = (await store.read()) || EMPTY_SYNC;

    // Merge manual tires by sync key (union, newest updatedAt wins) rather than
    // wholesale-replacing the stored list. A cold-starting client can upload an
    // empty catalog before its pulled data has landed; merging keeps everyone's
    // shared manual tires intact when that happens, so previously-added items
    // don't vanish from other devices / the online app.
    const byKey = new Map();
    for (const t of (Array.isArray(prev.manualTires) ? prev.manualTires : [])) {
      if (t && t.syncKey) byKey.set(t.syncKey, t);
    }
    for (const t of manualTires) {
      if (!t || !t.syncKey) continue;
      const ex = byKey.get(t.syncKey);
      if (!ex || (t.updatedAt || '') >= (ex.updatedAt || '')) byKey.set(t.syncKey, t);
    }

    // Tombstones mark tires deliberately deleted. A stored tombstone is kept
    // only while its key is still missing (re-adding a tire stops it being
    // filtered out on every device); an incoming tombstone removes the merged
    // tire so a deliberate delete stays gone.
    const prevDeleted = new Set(Array.isArray(prev.deletedKeys) ? prev.deletedKeys : []);
    const incomingKeys = new Set(manualTires.map(t => t && t.syncKey).filter(Boolean));
    for (const k of deletedKeys) if (k && !incomingKeys.has(k)) prevDeleted.add(k);
    for (const k of [...prevDeleted]) if (incomingKeys.has(k)) prevDeleted.delete(k);

    const mergedManual = [...byKey.values()].filter(t => !prevDeleted.has(t.syncKey));

    // Install-service rates: union-merge per vehicle type. A device that
    // doesn't send rates (or sends none) never erases the shared ones — a
    // rate is only removed when the sender explicitly sends null for it.
    const mergedRates = { ...((prev && prev.installServiceRates) || {}) };
    if (installServiceRates) {
      for (const [k, v] of Object.entries(installServiceRates)) {
        if (v == null) delete mergedRates[k];
        else mergedRates[k] = v;
      }
    }

    await store.write({
      manualTires: mergedManual,
      overrides,
      deletedKeys: [...prevDeleted].slice(-500),
      warehouseLocations,
      customDistributors,
      installServiceRates: mergedRates,
      // Quote history lives only in its own endpoints — never let a catalog
      // sync push (which doesn't carry it) overwrite it.
      quoteHistory: (prev && Array.isArray(prev.quoteHistory)) ? prev.quoteHistory : [],
      customers: (prev && prev.customers && typeof prev.customers === 'object') ? prev.customers : {},
      // Fitment DB is client-merged (union by vehicle+rim); server keeps the
      // incoming list as-is, or preserves the previous one when absent.
      fitments: fitments || ((prev && Array.isArray(prev.fitments)) ? prev.fitments : []),
    });
    res.json({ success: true, storage: store.kind });
  } catch (err) {
    console.error('sync-data write failed:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// One-time restore: replace the shared store with a full backup payload
// (used when migrating to a fresh database). Refuses partial payloads so a
// bad curl can't wipe a live store. Lock behind a separate env key.
app.post('/api/restore-store', async (req, res) => {
  const key = process.env.RESTORE_KEY || '';
  if (!key || (req.get('x-restore-key') || '') !== key) {
    return res.status(401).json({ success: false, error: 'Invalid restore key.' });
  }
  const payload = req.body || {};
  if (!Array.isArray(payload.manualTires) || typeof payload.overrides !== 'object' || payload.overrides === null) {
    return res.status(400).json({ success: false, error: 'Payload does not look like a full backup (manualTires + overrides required).' });
  }
  try {
    await store.write(payload);
    const check = await store.read();
    res.json({ success: true, storage: store.kind, manualTires: (check.manualTires || []).length, quotes: (check.quoteHistory || []).length, customers: Object.keys(check.customers || {}).length });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * Generate OAuth 1.0 signature for NetSuite TBA
 * Try WITHOUT realm in signature to see if error changes
 */
function generateOAuthAuth(method, baseUrl, script, deploy, creds) {
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const nonce = crypto.randomBytes(16).toString('hex');
  const env = getAccountConfig(creds.environment);

  const url = new URL(baseUrl);
  url.searchParams.set('script', script);
  url.searchParams.set('deploy', deploy);
  const fullUrl = url.toString();

  // Parameters WITHOUT realm in signature
  const allParams = {
    deploy: deploy,
    oauth_consumer_key: creds.consumerKey,
    oauth_nonce: nonce,
    oauth_signature_method: 'HMAC-SHA256',
    oauth_timestamp: timestamp,
    oauth_token: creds.tokenId,
    oauth_version: '1.0',
    script: script,
  };

  const paramString = Object.keys(allParams)
    .sort()
    .map(key => `${encodeURIComponent(key)}=${encodeURIComponent(allParams[key])}`)
    .join('&');

  const baseString = [
    method.toUpperCase(),
    encodeURIComponent(baseUrl),
    encodeURIComponent(paramString),
  ].join('&');

  const signingKey = `${encodeURIComponent(creds.consumerSecret)}&${encodeURIComponent(creds.tokenSecret)}`;
  const signature = crypto.createHmac('sha256', signingKey).update(baseString).digest('base64');

  console.log('=== OAuth Debug ===');
  console.log('Base URL (no query):', baseUrl);
  console.log('Full URL:', fullUrl);
  console.log('Base String:', baseString);
  console.log('Signing Key:', signingKey.substring(0, 20) + '...');
  console.log('Signature:', signature.substring(0, 30) + '...');

  const authParams = {
    realm: env.realm,
    oauth_consumer_key: creds.consumerKey,
    oauth_token: creds.tokenId,
    oauth_signature_method: 'HMAC-SHA256',
    oauth_timestamp: timestamp,
    oauth_nonce: nonce,
    oauth_version: '1.0',
    oauth_signature: signature,
  };

  const authHeader = 'OAuth ' + Object.entries(authParams)
    .map(([k, v]) => `${k}="${v}"`)
    .join(', ');

  return { fullUrl, authHeader };
}

// === HEALTH CHECK ===
app.get('/api/health', async (req, res) => {
  const creds = getCredentials();
  const gtCreds = getGTCredentials();
  const missing = [];
  if (!creds.consumerKey) missing.push('CT_CONSUMER_KEY');
  if (!creds.consumerSecret) missing.push('CT_CONSUMER_SECRET');
  if (!creds.tokenId) missing.push('CT_TOKEN_ID');
  if (!creds.tokenSecret) missing.push('CT_TOKEN_SECRET');
  if (!creds.customerId) missing.push('CT_CUSTOMER_ID');
  if (!creds.customerToken) missing.push('CT_CUSTOMER_TOKEN');

  const gtMissing = [];
  if (!gtCreds.b2bId) gtMissing.push('GT_B2B_ID');
  if (!gtCreds.secretKey) gtMissing.push('GT_SECRET_KEY');
  if (!gtCreds.soldTo_id) gtMissing.push('GT_SOLD_TO_ID');
  if (!gtCreds.soldTo_key) gtMissing.push('GT_SOLD_TO_KEY');

  const catKey = process.env.CAT_API_KEY || '';

  let storageOk = null;
  if (store.kind === 'postgres') {
    try {
      storageOk = await store.ping() === true;
    } catch {
      storageOk = false;
    }
  }

  res.json({
    status: missing.length === 0 ? 'ok' : 'missing_credentials',
    missing,
    environment: creds.environment,
    accountId: getAccountConfig(creds.environment).accountId,
    storage: store.kind,
    storageOk,
    gtStatus: gtMissing.length === 0 ? 'ok' : 'missing_credentials',
    gtMissing,
    gtEnvironment: gtCreds.environment,
    catStatus: catKey ? 'ok' : 'missing_credentials',
    catConfigured: !!catKey,
  });
});

// === TEST: Simple GET to check if API is reachable ===
app.get('/api/canada-tire/test', async (req, res) => {
  const creds = getCredentials();
  const env = getAccountConfig(creds.environment);

  // Try a simple GET request to the base URL to see if we get a different error
  try {
    const response = await fetch(env.baseUrl, { method: 'GET' });
    const text = await response.text();
    res.json({ status: response.status, body: text.substring(0, 200) });
  } catch (error) {
    res.json({ error: error.message });
  }
});

// === PRODUCT SEARCH ===
app.post('/api/canada-tire/search', async (req, res) => {
  const creds = getCredentials();

  if (!creds.consumerKey || !creds.consumerSecret || !creds.tokenId || !creds.tokenSecret) {
    return res.status(400).json({
      success: false,
      error: { code: 400, errorMsg: 'Canada Tire API credentials not configured. Check your .env file.' },
    });
  }

  const env = getAccountConfig(creds.environment);

  const { width, rimSize, aspectRatio, size, brand, isWinter, location, page } = req.body;

  console.log('=== Search Request ===');
  console.log('Filters:', { width, rimSize, aspectRatio, size, brand, isWinter, location, page });

  const requestBody = {
    customerId: creds.customerId,
    customerToken: creds.customerToken,
    filters: {
      ...(width !== undefined && { width: Number(width) }),
      ...(rimSize !== undefined && { rimSize: Number(rimSize) }),
      ...(aspectRatio !== undefined && { aspectRatio: Number(aspectRatio) }),
      ...(size && { size: size.replace(/\//g, '') }),
      ...(brand && { brand }),
      ...(isWinter !== undefined && { isWinter: Boolean(isWinter) }),
      ...(location && { location }),
      partNumber: [],
      searchKey: '',
      ...(page && { page: Number(page) }),
    },
  };

  console.log('Request Body:', JSON.stringify(requestBody, null, 2));

  try {
    // Canada Tire's gateway intermittently rejects bursts of requests with
    // 403 INVALID_LOGIN_ATTEMPT / 429 / 5xx, then recovers after tens of
    // seconds of quiet. Retry with a growing cool-down so a throttled sync
    // self-heals instead of erroring. Each attempt uses a FRESH OAuth
    // signature — the nonce/timestamp must be unique per request.
    const MAX_ATTEMPTS = 4;
    const BACKOFF_MS = [10000, 30000, 60000]; // waits before attempts 2, 3, 4
    let response;
    let attempt = 0;
    while (attempt < MAX_ATTEMPTS) {
      const { fullUrl, authHeader } = generateOAuthAuth(
        'POST',
        env.baseUrl,
        'customscript_item_search_rl',
        'customdeploy_item_search_rl',
        creds
      );
      console.log('Auth Header (first 150 chars):', authHeader.substring(0, 150) + '...');

      response = await fetch(fullUrl, {
        method: 'POST',
        headers: {
          'Authorization': authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      });

      console.log(`Response Status (attempt ${attempt + 1}):`, response.status);

      const transient = response.status === 403 || response.status === 429 || response.status >= 500;
      if (!transient) break;

      attempt++;
      if (attempt >= MAX_ATTEMPTS) break;
      const delay = BACKOFF_MS[attempt - 1] || 60000;
      console.log(`Canada Tire gateway throttling (HTTP ${response.status}) — retrying in ${delay / 1000}s`);
      await new Promise(r => setTimeout(r, delay));
    }

    const responseText = await response.text();
    console.log('Response Body:', responseText.substring(0, 500));

    let data;
    try {
      data = JSON.parse(responseText);
    } catch {
      data = {};
    }

    // Forward NetSuite's HTTP status and a readable error message
    if (!response.ok) {
      return res.status(response.status).json({
        success: false,
        error: {
          code: data?.error?.code || response.status,
          message: data?.error?.message || data?.error?.errorMsg || responseText.substring(0, 300),
        },
      });
    }

    res.json(data);
  } catch (error) {
    console.error('Fetch Error:', error.message);
    res.status(500).json({
      success: false,
      error: { code: 500, errorMsg: error.message },
    });
  }
});

// === WAREHOUSE LOCATIONS ===
// Runs one broad catalog search and returns the distinct warehouse/location
// names found in inventory, so the app can offer a warehouse dropdown.
app.get('/api/canada-tire/locations', async (req, res) => {
  const creds = getCredentials();
  const env = getAccountConfig(creds.environment);

  const requestBody = {
    customerId: creds.customerId,
    customerToken: creds.customerToken,
    filters: { partNumber: [], searchKey: '' },
  };

  try {
    const { fullUrl, authHeader } = generateOAuthAuth(
      'POST',
      env.baseUrl,
      'customscript_item_search_rl',
      'customdeploy_item_search_rl',
      creds
    );
    const response = await fetch(fullUrl, {
      method: 'POST',
      headers: { 'Authorization': authHeader, 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
    });
    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        success: false,
        error: { code: data?.error?.code || response.status, message: data?.error?.message || data?.error?.errorMsg },
      });
    }

    const locations = [...new Set(
      (data.data || [])
        .flatMap(item => (item.inventory || []).map(loc => loc.location))
        .filter(Boolean)
    )].sort();

    res.json({ success: true, locations });
  } catch (error) {
    res.status(500).json({ success: false, error: { code: 500, errorMsg: error.message } });
  }
});

// === USER SHIP-TO SEARCH ===
app.post('/api/canada-tire/shipto', async (req, res) => {
  const creds = getCredentials();
  const env = getAccountConfig(creds.environment);

  const requestBody = {
    customerId: creds.customerId,
    customerToken: creds.customerToken,
  };

  const { fullUrl, authHeader } = generateOAuthAuth(
    'POST',
    env.baseUrl,
    'customscript_get_cust_addr_rl',
    'customdeploy_get_cust_addr_rl',
    creds
  );

  try {
    const response = await fetch(fullUrl, {
      method: 'POST',
      headers: { 'Authorization': authHeader, 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
    });
    const data = await response.json();
    res.json(data);
  } catch (error) {
    res.status(500).json({ success: false, error: { code: 500, errorMsg: error.message } });
  }
});

// ============================================================
// GROUPE TOUCHETTE (DT TIRE) REST API ENDPOINTS
// ============================================================

/**
 * Universal dispatcher for Groupe Touchette services:
 * - TireInquiry
 * - WheelInquiry
 * - PlaceOrder
 * - OrderStatus
 */
async function callGroupeTouchetteService(service, reqBody, language = 'en') {
  const creds = getGTCredentials();
  const missing = [];
  if (!creds.b2bId) missing.push('GT_B2B_ID');
  if (!creds.secretKey) missing.push('GT_SECRET_KEY');
  if (!creds.soldTo_id) missing.push('GT_SOLD_TO_ID');
  if (!creds.soldTo_key) missing.push('GT_SOLD_TO_KEY');

  if (missing.length > 0) {
    return {
      success: false,
      isConfigError: true,
      error: `Missing Groupe Touchette credentials: ${missing.join(', ')}. Please configure them in your .env file.`,
      missingFields: missing,
    };
  }

  const env = GT_CONFIG[creds.environment] || GT_CONFIG.qa;
  const { utcNow, signature } = generateGTSignature(creds);

  // Format: {baseURL}/{service}/{b2bId}/{language}/{UtcNow}
  const endpointUrl = `${env.baseUrl}/${service}/${encodeURIComponent(creds.b2bId)}/${language}/${encodeURIComponent(utcNow)}`;

  // Construct payload conforming to Touchette specs
  const payload = {
    signature,
    soldTo: {
      id: creds.soldTo_id,
      key: creds.soldTo_key,
    },
    ...reqBody,
  };

  try {
    const response = await fetch(endpointUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const responseText = await response.text();
    let data;
    try {
      data = JSON.parse(responseText);
    } catch {
      data = { errorCode: `HTTP_${response.status}`, message: responseText };
    }

    return {
      success: response.ok && (!data.errorCode || data.errorCode === ''),
      status: response.status,
      data,
    };
  } catch (err) {
    return {
      success: false,
      error: err.message,
    };
  }
}

// 1. TireInquiry (Real-time live tire lookup with pricing & ETA)
app.post('/api/touchette/tires', async (req, res) => {
  const { product = [], rqmtCode = [], language = 'en' } = req.body;
  // Default rqmtCodes: 001:E (ETA) and 002:X (Pricing) if not explicitly supplied
  const finalRqmtCodes = rqmtCode.length > 0 ? rqmtCode : [
    { key: '001', value: 'E' },
    { key: '002', value: 'X' },
  ];

  const result = await callGroupeTouchetteService('TireInquiry', {
    rqmtCode: finalRqmtCodes,
    product,
  }, language);

  res.status(result.isConfigError ? 400 : (result.status || 200)).json(result);
});

// 2. WheelInquiry (Real-time live wheel lookup)
app.post('/api/touchette/wheels', async (req, res) => {
  const { product = [], rqmtCode = [], language = 'en' } = req.body;
  const finalRqmtCodes = rqmtCode.length > 0 ? rqmtCode : [
    { key: '001', value: 'E' },
    { key: '002', value: 'X' },
  ];

  const result = await callGroupeTouchetteService('WheelInquiry', {
    rqmtCode: finalRqmtCodes,
    product,
  }, language);

  res.status(result.isConfigError ? 400 : (result.status || 200)).json(result);
});

// 3. PlaceOrder (Submit purchase order directly to DT Tire)
app.post('/api/touchette/order/place', async (req, res) => {
  const { product = [], purchaseOrder = '', rqmtCode = [], language = 'en' } = req.body;
  const result = await callGroupeTouchetteService('PlaceOrder', {
    purchaseOrder,
    rqmtCode, // e.g. [{ key: 'PU', value: 'N' }]
    product,
  }, language);

  res.status(result.isConfigError ? 400 : (result.status || 200)).json(result);
});

// 4. OrderStatus (Track orders: recent list or specific orderNumber)
app.post('/api/touchette/order/status', async (req, res) => {
  const { order = [], language = 'en' } = req.body;
  const result = await callGroupeTouchetteService('OrderStatus', {
    order,
  }, language);

  res.status(result.isConfigError ? 400 : (result.status || 200)).json(result);
});

// ============================================================
// CONVENIENT AUTO & TIRE (CAT) WHOLESALE CLIENT API (v1)
// Cloudflare Workers Base URL: https://cat-wholesale.cathalifax.workers.dev/api/v1
// Auth: Authorization: Bearer <CAT_API_KEY>
// Limit: 60 req/min
// ============================================================
const CAT_BASE_URL = process.env.CAT_BASE_URL || 'https://cat-wholesale.cathalifax.workers.dev/api/v1';

function getCatApiKey() {
  return process.env.CAT_API_KEY || '';
}

// 1. Account verification (/me)
app.get('/api/cat/me', async (req, res) => {
  const key = getCatApiKey();
  if (!key) {
    return res.status(400).json({ error: { code: 'missing_credentials', message: 'CAT_API_KEY is not configured on server. Check your environment variables.' } });
  }
  try {
    const response = await fetch(`${CAT_BASE_URL}/me`, {
      headers: { 'Authorization': `Bearer ${key}` }
    });
    const data = await response.json();
    res.status(response.status).json(data);
  } catch (err) {
    res.status(500).json({ error: { code: 'fetch_error', message: err.message } });
  }
});

// 2. Search tires by size (/tires?size=225/65R17)
app.get('/api/cat/tires', async (req, res) => {
  const key = getCatApiKey();
  if (!key) {
    return res.status(400).json({ error: { code: 'missing_credentials', message: 'CAT_API_KEY is not configured on server. Check your environment variables.' } });
  }
  try {
    const query = new URLSearchParams(req.query).toString();
    const response = await fetch(`${CAT_BASE_URL}/tires${query ? `?${query}` : ''}`, {
      headers: { 'Authorization': `Bearer ${key}` }
    });
    const data = await response.json();
    res.status(response.status).json(data);
  } catch (err) {
    res.status(500).json({ error: { code: 'fetch_error', message: err.message } });
  }
});

// 3. Search rims (/rims)
app.get('/api/cat/rims', async (req, res) => {
  const key = getCatApiKey();
  if (!key) {
    return res.status(400).json({ error: { code: 'missing_credentials', message: 'CAT_API_KEY is not configured on server. Check your environment variables.' } });
  }
  try {
    const query = new URLSearchParams(req.query).toString();
    const response = await fetch(`${CAT_BASE_URL}/rims${query ? `?${query}` : ''}`, {
      headers: { 'Authorization': `Bearer ${key}` }
    });
    const data = await response.json();
    res.status(response.status).json(data);
  } catch (err) {
    res.status(500).json({ error: { code: 'fetch_error', message: err.message } });
  }
});

// 4. Look up item by part_id (/items/{part_id})
app.get('/api/cat/items/:part_id', async (req, res) => {
  const key = getCatApiKey();
  if (!key) {
    return res.status(400).json({ error: { code: 'missing_credentials', message: 'CAT_API_KEY is not configured on server. Check your environment variables.' } });
  }
  try {
    const query = new URLSearchParams(req.query).toString();
    const response = await fetch(`${CAT_BASE_URL}/items/${encodeURIComponent(req.params.part_id)}${query ? `?${query}` : ''}`, {
      headers: { 'Authorization': `Bearer ${key}` }
    });
    const data = await response.json();
    res.status(response.status).json(data);
  } catch (err) {
    res.status(500).json({ error: { code: 'fetch_error', message: err.message } });
  }
});

// 5. Get orders list or single order
app.get('/api/cat/orders', async (req, res) => {
  const key = getCatApiKey();
  if (!key) {
    return res.status(400).json({ error: { code: 'missing_credentials', message: 'CAT_API_KEY is not configured on server. Check your environment variables.' } });
  }
  try {
    const query = new URLSearchParams(req.query).toString();
    const response = await fetch(`${CAT_BASE_URL}/orders${query ? `?${query}` : ''}`, {
      headers: { 'Authorization': `Bearer ${key}` }
    });
    const data = await response.json();
    res.status(response.status).json(data);
  } catch (err) {
    res.status(500).json({ error: { code: 'fetch_error', message: err.message } });
  }
});

app.get('/api/cat/orders/:order_number', async (req, res) => {
  const key = getCatApiKey();
  if (!key) {
    return res.status(400).json({ error: { code: 'missing_credentials', message: 'CAT_API_KEY is not configured on server. Check your environment variables.' } });
  }
  try {
    const response = await fetch(`${CAT_BASE_URL}/orders/${encodeURIComponent(req.params.order_number)}`, {
      headers: { 'Authorization': `Bearer ${key}` }
    });
    const data = await response.json();
    res.status(response.status).json(data);
  } catch (err) {
    res.status(500).json({ error: { code: 'fetch_error', message: err.message } });
  }
});

// 6. Place order (POST /orders with Idempotency-Key)
app.post('/api/cat/orders', async (req, res) => {
  const key = getCatApiKey();
  if (!key) {
    return res.status(400).json({ error: { code: 'missing_credentials', message: 'CAT_API_KEY is not configured on server. Check your environment variables.' } });
  }
  // Generate or forward Idempotency-Key
  const idempotencyKey = req.headers['idempotency-key'] || `quickrev-cat-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  try {
    const response = await fetch(`${CAT_BASE_URL}/orders`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${key}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify(req.body),
    });
    const data = await response.json();
    res.status(response.status).json(data);
  } catch (err) {
    res.status(500).json({ error: { code: 'fetch_error', message: err.message } });
  }
});

// 7. Cancel order
app.post('/api/cat/orders/:order_number/cancel', async (req, res) => {
  const key = getCatApiKey();
  if (!key) {
    return res.status(400).json({ error: { code: 'missing_credentials', message: 'CAT_API_KEY is not configured on server. Check your environment variables.' } });
  }
  try {
    const response = await fetch(`${CAT_BASE_URL}/orders/${encodeURIComponent(req.params.order_number)}/cancel`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${key}`,
      },
    });
    const data = await response.json();
    res.status(response.status).json(data);
  } catch (err) {
    res.status(500).json({ error: { code: 'fetch_error', message: err.message } });
  }
});

// === STATIC PRODUCTION BUILD ===
// Serve the built app (npm run build) from the same port as the API proxy, so
// the whole application runs from one process/server in production.
const distDir = path.join(__dirname, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  // SPA fallback: non-API routes serve index.html (client-side routing)
  app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(distDir, 'index.html')));
  console.log(`Serving production build from ${distDir}`);
} else {
  console.log('No dist/ folder found — run `npm run build` to serve the production app.');
}

app.listen(PORT, () => {
  console.log(`Canada Tire API Proxy running on http://localhost:${PORT}`);
  console.log(`Environment: ${getCredentials().environment}`);
});
