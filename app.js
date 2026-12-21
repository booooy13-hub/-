'use strict';

/* ============================================================
   สนามคะแนน — กระดานคะแนนห้องเรียน
   ข้อมูลห้องเก็บที่ kvdb.io ( bucket = รหัสห้อง ) + cache ในเครื่อง
   ============================================================ */

const CLOUD = { base: 'https://textdb.online', prefix: 'scoreboard-' };

const AWARDS = [
  { k: 'correct', label: 'ตอบถูก', pts: 5 },
  { k: 'help', label: 'ช่วยงาน', pts: 3 },
  { k: 'checkin', label: 'เช็กชื่อ', pts: 3 }
];
const PRICES = { box: 10, shield: 12, gift: 5 };
const GIFT_CAP = 10;
const RAR = { common: { name: 'ทั่วไป', w: 50 }, rare: { name: 'หายาก', w: 30 }, epic: { name: 'สุดยอด', w: 15 }, legend: { name: 'ตำนาน', w: 5 } };
const ANIMALS = {
  rabbit: { r: 'common', name: 'กระต่ายนักวิ่ง', desc: 'ได้ +10 คะแนนทันที' },
  turtle: { r: 'common', name: 'เต่าใจเย็น', desc: 'ได้ +5 คะแนน และโล่กันการขโมย 1 ครั้ง' },
  pigeon: { r: 'common', name: 'นกพิราบสื่อสาร', desc: 'สลับคะแนนของตัวเองกับเพื่อน 1 คน (สุ่มให้)' },
  raccoon: { r: 'rare', name: 'แรคคูนจอมโจร', desc: 'ขโมยคะแนนจากเพื่อนที่เลือก 1 คน จำนวน 15 คะแนน', t: 1 },
  monkey: { r: 'rare', name: 'ลิงจอมซน', desc: 'แกล้งเพื่อน 1 คน ให้อดกล่องสุ่มครั้งถัดไป', t: 1 },
  fox: { r: 'rare', name: 'สุนัขจิ้งจอกเจ้าเล่ห์', desc: 'ขโมยโล่ของเพื่อนที่เลือกมาเป็นของตัวเอง', t: 1 },
  wolf: { r: 'epic', name: 'หมาป่าจ่าฝูง', desc: 'ขโมยคะแนนจากเพื่อนทุกคน คนละ 5 คะแนน (คนมีโล่ใช้โล่กัน)' },
  chameleon: { r: 'epic', name: 'กิ้งก่าเปลี่ยนสี', desc: 'คัดลอกสกิลของสัตว์ตัวล่าสุดที่เพื่อนในห้องเพิ่งสุ่มได้' },
  dragon: { r: 'legend', name: 'มังกรทองคำ', desc: 'รับ +50 คะแนนทันที' },
  phoenix: { r: 'legend', name: 'นกฟีนิกซ์', desc: 'ล้างสถานะโดนแกล้งของตัวเอง และแจก +10 คะแนนให้เพื่อนทั้งห้อง' }
};
const SHOP = {
  box: { name: 'กล่องสุ่มสัตว์', desc: 'เพิ่มกล่องสุ่ม 1 กล่อง' },
  shield: { name: 'โล่', desc: 'กันการขโมยได้ 1 ครั้ง ใช้เองอัตโนมัติ' },
  gift: { name: 'บัตรมอบคะแนน', desc: 'มอบคะแนนของตัวเองให้เพื่อน สูงสุด ' + GIFT_CAP }
};
const RUSH = { rabbit: 10, dragon: 50 };

/* ---------- dom helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const ICONS = {
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 12a8.5 8.5 0 1 1-2.6-6.1"/><path d="M20.5 4.5v5h-5"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 15.2A8.4 8.4 0 0 1 8.8 4a8.5 8.5 0 1 0 11.2 11.2Z"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4"/><path d="M8.5 7.5 12 4l3.5 3.5"/><path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"/><path d="M9 7V5h6v2"/><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"/></svg>',
  teacher: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>',
  student: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"/><path d="M7.5 10.5 12 15l4.5-4.5"/><path d="M5 19h14"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V5"/><path d="M7.5 9.5 12 5l4.5 4.5"/><path d="M5 19h14"/></svg>'
};

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else e.setAttribute(k, String(v));
  }
  for (const c of kids.flat(9)) {
    if (c == null || c === false || c === '') continue;
    e.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return e;
}
function icon(name) {
  const s = document.createElement('span');
  s.className = 'ico';
  s.innerHTML = ICONS[name] || '';
  return s;
}
let toastTimer = null;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  el.classList.remove('in');
  void el.offsetWidth;
  el.classList.add('in');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

/* ---------- storage keys ---------- */
const K = {
  role: 'sb.role',
  room: 'sb.room',
  theme: 'sb.theme',
  local: 'sb.local',
  me: r => 'sb.me.' + (r || 'local'),
  teach: r => 'sb.teach.' + r,
  cache: r => 'sb.cache.' + r,
  token: 'sb.ghtoken'
};
const safeGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const safeSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } };
const safeDel = k => { try { localStorage.removeItem(k); } catch (e) { } };

/* ---------- state model ---------- */
function freshState() {
  return { v: 2, rev: 0, updatedAt: 0, conf: { className: '', teacherPin: '' }, students: {}, log: [], meta: {} };
}
function normalizeState(d) {
  const s = freshState();
  if (!d || typeof d !== 'object') return s;
  s.v = 2;
  s.rev = Number(d.rev) || 0;
  s.updatedAt = Number(d.updatedAt) || s.rev;
  s.conf = Object.assign({ className: '', teacherPin: '' }, d.conf || {});
  s.students = (d.students && typeof d.students === 'object') ? d.students : {};
  let log = d.log;
  if (log && !Array.isArray(log)) log = Object.values(log);
  s.log = Array.isArray(log) ? log.map(x => ({ ts: Number(x && x.ts) || 0, text: String((x && x.text) || ''), sid: String((x && x.sid) || '') })) : [];
  s.meta = (d.meta && typeof d.meta === 'object') ? d.meta : {};
  for (const id of Object.keys(s.students)) {
    const st = s.students[id] || {};
    s.students[id] = Object.assign({ name: 'ไม่มีชื่อ', points: 0, boxes: 0, shield: 0, prank: 0, animal: '', items: { gift: 0 }, lastCheckin: '', pin: '' }, st);
    if (!s.students[id].items || typeof s.students[id].items !== 'object') s.students[id].items = { gift: 0 };
    s.students[id].name = String(s.students[id].name);
    s.students[id].pin = String(s.students[id].pin || '');
    s.students[id].points = Number(s.students[id].points) || 0;
  }
  return s;
}

const A = {
  role: null, room: null, state: null, localMode: false,
  tab: null, sel: null, pending: null, confirmDel: '', sortMode: 'name',
  me: null, teacherAuthed: false,
  sync: 'idle', lastPull: 0, dirty: false, saving: false,
  addOpen: false, booted: false
};

/* ---------- cloud ---------- */
// ช่องทางเก็บข้อมูล: textdb.online (ชั่วคราว) หรือ GitHub Gist (ถาวร มีประวัติทุกเวอร์ชัน)
function parseRoom(room) {
  const m = /^gh-(.+)-([0-9a-f]{16,40})$/.exec(String(room || ''));
  if (m) return { kind: 'gist', owner: m[1], id: m[2] };
  return { kind: 'textdb', code: room };
}
const gistToken = () => safeGet(K.token) || '';

async function apiGet(room) {
  const r = parseRoom(room);
  if (r.kind === 'gist') {
    const res = await fetch('https://gist.githubusercontent.com/' + r.owner + '/' + r.id + '/raw/state.json?_=' + Date.now(), { cache: 'no-store' });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const txt = (await res.text()).trim();
    if (!txt) return null;
    return JSON.parse(txt);
  }
  const res = await fetch(CLOUD.base + '/' + CLOUD.prefix + encodeURIComponent(r.code) + '?_=' + Date.now(), { cache: 'no-store' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const txt = (await res.text()).trim();
  if (!txt) return null;
  return JSON.parse(txt);
}
async function ghApi(path, token, method, body) {
  const res = await fetch('https://api.github.com' + path, {
    method: method || 'GET',
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json'
    },
    body: body ? JSON.stringify(body) : undefined
  });
  if (!res.ok) {
    const t = await res.text().catch(() => '');
    throw new Error('GitHub ' + res.status + ' ' + t.slice(0, 140));
  }
  return res.json();
}
async function apiPut(code, data) {
  const r = parseRoom(code);
  if (r.kind === 'gist') {
    const token = gistToken();
    if (!token) throw new Error('no token');
    await ghApi('/gists/' + r.id, token, 'PATCH', { files: { 'state.json': { content: JSON.stringify(data) } } });
    return;
  }
  const body = 'key=' + encodeURIComponent(CLOUD.prefix + r.code) + '&value=' + encodeURIComponent(JSON.stringify(data));
  const res = await fetch(CLOUD.base + '/update', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const j = await res.json().catch(() => null);
  if (j && j.status === 0) throw new Error(String(j.error || 'update failed'));
}
function newRoomCode() {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  const buf = new Uint8Array(10);
  if (self.crypto && crypto.getRandomValues) crypto.getRandomValues(buf);
  else for (let i = 0; i < buf.length; i++) buf[i] = Math.floor(Math.random() * 256);
  let out = '';
  for (const b of buf) out += abc[b % abc.length];
  return out;
}
async function apiCreateRoom() {
  for (let i = 0; i < 5; i++) {
    const code = newRoomCode();
    const existing = await apiGet(code);
    if (!existing) return code;
  }
  throw new Error('room code not available');
}
async function createGistRoom(token, state) {
  const me = await ghApi('/user', token);
  const g = await ghApi('/gists', token, 'POST', {
    description: 'สนามคะแนน — ข้อมูลห้องเรียน' + (state.conf && state.conf.className ? ' ' + state.conf.className : ''),
    public: false,
    files: { 'state.json': { content: JSON.stringify(state) } }
  });
  return { room: 'gh-' + me.login + '-' + g.id, owner: me.login, id: g.id, html_url: g.html_url };
}

function cacheLocal() {
  if (!A.state) return;
  try { safeSet(A.room ? K.cache(A.room) : K.local, JSON.stringify(A.state)); } catch (e) { }
}
function readCache() {
  const key = A.room ? K.cache(A.room) : K.local;
  try {
    const raw = safeGet(key);
    if (!raw) return null;
    return normalizeState(JSON.parse(raw));
  } catch (e) { return null; }
}

let pushTimer = null;
function schedulePush() {
  cacheLocal();
  if (!A.room) { A.dirty = false; setSync('local'); return; }
  A.dirty = true;
  setSync('saving');
  clearTimeout(pushTimer);
  pushTimer = setTimeout(pushNow, A.room && parseRoom(A.room).kind === 'gist' ? 900 : 300);
}
async function pushNow() {
  if (!A.room || !A.state || A.saving) return;
  A.saving = true;
  A.state.rev = Date.now();
  A.state.updatedAt = A.state.rev;
  const sent = A.state.rev;
  try {
    await apiPut(A.room, A.state);
    A.lastPull = Date.now();
    cacheLocal();
    if (A.state.rev === sent) { A.dirty = false; setSync('ok'); }
    else { schedulePush(); }
  } catch (e) {
    setSync('offline');
  } finally {
    A.saving = false;
  }
}
async function pull(opts) {
  const silent = !!(opts && opts.silent);
  if (!A.room) return;
  if (A.role === 'teacher' && A.dirty) return;
  try {
    const d = await apiGet(A.room);
    A.lastPull = Date.now();
    if (d) {
      const next = normalizeState(d);
      const changed = !A.state || next.rev > (A.state.rev || 0) || next.updatedAt > (A.state.updatedAt || 0);
      if (changed) {
        A.state = next;
        cacheLocal();
        softRender();
      } else if (!silent) {
        renderChrome();
      }
    } else if (!A.state) {
      A.state = freshState();
      softRender();
    }
    if (A.sync !== 'saving') setSync('ok');
  } catch (e) {
    setSync('offline');
  }
}

/* ---------- derived ---------- */
const students = () => (A.state && A.state.students) || {};
const stu = id => students()[id];
const pts = id => Number((students()[id] || {}).points) || 0;
const genPin = () => String(Math.floor(1000 + Math.random() * 9000));
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const today = () => new Date().toLocaleDateString('sv-SE');
const byName = (a, b) => String(students()[a].name).localeCompare(String(students()[b].name), 'th', { numeric: true });
const byPts = (a, b) => pts(b) - pts(a) || byName(a, b);
function ranked() {
  const ids = Object.keys(students()).sort(byPts);
  let prev = null, prevRank = 0;
  return ids.map((id, i) => {
    const p = pts(id);
    const rk = (prev !== null && p === prev) ? prevRank : i + 1;
    prev = p; prevRank = rk;
    return { id, s: students()[id], points: p, rank: rk };
  });
}
function effective(key) {
  if (key !== 'chameleon') return key;
  const l = (A.state.meta || {}).last;
  return l && l !== 'chameleon' && ANIMALS[l] ? l : '';
}
function needsTarget(key) {
  const e = effective(key);
  return !!(e && ANIMALS[e].t);
}
function timeShort(ts) {
  try { return new Date(ts).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }); }
  catch (e) { return ''; }
}
function fullLink() {
  if (!A.room) return '';
  return location.origin + location.pathname + '?room=' + encodeURIComponent(A.room);
}

/* ---------- mutations ---------- */
function logEvent(text, sid) {
  if (!A.state) return;
  A.state.log.unshift({ ts: Date.now(), text: String(text), sid: String(sid || '') });
  if (A.state.log.length > 500) A.state.log.length = 500;
}
function commit() {
  if (!A.state) return;
  while (A.state.log.length > 1 && JSON.stringify(A.state).length > 60000) A.state.log.pop();
  A.state.rev = Date.now();
  A.state.updatedAt = A.state.rev;
  cacheLocal();
  schedulePush();
  render();
}
function addStudent(name, pin) {
  const id = rid();
  A.state.students[id] = {
    name: name, points: 0, boxes: 0, shield: 0, prank: 0, animal: '', items: { gift: 0 },
    lastCheckin: '', pin: pin || genPin(), createdAt: Date.now()
  };
  A.sel = id; A.pending = null;
  logEvent('เพิ่มนักเรียน ' + name, id);
  commit();
  toast('เพิ่ม ' + name + ' แล้ว · รหัส ' + A.state.students[id].pin);
}
function award(id, a) {
  const s = stu(id); if (!s) return;
  if (a.k === 'checkin' && s.lastCheckin === today()) { toast(s.name + ' เช็กชื่อวันนี้แล้ว'); return; }
  const blocked = (s.prank || 0) > 0;
  s.points = (s.points || 0) + a.pts;
  if (blocked) s.prank = s.prank - 1; else s.boxes = (s.boxes || 0) + 1;
  if (a.k === 'checkin') s.lastCheckin = today();
  logEvent(s.name + ' ได้ +' + a.pts + ' คะแนน (' + a.label + ')' + (blocked ? ' แต่โดนลิงแกล้ง จึงอดกล่องสุ่มครั้งนี้' : ''), id);
  commit();
  toast('ให้ ' + s.name + ' +' + a.pts + ' แล้ว' + (blocked ? ' (โดนแกล้ง อดกล่อง)' : ''));
}
function adjust(id, delta) {
  const s = stu(id); if (!s || !delta) return;
  s.points = Math.max(0, (s.points || 0) + delta);
  logEvent('ครูปรับคะแนน ' + s.name + ' ' + (delta > 0 ? '+' : '') + delta + ' (เหลือ ' + s.points + ')', id);
  commit();
  toast('ปรับคะแนนแล้ว');
}
function openBox(id) {
  const s = stu(id);
  if (!s || (s.boxes || 0) < 1 || s.animal) return;
  let r = Math.random() * 100, rar = 'common';
  for (const k of Object.keys(RAR)) { if (r < RAR[k].w) { rar = k; break; } r -= RAR[k].w; }
  const pool = Object.keys(ANIMALS).filter(k => ANIMALS[k].r === rar);
  const pick = pool[Math.floor(Math.random() * pool.length)];
  s.boxes = s.boxes - 1;
  s.animal = pick;
  if (pick !== 'chameleon') A.state.meta.last = { animal: pick, by: s.name, ts: Date.now() };
  logEvent(s.name + ' เปิดกล่องได้ ' + ANIMALS[pick].name + ' (' + RAR[rar].name + ')', id);
  commit();
  toast('ได้ ' + ANIMALS[pick].name + ' (' + RAR[rar].name + ')');
}
function buy(id, k) {
  const s = stu(id); if (!s) return;
  const p = PRICES[k];
  if ((s.points || 0) < p) { toast('คะแนนไม่พอ'); return; }
  s.points = s.points - p;
  if (k === 'box') s.boxes = (s.boxes || 0) + 1;
  else if (k === 'shield') s.shield = (s.shield || 0) + 1;
  else s.items.gift = ((s.items || {}).gift || 0) + 1;
  logEvent(s.name + ' ซื้อ' + SHOP[k].name + ' (-' + p + ')', id);
  commit();
  toast('ซื้อแล้ว');
}
function useAnimal(id, tid) {
  const s = stu(id); if (!s || !s.animal) return;
  const key = s.animal, eff = effective(key), AN = eff ? ANIMALS[eff] : null;
  const t = tid ? stu(tid) : null;
  if (AN && AN.t && (!t || tid === id)) { toast('เลือกเพื่อนก่อน'); return; }
  A.pending = null;
  const who = s.name;
  const pre = key === 'chameleon' ? 'กิ้งก่าเปลี่ยนสีคัดลอก' + (AN ? AN.name : 'ไม่ได้') + ' ' : '';
  let msg = '';
  if (!eff) {
    s.points = (s.points || 0) + 5;
    msg = 'ใช้กิ้งก่าเปลี่ยนสีแต่ยังไม่มีสัตว์ให้คัดลอก ได้ +5 คะแนน';
  } else if (eff === 'rabbit') {
    s.points = (s.points || 0) + RUSH.rabbit; msg = pre + 'ใช้กระต่ายนักวิ่ง ได้ +10 คะแนน';
  } else if (eff === 'dragon') {
    s.points = (s.points || 0) + RUSH.dragon; msg = pre + 'ใช้มังกรทองคำ ได้ +50 คะแนน';
  } else if (eff === 'turtle') {
    s.points = (s.points || 0) + 5; s.shield = (s.shield || 0) + 1; msg = pre + 'ใช้เต่าใจเย็น ได้ +5 คะแนนและโล่ 1 อัน';
  } else if (eff === 'pigeon') {
    const others = Object.keys(students()).filter(x => x !== id);
    if (!others.length) { toast('ยังไม่มีเพื่อนให้สลับ'); return; }
    const oid = others[Math.floor(Math.random() * others.length)], o = stu(oid);
    const myOld = s.points || 0, theirOld = o.points || 0;
    s.points = theirOld; o.points = myOld;
    msg = pre + 'ใช้นกพิราบ สลับคะแนนกับ ' + o.name + ' (' + myOld + ' ↔ ' + theirOld + ')';
    logEvent(o.name + ' โดนนกพิราบของ ' + who + 'สลับคะแนน', oid);
  } else if (eff === 'raccoon') {
    if ((t.shield || 0) > 0) {
      t.shield = t.shield - 1;
      msg = pre + 'ใช้แรคคูนขโมยจาก ' + t.name + ' แต่โล่กันไว้ได้';
    } else {
      const amt = Math.min(15, t.points || 0);
      if (amt > 0) t.points = t.points - amt;
      s.points = (s.points || 0) + amt;
      msg = pre + 'ใช้แรคคูนขโมย ' + amt + ' คะแนนจาก ' + t.name;
    }
    logEvent(t.name + ' โดนแรคคูนขโมยคะแนน', tid);
  } else if (eff === 'monkey') {
    t.prank = 1; msg = pre + 'ใช้ลิงแกล้ง ' + t.name + ' ให้อดกล่องสุ่มครั้งถัดไป';
    logEvent(t.name + ' โดนลิงแกล้ง ให้อดกล่องสุ่มครั้งถัดไป', tid);
  } else if (eff === 'fox') {
    if ((t.shield || 0) > 0) {
      t.shield = t.shield - 1; s.shield = (s.shield || 0) + 1;
      msg = pre + 'ใช้สุนัขจิ้งจอกขโมยโล่ของ ' + t.name;
      logEvent(t.name + ' โดนสุนัขจิ้งจอกขโมยโล่', tid);
    } else msg = pre + 'ใช้สุนัขจิ้งจอกกับ ' + t.name + ' แต่ไม่มีโล่ให้ขโมย';
  } else if (eff === 'wolf') {
    let total = 0, blocked = 0;
    for (const oid of Object.keys(students()).filter(x => x !== id)) {
      const o = stu(oid);
      if ((o.shield || 0) > 0) { o.shield = o.shield - 1; blocked++; continue; }
      const amt = Math.min(5, o.points || 0);
      if (amt > 0) { o.points = o.points - amt; total += amt; logEvent(o.name + ' ถูกหมาป่าจ่าฝูงขโมย ' + amt + ' คะแนน', oid); }
    }
    s.points = (s.points || 0) + total;
    msg = pre + 'ใช้หมาป่าจ่าฝูง ขโมยรวม ' + total + ' คะแนน' + (blocked ? ' (มี ' + blocked + ' คนใช้โล่กัน)' : '');
  } else if (eff === 'phoenix') {
    let n = 0;
    for (const oid of Object.keys(students()).filter(x => x !== id)) {
      const o = stu(oid);
      o.points = (o.points || 0) + 10; n++;
      logEvent(o.name + ' ได้ +10 คะแนนจากนกฟีนิกซ์ของ ' + who, oid);
    }
    s.prank = 0;
    msg = pre + 'ใช้นกฟีนิกซ์ ล้างสถานะโดนแกล้ง และแจก +10 ให้เพื่อน ' + n + ' คน';
  }
  s.animal = '';
  logEvent(who + ' ' + msg, id);
  commit();
  toast(who + ' ' + msg);
}
function doGift(id, tid, amt) {
  const s = stu(id), t = stu(tid);
  if (!s || !t || id === tid || ((s.items || {}).gift || 0) < 1) return;
  if ((s.points || 0) < 1) { toast('คะแนนไม่พอ'); return; }
  amt = Math.max(1, Math.min(GIFT_CAP, Math.floor(amt) || 0, s.points || 0));
  A.pending = null;
  s.points = s.points - amt;
  s.items.gift = s.items.gift - 1;
  t.points = (t.points || 0) + amt;
  logEvent(s.name + ' มอบ ' + amt + ' คะแนนให้ ' + t.name, id);
  logEvent(t.name + ' ได้รับ ' + amt + ' คะแนนจาก ' + s.name, tid);
  commit();
  toast('มอบแล้ว');
}
function removeStudent(id) {
  const s = stu(id); if (!s) return;
  const name = s.name;
  delete A.state.students[id];
  A.confirmDel = ''; A.sel = ''; A.pending = null;
  if (A.me === id) A.me = null;
  logEvent('ลบนักเรียน ' + name + ' ออกจากห้อง', '');
  commit();
  toast('ลบ ' + name + ' แล้ว');
}
function rerollPin(id) {
  const s = stu(id); if (!s) return;
  s.pin = genPin();
  logEvent('ตั้งรหัสใหม่ให้ ' + s.name, id);
  commit();
  toast('ตั้งรหัสใหม่แล้ว · ' + s.pin);
}

/* ---------- sync chrome ---------- */
function setSync(state) {
  A.sync = state;
  const chip = $('#syncChip');
  if (!chip) return;
  chip.hidden = !A.room && A.role !== 'teacher';
  chip.dataset.state = state;
  const txt = $('#syncText');
  if (state === 'saving') txt.textContent = 'กำลังบันทึก';
  else if (state === 'offline') txt.textContent = 'ออฟไลน์';
  else if (state === 'local') txt.textContent = 'ในเครื่องนี้';
  else txt.textContent = A.lastPull ? 'อัปเดต ' + timeShort(A.lastPull) : 'ออนไลน์';
}

/* ---------- views ---------- */
function renderChrome() {
  const cls = (A.state && A.state.conf && A.state.conf.className) || '';
  const label = $('#classLabel');
  if (A.role === 'teacher') label.textContent = cls ? 'ห้อง ' + cls : 'โหมดครู';
  else if (A.role === 'student') label.textContent = cls ? 'ห้อง ' + cls : 'กระดานคะแนนห้องเรียน';
  else label.textContent = 'กระดานคะแนนห้องเรียน';

  $('#roleBtn').hidden = !A.role;
  $('#roleBtn').textContent = A.role === 'teacher' ? 'โหมดนักเรียน' : 'โหมดครู';
  $('#roleBtn').onclick = () => {
    if (A.role === 'teacher') { A.role = 'student'; safeSet(K.role, 'student'); A.tab = 'board'; render(); }
    else askTeacher();
  };

  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  const tb = $('#themeBtn');
  tb.replaceChildren(icon(dark ? 'sun' : 'moon'));
  tb.onclick = () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    safeSet(K.theme, next);
    renderChrome();
  };
  if (!A.role) $('#syncChip').hidden = true;
}

function renderTabs() {
  const nav = $('#tabs');
  if (!A.role || (A.role === 'teacher' && !A.state)) { nav.hidden = true; nav.replaceChildren(); return; }
  nav.hidden = false;
  const items = A.role === 'teacher'
    ? [{ id: 'students', label: 'นักเรียน' }, { id: 'board', label: 'กระดานคะแนน' }, { id: 'room', label: 'ห้องเรียน' }]
    : [{ id: 'board', label: 'กระดานคะแนน' }, { id: 'me', label: 'ของฉัน' }];
  if (!items.some(i => i.id === A.tab)) A.tab = items[0].id;
  nav.replaceChildren(...items.map(it => h('button', {
    class: 'tab', type: 'button', role: 'tab',
    'aria-selected': String(A.tab === it.id),
    onclick: () => { A.tab = it.id; render(); }
  }, it.label)));
}

function gateView() {
  const wrap = h('div', { class: 'gate' });
  wrap.append(
    h('div', { class: 'stack' },
      h('h1', { class: 'gate-title' }, 'สนามคะแนน'),
      h('p', { class: 'gate-lead' }, 'กระดานคะแนนของห้องเรียน ครูให้คะแนนจากแท็บเล็ต นักเรียนเปิดลิงก์ห้องแล้วเข้าดูคะแนนของตัวเองได้จากมือถือ')
    ),
    h('div', { class: 'gate-actions' },
      h('button', { class: 'gate-card', type: 'button', onclick: () => enterTeacher() },
        icon('teacher'), h('b', {}, 'ฉันเป็นครู'), h('span', { class: 'gate-note' }, 'ให้คะแนน เปิดกล่องสุ่ม และแชร์ลิงก์ให้ห้อง')),
      h('button', { class: 'gate-card', type: 'button', onclick: () => enterStudent() },
        icon('student'), h('b', {}, 'ฉันเป็นนักเรียน'), h('span', { class: 'gate-note' }, 'เข้าดูคะแนนและอันดับของตัวเอง'))
    ),
    h('p', { class: 'gate-note' }, A.room ? ('เชื่อมต่อห้อง ' + A.room) : 'ถ้ามีลิงก์ห้องจากครู เปิดลิงก์นั้นได้เลย')
  );
  return wrap;
}

function loadingView() {
  return h('section', { class: 'card' }, h('p', { class: 'hint' }, 'กำลังโหลดข้อมูลห้อง…'));
}

function boardView() {
  const list = ranked();
  const cls = (A.state && A.state.conf && A.state.conf.className) || '';
  const metaBits = [];
  if (cls) metaBits.push('ห้อง ' + cls);
  if (list.length) metaBits.push(list.length + ' คน');
  if (A.room && A.lastPull) metaBits.push('อัปเดต ' + timeShort(A.lastPull));

  const top = list.slice(0, 10);
  const max = Math.max(1, list[0] ? list[0].points : 1);
  const mine = A.me ? list.find(e => e.id === A.me) : null;

  const refreshBtn = h('button', {
    class: 'btn on-board sm', type: 'button',
    onclick: async (ev) => {
      const b = ev.currentTarget;
      b.disabled = true;
      await pull({ silent: true });
      b.disabled = false;
      render();
      if (A.sync !== 'offline') toast('อัปเดตแล้ว');
    }
  }, icon('refresh'), 'อัปเดต');

  const board = h('section', { class: 'board', 'aria-label': '10 อันดับแรก' },
    h('div', { class: 'board-head' },
      h('div', {},
        h('h2', {}, '10 อันดับแรก'),
        h('p', { class: 'board-meta' }, metaBits.join(' · ') || 'ยังไม่มีคะแนนในห้องนี้')
      ),
      h('div', { class: 'board-tools' }, refreshBtn)
    ),
    top.length
      ? h('ol', { class: 'lanes' }, ...top.map(e => laneRow(e, max)))
      : h('p', { class: 'board-empty' }, A.role === 'teacher'
        ? 'ยังไม่มีนักเรียนในห้อง กดแท็บ “นักเรียน” แล้วเพิ่มชื่อก่อน'
        : 'ยังไม่มีนักเรียนในห้องนี้ รอครูเพิ่มชื่อก่อนนะ')
  );

  const parts = [board];

  if (mine && mine.rank > 10) {
    parts.push(h('section', { class: 'board pinned-rank', 'aria-label': 'อันดับของคุณ' },
      h('div', { class: 'board-head' },
        h('h2', {}, 'อันดับของคุณ'),
        h('p', { class: 'board-meta' }, 'อยู่นอก 10 อันดับแรก แต่คะแนนยังวิ่งอยู่')
      ),
      h('ol', { class: 'lanes' }, laneRow(mine, max))
    ));
  }

  if (list.length > 10) {
    parts.push(h('section', { class: 'card roster', 'aria-label': 'ทุกคนในห้อง' },
      h('div', { class: 'roster-head' },
        h('h2', {}, 'ทุกคนในห้อง'),
        h('span', { class: 'muted small tnum' }, list.length + ' คน')
      ),
      h('div', { class: 'roster-list' }, ...list.map(e => rosterRow(e)))
    ));
  }

  return h('div', { class: 'stack' }, ...parts);
}

function laneRow(e, max) {
  const pct = Math.max(2, Math.round((e.points / max) * 100));
  const isMe = e.id === A.me;
  return h('li', {
    class: 'lane' + (e.rank <= 3 ? ' is-top' : '') + (isMe ? ' is-me' : ''),
    'data-rank': e.rank,
    'aria-label': 'อันดับ ' + e.rank + ' ' + e.s.name + ' ' + e.points + ' คะแนน'
  },
    h('span', { class: 'lane-no', 'aria-hidden': 'true' }, String(e.rank).padStart(2, '0')),
    h('div', { class: 'lane-body' },
      h('div', { class: 'lane-top' },
        h('span', { class: 'lane-name' }, e.s.name, isMe ? h('span', { class: 'me-chip' }, 'คุณ') : null),
        h('span', { class: 'lane-pts tnum' }, String(e.points))
      ),
      h('span', { class: 'lane-track', 'aria-hidden': 'true' }, h('i', { style: 'width:' + pct + '%' }))
    )
  );
}

function rosterRow(e) {
  const isMe = e.id === A.me;
  return h('div', { class: 'roster-row' + (e.rank <= 10 ? ' is-top' : '') + (isMe ? ' is-me' : '') },
    h('span', { class: 'roster-rank tnum' }, String(e.rank)),
    h('span', { class: 'roster-name' }, e.s.name, isMe ? h('span', { class: 'me-chip' }, 'คุณ') : null),
    h('span', { class: 'roster-pts tnum' }, String(e.points))
  );
}

/* ---------- student ---------- */
function canStudentWrite() {
  return parseRoom(A.room || '').kind === 'textdb';
}
async function studentDo(fn) {
  if (!canStudentWrite()) { toast('ห้องนี้ให้ครูกดซื้อ/เปิดกล่องให้'); return; }
  try {
    const f = await apiGet(A.room);
    if (f) {
      const n = normalizeState(f);
      if (n.updatedAt > (A.state.updatedAt || 0)) A.state = n;
    }
  } catch (e) { }
  fn();
}

function useSkill(id, tid) {
  if (A.role === 'student') studentDo(() => useAnimal(id, tid || undefined));
  else useAnimal(id, tid);
}

function stamp(ts) {
  try {
    const d = new Date(ts);
    const dd = String(d.getDate()).padStart(2, '0'), mm = String(d.getMonth() + 1).padStart(2, '0');
    return dd + '/' + mm + ' ' + d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
  } catch (e) { return ''; }
}
function openHistory(scope) {
  const all = (A.state && A.state.log) || [];
  const rows = scope === 'me' ? all.filter(e => e.sid === A.me) : all;
  const listEl = h('div', { class: 'log-list' });
  const countEl = h('span', { class: 'hint' });
  function fill(q) {
    const needle = String(q || '').trim().toLowerCase();
    const shown = needle ? rows.filter(e => e.text.toLowerCase().includes(needle)) : rows;
    countEl.textContent = shown.length + ' รายการ' + (rows.length !== all.length ? ' จากทั้งหมดของฉัน' : '');
    listEl.replaceChildren(...(shown.length
      ? shown.map(e => h('div', { class: 'log-row' }, h('time', { class: 'tnum' }, stamp(e.ts)), h('span', {}, e.text)))
      : [h('p', { class: 'hint', style: 'padding:12px 0' }, rows.length ? 'ไม่พบรายการที่ค้นหา' : 'ยังไม่มีประวัติ')]));
  }
  const search = h('input', { type: 'text', placeholder: 'ค้นหา เช่น ชื่อเพื่อน หรือ “เปิดกล่อง”', 'aria-label': 'ค้นหาประวัติ' });
  search.addEventListener('input', () => fill(search.value));
  fill('');
  const dlg = $('#dlg');
  dlg.classList.add('wide');
  dlg.replaceChildren(h('div', { class: 'dlg-body' },
    h('h2', {}, scope === 'me' ? 'ประวัติของฉันทั้งหมด' : 'ประวัติทั้งหมดของห้อง'),
    h('label', { class: 'field' }, search),
    countEl,
    listEl,
    h('div', { class: 'dlg-actions' },
      h('button', { class: 'btn', type: 'button', onclick: () => { dlg.classList.remove('wide'); dlg.close(); } }, 'ปิด')
    )
  ));
  dlg.addEventListener('close', () => dlg.classList.remove('wide'), { once: true });
  if (!dlg.open) dlg.showModal();
}

function loginView() {
  const list = Object.keys(students()).sort(byName);
  if (!list.length) {
    return h('section', { class: 'card stack' },
      h('h2', {}, 'เข้าดูคะแนนของฉัน'),
      h('p', { class: 'hint' }, A.state ? 'ยังไม่มีรายชื่อนักเรียนในห้องนี้ รอครูเพิ่มชื่อก่อน แล้วเปิดหน้านี้ใหม่อีกครั้ง' : 'กำลังโหลดรายชื่อ…'));
  }
  const sel = h('select', { id: 'loginName', 'aria-label': 'เลือกชื่อของฉัน' },
    h('option', { value: '' }, '— เลือกชื่อของฉัน —'),
    ...list.map(id => h('option', { value: id }, students()[id].name))
  );
  const pin = h('input', {
    type: 'password', id: 'loginPin', inputmode: 'numeric', maxlength: '8',
    autocomplete: 'off', placeholder: 'รหัส 4 หลักจากครู', 'aria-label': 'รหัสเข้าดูคะแนน'
  });
  const form = h('form', {
    class: 'stack', onsubmit: ev => {
      ev.preventDefault();
      const id = sel.value, code = pin.value.trim();
      if (!id) { toast('เลือกชื่อของตัวเองก่อนนะ'); sel.focus(); return; }
      if (!code) { toast('ใส่รหัสที่ครูบอก'); pin.focus(); return; }
      if (String(students()[id].pin || '') === code) {
        A.me = id;
        safeSet(K.me(A.room || 'local'), id);
        toast('เข้าสู่ระบบแล้ว');
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        toast('รหัสไม่ถูกต้อง ลองอีกครั้ง หรือถามครู');
        pin.select();
      }
    }
  },
    h('label', { class: 'field' }, h('span', {}, 'ชื่อของฉัน'), sel),
    h('label', { class: 'field' }, h('span', {}, 'รหัสเข้าดูคะแนน'), pin),
    h('button', { class: 'btn primary block', type: 'submit' }, 'ดูคะแนนของฉัน')
  );
  return h('section', { class: 'card stack' },
    h('div', {},
      h('h2', {}, 'เข้าดูคะแนนของฉัน'),
      h('p', { class: 'hint' }, 'เลือกชื่อตัวเอง ใส่รหัสที่ครูให้ แล้วจะเห็นคะแนน อันดับ และของรางวัลของเรา')
    ),
    form,
    h('p', { class: 'hint' }, 'ลืมรหัส? บอกครูให้กดตั้งรหัสใหม่ในแผงของเราได้เลย')
  );
}

function meView() {
  const me = A.me && stu(A.me);
  if (!me) return loginView();
  const list = ranked();
  const mine = list.find(e => e.id === A.me);
  const max = Math.max(1, list[0] ? list[0].points : 1);
  const myIdx = list.findIndex(e => e.id === A.me);
  const above = myIdx > 0 ? list[myIdx - 1] : null;
  const need = above ? Math.max(0, above.points - mine.points + 1) : 0;
  const pct = Math.max(2, Math.round((mine.points / max) * 100));

  const note = mine.rank === 1
    ? h('p', { class: 'hero-note' }, 'ตอนนี้เธอเป็นที่ 1 ของห้อง นำอยู่ ', h('b', {}, String(max - (list[1] ? list[1].points : 0)) + ' คะแนน'))
    : h('p', { class: 'hero-note' }, 'อีก ', h('b', {}, String(need)), ' คะแนนจะขึ้นไปอันดับ ', h('b', {}, String(above.rank)), ' แซง ', h('b', {}, above.s.name));

  const animal = me.animal && ANIMALS[me.animal] ? ANIMALS[me.animal] : null;
  const eff = me.animal ? effective(me.animal) : '';
  const myEvents = (A.state.log || []).filter(e => e.sid === A.me);
  const events = myEvents.slice(0, 8);

  const hero = h('section', { class: 'board' },
    h('div', { class: 'hero' },
      h('div', { class: 'hero-id' },
        h('div', { style: 'min-width:0' },
          h('p', { class: 'hero-name' }, me.name),
          h('p', { class: 'hero-sub' }, 'อันดับ ' + mine.rank + ' จาก ' + list.length + ' คน')
        )
      ),
      h('div', { class: 'hero-score' },
        h('span', { class: 'hero-num' }, String(mine.points)),
        h('span', { class: 'hero-unit' }, 'คะแนน')
      ),
      h('div', { class: 'hero-track', 'aria-hidden': 'true' }, h('i', { style: 'width:' + pct + '%' })),
      note
    )
  );

  const badgeList = [
    h('div', { class: 'badge' }, h('span', { class: 'b-label' }, 'โล่กันขโมย'), h('span', { class: 'b-val tnum' }, String(me.shield || 0)), h('span', { class: 'b-sub' }, 'กันได้ ' + (me.shield || 0) + ' ครั้ง')),
    h('div', { class: 'badge' }, h('span', { class: 'b-label' }, 'กล่องสุ่ม'), h('span', { class: 'b-val tnum' }, String(me.boxes || 0)), h('span', { class: 'b-sub' }, 'กดเปิดได้เอง')),
    h('div', { class: 'badge' }, h('span', { class: 'b-label' }, 'บัตรมอบคะแนน'), h('span', { class: 'b-val tnum' }, String((me.items || {}).gift || 0)), h('span', { class: 'b-sub' }, 'แบ่งให้เพื่อนได้')),
    h('div', { class: 'badge' }, h('span', { class: 'b-label' }, 'เช็กชื่อวันนี้'), h('span', { class: 'b-val' }, me.lastCheckin === today() ? 'แล้ว' : 'ยังไม่'), h('span', { class: 'b-sub' }, me.lastCheckin === today() ? 'ได้คะแนนแล้ววันนี้' : 'รอครูเช็กชื่อ'))
  ];

  return h('div', { class: 'stack' },
    hero,
    h('div', { class: 'badges' }, ...badgeList),
    h('section', { class: 'card stack' },
      h('div', { class: 'spread' },
        h('div', {},
          h('p', { class: 'field-label' }, 'กล่องสุ่มของฉัน'),
          h('h2', { class: 'tnum' }, (me.boxes || 0) + ' กล่อง')
        ),
        h('button', {
          class: 'btn primary', type: 'button',
          disabled: (me.boxes || 0) < 1 || !!me.animal || !canStudentWrite(),
          onclick: () => studentDo(() => openBox(A.me))
        }, me.animal ? 'ใช้สัตว์ที่ได้ก่อน' : 'เปิดกล่องสุ่ม')
      ),
      h('p', { class: 'hint' }, canStudentWrite()
        ? 'ได้คะแนนทุกครั้งจะได้กล่องสุ่มเพิ่ม 1 กล่อง กดเปิดเองได้เลย ครูก็เปิดให้ได้เหมือนกัน'
        : 'ห้องนี้ครูเป็นคนกดเปิดกล่องให้')
    ),
    h('section', { class: 'card stack' },
      h('h2', {}, 'ร้านค้า'),
      h('p', { class: 'hint' }, 'ใช้คะแนนของตัวเองซื้อของ — ตอนนี้มี ' + mine.points + ' คะแนน'),
      h('div', { class: 'inv' },
        ...['box', 'shield', 'gift'].map(k => h('div', { class: 'item' },
          h('b', {}, SHOP[k].name),
          h('small', {}, SHOP[k].desc),
          h('button', {
            class: 'btn sm', type: 'button',
            disabled: (mine.points || 0) < PRICES[k] || !canStudentWrite(),
            onclick: () => studentDo(() => buy(A.me, k))
          }, 'ซื้อ ' + PRICES[k] + ' คะแนน')
        ))
      )
    ),
    animal ? h('section', { class: 'card stack' },
      h('div', { class: 'animal-top' },
        h('div', {},
          h('p', { class: 'field-label' }, 'สัตว์ที่ถืออยู่'),
          h('h2', { class: 'animal-name' }, animal.name)
        ),
        h('span', { class: 'rar ' + animal.r }, RAR[animal.r].name)
      ),
      h('p', { class: 'animal-desc' }, animal.desc),
      me.animal === 'chameleon' ? h('p', { class: 'hint' }, eff ? 'ตอนนี้จะคัดลอกสกิล: ' + ANIMALS[eff].name : 'ตอนนี้ยังไม่มีสัตว์ให้คัดลอก จะได้ +5 คะแนนแทน') : null,
      canStudentWrite()
        ? (needsTarget(me.animal)
          ? (A.pending && A.pending.type === 'animal'
            ? targetPicker(A.me)
            : h('button', { class: 'btn primary', type: 'button', onclick: () => { A.pending = { type: 'animal' }; render(); } }, 'ใช้สกิล แล้วเลือกเพื่อน'))
          : h('button', { class: 'btn primary', type: 'button', onclick: () => useSkill(A.me) }, 'ใช้สกิลเลย'))
        : null,
      h('p', { class: 'hint' }, canStudentWrite()
        ? 'กดใช้สกิลเองได้เลย ครูก็กดให้ได้เหมือนกัน'
        : 'ห้องนี้ครูเป็นคนกดใช้สกิลให้')
    ) : null,
    h('section', { class: 'card stack' },
      h('div', { class: 'spread' },
        h('h2', {}, 'ของฉันล่าสุด'),
        h('button', { class: 'btn sm', type: 'button', onclick: () => openHistory('me') }, 'ดูย้อนหลังทั้งหมด (' + myEvents.length + ')')
      ),
      events.length
        ? h('ul', { class: 'feed' }, ...events.map(e => h('li', {}, h('time', {}, timeShort(e.ts)), h('span', {}, e.text))))
        : h('ul', { class: 'feed' }, h('li', { class: 'empty' }, 'ยังไม่มีความเคลื่อนไหวของฉัน'))
    ),
    h('div', { class: 'row' },
      h('button', { class: 'btn', type: 'button', onclick: () => { A.me = null; safeDel(K.me(A.room || 'local')); render(); toast('ออกจากระบบแล้ว'); } }, 'ออกจากระบบ')
    )
  );
}

/* ---------- teacher ---------- */
function teacherStartView() {
  const nameIn = h('input', { type: 'text', id: 'newClass', maxlength: '40', placeholder: 'เช่น ม.2/1 หรือ ป.5 ห้อง 3' });
  const pinIn = h('input', { type: 'text', id: 'newTeacherPin', maxlength: '8', inputmode: 'numeric', value: genPin() });
  const form = h('form', {
    class: 'stack', onsubmit: async ev => {
      ev.preventDefault();
      const cls = nameIn.value.trim() || 'ห้องเรียน';
      const tpin = pinIn.value.trim() || genPin();
      const btn = form.querySelector('button[type=submit]');
      btn.disabled = true; btn.textContent = 'กำลังสร้างห้อง…';
      try {
        const room = await apiCreateRoom();
        const st = normalizeState(freshState());
        st.conf.className = cls;
        st.conf.teacherPin = tpin;
        st.rev = Date.now(); st.updatedAt = st.rev;
        await apiPut(room, st);
        A.room = room;
        A.role = 'teacher';
        A.teacherAuthed = true;
        A.localMode = false;
        A.state = st;
        A.lastPull = Date.now();
        safeSet(K.room, room);
        safeSet(K.role, 'teacher');
        safeSet(K.teach(room), '1');
        cacheLocal();
        history.replaceState({}, '', location.pathname + '?room=' + encodeURIComponent(room));
        setSync('ok');
        A.tab = 'students';
        toast('สร้างห้องเรียนแล้ว');
        render();
      } catch (e) {
        btn.disabled = false; btn.textContent = 'สร้างห้องเรียน';
        toast('สร้างห้องไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง');
        console.warn(e);
      }
    }
  },
    h('label', { class: 'field' }, h('span', {}, 'ชื่อห้อง'), nameIn),
    h('label', { class: 'field' }, h('span', {}, 'รหัสครูก่อนเข้าโหมดครู (กันนักเรียนกดเข้ามาแก้คะแนน)'), pinIn),
    h('button', { class: 'btn primary', type: 'submit' }, 'สร้างห้องเรียนออนไลน์')
  );
  return h('div', { class: 'stack', style: 'max-width:520px' },
    h('section', { class: 'card stack' },
      h('h1', { style: 'font-size:1.45rem' }, 'เปิดห้องเรียน'),
      h('p', { class: 'hint' }, 'สร้างลิงก์ห้องเรียนให้ห้องนี้ ครูเปิดลิงก์บนแท็บเล็ตหรือคอม แล้วนักเรียนเปิดลิงก์เดียวกันบนมือถือเพื่อเข้าดูคะแนนของตัวเอง'),
      form
    ),
    h('section', { class: 'card stack' },
      h('h2', {}, 'ยังไม่อยากเปิดออนไลน์?'),
      h('p', { class: 'hint' }, 'ใช้ในเครื่องนี้ก่อนได้ ข้อมูลจะเก็บในเบราว์เซอร์เครื่องนี้ และค่อยเปิดห้องออนไลน์ทีหลังได้'),
      h('div', { class: 'row' },
        h('button', { class: 'btn', type: 'button', onclick: () => startLocalTeacher() }, 'ใช้เฉพาะเครื่องนี้'))
    )
  );
}

function studentsView() {
  if (!A.state) return loadingView();
  const list = ranked();
  const ids = Object.keys(students()).sort(A.sortMode === 'pts' ? byPts : byName);
  const rankOf = {}; list.forEach(e => rankOf[e.id] = e.rank);

  const toolbar = h('div', { class: 'row', style: 'justify-content:space-between' },
    h('div', { class: 'seg', role: 'group', 'aria-label': 'เรียงรายชื่อ' },
      h('button', { type: 'button', 'aria-pressed': String(A.sortMode === 'name'), onclick: () => { A.sortMode = 'name'; render(); } }, 'เรียงตามชื่อ'),
      h('button', { type: 'button', 'aria-pressed': String(A.sortMode === 'pts'), onclick: () => { A.sortMode = 'pts'; render(); } }, 'เรียงตามคะแนน')
    ),
    h('button', {
      class: 'btn primary sm', type: 'button', 'aria-expanded': String(A.addOpen),
      onclick: () => { A.addOpen = !A.addOpen; render(); if (A.addOpen) setTimeout(() => { const el = $('#newName'); if (el) el.focus(); }, 0); }
    }, icon('plus'), 'เพิ่มนักเรียน')
  );

  const addForm = A.addOpen ? h('form', {
    class: 'card stack', onsubmit: ev => {
      ev.preventDefault();
      const nameEl = $('#newName'), pinEl = $('#newPin');
      const name = nameEl.value.trim();
      if (!name) { nameEl.focus(); return; }
      const pin = pinEl.value.trim().replace(/\D/g, '').slice(0, 8);
      addStudent(name, pin || '');
      A.addOpen = true;
      render();
      setTimeout(() => { const el = $('#newName'); if (el) el.focus(); }, 0);
    }
  },
    h('div', { class: 'row', style: 'align-items:flex-end' },
      h('label', { class: 'field', style: 'flex:1 1 220px' }, h('span', {}, 'ชื่อนักเรียน'), h('input', { type: 'text', id: 'newName', maxlength: '40', placeholder: 'เช่น 3 ด.ช.สมชาย ใจดี', autocomplete: 'off' })),
      h('label', { class: 'field', style: 'width:140px' }, h('span', {}, 'รหัส (ไม่ใส่ก็ได้)'), h('input', { type: 'text', id: 'newPin', maxlength: '8', inputmode: 'numeric', placeholder: 'สุ่มให้', autocomplete: 'off' })),
      h('button', { class: 'btn primary', type: 'submit' }, 'เพิ่มชื่อ')
    ),
    h('p', { class: 'hint' }, 'รหัสคือรหัสที่นักเรียนใช้เข้าดูคะแนนของตัวเอง ถ้าเว้นว่างระบบจะสุ่ม 4 หลักให้ และแสดงในแผงของนักเรียนคนนั้น')
  ) : null;

  const grid = ids.length
    ? h('div', { class: 'stu-list' }, ...ids.map(id => {
      const s = students()[id];
      return h('button', {
        class: 'stu', type: 'button', 'aria-pressed': String(id === A.sel),
        onclick: () => {
          A.sel = id; A.pending = null; A.confirmDel = '';
          render();
          if (window.innerWidth < 900) {
            const d = $('#detail'); if (d) setTimeout(() => d.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
          }
        }
      },
        h('span', { class: 'stu-rank tnum' }, String(rankOf[id] || '-')),
        h('span', { class: 'stu-main' },
          h('span', { class: 'stu-name' }, s.name),
          (s.shield > 0 || (s.boxes || 0) > 0 || s.animal || (s.prank || 0) > 0)
            ? h('span', { class: 'stu-tags' },
              s.shield > 0 ? h('span', { class: 'tag' }, 'โล่ ×' + s.shield) : null,
              (s.boxes || 0) > 0 ? h('span', { class: 'tag' }, 'กล่อง ×' + s.boxes) : null,
              s.animal ? h('span', { class: 'tag good' }, 'ถือสัตว์') : null,
              (s.prank || 0) > 0 ? h('span', { class: 'tag warn' }, 'โดนแกล้ง') : null
            ) : null
        ),
        h('span', { class: 'stu-pts tnum' }, String(s.points || 0))
      );
    }))
    : h('div', { class: 'card' },
      h('p', { class: 'hint' }, 'ยังไม่มีนักเรียนในห้อง กด “เพิ่มนักเรียน” แล้วพิมพ์ชื่อทีละคน หรือกดปุ่มด้านล่างเพื่อเพิ่มจากรายชื่อที่คั่นด้วยบรรทัด'),
      h('button', { class: 'btn sm', type: 'button', style: 'margin-top:10px', onclick: openBulkAdd }, 'เพิ่มหลายชื่อพร้อมกัน')
    );

  const feed = (A.state.log || []).slice(0, 12);

  return h('div', { class: 'split' },
    h('section', { class: 'stack' },
      toolbar,
      addForm,
      grid
    ),
    h('aside', { class: 'stack side' },
      detailView(),
      h('section', { class: 'card stack' },
        h('div', { class: 'spread' },
          h('h2', {}, 'ความเคลื่อนไหวล่าสุด'),
          h('button', { class: 'btn sm', type: 'button', onclick: () => openHistory('all') }, 'ดูย้อนหลังทั้งหมด (' + (A.state.log || []).length + ')')
        ),
        feed.length
          ? h('ul', { class: 'feed' }, ...feed.map(e => h('li', {}, h('time', {}, timeShort(e.ts)), h('span', {}, e.text))))
          : h('ul', { class: 'feed' }, h('li', { class: 'empty' }, 'ยังไม่มีความเคลื่อนไหว'))
      )
    )
  );
}

function detailView() {
  if (!A.state) return loadingView();
  const id = A.sel;
  const s = id && stu(id);
  if (!s) {
    return h('section', { class: 'card', id: 'detail' },
      h('p', { class: 'hint' }, 'แตะชื่อนักเรียนเพื่อให้คะแนน เปิดกล่องสุ่ม มอบของรางวัล หรือตั้งรหัสเข้าดูคะแนน'));
  }
  const entry = ranked().find(e => e.id === id);
  const gifts = (s.items || {}).gift || 0;
  const adj = () => {
    const el = $('#adjAmt');
    return Math.max(1, Math.floor(Number(el && el.value)) || 1);
  };

  return h('div', { class: 'stack', id: 'detail' },
    h('section', { class: 'card stack' },
      h('div', { class: 'spread' },
        h('div', { style: 'min-width:0' },
          h('h2', {}, s.name),
          h('div', { class: 'big tnum' }, String(s.points || 0)),
          h('p', { class: 'muted small' }, 'อันดับ ' + entry.rank + ' · โล่ ×' + (s.shield || 0) + ' · กล่อง ×' + (s.boxes || 0))
        ),
        h('button', { class: 'btn sm', type: 'button', onclick: () => { A.sel = null; A.pending = null; A.confirmDel = ''; render(); } }, icon('close'), 'ปิด')
      ),
      (s.prank || 0) > 0
        ? h('div', { class: 'banner warn' }, s.name + ' โดนลิงแกล้ง จะอดกล่องสุ่มครั้งถัดไปที่ได้คะแนน')
        : null,
      h('hr', { class: 'divider' }),
      h('div', { class: 'stack' },
        h('p', { class: 'field-label' }, 'ให้คะแนน'),
        h('div', { class: 'row' },
          ...AWARDS.map(a => h('button', {
            class: a.k === 'correct' ? 'btn primary' : 'btn', type: 'button',
            disabled: a.k === 'checkin' && s.lastCheckin === today(),
            onclick: () => award(id, a)
          }, a.label + ' +' + a.pts + (a.k === 'checkin' && s.lastCheckin === today() ? ' · เช็กแล้ว' : '')))
        )
      ),
      h('div', { class: 'row', style: 'align-items:flex-end' },
        h('label', { class: 'field', style: 'width:92px' }, h('span', {}, 'ปรับเอง'), h('input', { type: 'number', id: 'adjAmt', min: '1', value: '1', inputmode: 'numeric' })),
        h('button', { class: 'btn', type: 'button', onclick: () => adjust(id, adj()) }, 'เพิ่ม'),
        h('button', { class: 'btn', type: 'button', onclick: () => adjust(id, -adj()) }, 'ลด')
      )
    ),
    h('section', { class: 'card stack' },
      h('h3', { class: 'field-label' }, 'กล่องสุ่มสัตว์'),
      h('div', { class: 'row' },
        h('button', {
          class: 'btn primary', type: 'button',
          disabled: (s.boxes || 0) < 1 || !!s.animal,
          onclick: () => openBox(id)
        }, s.animal ? 'ใช้สัตว์ที่ได้ก่อน' : 'เปิดกล่องสุ่ม (' + (s.boxes || 0) + ')')
      ),
      animalCard(s, id, true),
      A.pending ? targetPicker(id) : null
    ),
    h('section', { class: 'card stack' },
      h('h3', { class: 'field-label' }, 'ร้านค้า (หักคะแนนของนักเรียน)'),
      h('div', { class: 'inv' },
        ...['box', 'shield', 'gift'].map(k => h('div', { class: 'item' },
          h('b', {}, SHOP[k].name), h('small', {}, SHOP[k].desc),
          h('button', { class: 'btn sm', type: 'button', disabled: (s.points || 0) < PRICES[k], onclick: () => buy(id, k) }, 'ซื้อ ' + PRICES[k] + ' คะแนน')
        )),
        h('div', { class: 'item' },
          h('b', {}, 'บัตรมอบคะแนน ×' + gifts),
          h('small', {}, 'ใช้มอบคะแนนให้เพื่อน'),
          h('button', { class: 'btn sm', type: 'button', disabled: gifts < 1, onclick: () => { A.pending = { type: 'gift', amt: 5 }; render(); } }, 'เลือกเพื่อนที่จะมอบ')
        )
      ),
      h('p', { class: 'hint' }, 'โอกาสสุ่มสัตว์: ' + Object.keys(RAR).map(k => RAR[k].name + ' ' + RAR[k].w + '%').join(' · '))
    ),
    h('div', { class: 'pin-box' },
      h('div', {},
        h('p', { class: 'field-label' }, 'รหัสเข้าดูคะแนนของนักเรียน'),
        s.pin ? h('div', { class: 'pin-code' }, s.pin) : h('p', { class: 'muted small' }, 'ยังไม่ได้ตั้งรหัส')
      ),
      h('button', { class: 'btn sm', type: 'button', onclick: () => rerollPin(id) }, s.pin ? 'สุ่มรหัสใหม่' : 'ตั้งรหัส')
    ),
    A.confirmDel === id
      ? h('div', { class: 'row' },
        h('button', { class: 'btn danger', type: 'button', onclick: () => removeStudent(id) }, 'ยืนยันลบ ' + s.name),
        h('button', { class: 'btn', type: 'button', onclick: () => { A.confirmDel = ''; render(); } }, 'ยกเลิก'))
      : h('button', { class: 'btn danger sm', type: 'button', style: 'align-self:flex-start', onclick: () => { A.confirmDel = id; render(); } }, icon('trash'), 'ลบนักเรียนคนนี้')
  );
}

function animalCard(s, id, editable) {
  const key = s.animal; if (!key) return null;
  const an = ANIMALS[key]; if (!an) return null;
  const eff = effective(key);
  const extra = key === 'chameleon'
    ? (eff ? 'ตอนนี้จะคัดลอก: ' + ANIMALS[eff].name + ' (' + ANIMALS[eff].desc + ')' : 'ตอนนี้ยังไม่มีสัตว์ให้คัดลอก จะได้ +5 คะแนนแทน')
    : null;
  return h('div', { class: 'animal' },
    h('div', { class: 'animal-top' },
      h('span', { class: 'field-label' }, 'สัตว์ที่ได้'),
      h('span', { class: 'rar ' + an.r }, RAR[an.r].name)
    ),
    h('div', { class: 'animal-name' }, an.name),
    h('p', { class: 'animal-desc' }, an.desc),
    extra ? h('p', { class: 'hint' }, extra) : null,
    editable
      ? h('button', {
        class: 'btn primary', type: 'button',
        onclick: () => { if (needsTarget(key)) { A.pending = { type: 'animal' }; render(); } else useAnimal(id); }
      }, needsTarget(key) ? 'ใช้สกิล แล้วเลือกเพื่อน' : 'ใช้สกิลเลย')
      : null
  );
}

function targetPicker(id) {
  const isGift = A.pending.type === 'gift';
  const others = Object.keys(students()).filter(x => x !== id).sort(byName);
  return h('div', { class: 'card stack' },
    h('h3', { class: 'field-label' }, isGift ? 'มอบคะแนนให้ใคร' : 'ใช้สกิลกับใคร'),
    isGift ? h('label', { class: 'field', style: 'width:110px' }, h('span', {}, 'จำนวน 1–' + GIFT_CAP), h('input', { type: 'number', id: 'giftAmt', min: '1', max: String(GIFT_CAP), value: String(A.pending.amt || 5), inputmode: 'numeric' })) : null,
    others.length
      ? h('div', { class: 'row' }, ...others.map(oid => h('button', {
        class: 'btn sm', type: 'button',
        onclick: () => {
          if (isGift) {
            const el = $('#giftAmt');
            doGift(id, oid, Number(el && el.value) || 5);
          } else useSkill(id, oid);
        }
      }, students()[oid].name)))
      : h('p', { class: 'hint' }, 'ยังไม่มีเพื่อนคนอื่นในห้อง'),
    h('button', { class: 'btn sm', type: 'button', onclick: () => { A.pending = null; render(); } }, icon('close'), 'ยกเลิก')
  );
}


function tokenForm(existing) {
  const tokIn = h('input', { type: 'password', id: 'ghToken', placeholder: 'ghp_… หรือ github_pat_…', autocomplete: 'off', 'aria-label': 'GitHub token' });
  return h('form', {
    class: 'stack', onsubmit: async ev => {
      ev.preventDefault();
      const token = tokIn.value.trim();
      if (!/^(ghp_|github_pat_|gho_|ghu_|ghs_)/.test(token)) { toast('token ดูไม่เหมือน GitHub token'); tokIn.focus(); return; }
      if (existing) { safeSet(K.token, token); toast('บันทึก token เครื่องนี้แล้ว'); render(); return; }
      const btn = ev.target.querySelector('button[type=submit]');
      btn.disabled = true; btn.textContent = 'กำลังเชื่อมต่อ…';
      try {
        const res = await createGistRoom(token, A.state);
        safeSet(K.token, token);
        safeSet(K.teach(res.room), '1');
        safeSet(K.room, res.room);
        A.room = res.room;
        A.dirty = false;
        A.lastPull = Date.now();
        A.me = null;
        history.replaceState({}, '', location.pathname + '?room=' + encodeURIComponent(res.room));
        cacheLocal();
        setSync('ok');
        toast('ย้ายข้อมูลไปเก็บบน GitHub ถาวรแล้ว');
        render();
      } catch (e) {
        btn.disabled = false; btn.textContent = 'เชื่อมต่อและย้ายข้อมูลไป GitHub';
        toast('เชื่อมต่อไม่สำเร็จ ตรวจ token แล้วลองอีกครั้ง');
        console.warn(e);
      }
    }
  },
    h('label', { class: 'field' }, h('span', {}, 'GitHub token (สิทธิ์ gist)'), tokIn),
    h('div', { class: 'row' },
      h('button', { class: 'btn primary sm', type: 'submit' }, 'เชื่อมต่อและย้ายข้อมูลไป GitHub'),
      h('a', { class: 'btn sm', href: 'https://github.com/settings/tokens/new?scopes=gist&description=scoreboard', target: '_blank', rel: 'noopener' }, 'สร้าง token')
    ),
    h('p', { class: 'hint' }, 'token เก็บไว้ในเบราว์เซอร์เครื่องครูเท่านั้น ไม่ถูกส่งไปที่อื่น และลิงก์ห้องจะเปลี่ยนเป็นแบบใหม่ (แชร์ลิงก์ใหม่ให้นักเรียน)')
  );
}

function storageCard() {
  const r = parseRoom(A.room);
  if (r.kind === 'gist') {
    const ok = !!gistToken();
    return h('section', { class: 'card stack' },
      h('h2', {}, 'เก็บข้อมูลถาวรบน GitHub'),
      h('p', { class: 'hint' }, 'ห้องนี้เก็บข้อมูลและประวัติทุกเวอร์ชันไว้ใน Gist ของครู ไม่หมดอายุ และย้อนกู้คืนได้ทุกครั้งที่บันทึก'),
      h('p', { class: 'hint' }, 'หมายเหตุ: โหมดนี้นักเรียนซื้อของ/เปิดกล่องสุ่มเองไม่ได้ ครูต้องกดในแผงนักเรียนให้ (หรือใช้ห้องแบบธรรมดาที่ให้นักเรียนกดเองได้)'),
      h('div', { class: 'row' },
        h('a', { class: 'btn sm', href: 'https://gist.github.com/' + r.owner + '/' + r.id, target: '_blank', rel: 'noopener' }, 'เปิดดูไฟล์บน Gist'),
        h('button', { class: 'btn sm', type: 'button', onclick: async () => { await copyText(fullLink()); toast('คัดลอกลิงก์แล้ว'); } }, icon('copy'), 'คัดลอกลิงก์ห้อง')
      ),
      ok ? h('p', { class: 'hint' }, 'เครื่องนี้บันทึกข้อมูลได้ (มี token อยู่แล้ว)')
        : h('div', { class: 'banner warn' }, 'เครื่องนี้ยังไม่มี token จึงบันทึกขึ้น GitHub ไม่ได้ — วาง token ด้านล่างเพื่อแก้ไขต่อ'),
      ok ? null : tokenForm(true)
    );
  }
  return h('section', { class: 'card stack' },
    h('h2', {}, 'เก็บข้อมูลถาวรบน GitHub'),
    h('p', { class: 'hint' }, 'ตอนนี้ข้อมูลห้องอยู่บนเซิร์ฟเวอร์ฟรีชั่วคราว (textdb.online) อาจถูกลบได้ เชื่อม GitHub ครั้งเดียวเพื่อเก็บถาวร — ข้อมูลจะย้ายไปอยู่ในบัญชี GitHub ของครู พร้อมประวัติย้อนหลังทุกเวอร์ชัน'),
    tokenForm(false)
  );
}

function roomView() {
  if (!A.role) return gateView();
  if (!A.room) {
    return h('section', { class: 'card stack' },
      h('h2', {}, 'เปิดห้องเรียนออนไลน์'),
      h('p', { class: 'hint' }, 'ตอนนี้ใช้งานแบบเฉพาะเครื่องนี้อยู่ ถ้าเปิดห้องออนไลน์ นักเรียนจะเปิดดูคะแนนของตัวเองจากมือถือได้'),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', type: 'button', onclick: () => { A.role = null; A.localMode = false; render(); } }, 'ไปหน้าเปิดห้องเรียน')
      )
    );
  }
  const conf = (A.state && A.state.conf) || {};
  const link = fullLink();
  const list = Object.keys(students()).sort(byName);

  const linkCard = h('section', { class: 'card stack' },
    h('h2', {}, 'ลิงก์ห้องเรียน'),
    h('p', { class: 'hint' }, 'แชร์ลิงก์นี้ให้นักเรียนทุกคน เปิดแล้วจะเห็นกระดานคะแนน และเข้าดูคะแนนของตัวเองด้วยชื่อ + รหัส'),
    h('div', { class: 'link-box small' }, link),
    h('div', { class: 'row' },
      h('button', { class: 'btn primary sm', type: 'button', onclick: async () => { await copyText(link); toast('คัดลอกลิงก์แล้ว'); } }, icon('copy'), 'คัดลอกลิงก์'),
      (navigator.share ? h('button', { class: 'btn sm', type: 'button', onclick: async () => { try { await navigator.share({ title: 'สนามคะแนน', text: 'เปิดดูคะแนนของห้องเรา', url: link }); } catch (e) { } } }, icon('share'), 'แชร์') : null)
    ),
    h('p', { class: 'hint' }, 'รหัสห้อง: ', h('b', {}, A.room))
  );

  const nameIn = h('input', { type: 'text', id: 'className', maxlength: '40', value: conf.className || '', placeholder: 'เช่น ม.2/1' });
  const classCard = h('section', { class: 'card stack' },
    h('h2', {}, 'ตั้งชื่อห้อง'),
    h('div', { class: 'row', style: 'align-items:flex-end' },
      h('label', { class: 'field', style: 'flex:1 1 200px' }, h('span', {}, 'ชื่อห้องที่แสดงบนกระดาน'), nameIn),
      h('button', { class: 'btn', type: 'button', onclick: () => { A.state.conf.className = nameIn.value.trim(); logEvent('ตั้งชื่อห้องเป็น ' + (A.state.conf.className || '-'), ''); commit(); toast('บันทึกชื่อห้องแล้ว'); } }, 'บันทึก')
    ),
    h('p', { class: 'hint' }, 'รหัสครูก่อนเข้าโหมดครู: ', h('b', { class: 'tnum' }, conf.teacherPin || '—'))
  );

  const pinRows = list.length
    ? h('ul', { class: 'feed' }, ...list.map(id => h('li', {},
      h('span', { style: 'flex:1;min-width:0;overflow-wrap:anywhere' }, students()[id].name),
      h('b', { class: 'tnum', style: 'letter-spacing:.12em' }, students()[id].pin || '—')
    )))
    : h('p', { class: 'hint' }, 'ยังไม่มีนักเรียนในห้อง');

  const pinsCard = h('section', { class: 'card stack' },
    h('div', { class: 'spread' },
      h('div', {},
        h('h2', {}, 'รายชื่อกับรหัสเข้าดูคะแนน · ' + list.length + ' คน'),
        h('p', { class: 'hint' }, 'พิมพ์หรือแชร์ให้ห้องได้ ใครลืมหรือหลุดรหัส กดตั้งรหัสใหม่ได้ในแผงของคนนั้น (แท็บ “นักเรียน”)')
      ),
      h('button', {
        class: 'btn sm', type: 'button',
        onclick: async () => {
          const txt = list.map(id => students()[id].name + ' : ' + (students()[id].pin || '-')).join('\n');
          if (!txt) { toast('ยังไม่มีรายชื่อ'); return; }
          await copyText(txt); toast('คัดลอกรายชื่อกับรหัสแล้ว');
        }
      }, icon('copy'), 'คัดลอกทั้งหมด')
    ),
    pinRows
  );

  const backupCard = h('section', { class: 'card stack' },
    h('h2', {}, 'สำรองข้อมูล'),
    h('p', { class: 'hint' }, 'ข้อมูลห้องถูกซิงก์ออนไลน์อยู่แล้ว แต่กดสำรองเก็บไว้เป็นไฟล์ก็ได้ กันพลาด'),
    h('div', { class: 'row' },
      h('button', { class: 'btn sm', type: 'button', onclick: exportData }, icon('down'), 'บันทึกไฟล์สำรอง'),
      h('label', { class: 'btn sm', for: 'importFile' }, icon('up'), 'นำเข้าไฟล์สำรอง'),
      h('input', { type: 'file', id: 'importFile', accept: 'application/json,.json', class: 'sr-only', onchange: importFile })
    )
  );

  return h('div', { class: 'stack' },
    linkCard,
    classCard,
    storageCard(),
    pinsCard,
    backupCard,
    h('div', { class: 'row' },
      h('button', {
        class: 'btn danger sm', type: 'button',
        onclick: () => {
          if (!confirm('ออกจากห้องนี้ในเครื่องนี้? ข้อมูลบนคลาวด์ยังอยู่ครบ ครูเปิดลิงก์เดิมกลับมาได้')) return;
          safeDel(K.room); safeDel(K.role); safeDel(K.cache(A.room)); safeDel(K.me(A.room));
          A.room = null; A.role = null; A.state = null; A.me = null; A.tab = null;
          history.replaceState({}, '', location.pathname);
          render();
        }
      }, 'ออกจากห้องนี้ในเครื่อง')
    )
  );
}

/* ---------- dialogs & flows ---------- */
function openDlg(title, bodyNodes, actions) {
  const d = $('#dlg');
  d.replaceChildren(h('div', { class: 'dlg-body' },
    h('h2', {}, title),
    ...bodyNodes,
    h('div', { class: 'dlg-actions' }, ...actions)
  ));
  if (!d.open) d.showModal();
  return d;
}
function closeDlg() { const d = $('#dlg'); if (d.open) d.close(); }

async function askTeacher() {
  if (A.role === 'teacher') return;
  if (!A.room) { enterTeacher(); return; }
  if (!A.state) { A.state = readCache(); }
  if (!A.state) await pull({ silent: true });
  if (safeGet(K.teach(A.room))) { enterTeacher(); return; }
  const pinIn = h('input', { type: 'password', id: 'tpin', inputmode: 'numeric', maxlength: '8', placeholder: 'รหัสครู', 'aria-label': 'รหัสครู' });
  const go = () => {
    const want = String(((A.state && A.state.conf) || {}).teacherPin || '');
    const got = pinIn.value.trim();
    if (!want) {
      if (!got) { toast('ใส่รหัสครู'); pinIn.focus(); return; }
      A.state.conf.teacherPin = got;
      A.state.rev = Date.now(); A.state.updatedAt = A.state.rev;
      schedulePush();
    } else if (got !== want) {
      toast('รหัสครูไม่ถูกต้อง'); pinIn.select(); return;
    }
    safeSet(K.teach(A.room), '1');
    A.teacherAuthed = true;
    closeDlg();
    enterTeacher();
  };
  openDlg('เข้าโหมดครู',
    [h('p', { class: 'hint' }, 'ใส่รหัสครูที่ตั้งไว้ตอนเปิดห้อง'), h('label', { class: 'field' }, h('span', {}, 'รหัสครู'), pinIn)],
    [
      h('button', { class: 'btn', type: 'button', onclick: closeDlg }, 'ยกเลิก'),
      h('button', { class: 'btn primary', type: 'button', onclick: go }, 'เข้าโหมดครู')
    ]
  );
  pinIn.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  setTimeout(() => pinIn.focus(), 30);
}

function enterTeacher() {
  if (A.room) {
    if (!safeGet(K.teach(A.room))) { askTeacher(); return; }
    A.role = 'teacher';
    A.teacherAuthed = true;
    A.tab = 'students';
    safeSet(K.role, 'teacher');
    if (!A.state) A.state = readCache();
    render();
    if (A.room) pull({ silent: true });
    return;
  }
  // ยังไม่มีห้อง: ถ้ามีข้อมูลจากเวอร์ชันเก่า ย้ายมาใช้เลย
  A.role = 'teacher';
  A.tab = 'students';
  safeSet(K.role, 'teacher');
  render();
}

function enterStudent() {
  if (A.room) {
    A.role = 'student';
    A.tab = 'board';
    safeSet(K.role, 'student');
    if (!A.state) A.state = readCache();
    render();
    return;
  }
  // ต้องมีรหัสห้องก่อน
  const codeIn = h('input', { type: 'text', id: 'joinCode', placeholder: 'รหัสห้อง หรือวางลิงก์ห้อง', autocomplete: 'off', 'aria-label': 'รหัสห้อง' });
  const go = () => {
    let v = codeIn.value.trim();
    const m = v.match(/[?&]room=([A-Za-z0-9_-]+)/);
    if (m) v = m[1];
    v = v.replace(/[^A-Za-z0-9_-]/g, '');
    if (v.length < 8) { toast('รหัสห้องไม่ถูกต้อง ลองวางลิงก์จากครูทั้งลิงก์'); codeIn.focus(); return; }
    closeDlg();
    joinRoom(v, 'student');
  };
  openDlg('เข้าห้องเรียน',
    [
      h('p', { class: 'hint' }, 'เปิดลิงก์ที่ครูส่งให้จะง่ายที่สุด แต่ถ้าไม่มีลิงก์ ใส่รหัสห้องจากกระดานหน้าห้องได้'),
      h('label', { class: 'field' }, h('span', {}, 'รหัสห้องหรือลิงก์'), codeIn)
    ],
    [
      h('button', { class: 'btn', type: 'button', onclick: closeDlg }, 'ยกเลิก'),
      h('button', { class: 'btn primary', type: 'button', onclick: go }, 'เข้าห้อง')
    ]
  );
  codeIn.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  setTimeout(() => codeIn.focus(), 30);
}

function joinRoom(room, role) {
  A.room = room;
  A.role = role || 'student';
  A.state = readCache();
  A.localMode = false;
  A.lastPull = 0;
  A.tab = A.role === 'teacher' ? 'students' : 'board';
  safeSet(K.room, room);
  safeSet(K.role, A.role);
  A.me = safeGet(K.me(room));
  history.replaceState({}, '', location.pathname + '?room=' + encodeURIComponent(room));
  render();
  pull({ silent: true }).then(() => { if (!A.state) A.state = freshState(); render(); });
}

function startLocalTeacher() {
  A.localMode = true;
  A.role = 'teacher';
  A.tab = 'students';
  safeSet(K.role, 'teacher');
  A.state = readCache() || migrateLegacy() || freshState();
  A.state.conf.className = A.state.conf.className || '';
  cacheLocal();
  setSync('local');
  render();
}

function migrateLegacy() {
  try {
    const raw = JSON.parse(safeGet('classgame-v1') || 'null');
    if (!raw || !raw.students || !Object.keys(raw.students).length) return null;
    const st = freshState();
    for (const id of Object.keys(raw.students)) {
      const s = raw.students[id] || {};
      st.students[id] = Object.assign({ points: 0, boxes: 0, shield: 0, prank: 0, animal: '', items: { gift: 0 }, lastCheckin: '' }, s, { name: String(s.name || 'ไม่มีชื่อ'), pin: String(s.pin || genPin()) });
    }
    const log = raw.log ? (Array.isArray(raw.log) ? raw.log : Object.values(raw.log)) : [];
    st.log = log.map(x => ({ ts: Number(x && x.ts) || 0, text: String((x && x.text) || ''), sid: '' })).sort((a, b) => b.ts - a.ts).slice(0, 100);
    st.meta = { last: (raw.meta && raw.meta.last) || null };
    return st;
  } catch (e) { return null; }
}

function openBulkAdd() {
  const ta = h('textarea', { id: 'bulkNames', rows: '8', placeholder: 'พิมพ์หรือวางชื่อ บรรทัดละ 1 คน\n1 ด.ช.สมชาย ใจดี\n2 ด.ญ.สมหญิง รักเรียน', style: 'width:100%;padding:10px 12px;border:1px solid var(--line-strong);border-radius:10px;font:inherit;background:var(--surface);color:var(--ink);min-height:180px' });
  openDlg('เพิ่มหลายชื่อพร้อมกัน',
    [h('p', { class: 'hint' }, 'พิมพ์ชื่อนักเรียนบรรทัดละ 1 คน ระบบจะสุ่มรหัส 4 หลักให้ทุกคน'), ta],
    [
      h('button', { class: 'btn', type: 'button', onclick: closeDlg }, 'ยกเลิก'),
      h('button', {
        class: 'btn primary', type: 'button',
        onclick: () => {
          const names = ta.value.split('\n').map(x => x.trim()).filter(Boolean);
          if (!names.length) { toast('ยังไม่ได้พิมพ์ชื่อ'); return; }
          for (const nm of names) {
            const id = rid() + Math.random().toString(36).slice(2, 5);
            A.state.students[id] = { name: nm, points: 0, boxes: 0, shield: 0, prank: 0, animal: '', items: { gift: 0 }, lastCheckin: '', pin: genPin(), createdAt: Date.now() };
          }
          logEvent('เพิ่มนักเรียน ' + names.length + ' คน', '');
          closeDlg();
          commit();
          toast('เพิ่ม ' + names.length + ' คนแล้ว');
        }
      }, 'เพิ่มทั้งหมด')
    ]
  );
  setTimeout(() => ta.focus(), 30);
}

async function copyText(txt) {
  try { await navigator.clipboard.writeText(txt); return true; }
  catch (e) { }
  try {
    const ta = document.createElement('textarea');
    ta.value = txt; ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.append(ta); ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (e) { return false; }
}

function exportData() {
  if (!A.state) return;
  const blob = new Blob([JSON.stringify(A.state)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'scoreboard-backup-' + today() + '.json';
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  toast('บันทึกไฟล์สำรองแล้ว');
}
function importFile(ev) {
  const f = ev.target.files && ev.target.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const j = JSON.parse(r.result);
      const st = normalizeState(j.students ? j : { students: j });
      if (!Object.keys(st.students).length) throw new Error('bad');
      A.state = st;
      A.sel = null; A.pending = null;
      commit();
      toast('นำเข้าข้อมูลแล้ว');
    } catch (e) { toast('ไฟล์สำรองไม่ถูกต้อง'); }
  };
  r.readAsText(f);
  ev.target.value = '';
}

/* ---------- render ---------- */
function render() {
  renderChrome();
  renderTabs();
  const view = $('#view');
  if (!A.role) { view.replaceChildren(gateView()); return; }

  if (A.room && !A.state) { view.replaceChildren(loadingView()); return; }

  if (A.role === 'student') {
    if (A.tab !== 'me') A.tab = 'board';
    view.replaceChildren(A.tab === 'me' ? meView() : boardView());
    return;
  }

  if (!A.state) { view.replaceChildren(A.room ? loadingView() : teacherStartView()); return; }
  if (A.tab === 'board') view.replaceChildren(boardView());
  else if (A.tab === 'room') view.replaceChildren(roomView());
  else view.replaceChildren(studentsView());
}
function softRender() {
  const a = document.activeElement;
  if (a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)) { renderChrome(); return; }
  render();
}

/* ---------- boot ---------- */
function boot() {
  // theme
  if (!document.documentElement.getAttribute('data-theme')) {
    const dark = matchMedia('(prefers-color-scheme:dark)').matches;
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  }

  const params = new URLSearchParams(location.search);
  const urlRoom = (params.get('room') || '').replace(/[^A-Za-z0-9_-]/g, '');
  const savedRoom = safeGet(K.room);
  A.room = urlRoom || savedRoom || null;

  let role = safeGet(K.role);
  if (urlRoom && !savedRoom) {
    // เปิดจากลิงก์ห้องครั้งแรก → นักเรียน
    role = role || 'student';
  }
  A.role = role === 'teacher' || role === 'student' ? role : null;

  if (A.room) {
    A.state = readCache();
    A.me = safeGet(K.me(A.room));
    A.teacherAuthed = !!safeGet(K.teach(A.room));
    if (A.role === 'teacher' && !A.teacherAuthed) A.role = null;
    A.tab = A.role === 'teacher' ? 'students' : (A.tab || 'board');
    if (A.role === 'student' && A.me && !stu(A.me)) A.me = null;
    render();
    if (A.sync === 'idle') setSync('idle');
    $('#syncChip').hidden = false;
    pull({ silent: true }).then(() => {
      if (!A.state) { A.state = freshState(); softRender(); }
      if (A.role === 'student' && A.me && !stu(A.me)) { A.me = null; softRender(); }
    });
  } else {
    A.tab = 'board';
    if (A.role === 'teacher') {
      startLocalTeacher();
    } else {
      render();
      $('#syncChip').hidden = true;
    }
  }

  // dialog backdrop click
  const dlg = $('#dlg');
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });

  // polling
  setInterval(() => {
    if (document.visibilityState !== 'visible' || !A.room) return;
    if (A.role === 'teacher' && A.dirty && A.sync === 'offline') pushNow();
    const gap = A.role === 'teacher' ? 30000 : 180000;
    if (Date.now() - A.lastPull > gap) pull({ silent: true });
  }, 10000);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && A.room && Date.now() - A.lastPull > 15000) pull({ silent: true });
  });

  window.addEventListener('online', () => { if (A.room && A.dirty) pushNow(); });

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(() => { });
  }
  A.booted = true;
}

boot();
