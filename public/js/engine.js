/* ---------- Utilitaires de base ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const now = () => Date.now();
const z2 = n => String(n).padStart(2, '0');
const dkey = (d = new Date()) => d.getFullYear() + '-' + z2(d.getMonth() + 1) + '-' + z2(d.getDate());
const cap = s => { s = String(s || '').trim(); return s.charAt(0).toUpperCase() + s.slice(1); };
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const rxe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const fmtDate = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const go = h => { location.hash = h; };

function toast(m, ms = 3200) {
  const d = document.createElement('div');
  d.className = 'toast';
  d.textContent = m;
  $('#toasts').appendChild(d);
  setTimeout(() => d.remove(), ms);
}
function modal(html) {
  $('#modal').innerHTML = `<div class="ov" onclick="if(event.target===this)closeModal()"><div class="box">${html}</div></div>`;
}
function closeModal() { $('#modal').innerHTML = ''; }
function busyOn(m) {
  let b = $('#busy');
  if (!b) { b = document.createElement('div'); b.id = 'busy'; b.className = 'busy'; document.body.appendChild(b); }
  b.innerHTML = `<div><div class="spin"></div><div id="busym">${esc(m)}</div></div>`;
}
function busyMsg(m) { const e = $('#busym'); if (e) e.textContent = m; }
function busyOff() { $('#busy')?.remove(); }
function download(name, content, type = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function copyText(txt) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(() => toast('Lien copié ✅')).catch(() => prompt('Copie ce lien :', txt));
  } else {
    prompt('Copie ce lien :', txt);
  }
}

/* ---------- Bibliothèques de lecture (PDF, Word, OCR photo) ---------- */
const LIBS = {
  pdf: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  pdfw: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
  mammoth: 'https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js',
  tess: 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js'
};
const loaded = {};
function loadScript(u) {
  return loaded[u] || (loaded[u] = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = u;
    s.onload = res;
    s.onerror = () => { delete loaded[u]; rej(new Error('Outil de lecture indisponible (connexion requise la première fois).')); };
    document.head.appendChild(s);
  }));
}

async function ocr(img, onp) {
  await loadScript(LIBS.tess);
  const r = await Tesseract.recognize(img, 'fra', {
    logger: m => { if (m.status === 'recognizing text' && onp) onp(m.progress); }
  });
  return r.data.text || '';
}

async function parsePDF(file, msg) {
  await loadScript(LIBS.pdf);
  pdfjsLib.GlobalWorkerOptions.workerSrc = LIBS.pdfw;
  const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const pg = await pdf.getPage(i);
    const tc = await pg.getTextContent();
    let t = '';
    for (const it of tc.items) t += (it.str || '') + (it.hasEOL ? '\n' : ' ');
    t = t.replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').trim();
    if (t.replace(/\s/g, '').length < 25) {
      msg(`Page ${i}/${pdf.numPages} scannée : reconnaissance du texte…`);
      const vp = pg.getViewport({ scale: 2 });
      const cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height;
      await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
      t = (await ocr(cv, p => msg(`Reconnaissance page ${i}/${pdf.numPages} – ${Math.round(p * 100)} %`))).trim();
    } else {
      msg(`Lecture page ${i}/${pdf.numPages}`);
    }
    pages.push(t);
  }
  return pages;
}

function paginate(text, size = 2800) {
  const paras = text.replace(/\r/g, '').split(/\n{2,}/);
  const pages = [];
  let cur = '';
  for (const p of paras) {
    if ((cur + p).length > size && cur) { pages.push(cur.trim()); cur = ''; }
    cur += p + '\n\n';
  }
  if (cur.trim()) pages.push(cur.trim());
  return pages.length ? pages : [''];
}

async function parseFile(file, msg) {
  const n = file.name.toLowerCase();
  if (n.endsWith('.pdf') || file.type === 'application/pdf') return parsePDF(file, msg);
  if (n.endsWith('.docx')) {
    await loadScript(LIBS.mammoth);
    msg('Lecture du document Word…');
    const r = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return paginate(r.value);
  }
  if (file.type.startsWith('image/') || /\.(png|jpe?g|heic|webp)$/.test(n)) {
    msg('Reconnaissance du texte de la photo…');
    return [(await ocr(file, p => msg(`Reconnaissance – ${Math.round(p * 100)} %`))).trim()];
  }
  if (n.endsWith('.doc')) throw new Error('Format .doc ancien non pris en charge : enregistre-le en .docx ou PDF.');
  return paginate(await file.text());
}

/* ---------- Analyse linguistique des cours ---------- */
const STOP = new Set(norm('alors au aucun aussi autre autres aux avant avec avoir bon car ce cela ceci celle celles celui ces cet cette chaque chez comme comment dans de des du donc dont elle elles en encore entre est et etaient etait etant ete etre eux fait faire faut fois font hors ici il ils je la le les leur leurs lui mais meme mes moins mon ne ni nos notre nous on ont ou par parce pas peu peut peuvent plus plusieurs pour pourquoi quand que quel quelle quelles quels qui sa sans se selon ses seulement si sien son sont sous soit sur ta tandis tellement tels tes ton tous tout toute toutes tres tu un une vos votre vous vu ça ainsi apres afin cas celui-ci doit doivent egalement etc lors notamment page partie chapitre exemple exemples permet permettent deux trois premier premiere certains certaines bien tres sera seront avait ainsi donc entre vers dès leurs elle-meme cette ceux quoi dire dit avez avons sommes suis etes').split(' '));
const stem = w => w.length > 4 ? w.replace(/(s|x)$/, '') : w;
const toks = s => norm(s).split(/[^a-z0-9]+/).filter(w => w.length > 2 && !STOP.has(w)).map(stem);

function analyze(pages) {
  const sents = [], chunks = [], heads = [];
  pages.forEach((pt, i) => {
    const p = i + 1;
    pt.split('\n').forEach(l => {
      l = l.trim();
      if (l.length > 3 && l.length < 90 && !/[,;]$/.test(l) && (/^((\d+\.)+\d*|\d+[.)]|[IVX]+[.)\-]|[A-H][.)])\s+\S/.test(l) || (l === l.toUpperCase() && /[A-ZÀ-Ü]{4}/.test(l))) && !heads.some(h => h.t === l)) {
        heads.push({ t: l.replace(/\.$/, ''), p });
      }
    });
    const flat = pt.replace(/-\n(?=[a-zà-ÿ])/g, '').replace(/\s*\n\s*/g, ' ');
    const ss = (flat.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || []).map(s => s.trim()).filter(s => s.length > 30 && s.length < 450);
    ss.forEach(s => sents.push({ s, p, n: norm(s) }));
    for (let j = 0; j < ss.length; j += 3) { const t = ss.slice(j, j + 3).join(' '); chunks.push({ p, t, tk: toks(t) }); }
    if (!ss.length && flat.trim().length > 10) chunks.push({ p, t: flat.slice(0, 700), tk: toks(flat.slice(0, 700)) });
  });
  const tf = new Map(), df = new Map(), disp = new Map();
  for (const c of chunks) {
    const w = c.t.toLowerCase().split(/[^a-z0-9à-ÿœæ'-]+/).map(x => x.replace(/^[a-z]'/, '')).filter(Boolean);
    const seen = new Set();
    for (let k = 0; k < w.length; k++) {
      const a = w[k]; if (a.length < 4 || STOP.has(norm(a)) || /^\d+$/.test(a)) continue;
      const terms = [a]; const b = w[k + 1];
      if (b && b.length > 3 && !STOP.has(norm(b)) && !/^\d+$/.test(b)) terms.push(a + ' ' + b);
      for (const t of terms) {
        const n = norm(t);
        tf.set(n, (tf.get(n) || 0) + (t.includes(' ') ? 1.6 : 1));
        if (!disp.has(n)) disp.set(n, t);
        if (!seen.has(n)) { seen.add(n); df.set(n, (df.get(n) || 0) + 1); }
      }
    }
  }
  const N = chunks.length || 1;
  const cand = [...tf].filter(([, f]) => f >= 2).map(([n, f]) => ({ k: disp.get(n), n, s: f * Math.log(1 + N / df.get(n)) })).sort((a, b) => b.s - a.s);
  const kw = [], kws = {};
  for (const c of cand) {
    if (kw.length >= 30) break;
    if (kw.some(k => norm(k).includes(c.n) || c.n.includes(norm(k)))) continue;
    kw.push(c.k); kws[c.n] = c.s;
  }
  const defs = [], dseen = new Set();
  const RX = /^(?:(?:le|la|les|un|une|des)\s+|l['’])?(.{3,60}?)\s*(?:\([^)]*\)\s*)?,?\s+(?:est|sont|désigne|désignent|correspond à|correspondent à|se définit comme|se définissent comme|consiste à|consiste en|signifie|représente|renvoie à)\s+(.{15,})$/i;
  const BAD = /^(il|elle|ils|elles|ce|cela|ceci|c['’]|on|cette|cet|ces|celui|celle|ceux|qui|tout|toute|il y|son|sa|ses|leur|leurs|notre|votre|mon|ma|l['’]objectif|le but|elle aussi)\b/i;
  const addDef = (t, d, p) => {
    t = cap(t.replace(/^(le|la|les|un|une|des)\s+|^l['’]/i, '').trim());
    const n = norm(t);
    if (t.length < 3 || dseen.has(n) || t.split(/\s+/).length > 6) return;
    dseen.add(n); defs.push({ t, d, p });
  };
  for (const { s, p } of sents) {
    if (defs.length >= 80) break;
    let m = s.match(/^on (?:appelle|nomme)\s+(.{3,50}?)\s+(?:le|la|les|l['’]|un|une|ce|ces|tout|toute)\b/i);
    if (m) { addDef(m[1], s, p); continue; }
    m = s.match(/^([^:]{3,50})\s?:\s(.{15,})$/);
    if (m && m[1].split(/\s+/).length <= 6 && !BAD.test(m[1])) { addDef(m[1], s, p); continue; }
    m = s.match(RX);
    if (m && !BAD.test(m[1]) && !/[,;]/.test(m[1])) addDef(m[1], s, p);
  }
  return { sents, chunks, heads: heads.slice(0, 40), kw, kws, defs };
}

const ANA = new Map();
function A(c) {
  let a = ANA.get(c.id);
  if (!a || a.v !== c.upd) { a = analyze(c.pages || []); a.v = c.upd; ANA.set(c.id, a); }
  return a;
}
function bestSentence(a, k) {
  const n = norm(k);
  const c = a.sents.filter(s => s.n.includes(n) && s.s.length < 280);
  return c.sort((x, y) => Math.abs(x.s.length - 140) - Math.abs(y.s.length - 140))[0];
}
function topSentences(a, m) {
  const keys = Object.keys(a.kws).slice(0, 18);
  const sc = a.sents.map((s, i) => ({
    ...s, i,
    sc: keys.reduce((t, k) => t + (s.n.includes(k) ? a.kws[k] : 0), 0) / Math.sqrt(Math.max(1, s.s.length / 100))
  }));
  return sc.sort((x, y) => y.sc - x.sc).slice(0, m).filter(s => s.sc > 0).sort((x, y) => x.i - y.i);
}
function search(q, courses, n = 5) {
  const qt = [...new Set(toks(q))];
  if (!qt.length) return [];
  const all = [];
  for (const c of courses) for (const ch of A(c).chunks) all.push({ c, ch });
  const N = all.length;
  if (!N) return [];
  const df = {};
  for (const t of qt) df[t] = all.filter(x => x.ch.tk.includes(t)).length;
  const avg = all.reduce((s, x) => s + x.ch.tk.length, 0) / N;
  return all.map(x => {
    let s = 0;
    for (const t of qt) {
      const f = x.ch.tk.filter(w => w === t).length;
      if (!f) continue;
      const idf = Math.log(1 + (N - df[t] + .5) / (df[t] + .5));
      s += idf * f * 2.2 / (f + 1.2 * (.25 + .75 * x.ch.tk.length / avg));
    }
    if (s && qt.some(t => norm(x.c.title).includes(t))) s *= 1.15;
    return { ...x, s };
  }).filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, n);
}

/* ---------- Générateurs : fiches, flashcards, quiz ---------- */
function makeFiche(c) {
  const a = A(c), sec = [];
  if (a.heads.length) sec.push({ h: 'Plan du cours', items: a.heads.slice(0, 25).map(h => ({ t: h.t, p: h.p })) });
  if (a.defs.length) sec.push({ h: 'Définitions essentielles', items: a.defs.slice(0, 25).map(d => ({ b: d.t, t: d.d, p: d.p })) });
  const kn = a.kw.slice(0, 12).map(k => { const s = bestSentence(a, k); return { b: cap(k), t: s ? s.s : '', p: s ? s.p : null }; }).filter(x => x.t);
  if (kn.length) sec.push({ h: 'Notions clés', items: kn });
  const top = topSentences(a, 10);
  if (top.length) sec.push({ h: 'À retenir', items: top.map(s => ({ t: s.s, p: s.p })) });
  if (!sec.length) sec.push({ h: 'Contenu', items: [{ t: 'Le cours contient trop peu de texte pour générer une fiche. Vérifie que le document a bien été lu.' }] });
  return { id: uid(), courseId: c.id, title: 'Fiche – ' + c.title, subject: c.subject, sections: sec, created: now() };
}

function makeCards(c, max = 30) {
  const a = A(c), out = [], fronts = new Set(live('cards').map(x => x.front));
  for (const d of a.defs) {
    if (out.length >= max) break;
    const f = `Définis : ${d.t}`;
    if (fronts.has(f)) continue;
    fronts.add(f); out.push({ front: f, back: d.d, p: d.p });
  }
  for (const k of a.kw) {
    if (out.length >= max) break;
    const s = bestSentence(a, k); if (!s) continue;
    const f = s.s.replace(new RegExp(rxe(k), 'ig'), '_____');
    if (f === s.s || fronts.has(f)) continue;
    fronts.add(f); out.push({ front: f, back: cap(k), p: s.p });
  }
  return out.map(x => ({ id: uid(), courseId: c.id, subject: c.subject, front: x.front, back: x.back, p: x.p, due: now(), ivl: 0, ef: 2.5, reps: 0, created: now() }));
}

function pickDistr(T, ans, k) {
  const na = norm(ans);
  return shuffle(T.filter(t => { const n = norm(t); return n !== na && !na.includes(n) && !n.includes(na); })).slice(0, k);
}

function genQuestions(courses, n) {
  const terms = new Set(), per = [];
  for (const c of courses) {
    const a = A(c);
    a.defs.forEach(d => terms.add(d.t));
    a.kw.slice(0, 25).forEach(k => terms.add(cap(k)));
    per.push({ c, a });
  }
  const T = [...terms], cand = [];
  for (const { c, a } of per) {
    a.defs.forEach(d => cand.push(() => {
      const ch = pickDistr(T, d.t, 3); if (ch.length < 2) return null;
      const masked = d.d.replace(new RegExp(rxe(d.t), 'ig'), '_____');
      const o = shuffle([d.t, ...ch]);
      return { q: 'Quelle notion correspond à cette définition ?', ctx: masked, ch: o, a: o.indexOf(d.t), e: d.d, p: d.p, cid: c.id };
    }));
    a.kw.slice(0, 22).forEach(k => {
      const s = bestSentence(a, k); if (!s) return;
      const K = cap(k);
      cand.push(() => {
        const masked = s.s.replace(new RegExp(rxe(k), 'ig'), '_____'); if (masked === s.s) return null;
        const ch = pickDistr(T, K, 3); if (ch.length < 2) return null;
        const o = shuffle([K, ...ch]);
        return { q: 'Complète avec la bonne notion :', ctx: masked, ch: o, a: o.indexOf(K), e: s.s, p: s.p, cid: c.id };
      });
      cand.push(() => {
        const other = pickDistr(T, K, 1)[0];
        const fake = !!other && Math.random() < .5;
        const txt = fake ? s.s.replace(new RegExp(rxe(k), 'i'), other.toLowerCase()) : s.s;
        if (fake && txt === s.s) return null;
        return { q: 'Vrai ou faux ?', ctx: txt, ch: ['Vrai', 'Faux'], a: fake ? 1 : 0, e: fake ? 'Faux. Phrase exacte du cours : « ' + s.s + ' »' : 'Vrai : c’est la formulation du cours.', p: s.p, cid: c.id };
      });
    });
  }
  shuffle(cand);
  const qs = [], seen = new Set();
  for (const f of cand) {
    if (qs.length >= n) break;
    const q = f();
    if (!q || seen.has(q.ctx)) continue;
    seen.add(q.ctx); qs.push(q);
  }
  return qs;
}

function createQuiz(courses, n, exam = 0, title) {
  const qs = genQuestions(courses, n);
  if (!qs.length) { toast('Pas assez de contenu pour créer un quiz. Importe un cours plus fourni.'); return null; }
  const subj = [...new Set(courses.map(c => c.subject))];
  return put('quizzes', {
    id: uid(),
    title: title || ((exam ? 'Examen blanc – ' : 'Quiz – ') + (courses.length === 1 ? courses[0].title : courses.length + ' cours')),
    subject: subj.length === 1 ? subj[0] : 'Mixte',
    courseIds: courses.map(c => c.id),
    qs, exam, created: now()
  });
}

function gradeCard(c, q) {
  if (q < 3) {
    c.reps = 0; c.ivl = 0; c.due = now() + 10 * 60e3; c.lapses = (c.lapses || 0) + 1;
  } else {
    c.reps = (c.reps || 0) + 1;
    c.ivl = c.reps === 1 ? 1 : c.reps === 2 ? 3 : Math.round((c.ivl || 1) * (c.ef || 2.5));
    if (q === 5) c.ivl = Math.round(c.ivl * 1.3) || 1;
    c.due = now() + c.ivl * 864e5;
  }
  c.ef = Math.max(1.3, (c.ef || 2.5) + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  c.last = now();
  put('cards', c);
}