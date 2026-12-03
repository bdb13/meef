/* ---------- Cache local (IndexedDB) pour le mode hors-ligne ---------- */
const idb = {
  db: null,
  open() {
    return this.db || (this.db = new Promise((res, rej) => {
      const r = indexedDB.open('meefcoach_v3', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }));
  },
  async get(k) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const r = db.transaction('kv').objectStore('kv').get(k);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  },
  async set(k, v) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const t = db.transaction('kv', 'readwrite');
      t.objectStore('kv').put(v, k);
      t.oncomplete = () => res();
      t.onerror = () => rej(t.error);
    });
  }
};

/* ---------- État global & Synchronisation automatique avec server.js ---------- */
const COLS = ['courses', 'fiches', 'cards', 'quizzes', 'results', 'tasks', 'sessions', 'chats'];
const blank = () => ({
  settings: { upd: 0, voie: 'nd', examDate: '2027-03-30', goal: 5, theme: 'auto', name: '' },
  courses: [], fiches: [], cards: [], quizzes: [], results: [], tasks: [], sessions: [], chats: [],
  lastSync: 0
});

let S = blank();
let serverInfo = { pinRequired: false, aiEnabled: false, aiProvider: null, storage: 'cloud' };
let syncT = null, syncing = false, syncState = 'off', syncErr = '';

const live = c => (S[c] || []).filter(x => !x.del);
const getPin = () => localStorage.getItem('app_pin') || '';
const apiHeaders = () => ({ 'Content-Type': 'application/json', 'x-app-pin': getPin() });

function merge(a, b) {
  const o = blank();
  o.settings = { ...blank().settings, ...((b.settings?.upd || 0) > (a.settings?.upd || 0) ? b.settings : a.settings) };
  for (const c of COLS) {
    const m = new Map();
    for (const x of [...(a[c] || []), ...(b[c] || [])]) {
      if (!x || !x.id) continue;
      const y = m.get(x.id);
      if (!y || (x.upd || 0) >= (y.upd || 0)) m.set(x.id, x);
    }
    o[c] = [...m.values()];
  }
  o.lastSync = Math.max(a.lastSync || 0, b.lastSync || 0);
  return o;
}

const sig = s => COLS.map(c => s[c].length + ':' + s[c].reduce((m, x) => Math.max(m, x.upd || 0), 0)).join('|') + '|' + s.settings.upd;

function put(col, o) {
  o.upd = now();
  const i = S[col].findIndex(x => x.id === o.id);
  if (i >= 0) S[col][i] = o; else S[col].push(o);
  save();
  return o;
}
function removeItem(col, id) {
  const o = S[col].find(x => x.id === id);
  if (!o) return;
  for (const k of Object.keys(o)) if (k !== 'id') delete o[k];
  o.del = 1; o.upd = now();
  save();
}
function setSetting(k, v) { S.settings[k] = v; S.settings.upd = now(); save(); }

let saveT = null;
function save() {
  clearTimeout(saveT);
  saveT = setTimeout(() => idb.set('state:main', S).catch(() => {}), 150);
  scheduleSync();
}

function setSync(s, e = '') {
  syncState = s; syncErr = e;
  document.querySelectorAll('.syncbox').forEach(el => { el.innerHTML = syncHTML(); });
}
function syncHTML() {
  const label = {
    ok: 'Synchronisé',
    run: 'Synchronisation…',
    err: 'Erreur synchro',
    off: navigator.onLine ? 'En attente' : 'Hors ligne'
  }[syncState];
  const time = S.lastSync && syncState === 'ok' ? ' · ' + new Date(S.lastSync).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '';
  return `<span class="dot ${syncState}"></span>${label}${time}`;
}

function scheduleSync() {
  clearTimeout(syncT);
  syncT = setTimeout(sync, 900);
}

async function sync() {
  if (syncing) { scheduleSync(); return; }
  if (!navigator.onLine) { setSync('off'); return; }
  syncing = true; setSync('run');
  try {
    const before = sig(S);
    const r = await fetch('/api/state', {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify(S)
    });
    if (r.status === 401) {
      syncing = false;
      renderPinLock('Code PIN modifié : entre ton code actuel (ex. 0609).');
      return;
    }
    if (!r.ok) throw new Error('Serveur indisponible (' + r.status + ')');
    const remote = await r.json();
    S = merge(S, remote);
    S.lastSync = now();
    await idb.set('state:main', S);
    setSync('ok');
    if (sig(S) !== before && !isBusyRoute()) { applyTheme(); render(); }
  } catch (e) {
    setSync('err', e.message || String(e));
  }
  syncing = false;
}

/* ---------- IA gratuite via server.js (Groq ou Gemini) ---------- */
const aiOn = () => !!serverInfo.aiEnabled;
const aiName = () => serverInfo.aiProvider || 'IA';
const SYS = "Tu es MEEF Coach, un coach de révision bienveillant et rigoureux pour une étudiante en master MEEF qui prépare le CRPE (professeur des écoles). Réponds en français, clairement et de façon structurée. Appuie-toi d'abord sur les extraits fournis et cite-les avec [S1], [S2]… Distingue 'Mes cours' et 'Cours officiels'. Si l'information n'est pas dans les extraits, dis-le explicitement avant de compléter avec tes connaissances générales, et invite à vérifier sur les textes officiels.";

async function callAI(messages, json = false) {
  const r = await fetch('/api/ai', {
    method: 'POST',
    headers: apiHeaders(),
    body: JSON.stringify({ system: SYS, messages, json })
  });
  if (r.status === 401) {
    busyOff();
    renderPinLock('Code PIN modifié : saisis ton nouveau code PIN.');
    throw new Error('Entre ton nouveau code PIN puis réessaie.');
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || ('Erreur IA ' + r.status));
  return data.text || '';
}

async function testAI() {
  busyOn(`Test de connexion à ${aiName()}…`);
  try {
    const rep = await callAI([{ role: 'user', content: 'Réponds uniquement : Connexion IA opérationnelle !' }]);
    toast('✅ ' + rep.slice(0, 80), 4500);
  } catch (e) {
    toast('❌ ' + e.message, 7000);
  }
  busyOff();
}

function courseText(c, max = 12000) {
  return (c.pages || []).map((t, i) => `[p.${i + 1}] ${t}`).join('\n').slice(0, max);
}

/* ---------- Accès aux cours & Statistiques ---------- */
const allCourses = () => [...OFFICIAL, ...live('courses')];
const getC = id => allCourses().find(c => c.id === id);
const isOff = c => !!(c && (c.src === 'officiel' || c.src === 'offimport'));
const srcChip = c => c.src === 'officiel'
  ? '<span class="chip off">🏛️ Officiel</span>'
  : c.src === 'offimport'
    ? '<span class="chip off">📄 Texte officiel importé</span>'
    : '<span class="chip">📚 Mes cours</span>';

function weekStart() {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}
function weekMinutes() {
  const w = dkey(weekStart());
  return live('sessions').filter(s => s.date >= w).reduce((t, s) => t + (s.min || 0), 0);
}
function streak() {
  const days = new Set(live('sessions').map(s => s.date));
  let n = 0; const d = new Date();
  if (!days.has(dkey(d))) d.setDate(d.getDate() - 1);
  while (days.has(dkey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function logSession(min, kind, subject) {
  if (min < .3) return;
  put('sessions', { id: uid(), date: dkey(), min: Math.round(min * 10) / 10, kind, subject: subject || '' });
}
const dueCards = () => live('cards').filter(c => (c.due || 0) <= now());
const avg = a => a && a.length ? a.reduce((s, x) => s + x, 0) / a.length : .5;

/* ---------- Thème & PWA (icône iPhone/PC + Service Worker) ---------- */
function applyTheme() {
  const t = S.settings.theme;
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}
function setupPWA() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 512;
  const x = cv.getContext('2d');
  const g = x.createLinearGradient(0, 0, 512, 512);
  g.addColorStop(0, '#6d5dfc'); g.addColorStop(1, '#c084fc');
  x.fillStyle = g; x.fillRect(0, 0, 512, 512);
  x.fillStyle = '#fff'; x.font = 'bold 220px -apple-system,Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('MC', 256, 270);
  const l = document.createElement('link'); l.rel = 'apple-touch-icon'; l.href = cv.toDataURL('image/png');
  document.head.appendChild(l);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
}

/* ---------- Déverrouillage PIN (1 seule fois par appareil) ---------- */
function renderPinLock(msg = '') {
  $('#app').innerHTML = `<div class="auth"><div class="card">
    <div class="logo" style="justify-content:center;padding:0 0 12px"><i>MC</i>MEEF Coach</div>
    <h3>Accès à ton espace</h3>
    <p class="sm mu">Entre ton code personnel une seule fois sur cet appareil : ton profil et tes cours s'ouvriront ensuite automatiquement.</p>
    ${msg ? `<div class="warn" style="margin:10px 0">${esc(msg)}</div>` : ''}
    <form onsubmit="event.preventDefault();submitPin()">
      <input id="pinIn" class="pin-input" type="password" inputmode="numeric" placeholder="••••" autofocus required style="margin-top:12px">
      <button type="submit" style="width:100%;margin-top:14px">Ouvrir mes révisions</button>
    </form>
  </div></div>`;
}

async function submitPin() {
  const val = $('#pinIn').value.trim();
  if (!val) return;
  localStorage.setItem('app_pin', val);
  busyOn('Chargement de ton profil…');
  try {
    const r = await fetch('/api/status', { headers: apiHeaders() });
    const st = await r.json();
    if (!st.authorized) {
      localStorage.removeItem('app_pin');
      busyOff();
      return renderPinLock('Code incorrect, réessaie.');
    }
    serverInfo = st;
    await sync();
    busyOff();
    startApp();
  } catch (e) {
    busyOff();
    toast('Impossible de joindre le serveur : ' + e.message);
  }
}

/* ---------- Navigation & Coquille ---------- */
const NAV = [
  ['#/accueil', '🏠', 'Accueil'], ['#/cours', '📚', 'Mes cours'], ['#/officiel', '🏛️', 'Cours officiels'],
  ['#/revisions', '🗂️', 'Révisions'], ['#/quiz', '✅', 'Quiz'], ['#/coach', '💬', 'Coach'],
  ['#/planning', '📅', 'Planning'], ['#/progression', '📈', 'Progression'], ['#/reglages', '⚙️', 'Réglages']
];
const BNAV = [
  ['#/accueil', '🏠', 'Accueil'], ['#/cours', '📚', 'Mes cours'], ['#/officiel', '🏛️', 'Officiels'],
  ['#/revisions', '🗂️', 'Réviser'], ['#/coach', '💬', 'Coach']
];

function startApp() {
  applyTheme();
  $('#app').innerHTML = `<div class="shell">
    <aside class="side"><div class="logo"><i>MC</i>MEEF Coach</div><div id="snav"></div><div class="sync syncbox"></div></aside>
    <div style="flex:1;min-width:0"><div class="top"><div class="logo" style="padding:0"><i>MC</i></div><b id="ttl">MEEF Coach</b><span class="sp"></span><span class="sync syncbox" style="margin:0;padding:0"></span></div><main id="main"></main></div>
    <nav class="bnav" id="bnav"></nav></div>`;
  if (!location.hash || location.hash.length < 3) location.hash = '#/accueil'; else render();
  setSync(syncState);
}

function isBusyRoute() {
  const h = location.hash;
  return /^#\/(quiz\/|flash|coach)/.test(h) || !!$('#modal .ov');
}

let curRoute = '', after = [];
function render() {
  if (!$('#main')) return;
  const h = location.hash || '#/accueil', parts = h.slice(2).split('/'), r = parts[0];
  if (curRoute && curRoute !== h) stopTimers();
  curRoute = h;
  $('#snav').innerHTML = NAV.map(([href, i, l]) =>
    `<a class="nav ${h.startsWith(href) || (href === '#/cours' && r === 'c' && !isOff(getC(parts[1]))) || (href === '#/officiel' && r === 'c' && isOff(getC(parts[1]))) ? 'on' : ''}" href="${href}"><span>${i}</span>${l}</a>`
  ).join('');
  $('#bnav').innerHTML = BNAV.map(([href, i, l]) =>
    `<a class="${h.startsWith(href) ? 'on' : ''}" href="${href}"><span>${i}</span>${l}</a>`
  ).join('') + `<a href="#" onclick="event.preventDefault();moreMenu()" class="${['quiz', 'planning', 'progression', 'reglages'].includes(r) ? 'on' : ''}"><span>☰</span>Plus</a>`;

  const pages = {
    accueil: pDash, cours: pCourses, officiel: pOfficial, c: pCourse,
    revisions: pRevisions, fiche: pFiche, flash: pFlash, quiz: pQuiz,
    coach: pCoach, planning: pPlanning, progression: pProgress, reglages: pSettings
  };
  const fn = pages[r] || pDash;
  try {
    $('#main').innerHTML = fn(parts[1], parts[2]);
  } catch (e) {
    console.error(e);
    $('#main').innerHTML = `<div class="card"><h3>Oups</h3><p>${esc(e.message)}</p><a href="#/accueil">Retour à l'accueil</a></div>`;
  }
  const t = (NAV.find(n => h.startsWith(n[0])) || [])[2];
  $('#ttl').textContent = t || 'MEEF Coach';
  after.forEach(f => f()); after = [];
  if (!h.includes('/c/')) window.scrollTo(0, 0);
}
function moreMenu() {
  modal(`<h3>Plus</h3><div class="col" style="margin-top:12px">${NAV.slice(4).filter(n => n[0] !== '#/coach').map(([h, i, l]) => `<a class="btn btn3" style="justify-content:flex-start" href="${h}" onclick="closeModal()">${i} ${l}</a>`).join('')}</div>`);
}

/* ---------- Page : Accueil ---------- */
let pomo = { end: 0, int: null, len: 25 };
function pDash() {
  const name = S.settings.name ? ', ' + esc(S.settings.name) : '';
  const wm = Math.round(weekMinutes()), goal = (S.settings.goal || 5) * 60, pct = Math.min(100, Math.round(wm / goal * 100));
  const days = Math.ceil((new Date(S.settings.examDate + 'T09:00') - new Date()) / 864e5);
  const due = dueCards().length;
  const recent = live('courses').sort((a, b) => (b.opened || b.created) - (a.opened || a.created)).slice(0, 4);
  const tasks = live('tasks').filter(t => t.date === dkey());
  const lastRes = live('results').sort((a, b) => b.date - a.date)[0];
  const hr = new Date().getHours();
  after.push(pomoTick);
  return `<h1>${hr < 18 ? 'Bonjour' : 'Bonsoir'}${name} 👋</h1><p class="mu">Prête pour une nouvelle session ? <span class="chip">${VOIES[S.settings.voie] || VOIES.nd}</span></p>
  <div class="grid g2" style="margin-top:14px">
    <div class="card hero"><div class="sm mu b">TON OBJECTIF DE LA SEMAINE</div><div class="kpi">${Math.floor(wm / 60)}h${z2(wm % 60)} / ${S.settings.goal}h</div><div class="bar"><div style="width:${pct}%"></div></div><p class="sm" style="margin-top:8px">${pct >= 100 ? 'Objectif atteint, bravo ! 🎉' : pct >= 50 ? 'Tu avances bien, continue !' : 'Chaque session compte, même 15 minutes.'}</p></div>
    <div class="card"><div class="row"><div><div class="sm mu b">CONCOURS</div><div class="kpi">${days > 0 ? 'J-' + days : 'Jour J'}</div><div class="sm mu">Écrits le ${new Date(S.settings.examDate).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</div></div><span class="sp"></span><div style="text-align:right"><div class="sm mu b">SÉRIE</div><div class="kpi">🔥 ${streak()}</div><div class="sm mu">jour(s)</div></div></div></div>
    <div class="card"><div class="sm mu b">MINUTEUR POMODORO</div><div class="kpi" id="pomo">${pomoLabel()}</div><div class="row" style="margin-top:6px"><button class="btnsm" onclick="pomoStart(25)">25 min</button><button class="btnsm btn2" onclick="pomoStart(45)">45 min</button><button class="btnsm btn3" onclick="pomoStop()">Arrêter</button></div></div>
  </div>
  <h2>Accès rapides</h2>
  <div class="grid g4">
    <a class="card ccard" href="#/flash"><div class="emo">🗂️</div><b>Flashcards</b><div class="sm mu">${due} à réviser</div></a>
    <a class="card ccard" href="#/cours" onclick="setTimeout(()=>$('#fileIn')?.click(),300)"><div class="emo">📥</div><b>Importer un cours</b><div class="sm mu">PDF, Word, photo</div></a>
    <a class="card ccard" href="#/quiz"><div class="emo">✅</div><b>Lancer un quiz</b><div class="sm mu">${lastRes ? 'Dernier : ' + lastRes.score + '/' + lastRes.total : 'Teste-toi'}</div></a>
    <a class="card ccard" href="#/coach"><div class="emo">💬</div><b>Coach</b><div class="sm mu">Pose une question</div></a>
  </div>
  <div class="grid g2" style="margin-top:14px">
    <div class="card"><div class="row"><h3>Reprendre mes cours</h3><span class="sp"></span><a class="sm" href="#/cours">Tout voir</a></div>
      <div class="list">${recent.length ? recent.map(c => `<a href="#/c/${c.id}" class="row" style="color:inherit"><span class="emo" style="font-size:1.3rem">${subjIcon(c.subject)}</span><div><b>${esc(c.subject)}</b><div class="sm mu">${esc(c.title)}</div></div></a>`).join('') : '<p class="mu sm">Aucun cours importé. Commence par <a href="#/cours">importer un cours</a> ou explore les <a href="#/officiel">cours officiels</a>.</p>'}</div></div>
    <div class="card"><div class="row"><h3>Aujourd'hui</h3><span class="sp"></span><a class="sm" href="#/planning">Planning</a></div>
      <div>${tasks.length ? tasks.map(taskHTML).join('') : '<p class="mu sm">Rien de prévu. <a href="#" onclick="event.preventDefault();autoPlan()">Générer mon planning automatique</a></p>'}</div></div>
  </div>`;
}
function pomoLabel() {
  if (!pomo.end) return z2(pomo.len) + ':00';
  const s = Math.max(0, Math.round((pomo.end - now()) / 1000));
  return z2(Math.floor(s / 60)) + ':' + z2(s % 60);
}
function pomoStart(m) { pomo.len = m; pomo.end = now() + m * 60e3; clearInterval(pomo.int); pomo.int = setInterval(pomoTick, 1000); pomoTick(); toast('Concentration : ' + m + ' minutes'); }
function pomoStop() {
  if (pomo.end) { const done = (pomo.len * 60e3 - (pomo.end - now())) / 60e3; logSession(done, 'pomodoro'); }
  clearInterval(pomo.int); pomo.end = 0; pomoTick();
}
function pomoTick() {
  const e = $('#pomo'); if (e) e.textContent = pomoLabel();
  if (pomo.end && now() >= pomo.end) {
    clearInterval(pomo.int); logSession(pomo.len, 'pomodoro'); pomo.end = 0;
    toast('⏰ Session terminée ! Fais une pause de 5 minutes.', 6000);
    try { navigator.vibrate && navigator.vibrate(400); } catch {}
    if ($('#pomo')) render();
  }
}

/* ---------- Page : Mes cours ---------- */
let cFilter = '', cQuery = '';
function pCourses() {
  let cs = live('courses').filter(c => !c.src || c.src === 'perso');
  if (cFilter) cs = cs.filter(c => c.subject === cFilter);
  if (cQuery) { const q = norm(cQuery); cs = cs.filter(c => norm(c.title + ' ' + c.subject).includes(q)); }
  cs.sort((a, b) => (b.created || 0) - (a.created || 0));
  const subs = [...new Set(live('courses').filter(c => !c.src || c.src === 'perso').map(c => c.subject))];
  after.push(setupDrop);
  return `<h1>Mes cours</h1><p class="mu">Importe tes cours du master et de préparation : le texte est extrait et sauvegardé automatiquement sur tous tes appareils.</p>
  <div class="drop" id="drop">
    <div class="emo">📥</div><b>Glisse tes fichiers ici</b><div class="sm mu">PDF (même scannés), Word .docx, texte, photos de cours</div>
    <div class="row" style="justify-content:center;margin-top:12px">
      <button onclick="$('#fileIn').click()">📄 Choisir des fichiers</button>
      <button class="btn2" onclick="$('#camIn').click()">📷 Photographier</button>
      <button class="btn3" onclick="pasteCourse('perso')">✍️ Coller du texte</button>
    </div>
    <input id="fileIn" type="file" multiple accept=".pdf,.docx,.txt,.md,image/*" hidden onchange="importFiles(this.files,'perso');this.value=''">
    <input id="camIn" type="file" accept="image/*" capture="environment" multiple hidden onchange="importFiles(this.files,'perso');this.value=''">
  </div>
  <div class="row" style="margin:16px 0 4px"><input placeholder="🔎 Rechercher un cours" value="${esc(cQuery)}" oninput="cQuery=this.value;clearTimeout(window._cq);window._cq=setTimeout(()=>{render();const i=$('main input');i&&(i.focus(),i.setSelectionRange(99,99))},300)" style="max-width:340px"></div>
  ${subs.length ? `<div class="tabs"><button class="${!cFilter ? 'on' : ''}" onclick="cFilter='';render()">Toutes</button>${subs.map(s => `<button class="${cFilter === s ? 'on' : ''}" onclick="cFilter='${esc(s)}';render()">${subjIcon(s)} ${esc(s)}</button>`).join('')}</div>` : ''}
  <div class="grid g2">${cs.length ? cs.map(courseCard).join('') : '<p class="mu">Aucun cours pour le moment.</p>'}</div>`;
}
function courseCard(c) {
  const a = A(c);
  return `<div class="card ccard" onclick="go('#/c/${c.id}')"><div class="row"><span class="emo">${subjIcon(c.subject)}</span><div class="sp"><b>${esc(c.title)}</b><div class="sm mu">${esc(c.subject)} · ${(c.pages || []).length} page(s)</div></div></div>
  <div class="row sm" style="margin-top:10px">${srcChip(c)}<span class="chip">${a.defs.length} définitions</span><span class="chip">${a.kw.length} notions</span></div></div>`;
}
function setupDrop() {
  const d = $('#drop'); if (!d) return;
  d.ondragover = e => { e.preventDefault(); d.classList.add('over'); };
  d.ondragleave = () => d.classList.remove('over');
  d.ondrop = e => { e.preventDefault(); d.classList.remove('over'); importFiles(e.dataTransfer.files, d.dataset.src || 'perso'); };
}
function subjSelect(id, val = 'Autre') {
  return `<select id="${id}">${Object.keys(SUBJ).map(s => `<option ${s === val ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>`;
}

let pendingFiles = [];
function importFiles(fl, src) {
  const files = [...fl]; if (!files.length) return;
  const big = files.find(f => f.size > 500e6); if (big) return toast('Fichier trop volumineux (max 500 Mo) : ' + big.name);
  pendingFiles = files;
  const allImg = files.every(f => f.type.startsWith('image/'));
  const t0 = allImg ? 'Cours photographié du ' + new Date().toLocaleDateString('fr-FR') : files[0].name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
  modal(`<h3>Importer ${allImg && files.length > 1 ? files.length + ' photos (un seul cours)' : files.length > 1 ? files.length + ' fichiers' : 'un cours'}</h3>
    ${files.length === 1 || allImg ? `<label>Titre</label><input id="it" value="${esc(t0)}">` : '<p class="sm mu">Chaque fichier deviendra un cours, nommé d’après son fichier.</p>'}
    <label>Matière</label>${subjSelect('is', src === 'offimport' ? 'Système éducatif' : 'Autre')}
    <p class="sm mu" style="margin-top:10px">Le texte complet est extrait et synchronisé automatiquement sur le serveur.</p>
    <div class="row" style="margin-top:14px"><button class="btn3" onclick="closeModal()">Annuler</button><span class="sp"></span><button onclick="doImport('${src}',${allImg})">Importer</button></div>`);
}
async function doImport(src, allImg) {
  const title = $('#it')?.value.trim(), subject = $('#is').value, files = pendingFiles;
  closeModal(); busyOn('Préparation…'); let last = null;
  try {
    if (allImg) {
      const pages = [];
      for (let i = 0; i < files.length; i++) {
        busyMsg(`Photo ${i + 1}/${files.length}…`);
        pages.push(...await parseFile(files[i], m => busyMsg(`Photo ${i + 1}/${files.length} : ${m}`)));
      }
      last = saveCourse({ title: title || 'Cours photographié', subject, src, pages });
    } else {
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const pages = await parseFile(f, m => busyMsg((files.length > 1 ? `(${i + 1}/${files.length}) ` : '') + m));
        if (!pages.join('').trim()) { toast('Aucun texte trouvé dans ' + f.name); continue; }
        last = saveCourse({ title: files.length === 1 && title ? title : f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '), subject, src, pages });
      }
    }
  } catch (e) { console.error(e); toast('Import impossible : ' + e.message, 6000); }
  busyOff();
  if (last) { toast('Cours importé et synchronisé ✅'); go('#/c/' + last.id); } else render();
}
function saveCourse({ title, subject, src, pages }) {
  return put('courses', { id: uid(), title, subject, src, pages, created: now() });
}
function pasteCourse(src) {
  modal(`<h3>Coller le texte d'un cours</h3><label>Titre</label><input id="pt"><label>Matière</label>${subjSelect('ps')}<label>Texte</label><textarea id="px" rows="10" placeholder="Colle ici le contenu du cours…"></textarea>
  <div class="row" style="margin-top:14px"><button class="btn3" onclick="closeModal()">Annuler</button><span class="sp"></span><button onclick="(()=>{const t=$('#px').value.trim();if(t.length<50)return toast('Texte trop court');const c=saveCourse({title:$('#pt').value.trim()||'Cours sans titre',subject:$('#ps').value,src:'${src}',pages:paginate(t)});closeModal();go('#/c/'+c.id)})()">Enregistrer</button></div>`);
}

/* ---------- Page : Cours officiels ---------- */
function pOfficial() {
  const v = S.settings.voie, imp = live('courses').filter(c => c.src === 'offimport');
  after.push(() => { const d = $('#drop'); if (d) { d.dataset.src = 'offimport'; setupDrop(); } });
  return `<h1>Cours officiels</h1>
  <div class="warn">Ces synthèses sont rédigées à partir des textes officiels (devenirenseignant.gouv.fr, Éduscol, Bulletin officiel). Elles ne remplacent pas les textes d'origine : vérifie toujours les modalités de ta session sur les sites officiels.</div>
  <p class="mu sm" style="margin-top:10px">Ta voie : <b>${VOIES[v] || VOIES.nd}</b> · <a href="#/reglages">modifier</a></p>
  <div class="grid g2" style="margin-top:10px">${OFFICIAL.map(c => `<div class="card ccard" onclick="go('#/c/${c.id}')"><div class="row"><span class="emo">${subjIcon(c.subject)}</span><div class="sp"><b>${esc(c.title)}</b><div class="sm mu">${esc(c.subject)} · ${c.pages.length} parties</div></div></div><div class="row sm" style="margin-top:10px">${srcChip(c)}${c.voies.includes(v) && v !== 'nd' ? '<span class="chip ok">Concerne ta voie</span>' : ''}<span class="chip">${A(c).defs.length} définitions</span></div></div>`).join('')}</div>
  <h2>Mes textes officiels importés</h2><p class="mu sm">Ajoute les PDF officiels (programmes du BO, rapports de jury, sujets d'annales) : le texte sera extrait et utilisé par le coach comme source officielle.</p>
  <div class="drop" id="drop"><b>Importer un PDF officiel</b><div class="row" style="justify-content:center;margin-top:10px"><button onclick="$('#offIn').click()">📄 Choisir un fichier</button></div><input id="offIn" type="file" multiple accept=".pdf,.docx,.txt,image/*" hidden onchange="importFiles(this.files,'offimport');this.value=''"></div>
  <div class="grid g2" style="margin-top:14px">${imp.map(courseCard).join('') || '<p class="mu sm">Aucun texte importé.</p>'}</div>
  <h2>Sources officielles</h2><div class="card list">${OFF_LINKS.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">🔗 ${esc(t)}</a>`).join('')}</div>`;
}

/* ---------- Page : Consultation d'un cours ---------- */
let inQ = '', cTab = 'contenu';
function pCourse(id, pg) {
  const c = getC(id); if (!c) return '<div class="card">Cours introuvable. <a href="#/cours">Retour</a></div>';
  if (c.src !== 'officiel' && (!c.opened || now() - c.opened > 36e5)) { c.opened = now(); save(); }
  const a = A(c);
  if (pg) after.push(() => { cTab = 'contenu'; document.getElementById('p' + pg)?.scrollIntoView({ behavior: 'smooth' }); });
  const fiches = live('fiches').filter(f => f.courseId === c.id), nCards = live('cards').filter(x => x.courseId === c.id).length;
  return `<div class="row noprint"><a href="${isOff(c) ? '#/officiel' : '#/cours'}" class="sm">← Retour</a></div>
  <h1>${subjIcon(c.subject)} ${esc(c.title)}</h1>
  <div class="row sm">${srcChip(c)}<span class="chip">${esc(c.subject)}</span><span class="chip">${c.pages.length} page(s)</span>${nCards ? `<span class="chip">${nCards} flashcards</span>` : ''}</div>
  <div class="card" style="margin-top:14px"><b>Réviser ce cours</b>
    <div class="row" style="margin-top:10px">
      <button onclick="genFiche('${c.id}')">📝 Fiche de révision</button>
      <button class="btn2" onclick="genCards('${c.id}')">🗂️ Flashcards</button>
      <button class="btn2" onclick="quickQuiz('${c.id}',10,0)">✅ Quiz (10)</button>
      <button class="btn2" onclick="quickQuiz('${c.id}',25,30)">⏱️ Examen blanc</button>
      <button class="btn3" onclick="askAbout('${c.id}')">💬 Interroger le coach</button>
      ${aiOn() ? `<button class="btn3" onclick="aiFiche('${c.id}')">✨ Fiche IA (${esc(aiName())})</button><button class="btn3" onclick="aiQuiz('${c.id}')">✨ Quiz IA (${esc(aiName())})</button>` : ''}
    </div>
    ${c.src !== 'officiel' ? `<div class="row" style="margin-top:10px"><button class="btn3 btnsm" onclick="editCourse('${c.id}')">✏️ Modifier</button><button class="btnd btnsm" onclick="delCourse('${c.id}')">🗑️ Supprimer</button></div>` : ''}
  </div>
  ${c.src === 'officiel' ? `<div class="warn" style="margin-top:12px">Synthèse rédigée à partir des textes officiels. Vérifie les détails sur : ${OFF_LINKS.slice(0, 3).map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${esc(t.split(' – ')[0])}</a>`).join(', ')}.</div>` : ''}
  <div class="tabs" style="margin-top:16px"><button class="${cTab === 'contenu' ? 'on' : ''}" onclick="cTab='contenu';render()">Contenu</button><button class="${cTab === 'notions' ? 'on' : ''}" onclick="cTab='notions';render()">Notions & définitions (${a.defs.length + a.kw.length})</button><button class="${cTab === 'fiches' ? 'on' : ''}" onclick="cTab='fiches';render()">Fiches (${fiches.length})</button></div>
  ${cTab === 'contenu' ? `<input placeholder="🔎 Rechercher dans ce cours" value="${esc(inQ)}" oninput="inQ=this.value;$('#pages').innerHTML=pagesHTML(getC('${c.id}'))"><div id="pages">${pagesHTML(c)}</div>`
  : cTab === 'notions' ? `<div class="grid g2"><div class="card"><h3>Définitions repérées</h3><div class="list">${a.defs.map(d => `<div><b>${esc(d.t)}</b><div class="sm">${esc(d.d)}</div><a class="sm" href="#/c/${c.id}/${d.p}">p. ${d.p}</a></div>`).join('') || '<p class="mu sm">Aucune définition détectée.</p>'}</div></div>
      <div class="card"><h3>Notions clés</h3><div class="row">${a.kw.map(k => `<span class="chip" style="cursor:pointer" onclick="inQ='${esc(k).replace(/'/g, '&#39;')}';cTab='contenu';render()">${esc(cap(k))}</span>`).join('') || '<p class="mu sm">—</p>'}</div>${a.heads.length ? `<h3 style="margin-top:16px">Plan détecté</h3><div class="list">${a.heads.map(h => `<a href="#/c/${c.id}/${h.p}">${esc(h.t)} <span class="sm mu">p. ${h.p}</span></a>`).join('')}</div>` : ''}</div></div>`
  : `<div class="list card">${fiches.map(f => `<a href="#/fiche/${f.id}">📝 ${esc(f.title)} <span class="sm mu">${fmtDate(f.created)}</span></a>`).join('') || '<p class="mu sm">Aucune fiche. Clique sur « Fiche de révision ».</p>'}</div>`}`;
}
function pagesHTML(c) {
  const q = inQ.trim();
  const rx = q.length > 1 ? new RegExp(rxe(esc(q)), 'gi') : null;
  const ps = c.pages.map((t, i) => ({ t, i })).filter(x => !rx || norm(x.t).includes(norm(q)));
  if (!ps.length) return '<p class="mu">Aucun résultat dans ce cours.</p>';
  return ps.map(({ t, i }) => `<div class="page" id="p${i + 1}"><div class="pn">${c.src === 'officiel' ? 'Partie' : 'Page'} ${i + 1}</div>${rx ? esc(t).replace(rx, m => '<mark>' + m + '</mark>') : esc(t)}</div>`).join('');
}
function genFiche(id) { const f = put('fiches', makeFiche(getC(id))); logSession(2, 'fiche', getC(id).subject); go('#/fiche/' + f.id); }
function genCards(id) {
  const cs = makeCards(getC(id));
  if (!cs.length) return toast('Aucune nouvelle flashcard à créer pour ce cours.');
  cs.forEach(c => S.cards.push({ ...c, upd: now() }));
  save(); toast(cs.length + ' flashcards créées ✅'); go('#/flash/' + id);
}
function quickQuiz(id, n, exam) { const z = createQuiz([getC(id)], n, exam); if (z) go('#/quiz/' + z.id); }
function askAbout(id) { coachScope = id; go('#/coach'); }
function editCourse(id) {
  const c = getC(id);
  modal(`<h3>Modifier le cours</h3><label>Titre</label><input id="et" value="${esc(c.title)}"><label>Matière</label>${subjSelect('es', c.subject)}
  <label>Texte (corrige ici une erreur de lecture)</label><textarea id="ex" rows="10">${esc(c.pages.join('\n\n=== PAGE ===\n\n'))}</textarea>
  <div class="row" style="margin-top:14px"><button class="btn3" onclick="closeModal()">Annuler</button><span class="sp"></span><button onclick="saveEdit('${id}')">Enregistrer</button></div>`);
}
function saveEdit(id) {
  const c = getC(id);
  c.title = $('#et').value.trim() || c.title;
  c.subject = $('#es').value;
  c.pages = $('#ex').value.split(/\n*=== PAGE ===\n*/);
  put('courses', c); closeModal(); render(); toast('Cours mis à jour');
}
function delCourse(id) {
  if (!confirm('Supprimer ce cours, ses fiches et ses flashcards ?')) return;
  const c = getC(id);
  live('fiches').filter(f => f.courseId === id).forEach(f => removeItem('fiches', f.id));
  live('cards').filter(f => f.courseId === id).forEach(f => removeItem('cards', f.id));
  removeItem('courses', id); toast('Cours supprimé'); go(c.src === 'offimport' ? '#/officiel' : '#/cours');
}
async function aiFiche(id) {
  const c = getC(id); busyOn(`Rédaction de la fiche par ${aiName()}…`);
  try {
    const t = await callAI([{ role: 'user', content: `Rédige une fiche de révision complète et structurée (titres ##, puces, notions en gras, définitions, exemples, pièges fréquents, 5 questions d'auto-évaluation) à partir de ce cours. Indique les pages entre parenthèses (p. X).\n\nTitre : ${c.title}\n\n${courseText(c)}` }]);
    const f = put('fiches', { id: uid(), courseId: id, title: 'Fiche IA – ' + c.title, subject: c.subject, md: t, created: now() });
    go('#/fiche/' + f.id);
  } catch (e) { toast(e.message, 6000); }
  busyOff();
}
async function aiQuiz(id) {
  const c = getC(id); busyOn(`Création du quiz par ${aiName()}…`);
  try {
    const raw = await callAI([{ role: 'user', content: `Crée 12 questions de QCM exigeantes, niveau CRPE, uniquement à partir de ce cours. Réponds strictement en JSON valide : {"questions":[{"q":"question","choices":["A","B","C","D"],"answer":0,"explanation":"justification","page":1}]}\n\n${courseText(c, 11000)}` }], true);
    const clean = raw.replace(/^```(?:json)?\s*|\s*```$/g, '').trim();
    const match = clean.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(match ? match[0] : clean);
    const qs = (parsed.questions || []).filter(x => x.q && Array.isArray(x.choices) && x.choices.length > 1).map(x => ({
      q: x.q, ctx: '', ch: x.choices, a: Math.min(x.answer | 0, x.choices.length - 1), e: x.explanation || '', p: x.page || null, cid: id
    }));
    if (!qs.length) throw new Error('Réponse IA inexploitable');
    const z = put('quizzes', { id: uid(), title: 'Quiz IA – ' + c.title, subject: c.subject, courseIds: [id], qs, exam: 0, created: now() });
    go('#/quiz/' + z.id);
  } catch (e) { toast(e.message, 6000); }
  busyOff();
}

/* ---------- Page : Fiches & Révisions ---------- */
let rTab = 'fiches';
function pRevisions() {
  const fiches = live('fiches').sort((a, b) => b.created - a.created), cards = live('cards'), due = dueCards();
  const bySub = {};
  cards.forEach(c => { bySub[c.subject] = bySub[c.subject] || { t: 0, d: 0 }; bySub[c.subject].t++; if ((c.due || 0) <= now()) bySub[c.subject].d++; });
  return `<h1>Révisions</h1>
  <div class="tabs"><button class="${rTab === 'fiches' ? 'on' : ''}" onclick="rTab='fiches';render()">📝 Fiches (${fiches.length})</button><button class="${rTab === 'cards' ? 'on' : ''}" onclick="rTab='cards';render()">🗂️ Flashcards (${cards.length})</button></div>
  ${rTab === 'fiches' ? `<div class="grid g2">${fiches.map(f => `<a class="card ccard" href="#/fiche/${f.id}" style="color:inherit"><div class="row"><span class="emo">${subjIcon(f.subject)}</span><div><b>${esc(f.title)}</b><div class="sm mu">${esc(f.subject)} · ${fmtDate(f.created)}</div></div></div></a>`).join('') || '<p class="mu">Aucune fiche. Ouvre un cours et clique sur « Fiche de révision », ou demande au coach : « Fais-moi une fiche sur… ».</p>'}</div>`
  : `<div class="card hero"><div class="row"><div><div class="kpi">${due.length}</div><div class="sm mu">carte(s) à réviser maintenant</div></div><span class="sp"></span><button style="background:#fff;color:var(--pr)" onclick="go('#/flash')" ${due.length ? '' : 'disabled'}>Commencer</button></div></div>
    <div class="row" style="margin:14px 0"><button class="btn2" onclick="newCard()">➕ Créer une carte</button></div>
    <div class="grid g3">${Object.entries(bySub).map(([s, v]) => `<div class="card"><div class="emo">${subjIcon(s)}</div><b>${esc(s)}</b><div class="sm mu">${v.t} cartes · ${v.d} à revoir</div><button class="btnsm btn2" style="margin-top:8px" onclick="go('#/flash/s:${encodeURIComponent(s)}')" ${v.d ? '' : 'disabled'}>Réviser</button></div>`).join('')}</div>
    <h2>Toutes mes cartes</h2><div class="card list">${cards.slice(0, 200).map(c => `<div class="row"><div class="sp"><b class="sm">${esc(c.front)}</b><div class="sm mu">${esc(c.back).slice(0, 140)}</div></div><span class="chip ${c.ivl >= 21 ? 'ok' : ''}">${c.ivl >= 21 ? 'Maîtrisée' : c.reps ? 'J+' + c.ivl : 'Nouvelle'}</span><button class="btnsm btn3" onclick="removeItem('cards','${c.id}');render()">✕</button></div>`).join('') || '<p class="mu sm">Aucune carte.</p>'}</div>`}`;
}
function newCard() {
  modal(`<h3>Nouvelle flashcard</h3><label>Recto (question)</label><textarea id="nf" rows="3"></textarea><label>Verso (réponse)</label><textarea id="nb" rows="3"></textarea><label>Matière</label>${subjSelect('ns')}
  <div class="row" style="margin-top:14px"><button class="btn3" onclick="closeModal()">Annuler</button><span class="sp"></span><button onclick="if(!$('#nf').value.trim())return;put('cards',{id:uid(),courseId:null,subject:$('#ns').value,front:$('#nf').value.trim(),back:$('#nb').value.trim(),due:now(),ivl:0,ef:2.5,reps:0,created:now()});closeModal();render();toast('Carte ajoutée')">Ajouter</button></div>`);
}
function pFiche(id) {
  const f = live('fiches').find(x => x.id === id); if (!f) return '<div class="card">Fiche introuvable.</div>';
  const c = getC(f.courseId);
  return `<div class="row noprint"><a class="sm" href="#/revisions">← Révisions</a><span class="sp"></span><button class="btnsm btn3" onclick="window.print()">🖨️ Imprimer / PDF</button>${c ? `<button class="btnsm btn2" onclick="quickQuiz('${c.id}',10,0)">✅ Quiz sur ce cours</button>` : ''}<button class="btnsm btnd" onclick="if(confirm('Supprimer cette fiche ?')){removeItem('fiches','${f.id}');go('#/revisions')}">🗑️</button></div>
  <div class="card fiche" style="margin-top:12px"><h1>${esc(f.title)}</h1><div class="row sm">${c ? srcChip(c) : ''}<span class="chip">${esc(f.subject)}</span><span class="mu">${fmtDate(f.created)}</span></div>
  ${f.md ? `<div style="margin-top:10px">${md(f.md)}</div>` : f.sections.map(s => `<h3>${esc(s.h)}</h3><ul>${s.items.map(i => `<li>${i.b ? `<b>${esc(i.b)} — </b>` : ''}${esc(i.t)} ${i.p && c ? `<a class="chip" href="#/c/${c.id}/${i.p}">p. ${i.p}</a>` : ''}</li>`).join('')}</ul>`).join('')}</div>`;
}
function md(s) {
  let h = esc(s);
  h = h.replace(/\[([^\]]+)\]\((#[^)\s]+|https?:\/\/[^)\s]+)\)/g, (m, a, u) => `<a href="${u}"${u[0] !== '#' ? ' target="_blank" rel="noopener"' : ''}>${a}</a>`)
       .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
       .replace(/(^|\s)\*([^*\n]+)\*/g, '$1<i>$2</i>');
  let out = '', ul = false;
  for (const l of h.split('\n')) {
    const m = l.match(/^\s*(?:[-•]|\d+[.)])\s+(.*)/);
    if (m) { if (!ul) { out += '<ul>'; ul = true; } out += '<li>' + m[1] + '</li>'; continue; }
    if (ul) { out += '</ul>'; ul = false; }
    const hm = l.match(/^#{1,4}\s+(.*)/);
    if (hm) out += `<h4>${hm[1]}</h4>`; else if (l.trim()) out += '<p>' + l + '</p>';
  }
  return out + (ul ? '</ul>' : '');
}

/* ---------- Page : Session Flashcards ---------- */
let fs = null;
function pFlash(filter) {
  const key = filter || '';
  if (!fs || fs.key !== key) {
    let cs = dueCards();
    if (key.startsWith('s:')) cs = cs.filter(c => c.subject === decodeURIComponent(key.slice(2)));
    else if (key) cs = cs.filter(c => c.courseId === key);
    fs = { key, q: shuffle(cs).slice(0, 40), i: 0, show: false, start: now(), done: 0 };
  }
  if (fs.i >= fs.q.length) {
    const min = (now() - fs.start) / 60e3; if (fs.done) logSession(min, 'flashcards');
    const d = fs.done; fs = null;
    return `<div class="card" style="text-align:center;padding:30px"><div class="emo">🎉</div><h2>${d ? 'Session terminée !' : 'Aucune carte à réviser'}</h2><p class="mu">${d ? d + ' carte(s) révisée(s). Les cartes reviendront au bon moment.' : 'Reviens plus tard ou crée des flashcards depuis un cours.'}</p><div class="row" style="justify-content:center;margin-top:10px"><a class="btn" href="#/revisions">Révisions</a><a class="btn btn2" href="#/accueil">Accueil</a></div></div>`;
  }
  const c = fs.q[fs.i], src = getC(c.courseId);
  return `<div class="row"><a class="sm" href="#/revisions">← Quitter</a><span class="sp"></span><span class="sm mu">${fs.i + 1} / ${fs.q.length}</span></div>
  <div class="bar" style="margin:10px 0 16px"><div style="width:${fs.i / fs.q.length * 100}%"></div></div>
  <div class="card flash" onclick="fs.show=true;render()"><div class="sm mu">${subjIcon(c.subject)} ${esc(c.subject)}</div><div class="b" style="margin:14px 0">${esc(c.front)}</div>
  ${fs.show ? `<hr style="border:0;border-top:1px solid var(--bd);width:100%"><div>${esc(c.back)}</div>${src && c.p ? `<a class="sm" href="#/c/${src.id}/${c.p}" onclick="event.stopPropagation()">Voir dans le cours (p. ${c.p})</a>` : ''}` : '<div class="sm mu">Touche pour voir la réponse</div>'}</div>
  ${fs.show ? `<div class="grid g4" style="margin-top:14px"><button class="btnd" onclick="rate(1)">À revoir</button><button class="btn3" onclick="rate(3)">Difficile</button><button class="btn2" onclick="rate(4)">Bien</button><button onclick="rate(5)">Facile</button></div>` : ''}`;
}
function rate(q) { gradeCard(fs.q[fs.i], q); if (q < 3) fs.q.push(fs.q[fs.i]); fs.i++; fs.done++; fs.show = false; render(); }

/* ---------- Page : Quiz & Examens blancs ---------- */
let play = null, qTimer = null;
function stopTimers() { clearInterval(qTimer); qTimer = null; }
function pQuiz(id) {
  if (id) return pPlay(id);
  const qz = live('quizzes').sort((a, b) => b.created - a.created), res = live('results').sort((a, b) => b.date - a.date);
  const own = live('courses');
  return `<h1>Quiz & examens blancs</h1>
  <div class="card"><h3>Créer un entraînement</h3>
    <label>Source</label><select id="qs"><option value="all">Tous mes cours</option><option value="off">Tous les cours officiels</option><option value="mix">Mes cours + officiels</option>
    <optgroup label="Mes cours">${own.map(c => `<option value="${c.id}">${esc(c.title)}</option>`).join('')}</optgroup>
    <optgroup label="Cours officiels">${OFFICIAL.map(c => `<option value="${c.id}">${esc(c.title)}</option>`).join('')}</optgroup></select>
    <div class="grid g3"><div><label>Nombre de questions</label><select id="qn"><option>10</option><option>15</option><option selected>20</option><option>30</option><option>40</option></select></div>
    <div><label>Mode</label><select id="qm"><option value="0">Entraînement (correction immédiate)</option><option value="30">Examen blanc – 30 min</option><option value="60">Examen blanc – 1 h</option></select></div></div>
    <button style="margin-top:14px" onclick="newQuiz()">Générer</button></div>
  <h2>Mes quiz</h2><div class="grid g2">${qz.slice(0, 30).map(z => {
    const r = res.find(x => x.quizId === z.id);
    return `<div class="card"><b>${esc(z.title)}</b><div class="sm mu">${z.qs.length} questions · ${z.exam ? '⏱️ ' + z.exam + ' min' : 'Entraînement'}${r ? ' · Dernier score : ' + r.score + '/' + r.total : ''}</div><div class="row" style="margin-top:10px"><button class="btnsm" onclick="play=null;go('#/quiz/${z.id}')">${r ? 'Refaire' : 'Commencer'}</button><button class="btnsm btn3" onclick="removeItem('quizzes','${z.id}');render()">Supprimer</button></div></div>`;
  }).join('') || '<p class="mu">Aucun quiz.</p>'}</div>
  <h2>Historique</h2><div class="card list">${res.slice(0, 20).map(r => `<div class="row"><div class="sp"><b class="sm">${esc(r.title)}</b><div class="sm mu">${new Date(r.date).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</div></div><span class="chip ${r.score / r.total >= .7 ? 'ok' : r.score / r.total < .5 ? 'ko' : ''}">${r.score}/${r.total}</span></div>`).join('') || '<p class="mu sm">Aucun résultat.</p>'}</div>`;
}
function scopeList(v) {
  return v === 'all' ? live('courses')
       : v === 'off' ? OFFICIAL.concat(live('courses').filter(c => c.src === 'offimport'))
       : v === 'mix' ? allCourses()
       : [getC(v)].filter(Boolean);
}
function newQuiz() {
  const cs = scopeList($('#qs').value);
  if (!cs.length) return toast('Aucun cours dans cette source.');
  const ex = +$('#qm').value;
  const z = createQuiz(cs, +$('#qn').value, ex);
  if (z) { play = null; go('#/quiz/' + z.id); }
}
function pPlay(id) {
  const z = live('quizzes').find(x => x.id === id); if (!z) return '<div class="card">Quiz introuvable.</div>';
  if (!play || play.id !== id) play = { id, i: 0, ans: [], start: now(), fin: false };
  if (z.exam && !play.fin) {
    after.push(() => {
      stopTimers();
      qTimer = setInterval(() => {
        const left = play.start + z.exam * 60e3 - now();
        const e = $('#qt'); if (e) e.textContent = left > 0 ? Math.floor(left / 60e3) + ':' + z2(Math.floor(left / 1000) % 60) : '0:00';
        if (left <= 0) { stopTimers(); finishQuiz(z); }
      }, 1000);
    });
  }
  if (play.fin) return quizResult(z);
  const q = z.qs[play.i], a = play.ans[play.i], answered = a !== undefined, c = getC(q.cid);
  const showFb = answered && !z.exam;
  return `<div class="row"><a class="sm" href="#/quiz" onclick="play=null">← Quitter</a><span class="sp"></span>${z.exam ? '<span class="chip ko">⏱️ <span id="qt">…</span></span>' : ''}<span class="sm mu">Question ${play.i + 1} / ${z.qs.length}</span></div>
  <div class="bar" style="margin:10px 0 16px"><div style="width:${play.i / z.qs.length * 100}%"></div></div>
  <div class="card"><div class="sm mu">${esc(z.title)}</div><h3 style="margin-top:6px">${esc(q.q)}</h3>${q.ctx ? `<div class="ctx">« ${esc(q.ctx)} »</div>` : ''}
  ${q.ch.map((o, i) => `<button class="choice ${showFb ? (i === q.a ? 'good' : i === a ? 'bad' : '') : (a === i ? 'sel' : '')}" ${showFb ? 'disabled' : ''} onclick="answer(${i})">${esc(o)}</button>`).join('')}
  ${showFb ? `<div class="${a === q.a ? 'note' : 'warn'}" style="margin-top:10px"><b>${a === q.a ? '✅ Bonne réponse' : '❌ Réponse attendue : ' + esc(q.ch[q.a])}</b><div class="sm" style="margin-top:4px">${esc(q.e)}</div>${c && q.p ? `<a class="sm" href="#/c/${c.id}/${q.p}">Voir dans « ${esc(c.title)} » p. ${q.p}</a>` : ''}</div>` : ''}
  <div class="row" style="margin-top:14px">${play.i > 0 && z.exam ? '<button class="btn3" onclick="play.i--;render()">← Précédente</button>' : ''}<span class="sp"></span>${(answered || z.exam) ? `<button onclick="nextQ()">${play.i + 1 < z.qs.length ? 'Suivante →' : 'Terminer'}</button>` : ''}</div></div>`;
}
function answer(i) { const z = live('quizzes').find(x => x.id === play.id); if (!z.exam && play.ans[play.i] !== undefined) return; play.ans[play.i] = i; render(); }
function nextQ() {
  const z = live('quizzes').find(x => x.id === play.id);
  if (play.i + 1 < z.qs.length) { play.i++; render(); }
  else {
    if (z.exam && play.ans.filter(x => x !== undefined).length < z.qs.length && !confirm('Certaines questions sont sans réponse. Terminer quand même ?')) return;
    finishQuiz(z);
  }
}
function finishQuiz(z) {
  stopTimers(); if (play.fin) return;
  const wrong = []; let score = 0;
  z.qs.forEach((q, i) => { if (play.ans[i] === q.a) score++; else wrong.push(i); });
  const dur = (now() - play.start) / 60e3;
  put('results', { id: uid(), quizId: z.id, title: z.title, subject: z.subject, score, total: z.qs.length, wrong, date: now(), dur: Math.round(dur) });
  logSession(dur, 'quiz', z.subject);
  play.fin = true; play.score = score; play.wrong = wrong; render();
}
function quizResult(z) {
  const pct = Math.round(play.score / z.qs.length * 100);
  return `<div class="card hero" style="text-align:center"><div class="sm mu b">RÉSULTAT</div><div class="kpi" style="font-size:2.4rem">${play.score} / ${z.qs.length}</div><div>${pct >= 80 ? 'Excellent ! 🌟' : pct >= 60 ? 'Bon travail, continue ! 💪' : 'Revois les points ci-dessous, tu vas progresser. 📚'}</div></div>
  <div class="row" style="margin:14px 0">${play.wrong.length ? '<button onclick="errorsToCards()">🗂️ Transformer mes erreurs en flashcards</button>' : ''}<button class="btn2" onclick="play=null;render()">🔁 Refaire</button><a class="btn btn3" href="#/quiz" onclick="play=null">Retour aux quiz</a></div>
  <h2>Correction</h2><div class="card list">${z.qs.map((q, i) => {
    const ok = play.ans[i] === q.a, c = getC(q.cid);
    return `<div><div class="row"><span>${ok ? '✅' : '❌'}</span><b class="sm sp">${esc(q.q)}</b></div>${q.ctx ? `<div class="sm mu">« ${esc(q.ctx)} »</div>` : ''}<div class="sm">Ta réponse : ${play.ans[i] !== undefined ? esc(q.ch[play.ans[i]]) : '—'} · Attendue : <b>${esc(q.ch[q.a])}</b></div>${!ok ? `<div class="sm mu">${esc(q.e)}</div>` : ''}${c && q.p ? `<a class="sm" href="#/c/${c.id}/${q.p}">${esc(c.title)} p. ${q.p}</a>` : ''}</div>`;
  }).join('')}</div>`;
}
function errorsToCards() {
  const z = live('quizzes').find(x => x.id === play.id); let n = 0;
  for (const i of play.wrong) {
    const q = z.qs[i], c = getC(q.cid);
    put('cards', { id: uid(), courseId: q.cid, subject: c ? c.subject : z.subject, front: q.q + (q.ctx ? '\n« ' + q.ctx + ' »' : ''), back: q.ch[q.a] + (q.e ? ' — ' + q.e : ''), p: q.p, due: now(), ivl: 0, ef: 2.5, reps: 0, created: now() });
    n++;
  }
  toast(n + ' flashcards créées à partir de tes erreurs ✅');
}

/* ---------- Page : Coach ---------- */
let coachScope = 'mix';
function pCoach() {
  const msgs = live('chats').sort((a, b) => a.at - b.at).slice(-60);
  after.push(() => { window.scrollTo(0, document.body.scrollHeight); });
  const sugg = [
    'Fais-moi une fiche de révision sur la proportionnalité',
    'Interroge-moi avec 10 questions',
    'Explique-moi la zone proximale de développement',
    'Quelles sont les notions les plus importantes à retenir ?',
    'Crée des flashcards sur ce cours',
    'Comment se passe l’écrit 1 du CRPE ?'
  ];
  return `<div class="row"><h1 class="sp">Coach</h1>${msgs.length ? '<button class="btnsm btn3" onclick="if(confirm(\'Effacer la conversation ?\')){live(\'chats\').forEach(m=>removeItem(\'chats\',m.id));render()}">Effacer</button>' : ''}</div>
  <div class="row sm"><span class="mu">Sources :</span><select style="width:auto;flex:1;max-width:420px" onchange="coachScope=this.value"><option value="mix" ${coachScope === 'mix' ? 'selected' : ''}>Mes cours + cours officiels</option><option value="all" ${coachScope === 'all' ? 'selected' : ''}>Mes cours uniquement</option><option value="off" ${coachScope === 'off' ? 'selected' : ''}>Cours officiels uniquement</option>${allCourses().map(c => `<option value="${c.id}" ${coachScope === c.id ? 'selected' : ''}>${isOff(c) ? '🏛️' : '📚'} ${esc(c.title)}</option>`).join('')}</select></div>
  <p class="sm mu">${aiOn() ? `✨ IA ${esc(aiName())} connectée sur le serveur : réponses rédigées à partir de tes cours.` : 'Mode local actif : le coach répond avec les passages de tes cours et génère fiches, quiz et flashcards.'}</p>
  <div class="chat" id="chat">${msgs.length ? msgs.map(msgHTML).join('') : `<div class="card"><b>Bonjour ! Je suis ton coach de révision.</b><p class="sm mu">Je m'appuie d'abord sur tes cours, puis sur les cours officiels, et je cite toujours mes sources.</p><div class="col" style="margin-top:8px">${sugg.map(s => `<button class="btn3 btnsm" style="justify-content:flex-start;text-align:left" onclick="$('#cin').value=this.textContent;sendCoach()">${esc(s)}</button>`).join('')}</div></div>`}</div>
  <form class="chatin row" onsubmit="event.preventDefault();sendCoach()"><input id="cin" placeholder="Pose une question ou demande une révision…" autocomplete="off" class="sp" style="flex:1;width:auto"><button type="submit">➤</button></form>`;
}
function msgHTML(m) {
  return `<div class="msg ${m.role}">${m.role === 'user' ? esc(m.t) : md(m.t)}${m.refs && m.refs.length ? `<div class="row" style="margin-top:8px">${m.refs.map(r => `<a class="chip ${r.off ? 'off' : ''}" href="#/c/${r.cid}/${r.p}">${r.off ? '🏛️' : '📚'} ${esc(r.title.slice(0, 32))} · p. ${r.p}</a>`).join('')}</div>` : ''}</div>`;
}
async function sendCoach() {
  const inp = $('#cin'), q = inp.value.trim(); if (!q) return; inp.value = '';
  put('chats', { id: uid(), role: 'user', t: q, at: now() }); render();
  $('#chat').insertAdjacentHTML('beforeend', '<div class="msg bot" id="typing"><span class="mu">Je réfléchis…</span></div>');
  window.scrollTo(0, document.body.scrollHeight);
  let r;
  try { r = await coachAnswer(q); } catch (e) { r = { t: 'Désolé, une erreur est survenue : ' + e.message }; }
  put('chats', { id: uid(), role: 'bot', t: r.t, refs: r.refs || [], at: now() });
  if (location.hash.startsWith('#/coach')) render();
}
const refOf = h => ({ cid: h.c.id, title: h.c.title, p: h.ch.p, off: isOff(h.c) });

async function coachAnswer(q) {
  const cs = scopeList(coachScope), nq = norm(q), num = +((q.match(/\d+/) || [])[0] || 0);
  if (!cs.length) return { t: "Tu n'as encore aucun cours dans cette source. [Importe un cours](#/cours) ou choisis « Mes cours + cours officiels »." };
  const target = () => {
    if (cs.length === 1) return cs[0];
    const byT = cs.find(c => nq.includes(norm(c.title))); if (byT) return byT;
    const r = search(q.replace(/fiche|quiz|flashcards?|questions?|interroge[- ]moi|revision/gi, ''), cs, 1)[0];
    return r ? r.c : null;
  };
  const makeVerb = /(fais|fait|cree|genere|prepare|donne|faire|creer|generer|veux|peux|voudrais)/.test(nq);
  if (/fiche/.test(nq) && makeVerb) {
    const c = target(); if (!c) return { t: 'Je ne sais pas sur quel cours faire la fiche. Précise son titre ou choisis-le dans « Sources ».' };
    const f = put('fiches', makeFiche(c));
    return { t: `C'est fait : **${f.title}** (${isOff(c) ? 'cours officiel' : 'tes cours'}).\n[📝 Ouvrir la fiche](#/fiche/${f.id})` };
  }
  if (/(interroge|teste[- ]moi|quiz|qcm|examen blanc)/.test(nq)) {
    const c = target();
    const list = c && /(sur|cours|chapitre)/.test(nq) ? [c] : (cs.length === 1 ? cs : (c ? [c] : cs));
    const z = createQuiz(list, Math.min(num || 10, 40), /examen/.test(nq) ? 60 : 0);
    if (!z) return { t: 'Pas assez de contenu pour créer un quiz sur cette source.' };
    return { t: `Ton ${z.exam ? 'examen blanc' : 'quiz'} est prêt : **${z.qs.length} questions** sur ${list.length === 1 ? '« ' + esc(list[0].title) + ' »' : list.length + ' cours'}.\n[✅ Commencer](#/quiz/${z.id})` };
  }
  if (/(flash?cards?|cartes)/.test(nq) && makeVerb) {
    const c = target(); if (!c) return { t: 'Précise le cours pour les flashcards.' };
    const cards = makeCards(c); cards.forEach(x => S.cards.push({ ...x, upd: now() })); save();
    return { t: cards.length ? `**${cards.length} flashcards** créées à partir de « ${c.title} ».\n[🗂️ Les réviser](#/flash/${c.id})` : 'Toutes les flashcards possibles existent déjà pour ce cours.' };
  }
  if (/(notions?|retenir|important|essentiel|cles)/.test(nq) && !/explique/.test(nq)) {
    const c = target() || cs[0]; const a = A(c); const n = Math.min(num || 5, 15);
    const items = a.kw.slice(0, n).map(k => { const s = bestSentence(a, k); return `- **${cap(k)}** : ${s ? s.s + ` *(p. ${s.p})*` : ''}`; });
    return { t: `Les ${n} notions les plus importantes de « ${c.title} » :\n${items.join('\n')}\n\n[📝 Voir le cours complet](#/c/${c.id})`, refs: [] };
  }
  const hits = search(q, cs, 4);
  if (aiOn()) {
    try {
      const ctx = hits.map((h, i) => `[S${i + 1}] ${h.c.title} (${isOff(h.c) ? 'Cours officiel' : 'Mes cours'}, p.${h.ch.p}) : ${h.ch.t}`).join('\n\n');
      const hist = live('chats').sort((a, b) => a.at - b.at).slice(-7, -1).map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.t.slice(0, 1500) }));
      const t = await callAI([...hist, { role: 'user', content: `Extraits de documents :\n${ctx || '(aucun extrait pertinent trouvé)'}\n\nQuestion : ${q}` }]);
      return { t, refs: hits.map(refOf) };
    } catch (e) {
      toast('IA indisponible : ' + e.message, 5000);
    }
  }
  let def = null;
  for (const c of cs) { const d = A(c).defs.find(d => nq.includes(norm(d.t)) && norm(d.t).length > 3); if (d) { def = { d, c }; break; } }
  if (!hits.length && !def) return { t: "Je n'ai trouvé aucun passage correspondant dans tes documents. Essaie avec d'autres mots-clés, choisis une autre source, ou importe le cours concerné." };
  let t = '';
  if (def) t += `**Définition** (${isOff(def.c) ? 'cours officiel' : 'tes cours'} – ${def.c.title}, p. ${def.d.p}) :\n${def.d.d}\n\n`;
  if (hits.length) t += `**Ce que disent tes documents :**\n` + hits.map(h => `- ${h.ch.t} *(${isOff(h.c) ? '🏛️' : '📚'} ${h.c.title}, p. ${h.ch.p})*`).join('\n');
  t += `\n\nTu veux que je t'interroge dessus ? Écris « interroge-moi sur ce cours ».`;
  const refs = hits.map(refOf);
  if (def && !refs.some(r => r.cid === def.c.id && r.p === def.d.p)) refs.unshift({ cid: def.c.id, title: def.c.title, p: def.d.p, off: isOff(def.c) });
  return { t, refs };
}

/* ---------- Page : Planning ---------- */
let wOff = 0;
function taskHTML(t) {
  return `<div class="task ${t.done ? 'done' : ''}"><input type="checkbox" ${t.done ? 'checked' : ''} onchange="toggleTask('${t.id}')"><span class="sp">${t.subject ? subjIcon(t.subject) + ' ' : ''}${esc(t.title)}</span>${t.link ? `<a class="sm" href="${t.link}">Ouvrir</a>` : ''}<button class="btnsm btn3" onclick="removeItem('tasks','${t.id}');render()">✕</button></div>`;
}
function toggleTask(id) {
  const t = live('tasks').find(x => x.id === id); t.done = !t.done; put('tasks', t);
  if (t.done) logSession(t.min || 0, 'tâche', t.subject);
  render();
}
function pPlanning() {
  const ws = weekStart(); ws.setDate(ws.getDate() + wOff * 7);
  const days = [...Array(7)].map((_, i) => { const d = new Date(ws); d.setDate(d.getDate() + i); return d; });
  const tasks = live('tasks');
  return `<h1>Planning</h1>
  <div class="row"><button class="btn3 btnsm" onclick="wOff--;render()">←</button><b>Semaine du ${days[0].toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}</b><button class="btn3 btnsm" onclick="wOff++;render()">→</button>${wOff ? '<button class="btnsm btn2" onclick="wOff=0;render()">Aujourd’hui</button>' : ''}<span class="sp"></span><button class="btnsm" onclick="addTask()">➕ Tâche</button><button class="btnsm btn2" onclick="autoPlan()">⚡ Planning automatique</button></div>
  <div class="grid g3" style="margin-top:14px">${days.map(d => {
    const k = dkey(d), ts = tasks.filter(t => t.date === k);
    return `<div class="card day ${k === dkey() ? 'today' : ''}"><b>${d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' })}</b>${ts.map(taskHTML).join('') || '<p class="sm mu">—</p>'}<button class="btnsm btn3" style="margin-top:6px" onclick="addTask('${k}')">+ Ajouter</button></div>`;
  }).join('')}</div>`;
}
function addTask(date = dkey()) {
  modal(`<h3>Nouvelle tâche</h3><label>Intitulé</label><input id="tt" placeholder="Ex. : relire le cours sur la numération"><label>Date</label><input id="td" type="date" value="${date}"><label>Matière</label>${subjSelect('ts')}<label>Durée prévue (min)</label><input id="tm" type="number" value="30" min="5" step="5">
  <div class="row" style="margin-top:14px"><button class="btn3" onclick="closeModal()">Annuler</button><span class="sp"></span><button onclick="if(!$('#tt').value.trim())return;put('tasks',{id:uid(),title:$('#tt').value.trim(),date:$('#td').value,subject:$('#ts').value,min:+$('#tm').value||0,done:false});closeModal();render()">Ajouter</button></div>`);
}
function autoPlan() {
  live('tasks').filter(t => t.auto && !t.done && t.date >= dkey()).forEach(t => removeItem('tasks', t.id));
  const own = live('courses'), pool = (own.length ? own : OFFICIAL).slice();
  const subjScore = {};
  live('results').forEach(r => { subjScore[r.subject] = subjScore[r.subject] || []; subjScore[r.subject].push(r.score / r.total); });
  pool.sort((a, b) => avg(subjScore[a.subject]) - avg(subjScore[b.subject]));
  let k = 0;
  for (let i = 0; i < 14; i++) {
    const d = new Date(); d.setDate(d.getDate() + i); const key = dkey(d), dow = d.getDay();
    put('tasks', { id: uid(), date: key, title: 'Flashcards du jour (15 min)', subject: '', min: 15, link: '#/flash', done: false, auto: true });
    if (dow === 0) { put('tasks', { id: uid(), date: key, title: 'Examen blanc de la semaine (1 h)', subject: '', min: 60, link: '#/quiz', done: false, auto: true }); continue; }
    const c = pool[k++ % pool.length];
    if (c) put('tasks', { id: uid(), date: key, title: (i % 2 ? 'Quiz : ' : 'Relire + fiche : ') + c.title, subject: c.subject, min: 30, link: '#/c/' + c.id, done: false, auto: true });
  }
  toast('Planning des 14 prochains jours généré ✅');
  if (location.hash !== '#/planning') go('#/planning'); else render();
}

/* ---------- Page : Progression ---------- */
function pProgress() {
  const res = live('results'), cards = live('cards'), ses = live('sessions');
  const totMin = Math.round(ses.reduce((s, x) => s + (x.min || 0), 0));
  const mean = res.length ? Math.round(res.reduce((s, r) => s + r.score / r.total, 0) / res.length * 100) : 0;
  const days = [...Array(7)].map((_, i) => {
    const d = new Date(); d.setDate(d.getDate() - 6 + i); const k = dkey(d);
    return { l: d.toLocaleDateString('fr-FR', { weekday: 'short' }), m: ses.filter(s => s.date === k).reduce((t, s) => t + s.min, 0) };
  });
  const mx = Math.max(30, ...days.map(d => d.m));
  const bySub = {}; res.forEach(r => { (bySub[r.subject] = bySub[r.subject] || []).push(r.score / r.total); });
  const weak = cards.filter(c => (c.lapses || 0) > 0).sort((a, b) => (b.lapses || 0) - (a.lapses || 0)).slice(0, 8);
  return `<h1>Progression</h1>
  <div class="grid g4"><div class="card"><div class="sm mu">Temps total</div><div class="kpi">${Math.floor(totMin / 60)}h${z2(totMin % 60)}</div></div><div class="card"><div class="sm mu">Quiz réalisés</div><div class="kpi">${res.length}</div></div><div class="card"><div class="sm mu">Réussite moyenne</div><div class="kpi">${mean} %</div></div><div class="card"><div class="sm mu">Cartes maîtrisées</div><div class="kpi">${cards.filter(c => c.ivl >= 21).length}/${cards.length}</div></div></div>
  <div class="grid g2" style="margin-top:14px">
    <div class="card"><h3>7 derniers jours (minutes)</h3><div class="bars" style="margin-top:12px">${days.map(d => `<div><span>${Math.round(d.m)}</span><i style="height:${d.m / mx * 90}%"></i>${d.l}</div>`).join('')}</div></div>
    <div class="card"><h3>Réussite par matière</h3>${Object.entries(bySub).map(([s, v]) => { const p = Math.round(avg(v) * 100); return `<div style="margin:10px 0"><div class="row sm"><span>${subjIcon(s)} ${esc(s)}</span><span class="sp"></span><b>${p} %</b></div><div class="bar"><div style="width:${p}%;background:${p >= 70 ? 'var(--ok)' : p < 50 ? 'var(--ko)' : 'var(--pr)'}"></div></div></div>`; }).join('') || '<p class="mu sm">Fais un quiz pour voir tes statistiques.</p>'}</div>
  </div>
  <h2>Points à retravailler</h2><div class="card list">${weak.map(c => `<div><b class="sm">${esc(c.front.slice(0, 140))}</b><div class="sm mu">Oubliée ${c.lapses} fois · ${esc(c.subject)}</div></div>`).join('') || '<p class="mu sm">Rien pour l’instant : les cartes souvent oubliées apparaîtront ici.</p>'}</div>`;
}

/* ---------- Page : Réglages ---------- */
function pSettings() {
  const s = S.settings;
  const pin = getPin();
  const magicUrl = location.origin + (pin ? '/?pin=' + encodeURIComponent(pin) : '/');
  return `<h1>Réglages</h1>
  <div class="grid g2">
    <div class="card"><h3>Profil & concours</h3>
      <label>Prénom</label><input value="${esc(s.name)}" onchange="setSetting('name',this.value.trim())">
      <label>Voie du CRPE</label><select onchange="setSetting('voie',this.value);toast('Voie mise à jour')">${Object.entries(VOIES).map(([k, v]) => `<option value="${k}" ${s.voie === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <label>Date des premiers écrits</label><input type="date" value="${s.examDate}" onchange="setSetting('examDate',this.value)">
      <label>Objectif hebdomadaire (heures)</label><input type="number" min="1" max="60" value="${s.goal}" onchange="setSetting('goal',+this.value||5)">
      <label>Thème</label><select onchange="setSetting('theme',this.value);applyTheme()"><option value="auto" ${s.theme === 'auto' ? 'selected' : ''}>Automatique</option><option value="light" ${s.theme === 'light' ? 'selected' : ''}>Clair</option><option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>Sombre</option></select>
    </div>

    <div class="card"><h3>Synchronisation & Signet magique</h3>
      <p class="sm syncbox">${syncHTML()}</p>
      <p class="sm mu">Stockage serveur : <b>${serverInfo.storage === 'cloud' ? '☁️ Cloud permanent (Neon)' : '💻 Fichier local PC'}</b></p>
      <p class="sm mu">IA gratuite : <b>${serverInfo.aiEnabled ? '✅ Activée (' + esc(aiName()) + ')' : '— Non configurée'}</b></p>
      ${syncErr ? `<div class="warn sm" style="margin:8px 0">${esc(syncErr)}</div>` : ''}
      <div class="row" style="margin-top:10px">
        <button class="btnsm" onclick="sync().then(()=>toast('Synchronisation terminée ✅'))">🔄 Synchroniser</button>
        ${serverInfo.aiEnabled ? `<button class="btnsm btn3" onclick="testAI()">🧪 Tester l'IA</button>` : ''}
      </div>
      <label style="margin-top:14px">Ouvrir sur un autre PC ou téléphone en 1 clic</label>
      <p class="sm mu">Enregistre ce lien en signet / écran d'accueil : il ouvre directement ton profil sans rien demander.</p>
      <button class="btnsm btn2" onclick="copyText('${esc(magicUrl)}')">📋 Copier mon lien magique (signet direct)</button>
    </div>

    <div class="card"><h3>Mode hors-ligne & Installation</h3>
      <p class="sm mu"><b>Sur iPhone :</b> Safari → Partager → « Sur l'écran d'accueil ».<br><b>Sur PC :</b> icône d'installation à droite de la barre d'adresse ou étoile de favori.</p>
      <button class="btnsm btn2" onclick="preload()">📦 Préparer la lecture PDF/Photo hors-ligne</button>
      <p class="sm mu" style="margin-top:8px">Mode hors-ligne : ${navigator.serviceWorker && navigator.serviceWorker.controller ? '✅ actif' : '⏳ actif au prochain rechargement'}</p>
    </div>

    <div class="card"><h3>Sauvegarde & Données</h3>
      <div class="row">
        <button class="btnsm btn2" onclick="download('meef-coach-sauvegarde-'+dkey()+'.json',JSON.stringify(S),'application/json')">⬇️ Exporter (.json)</button>
        <button class="btnsm btn3" onclick="$('#impIn').click()">⬆️ Importer (.json)</button>
        <input id="impIn" type="file" accept=".json" hidden onchange="importJSON(this.files[0])">
      </div>
      <button class="btnsm btnd" style="margin-top:12px" onclick="wipe()">🗑️ Supprimer toutes mes données</button>
    </div>
  </div>`;
}

async function preload() {
  busyOn('Téléchargement des outils de lecture…');
  try {
    await Promise.all([loadScript(LIBS.pdf), loadScript(LIBS.mammoth), loadScript(LIBS.tess)]);
    await fetch(LIBS.pdfw);
    toast('Outils prêts pour une utilisation hors-ligne ✅');
  } catch (e) { toast(e.message); }
  busyOff();
}
async function importJSON(f) {
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!d.settings) throw new Error('Fichier invalide');
    S = merge(S, d); save(); render(); toast('Données importées et synchronisées ✅');
  } catch (e) { toast('Import impossible : ' + e.message); }
}
async function wipe() {
  if (!confirm('Supprimer définitivement tous tes cours, fiches, cartes et résultats ?') || prompt('Tape SUPPRIMER pour confirmer') !== 'SUPPRIMER') return;
  for (const col of COLS) live(col).forEach(x => removeItem(col, x.id));
  await sync();
  toast('Toutes les données ont été supprimées'); go('#/accueil');
}

/* ---------- Démarrage automatique ---------- */
async function boot() {
  setupPWA();
  const url = new URL(location.href);
  const urlPin = url.searchParams.get('pin');
  if (urlPin) {
    localStorage.setItem('app_pin', urlPin.trim());
    url.searchParams.delete('pin');
    history.replaceState(null, '', url.pathname + url.hash);
  }

  const cached = await idb.get('state:main').catch(() => null);
  if (cached && cached.settings) { S = merge(blank(), cached); applyTheme(); }

  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
  window.addEventListener('hashchange', render);
  window.addEventListener('online', () => { setSync('off'); sync(); });
  window.addEventListener('offline', () => setSync('off'));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
  setInterval(() => { if (document.visibilityState === 'visible') sync(); }, 60e3);

  try {
    const r = await fetch('/api/status', { headers: apiHeaders() });
    if (r.ok) {
      serverInfo = await r.json();
      if (serverInfo.pinRequired && !serverInfo.authorized) {
        return renderPinLock();
      }
      if (cached) {
        startApp();
        sync();
      } else {
        busyOn('Récupération de ton espace MEEF Coach…');
        await sync();
        busyOff();
        startApp();
      }
      return;
    }
  } catch {
    setSync('off');
  }
  startApp();
}

boot();