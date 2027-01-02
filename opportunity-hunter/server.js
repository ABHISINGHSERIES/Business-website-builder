const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { runResearch } = require('./agent');

const PORT = process.env.PORT || 10000;
const APP_PASSWORD = process.env.APP_PASSWORD || 'change-this-password';
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'leads.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

function loadLeads() {
  try { return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); }
  catch { return []; }
}
function saveLeads(leads) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(leads, null, 2));
}
function send(res, status, data, type='application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(type.startsWith('application/json') ? JSON.stringify(data) : data);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => { raw += chunk; if (raw.length > 1e6) reject(new Error('Request too large')); });
    req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch { reject(new Error('Invalid JSON')); } });
    req.on('error', reject);
  });
}
function authorized(req) {
  const supplied = req.headers['x-app-password'] || '';
  const a = Buffer.from(String(supplied));
  const b = Buffer.from(String(APP_PASSWORD));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function clean(v, max=500) { return String(v ?? '').trim().slice(0, max); }
function jsonRoute(req, res, pathname) {
  if (pathname === '/api/health') return send(res, 200, { ok: true, app: 'Abhi Opportunity Hunter' });
  if (pathname === '/api/status' && req.method === 'GET') {
    if (!authorized(req)) return send(res, 401, { error: 'Please sign in again.' });
    return send(res, 200, {
      app: 'online',
      jobResearch: 'configured',
      aiAssistant: process.env.GEMINI_API_KEY ? 'configured' : 'needs_GEMINI_API_KEY',
      gmail: process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.GOOGLE_REFRESH_TOKEN ? 'configured' : 'needs_Google_OAuth_credentials',
      supabase: process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? 'configured' : 'needs_Supabase_server_credentials',
      customerSupport: process.env.SUPPORT_WEBHOOK_SECRET ? 'configured' : 'manual_ticket_mode',
      storage: process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? 'database' : 'temporary_local_files'
    });
  }
  if (pathname === '/api/assistant/chat' && req.method === 'POST') {
    if (!authorized(req)) return send(res, 401, { error: 'Please sign in again.' });
    if (!process.env.GEMINI_API_KEY) return send(res, 503, { error: 'AI assistant is waiting for GEMINI_API_KEY in Render environment variables.' });
    return readBody(req).then(async body => {
      const message = clean(body.message, 6000);
      if (!message) return send(res, 400, { error: 'Enter a message.' });
      const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' + encodeURIComponent(process.env.GEMINI_API_KEY), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'You are Abhi Singh’s practical personal assistant. Help with job search, BCA fresher applications, freelance video editing, inbox planning and daily tasks. Be truthful, do not invent facts or claim to have sent applications/emails. Never request passwords or OTPs. Ask for approval before external actions.\n\nUser request: ' + message }] }], generationConfig: { temperature: 0.35, maxOutputTokens: 1200 } })
      });
      const data = await response.json();
      if (!response.ok) return send(res, 502, { error: 'Gemini request failed with HTTP ' + response.status });
      const answer = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('\n').trim();
      return send(res, 200, { answer: answer || 'No answer returned.' });
    }).catch(err => send(res, 502, { error: 'AI request failed: ' + err.message }));
  }
  if (pathname === '/api/support/tickets' && req.method === 'GET') {
    if (!authorized(req)) return send(res, 401, { error: 'Please sign in again.' });
    try { return send(res, 200, JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'tickets.json'), 'utf8'))); }
    catch { return send(res, 200, []); }
  }
  if (pathname === '/api/support/tickets' && req.method === 'POST') {
    if (!authorized(req)) return send(res, 401, { error: 'Please sign in again.' });
    return readBody(req).then(body => {
      const ticket = { id: crypto.randomUUID(), customer: clean(body.customer, 120), email: clean(body.email, 180), subject: clean(body.subject, 200), message: clean(body.message, 5000), status: 'New', createdAt: new Date().toISOString() };
      if (!ticket.subject || !ticket.message) return send(res, 400, { error: 'Subject and message are required.' });
      const pathName = path.join(DATA_DIR, 'tickets.json');
      let tickets = []; try { tickets = JSON.parse(fs.readFileSync(pathName, 'utf8')); } catch {}
      tickets.unshift(ticket); fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(pathName, JSON.stringify(tickets, null, 2));
      return send(res, 201, ticket);
    }).catch(() => send(res, 400, { error: 'Invalid request' }));
  }
  if (pathname === '/api/login' && req.method === 'POST') {
    return readBody(req).then(body => {
      const supplied = Buffer.from(String(body.password || ''));
      const expected = Buffer.from(String(APP_PASSWORD));
      const ok = supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected);
      send(res, ok ? 200 : 401, { ok });
    }).catch(() => send(res, 400, { error: 'Invalid request' }));
  }
  if (!pathname.startsWith('/api/')) return false;
  if (!authorized(req)) return send(res, 401, { error: 'Please sign in again.' });
  if (pathname === '/api/agent/results' && req.method === 'GET') {
    try { return send(res, 200, JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'research.json'), 'utf8'))); }
    catch { return send(res, 200, { found: 0, results: [], note: 'No research run yet.' }); }
  }
  if (pathname === '/api/agent/run' && req.method === 'POST') {
    return runResearch().then(report => {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(path.join(DATA_DIR, 'research.json'), JSON.stringify(report, null, 2));
      send(res, 200, report);
    }).catch(err => send(res, 502, { error: 'Research run failed: ' + err.message }));
  }
  if (pathname === '/api/leads' && req.method === 'GET') return send(res, 200, loadLeads());
  if (pathname === '/api/leads' && req.method === 'POST') {
    return readBody(req).then(body => {
      const lead = {
        id: crypto.randomUUID(), type: body.type === 'job' ? 'job' : 'client',
        name: clean(body.name, 120), role: clean(body.role, 160), company: clean(body.company, 160),
        location: clean(body.location, 120), source: clean(body.source, 400),
        email: clean(body.email, 180), phone: clean(body.phone, 60), website: clean(body.website, 400),
        status: clean(body.status || 'New', 40), notes: clean(body.notes, 2000),
        nextFollowUp: clean(body.nextFollowUp, 20), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
      };
      if (!lead.name && !lead.company && !lead.role) return send(res, 400, { error: 'Add a name, company or role.' });
      const leads = loadLeads(); leads.unshift(lead); saveLeads(leads); send(res, 201, lead);
    }).catch(() => send(res, 400, { error: 'Invalid request' }));
  }
  const match = pathname.match(/^\/api\/leads\/([a-f0-9-]+)$/i);
  if (match && req.method === 'PATCH') {
    return readBody(req).then(body => {
      const leads = loadLeads(); const i = leads.findIndex(x => x.id === match[1]);
      if (i < 0) return send(res, 404, { error: 'Lead not found' });
      const allowed = ['type','name','role','company','location','source','email','phone','website','status','notes','nextFollowUp'];
      for (const key of allowed) if (body[key] !== undefined) leads[i][key] = clean(body[key], key === 'notes' ? 2000 : 500);
      leads[i].updatedAt = new Date().toISOString(); saveLeads(leads); send(res, 200, leads[i]);
    }).catch(() => send(res, 400, { error: 'Invalid request' }));
  }
  if (match && req.method === 'DELETE') {
    const leads = loadLeads().filter(x => x.id !== match[1]); saveLeads(leads); return send(res, 200, { ok: true });
  }
  if (pathname === '/api/export' && req.method === 'GET') return send(res, 200, loadLeads());
  return send(res, 404, { error: 'Not found' });
}
const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (pathname.startsWith('/api/')) return jsonRoute(req, res, pathname);
  const requested = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.normalize(path.join(PUBLIC_DIR, requested));
  if (!file.startsWith(PUBLIC_DIR)) return send(res, 403, 'Forbidden', 'text/plain');
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, 'Not found', 'text/plain');
    const ext = path.extname(file);
    const types = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.svg':'image/svg+xml' };
    send(res, 200, data, types[ext] || 'application/octet-stream');
  });
});
server.listen(PORT, () => console.log('Abhi Opportunity Hunter running on ' + PORT));
