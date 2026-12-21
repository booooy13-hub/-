/* สนามสะสมคะแนน · เวอร์ชัน Supabase
   เว็บนี้ทำหน้าที่แสดงผลและเรียกฟังก์ชันบนเซิร์ฟเวอร์เท่านั้น
   กติกาเกมและคะแนนทั้งหมดอยู่ใน schema.sql ฝั่ง Supabase นักเรียนแก้ค่าจากเบราว์เซอร์ไม่ได้ */
(function () {
  'use strict';
  const CFG = window.CLASSGAME_CONFIG || {};
  const configured = !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && !/YOUR-/.test(CFG.SUPABASE_URL) && !/YOUR-/.test(CFG.SUPABASE_ANON_KEY));
  const DOMAIN = CFG.EMAIL_DOMAIN || 'classgame.school';
  const POLL_MS = 15000;

  const $ = id => document.getElementById(id);
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (v === true) e.setAttribute(k, '');
      else if (v !== false && v != null) e.setAttribute(k, v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
    return e;
  }
  function toast(t) {
    const el = $('toast'); el.textContent = t; el.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 3500);
  }

  let sb = null;
  const REF = { rarity: {}, animals: {}, weapons: {}, shop: {} };
  const S = { me: null, lb: null, feed: [], mates: [], roster: [], settings: null,
    sel: '', pending: null, confirmDel: '', hw: [], hwReady: true, hwDetail: null, hwForm: { title: '', pts: '3', code: '' }, hwInput: '', tab: 'login', busy: false, sortMode: 'name', authMsg: '', authBusy: false, form: {} };
  let pollTimer = null;

  /* ---------- เรียกเซิร์ฟเวอร์ ---------- */
  async function rpc(fn, args) {
    const { data, error } = await sb.rpc(fn, args || {});
    if (error) throw error;
    return data;
  }
  function errText(e) {
    const m = String((e && e.message) || e || '');
    if (/Failed to fetch|NetworkError|network/i.test(m)) return 'ติดต่อเซิร์ฟเวอร์ไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่';
    if (/JWT|expired|not logged|กรุณาเข้าสู่ระบบ/i.test(m)) return 'หมดเวลาเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่';
    if (/Could not find the function|schema cache/i.test(m)) return 'ฟีเจอร์นี้ยังไม่พร้อม ให้ครูอัปเดตฐานข้อมูล (รัน schema.sql ใหม่ใน Supabase)';
    return m || 'เกิดข้อผิดพลาด';
  }
  async function loadRef() {
    const tabs = ['game_rarity', 'game_animals', 'game_weapons', 'shop_items'];
    const res = await Promise.all(tabs.map(t => sb.from(t).select('*')));
    res.forEach(r => { if (r.error) throw r.error; });
    REF.rarity = {}; REF.animals = {}; REF.weapons = {}; REF.shop = {};
    res[0].data.forEach(r => { REF.rarity[r.key] = r; });
    res[1].data.forEach(r => { REF.animals[r.key] = r; });
    res[2].data.forEach(r => { REF.weapons[r.key] = r; });
    res[3].data.forEach(r => { REF.shop[r.key] = r; });
  }
  async function refresh() {
    const me = await rpc('get_me');
    const jobs = [rpc('get_leaderboard'), rpc('get_feed')];
    if (me.is_teacher) jobs.push(rpc('teacher_roster'), rpc('teacher_get_settings'), rpc('teacher_hw_list').catch(() => null),
      S.hwDetail ? rpc('teacher_hw_detail', { hid: S.hwDetail.id }).catch(() => null) : Promise.resolve(null));
    else jobs.push(rpc('get_classmates'));
    const r = await Promise.all(jobs);
    S.me = me; S.lb = r[0]; S.feed = r[1] || [];
    if (me.is_teacher) { S.roster = r[2] || []; S.settings = r[3]; S.hwReady = r[4] !== null; S.hw = r[4] || []; if (S.hwDetail) S.hwDetail = r[5] || null; } else { S.mates = r[2] || []; }
    if (S.sel && !S.roster.some(x => x.id === S.sel)) S.sel = '';
  }
  async function act(fn, args) {
    if (S.busy) return null;
    S.busy = true; $('app').classList.add('busy');
    let d = null;
    try {
      d = await rpc(fn, args);
      if (d && d.msg) toast(d.msg);
      S.pending = null; S.confirmDel = '';
      await refresh();
    } catch (e) {
      toast(errText(e));
    } finally { S.busy = false; render(); }
    return d;
  }
  async function reload() {
    try { await refresh(); render(); toast('อัปเดตแล้ว'); } catch (e) { toast(errText(e)); }
  }

  /* ---------- เลเวลและสัญลักษณ์ ---------- */
  const TIERS = [
    { from: 1, emoji: '🌱', name: 'หน่ออ่อน' }, { from: 10, emoji: '🐾', name: 'นักสะสม' },
    { from: 20, emoji: '🥉', name: 'ทองแดง' }, { from: 30, emoji: '🥈', name: 'เงิน' },
    { from: 40, emoji: '🥇', name: 'ทอง' }, { from: 50, emoji: '💎', name: 'เพชร' },
    { from: 60, emoji: '🔮', name: 'จอมเวท' }, { from: 70, emoji: '⚡', name: 'จอมพลัง' },
    { from: 80, emoji: '🔥', name: 'จอมเพลิง' }, { from: 90, emoji: '👑', name: 'ราชา' },
    { from: 99, emoji: '🌟', name: 'สูงสุด' }];
  const tierOf = lv => { let t = 0; TIERS.forEach((x, i) => { if (lv >= x.from) t = i; }); return t; };
  function lvBadge(lv, full, small) {
    if (!Number.isInteger(lv)) return null;
    const t = tierOf(lv), T = TIERS[t];
    return h('span', { class: 'lv tier-' + (t + 1) + (small ? ' sm' : ''), title: 'ระดับ ' + T.name }, T.emoji + ' Lv ' + lv + (full ? ' · ' + T.name : ''));
  }

  /* ---------- สมัคร / เข้าสู่ระบบ ---------- */
  const emailOf = u => String(u).trim().toLowerCase() + '@' + DOMAIN;
  const userOk = u => /^[a-z0-9_]{3,20}$/.test(String(u).trim().toLowerCase());
  function authErr(e) {
    const m = String((e && e.message) || e || '');
    if (/Invalid login/i.test(m)) return 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง';
    if (/already (been )?registered|already exists/i.test(m)) return 'ชื่อผู้ใช้นี้ถูกใช้แล้ว ลองชื่ออื่น';
    if (/Database error saving new user/i.test(m)) return 'สมัครไม่สำเร็จ: รหัสห้องไม่ถูกต้อง หรือชื่อผู้ใช้นี้ถูกใช้แล้ว';
    if (/Password should/i.test(m)) return 'รหัสผ่านต้องยาวอย่างน้อย 6 ตัวอักษร';
    if (/rate limit|too many/i.test(m)) return 'ลองบ่อยเกินไป รอสักครู่แล้วลองใหม่';
    if (/email.*(invalid|not valid)|invalid.*email/i.test(m)) return 'ชื่อผู้ใช้ไม่ถูกต้อง (หรือต้องเปลี่ยน EMAIL_DOMAIN ใน config.js)';
    if (/Email not confirmed/i.test(m)) return 'ระบบยังเปิดให้ยืนยันอีเมลอยู่ ให้ครูปิด "Confirm email" ใน Supabase ก่อน';
    return errText(e);
  }
  async function doLogin(u, p) {
    S.authMsg = ''; S.authBusy = true; render();
    try {
      if (!userOk(u)) throw new Error('Invalid login credentials');
      const { error } = await sb.auth.signInWithPassword({ email: emailOf(u), password: p });
      if (error) throw error;
      await enter();
    } catch (e) { S.authMsg = authErr(e); }
    S.authBusy = false; render();
  }
  async function doSignup(name, u, p, code) {
    S.authMsg = '';
    name = String(name).trim();
    if (!name) { S.authMsg = 'กรอกชื่อที่จะให้แสดง'; return render(); }
    if (!userOk(u)) { S.authMsg = 'ชื่อผู้ใช้ใช้ได้เฉพาะ a-z ตัวเลข และ _ ยาว 3–20 ตัว'; return render(); }
    if (String(p).length < 6) { S.authMsg = 'รหัสผ่านต้องยาวอย่างน้อย 6 ตัวอักษร'; return render(); }
    if (!String(code).trim()) { S.authMsg = 'กรอกรหัสห้องที่ครูให้'; return render(); }
    S.authBusy = true; render();
    try {
      const { data, error } = await sb.auth.signUp({ email: emailOf(u), password: p,
        options: { data: { name, join_code: String(code).trim() } } });
      if (error) throw error;
      if (!data.session) throw new Error('Email not confirmed');
      await enter();
    } catch (e) { S.authMsg = authErr(e); }
    S.authBusy = false; render();
  }
  async function enter() {
    try { await loadRef(); await refresh(); }
    catch (e) {
      await sb.auth.signOut().catch(() => {});
      S.me = null; S.authMsg = 'เข้าบัญชีไม่ได้: ' + errText(e); throw e;
    }
    S.tab = 'login'; S.form = {}; startPoll();
  }
  async function logout() {
    clearInterval(pollTimer); pollTimer = null;
    try { await sb.auth.signOut(); } catch (e) { /* ignore */ }
    S.me = null; S.sel = ''; S.pending = null; S.authMsg = ''; S.form = {}; render();
  }
  function startPoll() {
    clearInterval(pollTimer);
    pollTimer = setInterval(async () => {
      if (document.hidden || !S.me || S.busy) return;
      try { await refresh(); softRender(); } catch (e) { if (/เข้าสู่ระบบ|JWT|ไม่พบบัญชี/.test(String(e.message))) logout(); }
    }, POLL_MS);
  }

  /* ---------- ส่วนแสดงผลที่ใช้ร่วมกัน ---------- */
  const rarTag = r => h('span', { class: 'rar ' + r }, (REF.rarity[r] || {}).name || r);
  function leaderboardCard() {
    const lb = S.lb || { top: [], me: null, total: 0 };
    const max = Math.max(1, ...lb.top.map(x => x.points));
    const row = x => h('li', { class: x.me ? 'me' : '' },
      h('span', { class: 'fill', style: 'width:' + Math.round(100 * x.points / max) + '%' }),
      h('span', { class: 'rk' }, x.rank), h('span', { class: 'nm' }, x.name, ' ', lvBadge(x.level, false, true)), h('span', { class: 'pt' }, x.points));
    const rows = lb.top.map(row);
    if (lb.me && !lb.top.some(x => x.me)) {
      rows.push(h('li', { class: 'gap' }, '···'));
      rows.push(row({ ...lb.me, me: true }));
    }
    return h('div', { class: 'card panel' },
      h('h2', {}, 'Top 10 อันดับคะแนน'),
      rows.length ? h('ol', { class: 'lb' }, ...rows) : h('div', { class: 'empty' }, 'ยังไม่มีนักเรียนในห้อง'),
      h('div', { class: 'who' }, 'ทั้งห้อง ' + (lb.total || 0) + ' คน'));
  }
  function feedCard() {
    return h('div', { class: 'card' }, h('h2', {}, 'เกิดอะไรขึ้นบ้าง'),
      h('ul', { class: 'feed', style: 'margin-top:10px' },
        S.feed.length ? S.feed.map(f => h('li', {}, f.text)) : [h('li', {}, 'ยังไม่มีความเคลื่อนไหว')]));
  }
  function header() {
    const m = S.me;
    return h('header', {},
      h('div', {}, h('h1', {}, 'สนามสะสมคะแนน'),
        h('div', { class: 'who' }, m ? (m.is_teacher ? 'โหมดครู · ' : '') + m.name + ' (' + m.username + ')' : '')),
      m ? h('div', { class: 'row' },
        h('button', { class: 'btn sm', onclick: reload }, 'รีเฟรช'),
        h('button', { class: 'btn sm', onclick: logout }, 'ออกจากระบบ')) : null);
  }

  /* ---------- หน้านักเรียน ---------- */
  function levelBlock(m) {
    if (!Number.isInteger(m.level)) return null;
    const max = m.xp_next == null, t = tierOf(m.level), nt = TIERS[t + 1];
    const pct = max ? 100 : Math.max(0, Math.min(100, Math.round(100 * (m.xp - m.xp_cur) / Math.max(1, m.xp_next - m.xp_cur))));
    return h('div', { class: 'lvbox' },
      h('div', { class: 'row', style: 'justify-content:space-between;align-items:center' }, lvBadge(m.level, true),
        h('span', { class: 'who' }, max ? 'เลเวลสูงสุดแล้ว' : 'XP ' + m.xp + ' · อีก ' + (m.xp_next - m.xp) + ' ถึง Lv ' + (m.level + 1))),
      max ? null : h('div', { class: 'xpbar', role: 'progressbar', 'aria-label': 'ความคืบหน้าไปเลเวลถัดไป', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pct) }, h('i', { style: 'width:' + pct + '%' })),
      nt ? h('div', { class: 'who' }, 'ระดับถัดไป: ' + nt.emoji + ' ' + nt.name + ' ที่ Lv ' + nt.from) : null,
      h('div', { class: 'who' }, 'ได้ XP จากคะแนนที่ครูให้ เช็กชื่อ และรหัสการบ้าน · ทุก 5 เลเวลได้กล่อง ทุก 10 เลเวลได้โล่'));
  }
  function meCard() {
    const m = S.me;
    return h('div', { class: 'card panel' },
      h('div', { class: 'row', style: 'justify-content:space-between;align-items:flex-start' },
        h('div', {}, h('h2', {}, m.name), h('div', { class: 'big' }, m.points),
          h('div', { class: 'who' }, 'คะแนน · อันดับ ' + m.rank + ' จาก ' + m.players))),
      levelBlock(m),
      h('div', { class: 'tags' },
        h('span', { class: 'tag' }, 'โล่ ×' + m.shield), h('span', { class: 'tag' }, 'กล่อง ×' + m.boxes),
        m.gifts > 0 ? h('span', { class: 'tag' }, 'บัตรมอบคะแนน ×' + m.gifts) : null,
        m.mirror > 0 ? h('span', { class: 'tag' }, 'กระจกเงาตั้งอยู่') : null,
        m.prank > 0 ? h('span', { class: 'tag' }, 'โดนแกล้ง') : null),
      m.prank > 0 ? h('div', { class: 'banner warn' }, 'คุณโดนแกล้ง จะอดกล่องสุ่มในครั้งถัดไปที่ได้คะแนน') : null);
  }
  function checkinCard() {
    const m = S.me;
    if (m.checked_in_today) return h('div', { class: 'card' }, h('h2', {}, 'เช็กชื่อ'), h('div', { class: 'who' }, 'เช็กชื่อวันนี้แล้ว ✓'));
    const inp = h('input', { type: 'text', id: 'ckcode', placeholder: 'รหัสเช็กชื่อที่ครูบอก', autocomplete: 'off', 'aria-label': 'รหัสเช็กชื่อ' });
    const go = () => { const v = inp.value.trim(); if (v) act('checkin', { code: v }); };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    return h('div', { class: 'card panel' }, h('h2', {}, 'เช็กชื่อ +3 คะแนน'),
      h('div', { class: 'row' }, h('div', { style: 'flex:1 1 200px' }, inp), h('button', { class: 'btn primary', onclick: go }, 'เช็กชื่อ')));
  }
  function homeworkCard() {
    const inp = h('input', { type: 'text', id: 'hwcode', placeholder: 'รหัสท้ายใบงานหรือเฉลย', autocomplete: 'off', autocapitalize: 'characters', value: S.hwInput || '', 'aria-label': 'รหัสการบ้าน' });
    inp.addEventListener('input', () => { S.hwInput = inp.value; });
    const go = async () => {
      const v = inp.value.trim(); if (!v) return;
      const d = await act('redeem_homework', { code: v });
      if (d && d.ok) { S.hwInput = ''; render(); }
    };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    return h('div', { class: 'card panel' }, h('h2', {}, 'ส่งการบ้าน'),
      h('div', { class: 'row' }, h('div', { style: 'flex:1 1 200px' }, inp), h('button', { class: 'btn primary', onclick: go }, 'รับคะแนน')),
      h('div', { class: 'who' }, 'ทำการบ้านเสร็จแล้วกรอกรหัสที่ครูซ่อนไว้ ได้คะแนนและกล่อง 1 ใบ (แต่ละรหัสรับได้ครั้งเดียว)'));
  }
  const effAnimal = () => S.me.animal === 'chameleon' ? (S.me.copy || '') : S.me.animal;
  const needsTarget = () => { const a = REF.animals[effAnimal()]; return !!(a && a.needs_target); };
  function boxCard() {
    const m = S.me, A = REF.animals[m.animal];
    const parts = [h('div', { class: 'card panel' }, h('h2', {}, 'กล่องสุ่มสัตว์'),
      h('button', { class: 'btn primary', disabled: m.boxes < 1 || !!A, onclick: () => act('open_box') },
        A ? 'ใช้สัตว์ที่ได้ก่อน' : 'เปิดกล่องสุ่ม (' + m.boxes + ')'),
      h('div', { class: 'who' }, 'ได้กล่อง 1 ใบทุกครั้งที่ได้คะแนน (ถ้าไม่โดนแกล้ง)'))];
    if (A) {
      const extra = m.animal === 'chameleon'
        ? (m.copy && REF.animals[m.copy] ? 'ตอนนี้จะคัดลอก: ' + REF.animals[m.copy].name + ' (' + REF.animals[m.copy].descr + ')' : 'ตอนนี้ยังไม่มีสัตว์ให้คัดลอก จะได้ +3 คะแนนแทน') : null;
      parts.push(h('div', { class: 'animal pop' },
        h('div', { class: 'row', style: 'justify-content:space-between' }, h('span', { class: 'who' }, 'สัตว์ที่ได้'), rarTag(A.rarity)),
        h('div', { class: 'an' }, A.name), h('div', {}, A.descr), extra ? h('div', { class: 'who' }, extra) : null,
        h('button', { class: 'btn primary', onclick: () => { if (needsTarget()) { S.pending = { type: 'animal' }; render(); } else act('use_animal', {}); } },
          needsTarget() ? 'ใช้สกิล แล้วเลือกเพื่อน' : 'ใช้สกิลเลย')));
    }
    return parts;
  }
  function weaponCard() {
    const W = REF.weapons[S.me.weapon]; if (!W) return null;
    return h('div', { class: 'animal pop' }, h('div', { class: 'who' }, 'อาวุธที่ถืออยู่ (ใช้ครั้งเดียว)'),
      h('div', { class: 'an' }, W.name), h('div', {}, W.descr),
      h('button', { class: 'btn primary', onclick: () => { if (W.need > 0) { S.pending = { type: 'weapon', need: W.need, picks: [] }; render(); } else act('use_weapon', { targets: [] }); } },
        W.need > 0 ? 'ใช้อาวุธ แล้วเลือกเพื่อน' + (W.need > 1 ? ' ' + W.need + ' คน' : '') : 'ใช้อาวุธเลย'));
  }
  function pickerCard() {
    const p = S.pending; if (!p) return null;
    const isGift = p.type === 'gift', isW = p.type === 'weapon', need = isW ? p.need : 1, picks = p.picks || [];
    const amt = h('input', { type: 'number', min: '1', max: '10', value: String(p.amt || 5), id: 'giftAmt', inputmode: 'numeric', 'aria-label': 'จำนวนคะแนนที่มอบ' });
    amt.addEventListener('input', () => { p.amt = Number(amt.value); });
    const choose = id => {
      if (isGift) return act('gift_points', { target: id, amt: Math.max(1, Math.min(10, Math.floor(Number(amt.value)) || 1)) });
      if (!isW) return act('use_animal', { target: id });
      if (picks.includes(id)) return;
      p.picks = picks.concat(id);
      if (p.picks.length >= need) act('use_weapon', { targets: p.picks }); else render();
    };
    return h('div', { class: 'card panel pop' },
      h('h2', {}, isGift ? 'มอบคะแนนให้ใคร' : (isW && need > 1 ? 'เลือกเพื่อนคนที่ ' + (picks.length + 1) + ' จาก ' + need : 'ใช้กับใคร')),
      isGift ? h('div', { class: 'row' }, h('label', { for: 'giftAmt' }, 'จำนวน (1–10)'), h('div', { style: 'width:100px' }, amt)) : null,
      S.mates.length ? h('div', { class: 'row' }, ...S.mates.map(x => h('button', { class: 'btn', disabled: picks.includes(x.id), onclick: () => choose(x.id) }, x.name)))
        : h('div', { class: 'who' }, 'ยังไม่มีเพื่อนคนอื่นในห้อง'),
      h('button', { class: 'btn', onclick: () => { S.pending = null; render(); } }, 'ยกเลิก'));
  }
  function shopCard() {
    const m = S.me, holding = !!REF.weapons[m.weapon];
    const shopKeys = ['box', 'shield', 'gift'].filter(k => REF.shop[k]);
    return h('div', { class: 'card panel' }, h('h2', {}, 'ร้านค้า (ใช้คะแนนของตัวเองซื้อ)'),
      h('div', { class: 'inv' }, ...shopKeys.map(k => h('div', { class: 'item' }, h('b', {}, REF.shop[k].name), h('small', {}, REF.shop[k].descr),
        h('button', { class: 'btn', disabled: m.points < REF.shop[k].price, onclick: () => act('buy_item', { kind: k }) }, 'ซื้อ ' + REF.shop[k].price + ' คะแนน')))),
      m.gifts > 0 ? h('div', { class: 'item' }, h('b', {}, 'บัตรมอบคะแนน ×' + m.gifts), h('small', {}, 'มอบคะแนนให้เพื่อน สูงสุด 10'),
        h('button', { class: 'btn', onclick: () => { S.pending = { type: 'gift', amt: 5 }; render(); } }, 'เลือกเพื่อนที่จะมอบ')) : null,
      h('h2', { style: 'margin-top:6px' }, 'ร้านอาวุธ'),
      h('div', { class: 'who' }, holding ? 'ถือ ' + REF.weapons[m.weapon].name + ' อยู่ ใช้ก่อนจึงซื้อชิ้นใหม่ได้' : 'ถือได้ทีละ 1 ชิ้น ใช้แล้วหมดไป'),
      h('div', { class: 'inv' }, ...Object.values(REF.weapons).map(w => h('div', { class: 'item' }, h('b', {}, w.name), h('small', {}, w.descr),
        h('button', { class: 'btn', disabled: holding || m.points < w.price, onclick: () => act('buy_item', { kind: w.key }) }, 'ซื้อ ' + w.price + ' คะแนน')))),
      h('div', { class: 'who' }, 'โอกาสสุ่มสัตว์: ' + Object.values(REF.rarity).sort((a, b) => a.sort - b.sort).map(r => r.name + ' ' + r.weight + '%').join(' · ')));
  }
  function studentView() {
    return h('div', { class: 'layout' },
      h('section', { class: 'panel' }, meCard(), checkinCard(), homeworkCard(), ...boxCard(), weaponCard(), pickerCard(), shopCard()),
      h('aside', { class: 'panel' }, leaderboardCard(), feedCard()));
  }

  /* ---------- หน้าครู ---------- */
  function teacherView() {
    const sel = S.roster.find(x => x.id === S.sel);
    const ids = S.roster.slice();
    if (S.sortMode === 'pts') ids.sort((a, b) => b.points - a.points || String(a.name).localeCompare(b.name, 'th'));
    const grid = ids.length ? h('div', { class: 'grid' }, ...ids.map(s => h('button', { class: 'tile', type: 'button', 'aria-pressed': String(s.id === S.sel), onclick: () => { S.sel = s.id; S.confirmDel = ''; render(); } },
      h('span', { class: 'nm' }, s.name), h('span', { class: 'pt' }, s.points), lvBadge(s.level, false, true),
      h('span', { class: 'tags' }, s.shield > 0 ? h('span', { class: 'tag' }, 'โล่ ×' + s.shield) : null, s.boxes > 0 ? h('span', { class: 'tag' }, 'กล่อง ×' + s.boxes) : null,
        s.animal ? h('span', { class: 'tag' }, 'ถือสัตว์') : null, s.weapon ? h('span', { class: 'tag' }, 'อาวุธ') : null, s.prank > 0 ? h('span', { class: 'tag' }, 'โดนแกล้ง') : null))))
      : h('div', { class: 'empty card' }, 'ยังไม่มีนักเรียน ให้นักเรียนสมัครด้วยรหัสห้องด้านขวา');
    return h('div', { class: 'layout' },
      h('section', { class: 'panel' },
        h('div', { class: 'row' }, h('div', { class: 'seg', role: 'group', 'aria-label': 'เรียงรายชื่อ' },
          h('button', { 'aria-pressed': String(S.sortMode === 'name'), onclick: () => { S.sortMode = 'name'; render(); } }, 'เรียงตามชื่อ'),
          h('button', { 'aria-pressed': String(S.sortMode === 'pts'), onclick: () => { S.sortMode = 'pts'; render(); } }, 'เรียงตามคะแนน'))),
        grid),
      h('aside', { class: 'panel' }, studentPanel(sel), hwCard(), settingsCard(), leaderboardCard(), feedCard()));
  }
  function studentPanel(s) {
    if (!s) return h('div', { class: 'card empty' }, 'แตะชื่อนักเรียนทางซ้ายเพื่อให้คะแนนและจัดการ');
    const adj = h('input', { type: 'number', min: '1', value: '1', id: 'adjAmt', inputmode: 'numeric', 'aria-label': 'จำนวนคะแนนที่ปรับ' });
    const v = () => Math.max(1, Math.floor(Number(adj.value)) || 1);
    return h('div', { class: 'card panel' },
      h('div', { class: 'row', style: 'justify-content:space-between;align-items:flex-start' },
        h('div', {}, h('h2', {}, s.name), h('div', { class: 'big' }, s.points), h('div', { class: 'who' }, 'ชื่อผู้ใช้ ' + s.username + ' · โล่ ×' + s.shield + ' · กล่อง ×' + s.boxes + (Number.isInteger(s.xp) ? ' · XP ' + s.xp : '')),
          lvBadge(s.level, true)),
        h('button', { class: 'btn sm', onclick: () => { S.sel = ''; render(); } }, 'ปิด')),
      h('h2', {}, 'ให้คะแนน'),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => act('teacher_award', { pid: s.id, kind: 'correct' }) }, 'ตอบถูก +5'),
        h('button', { class: 'btn', onclick: () => act('teacher_award', { pid: s.id, kind: 'help' }) }, 'ช่วยงาน +3')),
      h('div', { class: 'row' }, h('label', { for: 'adjAmt', class: 'who' }, 'ปรับเอง'), h('div', { style: 'width:90px' }, adj),
        h('button', { class: 'btn', onclick: () => act('teacher_adjust', { pid: s.id, delta: v() }) }, 'เพิ่ม'),
        h('button', { class: 'btn', onclick: () => act('teacher_adjust', { pid: s.id, delta: -v() }) }, 'ลด')),
      h('div', { class: 'who' }, 'ลืมรหัสผ่าน: ให้ครูรีเซ็ตที่ Supabase > Authentication > Users (ชื่อผู้ใช้ต่อด้วย @' + DOMAIN + ')'),
      h('div', { class: 'row' }, S.confirmDel === s.id
        ? [h('button', { class: 'btn danger', onclick: () => act('teacher_delete', { pid: s.id }) }, 'ยืนยันลบ ' + s.name), h('button', { class: 'btn', onclick: () => { S.confirmDel = ''; render(); } }, 'ยกเลิก')]
        : h('button', { class: 'btn danger sm', onclick: () => { S.confirmDel = s.id; render(); } }, 'ลบนักเรียนคนนี้')));
  }
  async function showHw(id) {
    if (S.hwDetail && S.hwDetail.id === id) { S.hwDetail = null; return render(); }
    try { S.hwDetail = await rpc('teacher_hw_detail', { hid: id }); render(); } catch (e) { toast(errText(e)); }
  }
  function hwCard() {
    if (!S.hwReady) return h('div', { class: 'card panel' }, h('h2', {}, 'รหัสการบ้าน'),
      h('div', { class: 'banner warn' }, 'ฐานข้อมูลยังไม่มีระบบรหัสการบ้าน: เปิด Supabase > SQL Editor แล้วรันไฟล์ schema.sql ใหม่อีกครั้ง (รันซ้ำได้ ข้อมูลเดิมไม่หาย) จากนั้นกดรีเฟรช'));
    const F = S.hwForm;
    const field = (id, key, label, attrs) => {
      const inp = h('input', Object.assign({ type: 'text', id, autocomplete: 'off', value: F[key] || '', 'aria-label': label }, attrs || {}));
      inp.addEventListener('input', () => { F[key] = inp.value; });
      return inp;
    };
    const title = field('hwTitle', 'title', 'ชื่อการบ้าน', { placeholder: 'เช่น ใบงานที่ 5 ร้อยละ' });
    const pts = field('hwPts', 'pts', 'คะแนนที่ได้', { type: 'number', min: '1', max: '20', inputmode: 'numeric' });
    const code = field('hwCode', 'code', 'รหัส (เว้นว่างให้ระบบสุ่ม)', { placeholder: 'เว้นว่าง = สุ่มให้', autocapitalize: 'characters' });
    const create = async () => {
      const d = await act('teacher_hw_create', { title: title.value, pts: Math.floor(Number(pts.value)) || 3, code: code.value.trim() || null });
      if (d && d.ok) { S.hwForm = { title: '', pts: '3', code: '' }; render(); }
    };
    const list = S.hw.length ? S.hw.map(x => {
      const detail = S.hwDetail && S.hwDetail.id === x.id ? S.hwDetail : null;
      return h('div', { class: 'item' },
        h('div', { class: 'row', style: 'justify-content:space-between;align-items:center' },
          h('span', { class: 'hwcode' }, x.code), h('span', { class: 'tag' }, x.active ? 'เปิดรับ' : 'ปิดรับ')),
        h('b', {}, x.title),
        h('small', {}, 'ได้ +' + x.pts + ' คะแนน · ส่งแล้ว ' + x.claimed + ' จาก ' + x.total + ' คน'),
        h('div', { class: 'row' },
          h('button', { class: 'btn sm', onclick: () => showHw(x.id) }, detail ? 'ซ่อนรายชื่อ' : 'ดูว่าใครส่ง'),
          h('button', { class: 'btn sm', onclick: () => act('teacher_hw_set_active', { hid: x.id, is_on: !x.active }) }, x.active ? 'ปิดรับ' : 'เปิดรับ'),
          S.confirmDel === 'hw:' + x.id
            ? [h('button', { class: 'btn danger sm', onclick: () => act('teacher_hw_delete', { hid: x.id }) }, 'ยืนยันลบ'), h('button', { class: 'btn sm', onclick: () => { S.confirmDel = ''; render(); } }, 'ยกเลิก')]
            : h('button', { class: 'btn danger sm', onclick: () => { S.confirmDel = 'hw:' + x.id; render(); } }, 'ลบ')),
        detail ? h('div', { class: 'who' },
          h('div', {}, 'ส่งแล้ว (' + detail.done.length + '): ' + (detail.done.join(', ') || '-')),
          h('div', {}, 'ยังไม่ส่ง (' + detail.missing.length + '): ' + (detail.missing.join(', ') || '-'))) : null);
    }) : [h('div', { class: 'who' }, 'ยังไม่มีรหัสการบ้าน')];
    return h('div', { class: 'card panel' }, h('h2', {}, 'รหัสการบ้าน'),
      h('div', { class: 'who' }, 'สร้างรหัสต่อใบงาน แล้วซ่อนไว้ท้ายใบงานหรือเฉลย นักเรียนกรอกเองเพื่อรับคะแนนและกล่อง 1 ใบ คนละครั้งต่อรหัส'),
      h('label', { class: 'fld', for: 'hwTitle' }, 'ชื่อการบ้าน', title),
      h('div', { class: 'row' },
        h('label', { class: 'fld', for: 'hwPts', style: 'width:110px' }, 'คะแนน (1–20)', pts),
        h('label', { class: 'fld', for: 'hwCode', style: 'flex:1 1 140px' }, 'รหัส (ไม่ใส่ = สุ่ม)', code)),
      h('button', { class: 'btn primary', onclick: create }, 'สร้างรหัสการบ้าน'),
      h('div', { class: 'inv' }, ...list));
  }
  function settingsCard() {
    const st = S.settings || {};
    const jc = h('input', { type: 'text', id: 'joinCode', value: st.join_code || '', autocomplete: 'off', 'aria-label': 'รหัสห้อง' });
    const cc = h('input', { type: 'text', id: 'ckCode', value: st.checkin_code || '', autocomplete: 'off', placeholder: 'ว่าง = ปิดเช็กชื่อ', 'aria-label': 'รหัสเช็กชื่อ' });
    const pace = h('input', { type: 'number', min: '200', max: '20000', id: 'paceXp', value: String(st.level99_xp || ''), inputmode: 'numeric', 'aria-label': 'XP รวมถึงเลเวล 99' });
    return h('div', { class: 'card panel' }, h('h2', {}, 'รหัสของห้อง'),
      h('label', { class: 'fld', for: 'joinCode' }, 'รหัสห้อง (ให้นักเรียนใช้สมัครครั้งแรก)', jc),
      h('button', { class: 'btn', onclick: () => act('teacher_set_codes', { join_code: jc.value }) }, 'บันทึกรหัสห้อง'),
      h('label', { class: 'fld', for: 'ckCode' }, 'รหัสเช็กชื่อของวันนี้ (บอกนักเรียนในห้อง ควรเปลี่ยนทุกวัน)', cc),
      h('div', { class: 'row' },
        h('button', { class: 'btn', onclick: () => act('teacher_set_codes', { checkin_code: cc.value }) }, 'บันทึกรหัสเช็กชื่อ'),
        h('button', { class: 'btn', onclick: () => act('teacher_set_codes', { checkin_code: '' }) }, 'ปิดเช็กชื่อ')),
      Number.isInteger(st.level99_xp) ? [
        h('label', { class: 'fld', for: 'paceXp' }, 'XP รวมที่ต้องใช้ถึงเลเวล 99 (ยิ่งมากยิ่งอัปช้า)', pace),
        h('div', { class: 'who' }, 'ค่าเริ่มต้น 1500 ถ้าเด็กได้วันละ 5–10 คะแนน ถึง Lv 50 ราวหนึ่งเทอม และ Lv 99 ราวสิ้นปี ปรับแล้วเลเวลของทุกคนคำนวณใหม่ทันที (ไม่แจกรางวัลย้อนหลัง)'),
        h('button', { class: 'btn', onclick: () => act('teacher_set_pace', { total_xp: Math.floor(Number(pace.value)) || 0 }) }, 'บันทึกจังหวะเลเวล')] : null);
  }

  /* ---------- หน้าเข้าสู่ระบบ ---------- */
  function authView() {
    const signup = S.tab === 'signup';
    /* จำค่าที่กรอกไว้ เพื่อไม่ให้ฟอร์มล้างเมื่อมีข้อความผิดพลาด */
    const f = (id, label, type, ph, extra) => {
      const inp = h('input', Object.assign({ type: type || 'text', id, placeholder: ph || '', autocomplete: 'off', autocapitalize: 'none', value: S.form[id] || '' }, extra || {}));
      inp.addEventListener('input', () => { S.form[id] = inp.value; });
      return h('label', { class: 'fld', for: id }, label, inp);
    };
    const name = signup ? f('su-name', 'ชื่อที่จะให้แสดง', 'text', 'เช่น ต้นข้าว') : null;
    const user = f('su-user', 'ชื่อผู้ใช้ (a-z ตัวเลข _)', 'text', 'เช่น tonkhao12');
    const pass = f('su-pass', 'รหัสผ่าน (อย่างน้อย 6 ตัว)', 'password', '', { autocomplete: signup ? 'new-password' : 'current-password' });
    const code = signup ? f('su-code', 'รหัสห้อง (ถามครู)', 'text', 'รหัสที่ครูให้') : null;
    const go = () => {
      const g = id => ($(id) ? $(id).value : '');
      if (signup) doSignup(g('su-name'), g('su-user'), g('su-pass'), g('su-code')); else doLogin(g('su-user'), g('su-pass'));
    };
    const form = h('form', { class: 'panel', onsubmit: e => { e.preventDefault(); if (!S.authBusy) go(); } }, name, user, pass, code,
      S.authMsg ? h('div', { class: 'banner warn', role: 'alert' }, S.authMsg) : null,
      h('button', { class: 'btn primary', type: 'submit', disabled: S.authBusy }, S.authBusy ? 'กำลังดำเนินการ…' : (signup ? 'สมัครสมาชิก' : 'เข้าสู่ระบบ')));
    return h('div', { class: 'auth' }, h('h1', {}, 'สนามสะสมคะแนน'),
      h('div', { class: 'seg', role: 'group', 'aria-label': 'เลือกโหมด' },
        h('button', { type: 'button', 'aria-pressed': String(!signup), onclick: () => { S.tab = 'login'; S.authMsg = ''; render(); } }, 'เข้าสู่ระบบ'),
        h('button', { type: 'button', 'aria-pressed': String(signup), onclick: () => { S.tab = 'signup'; S.authMsg = ''; render(); } }, 'สมัครสมาชิก')),
      h('div', { class: 'card' }, form),
      h('div', { class: 'who' }, signup ? 'สมัครครั้งเดียว ครั้งต่อไปใช้ชื่อผู้ใช้กับรหัสผ่านเข้าได้เลย' : 'ยังไม่มีบัญชี? กด "สมัครสมาชิก" แล้วใส่รหัสห้องที่ครูให้'));
  }
  function setupView() {
    return h('div', { class: 'auth' }, h('h1', {}, 'สนามสะสมคะแนน'),
      h('div', { class: 'banner warn' }, 'ยังไม่ได้ตั้งค่า Supabase: เปิดไฟล์ config.js แล้วใส่ Project URL กับ anon public key (ดูขั้นตอนใน README)'));
  }

  /* ---------- วาดหน้า ---------- */
  function render() {
    const app = $('app'); app.replaceChildren();
    app.classList.toggle('busy', S.busy);
    let body;
    if (!configured) body = setupView();
    else if (!S.me) body = authView();
    else body = S.me.is_teacher ? teacherView() : studentView();
    app.append(h('div', { class: 'wrap' }, S.me ? header() : null, body));
  }
  function softRender() {
    const a = document.activeElement;
    if (a && a.tagName === 'INPUT' && $('app').contains(a)) return;
    render();
  }

  /* ---------- เริ่มทำงาน ---------- */
  async function boot() {
    if (!configured) return render();
    sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
    sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT' && S.me) { S.me = null; render(); } });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && S.me && !S.busy) refresh().then(softRender).catch(() => {}); });
    let session = null;
    try { session = (await sb.auth.getSession()).data.session; } catch (e) { /* ignore */ }
    if (session) { try { await enter(); } catch (e) { /* แสดงหน้าเข้าสู่ระบบพร้อมข้อความ */ } }
    render();
  }
  boot();
})();
