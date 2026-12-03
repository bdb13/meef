const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
require('dotenv').config({ path: path.join(__dirname, 'env') });

const express = require('express');
const fs = require('fs/promises');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 3000;
const APP_PIN = (process.env.APP_PIN || '').trim();

const RAW_DB_URL = (process.env.DATABASE_URL || '')
  .replace(/^psql\s+/i, '')
  .replace(/^['"]|['"]$/g, '')
  .trim();
const DATABASE_URL = RAW_DB_URL.startsWith('postgres') ? RAW_DB_URL : '';

const AI_KEY = (process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY || '')
  .replace(/^['"]|['"]$/g, '')
  .trim();
const AI_PROVIDER = !AI_KEY || AI_KEY.startsWith('colle_')
  ? null
  : AI_KEY.startsWith('gsk_')
    ? 'Groq'
    : 'Gemini';

const COLS = ['courses', 'fiches', 'cards', 'quizzes', 'results', 'tasks', 'sessions', 'chats'];
const DATA_DIR = path.join(__dirname, 'data');
const LOCAL_FILE = path.join(DATA_DIR, 'state.json');

const blank = () => ({
  settings: { upd: 0, voie: 'nd', examDate: '2027-03-30', goal: 5, theme: 'auto', name: '' },
  courses: [], fiches: [], cards: [], quizzes: [], results: [], tasks: [], sessions: [], chats: [],
  lastSync: 0
});

function mergeStates(a = blank(), b = blank()) {
  const out = blank();
  const sa = a.settings || {};
  const sb = b.settings || {};
  out.settings = { ...out.settings, ...((sb.upd || 0) > (sa.upd || 0) ? sb : sa) };
  for (const col of COLS) {
    const map = new Map();
    for (const item of [...(a[col] || []), ...(b[col] || [])]) {
      if (!item || !item.id) continue;
      const prev = map.get(item.id);
      if (!prev || (item.upd || 0) >= (prev.upd || 0)) map.set(item.id, item);
    }
    out[col] = [...map.values()];
  }
  out.lastSync = Date.now();
  return out;
}

/* ---------- Stockage : Cloud PostgreSQL (Neon) ou Fichier local ---------- */
let pool = null;
if (DATABASE_URL) {
  let connStr = DATABASE_URL;
  try {
    const u = new URL(DATABASE_URL);
    u.searchParams.delete('channel_binding');
    u.searchParams.delete('sslmode');
    connStr = u.toString();
  } catch {}
  pool = new Pool({
    connectionString: connStr,
    ssl: connStr.includes('localhost') ? false : { rejectUnauthorized: false }
  });
}

async function initStorage() {
  if (pool) {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS meef_state (
        id TEXT PRIMARY KEY,
        data JSONB NOT NULL DEFAULT '{}'::jsonb,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    console.log('✅ Base de données Cloud Neon connectée.');
  } else {
    await fs.mkdir(DATA_DIR, { recursive: true });
    try {
      await fs.access(LOCAL_FILE);
    } catch {
      await fs.writeFile(LOCAL_FILE, JSON.stringify(blank(), null, 2), 'utf8');
    }
    console.log('⚠️ Mode stockage local activé (data/state.json).');
  }
  console.log(AI_PROVIDER ? `✅ IA activée : ${AI_PROVIDER}` : '⚠️ Aucune clé IA détectée dans .env');
  console.log(APP_PIN ? `🔒 Code PIN actif : ${APP_PIN}` : '🔓 Aucun code PIN défini');
}

async function readState() {
  if (pool) {
    const { rows } = await pool.query('SELECT data FROM meef_state WHERE id = $1', ['main']);
    return rows[0]?.data ? mergeStates(blank(), rows[0].data) : blank();
  }
  try {
    const raw = await fs.readFile(LOCAL_FILE, 'utf8');
    return mergeStates(blank(), JSON.parse(raw));
  } catch {
    return blank();
  }
}

async function writeState(state) {
  if (pool) {
    await pool.query(
      `INSERT INTO meef_state (id, data, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
      ['main', JSON.stringify(state)]
    );
  } else {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(LOCAL_FILE, JSON.stringify(state), 'utf8');
  }
}

let writeQueue = Promise.resolve();
function runExclusive(fn) {
  const next = writeQueue.then(fn, fn);
  writeQueue = next.catch(() => {});
  return next;
}

/* ---------- Middlewares & Sécurité PIN ---------- */
app.use(express.json({ limit: '250mb' }));
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders: res => res.setHeader('Cache-Control', 'no-cache')
}));

function isAuthorized(req) {
  if (!APP_PIN) return true;
  const pin = String(req.headers['x-app-pin'] || '').trim();
  return pin === APP_PIN;
}

function requirePin(req, res, next) {
  if (!isAuthorized(req)) {
    return res.status(401).json({ error: 'Code PIN incorrect ou modifié : reconnecte-toi avec ton code actuel.' });
  }
  next();
}

/* ---------- Routes API ---------- */
app.get('/api/status', (req, res) => {
  res.json({
    ok: true,
    pinRequired: !!APP_PIN,
    authorized: isAuthorized(req),
    aiEnabled: !!AI_PROVIDER,
    aiProvider: AI_PROVIDER,
    storage: pool ? 'cloud' : 'local'
  });
});

app.get('/api/state', requirePin, async (req, res) => {
  try {
    res.json(await readState());
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/state', requirePin, async (req, res) => {
  try {
    const merged = await runExclusive(async () => {
      const current = await readState();
      const next = mergeStates(current, req.body || {});
      await writeState(next);
      return next;
    });
    res.json(merged);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/state', requirePin, async (req, res) => {
  try {
    const fresh = await runExclusive(async () => {
      const empty = blank();
      empty.settings.upd = Date.now();
      await writeState(empty);
      return empty;
    });
    res.json(fresh);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/* ---------- IA : Groq (gratuit) ou Google Gemini ---------- */
async function getGroqModels() {
  const defaults = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'];
  try {
    const r = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: `Bearer ${AI_KEY}` }
    });
    if (!r.ok) return defaults;
    const data = await r.json();
    const ids = (data.data || [])
      .map(m => m.id)
      .filter(id => id && !/whisper|tts|guard|vision|embed|audio|playai/i.test(id));
    const preferred = defaults.filter(d => ids.includes(d));
    const others = ids.filter(id => !preferred.includes(id));
    return [...preferred, ...others].slice(0, 4);
  } catch {
    return defaults;
  }
}

async function askGroqOnce(model, system, messages, useJsonFormat) {
  const chatMessages = [
    ...(system ? [{ role: 'system', content: String(system) }] : []),
    ...(messages || []).map(m => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: String(m.content || '').slice(0, 14000)
    }))
  ];
  const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${AI_KEY}`
    },
    body: JSON.stringify({
      model,
      temperature: 0.3,
      messages: chatMessages,
      ...(useJsonFormat ? { response_format: { type: 'json_object' } } : {})
    })
  });
  if (!r.ok) {
    const errTxt = await r.text();
    const err = new Error(`Groq (${r.status} - ${model}) : ${errTxt.slice(0, 200)}`);
    err.status = r.status;
    err.raw = errTxt;
    throw err;
  }
  const data = await r.json();
  return data?.choices?.[0]?.message?.content || '';
}

async function askGroq(system, messages, json) {
  const models = await getGroqModels();
  let lastErr = null;
  for (const model of models) {
    try {
      return await askGroqOnce(model, system, messages, json);
    } catch (e) {
      lastErr = e;
      if (json && e.status === 400) {
        try {
          return await askGroqOnce(model, system, messages, false);
        } catch (e2) {
          lastErr = e2;
        }
      }
      if (e.status === 401) break;
    }
  }
  throw lastErr || new Error('Aucun modèle Groq disponible.');
}

async function askGemini(model, system, messages, json) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(AI_KEY)}`;
  const contents = (messages || []).map(m => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: String(m.content || '') }]
  }));
  const payload = {
    ...(system ? { systemInstruction: { parts: [{ text: String(system) }] } } : {}),
    contents,
    generationConfig: {
      temperature: 0.3,
      ...(json ? { responseMimeType: 'application/json' } : {})
    }
  };
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!r.ok) {
    const errTxt = await r.text();
    const err = new Error(`Gemini (${r.status}) : ${errTxt.slice(0, 200)}`);
    err.status = r.status;
    throw err;
  }
  const data = await r.json();
  const parts = data?.candidates?.[0]?.content?.parts || [];
  return parts.filter(p => !p.thought).map(p => p.text || '').join('');
}

app.post('/api/ai', requirePin, async (req, res) => {
  if (!AI_PROVIDER) {
    return res.status(503).json({ error: 'Aucune clé IA détectée dans .env' });
  }
  const { system, messages, json } = req.body || {};
  try {
    if (AI_PROVIDER === 'Groq') {
      const text = await askGroq(system, messages, json);
      return res.json({ text });
    }
    const text = await askGemini('gemini-2.5-flash', system, messages, json);
    return res.json({ text });
  } catch (e) {
    console.error('Erreur IA :', e.message);
    return res.status(500).json({ error: e.message });
  }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

initStorage()
  .then(() => {
    const srv = app.listen(PORT, () => {
      console.log(`🚀 MEEF Coach prêt sur http://localhost:${PORT}`);
    });
    srv.on('error', err => {
      if (err.code === 'EADDRINUSE') {
        console.error(`❌ Le port ${PORT} est déjà occupé par un ancien serveur ! Ferme l'ancien serveur avant de relancer.`);
      } else {
        console.error('Erreur serveur :', err);
      }
      process.exit(1);
    });
  })
  .catch(err => {
    console.error('Erreur critique au démarrage :', err);
    process.exit(1);
  });