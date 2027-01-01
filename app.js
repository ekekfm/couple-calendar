(() => {
'use strict';

/* =====================================================================
   1. 유틸
   ===================================================================== */
const $ = (s, r = document) => r.querySelector(s);
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ESC[c]);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
const diffDays = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 86400000);
const todayStr = () => ymd(new Date());
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const fmtMD = s => { const d = parseYmd(s); return `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})`; };
const fmtShort = s => { const d = parseYmd(s); return `${d.getMonth() + 1}/${d.getDate()}`; };
const isYmd = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');

const LS = {
  get(k, fb) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fb; } catch (e) { return fb; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 저장 공간 없음/차단: 화면 동작은 유지 */ } },
};

const ICON = {
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  trips: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="7.5" width="17" height="12.5" rx="2.5"/><path d="M9 7.5V5.5A1.5 1.5 0 0 1 10.500 4h3A1.5 1.5 0 0 1 15 5.5v2M3.5 13h17"/></svg>',
  date: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20.5s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.600a4.3 4.3 0 0 1 7.5 2.900c0 5.600-7.500 10-7.500 10z"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.500 4.500L19 7.500"/></svg>',
  camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8.5A2.500 2.500 0 0 1 6.500 6h1.300l1.400-2h5.600l1.400 2h1.300A2.500 2.500 0 0 1 20 8.500V17a2.500 2.500 0 0 1-2.500 2.500h-11A2.500 2.500 0 0 1 4 17z"/><circle cx="12" cy="12.500" r="3.500"/></svg>',
};

/* =====================================================================
   2. 상태 / 저장소
   ===================================================================== */
const PALETTE = ['#ff6b81', '#f06595', '#ff922b', '#f59f00', '#12b886', '#15aabf', '#4c8dff', '#7950f2', '#868e96'];
const COLS = ['events', 'trips', 'items'];
const defaultProfile = () => ({ names: { a: '', b: '' }, colors: { a: '#ff6b81', b: '#4c8dff' }, since: '' });
function mergeProfile(base, p) {
  if (!p) return base;
  return {
    names: Object.assign({}, base.names, p.names || {}),
    colors: Object.assign({}, base.colors, p.colors || {}),
    since: p.since == null ? base.since : p.since,
  };
}

const settings = Object.assign(
  { me: 'a', room: '', fb: null, migratedRoom: '', onboarded: false, pendingProfile: null, region: null },
  LS.get('cc.settings', {})
);
const savedData = LS.get('cc.data', {}) || {};
const data = {
  events: savedData.events || {},
  trips: savedData.trips || {},
  items: savedData.items || {},
  profile: mergeProfile(defaultProfile(), savedData.profile),
  courseState: savedData.courseState || {},
};
const saveSettings = () => LS.set('cc.settings', settings);
const saveData = () => LS.set('cc.data', data);

const state = {
  tab: '', sel: todayStr(), focus: '', filter: 'all',
  trip: null, tripSeg: 'plan', tripDay: 0,
  anim: { list: false },
};

const other = () => (settings.me === 'a' ? 'b' : 'a');
const nameOf = k => (k === 'both' ? '함께' : (data.profile.names[k] || (k === settings.me ? '나' : '상대')));

function applyTheme() {
  const st = document.documentElement.style;
  st.setProperty('--ca', data.profile.colors.a);
  st.setProperty('--cb', data.profile.colors.b);
}

/* =====================================================================
   3. 토스트 / 레이어(시트·페이지) / 뒤로가기
   ===================================================================== */
let toastTimer = 0;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}
function shake(el) {
  if (!el) return;
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
  if (el.focus) el.focus();
}

const layers = [];
let histOK = true, navBusy = false, navTimer = 0;
const navQueue = [];
function navDone() {
  navBusy = false;
  clearTimeout(navTimer);
  const q = navQueue.splice(0);
  q.forEach(fn => fn());
}
function whenIdle(fn) { if (navBusy) navQueue.push(fn); else fn(); }
function pushLayer(closeFn) {
  layers.push(closeFn);
  if (histOK) { try { history.pushState({ cc: layers.length }, ''); } catch (e) { histOK = false; } }
}
function closeLayers(n) {
  n = Math.min(n == null ? 1 : n, layers.length);
  if (n <= 0 || navBusy) return;
  if (!histOK) { while (n-- > 0) layers.pop()(); return; }
  navBusy = true;
  navTimer = setTimeout(() => { // popstate가 오지 않는 예외 상황 대비
    while (n-- > 0 && layers.length) layers.pop()();
    navDone();
  }, 600);
  history.go(-n);
}
window.addEventListener('popstate', () => {
  const depth = (history.state && history.state.cc) || 0;
  while (layers.length > depth) layers.pop()();
  navDone();
});

let sheetEl = null, sheetCtx = null;
function openSheet(html, ctx) {
  whenIdle(() => {
    sheetCtx = ctx || null;
    if (sheetEl) { $('.sheet-body', sheetEl).innerHTML = html; if (ctx && ctx.onOpen) ctx.onOpen(); return; }
    const el = document.createElement('div');
    el.className = 'sheet-wrap';
    el.innerHTML = `<div class="backdrop" data-action="close-layer"></div><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div><div class="sheet-body">${html}</div></div>`;
    $('#sheet-root').appendChild(el);
    sheetEl = el;
    pushLayer(closeSheetNow);
    const af = el.querySelector('[data-autofocus]');
    if (af) af.focus();
    if (ctx && ctx.onOpen) ctx.onOpen();
  });
}
function closeSheetNow() {
  const el = sheetEl;
  if (!el) return;
  sheetEl = null; sheetCtx = null;
  if (document.activeElement && el.contains(document.activeElement)) document.activeElement.blur();
  el.classList.add('closing');
  setTimeout(() => el.remove(), 260);
}

/* =====================================================================
   4. 데이터 쓰기 (로컬 + 클라우드 공통 진입점)
   ===================================================================== */
const FB_VER = '10.12.2';
const FB_BASE = `https://www.gstatic.com/firebasejs/${FB_VER}/`;
const cloud = { on: false, ready: false, connecting: false, status: 'local', msg: '', db: null, fs: null };

function canWrite() {
  if (cloud.on && !cloud.ready) { toast('동기화 연결 중이에요. 잠시 후 다시 시도해 주세요'); return false; }
  return true;
}
function onWriteErr(err) {
  const denied = err && err.code === 'permission-denied';
  setStatus('error', denied ? 'Firestore 규칙을 확인해 주세요' : '저장 실패');
  toast(denied ? '저장 권한이 없어요. Firestore 규칙을 확인해 주세요' : '저장에 실패했어요');
}
const docRef = (col, id) => cloud.fs.doc(cloud.db, 'couples', settings.room, col, id);

function putDoc(col, doc) {
  if (!canWrite()) return false;
  doc.updatedAt = Date.now();
  data[col][doc.id] = doc;
  saveData();
  if (cloud.ready) cloud.fs.setDoc(docRef(col, doc.id), doc).catch(onWriteErr);
  scheduleRender();
  return true;
}
function delDoc(col, id) {
  if (!canWrite()) return false;
  delete data[col][id];
  saveData();
  if (cloud.ready) cloud.fs.deleteDoc(docRef(col, id)).catch(onWriteErr);
  scheduleRender();
  return true;
}
/* ----- 사진 저장소 -----
   사진은 일정 문서와 따로 'photos'에 저장하고, 일정을 열 때만 불러온다(실시간 구독 X → 무료 한도 절약).
   이 기기 사본은 IndexedDB(localStorage는 5MB 한계라 사진에 부적합). */
const PHOTO_MAX = 5;
const PHOTO_BUDGET = 700000; // dataURL 글자 수. Firestore 문서 1MB 제한 안쪽으로
const safeImg = s => (typeof s === 'string' && s.length < 1000000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) ? s : '');
const photosOf = e => (e && Array.isArray(e.photos)
  ? e.photos.filter(p => p && typeof p.id === 'string' && /^[a-z0-9]{6,40}$/.test(p.id)).slice(0, PHOTO_MAX) : []);
// 달력에 띄울 아주 작은 미리보기(일정 문서 안에 같이 저장, 몇 KB)
const thumbOf = p => (p && typeof p.t === 'string' && p.t.length < 24000 ? safeImg(p.t) : '');
const firstThumb = evs => {
  for (const e of evs) for (const p of photosOf(e)) { const t = thumbOf(p); if (t) return { t, cut: !!p.cut }; }
  return null;
};
let idbP = null;
function idbOpen() {
  if (!idbP) {
    idbP = new Promise((res, rej) => {
      if (!window.indexedDB) { rej(new Error('no-idb')); return; }
      const r = indexedDB.open('cc-photos', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('p');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
      r.onblocked = () => rej(new Error('blocked'));
    });
    idbP.catch(() => { idbP = null; });
  }
  return idbP;
}
function idbDo(mode, fn) {
  return idbOpen().then(db => new Promise((res, rej) => {
    const tx = db.transaction('p', mode);
    const req = fn(tx.objectStore('p'));
    tx.oncomplete = () => res(req && req.result);
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error);
  }));
}
const idbGet = id => idbDo('readonly', s => s.get(id)).catch(() => undefined);
const idbPut = (id, v) => idbDo('readwrite', s => s.put(v, id));
const idbDel = id => idbDo('readwrite', s => s.delete(id)).catch(() => {});

const photoMem = {};
async function loadPhoto(id) {
  if (photoMem[id]) return photoMem[id];
  let rec = await idbGet(id);
  if (!(rec && safeImg(rec.data)) && cloud.ready) {
    try {
      const snap = await cloud.fs.getDoc(docRef('photos', id));
      if (snap.exists()) { rec = snap.data(); idbPut(id, rec).catch(() => {}); }
    } catch (e) { /* 오프라인 등: 아래에서 빈 값 */ }
  }
  const d = rec && safeImg(rec.data);
  if (d) photoMem[id] = d;
  return d || '';
}
function savePhoto(rec) {
  photoMem[rec.id] = rec.data;
  if (cloud.ready) cloud.fs.setDoc(docRef('photos', rec.id), rec).catch(onWriteErr);
  return idbPut(rec.id, rec);
}
function removePhoto(id) {
  delete photoMem[id];
  idbDel(id);
  if (cloud.ready) cloud.fs.deleteDoc(docRef('photos', id)).catch(onWriteErr);
}

function mergePatch(a, b) {
  const out = Object.assign({}, a || {});
  if (b.names) out.names = Object.assign({}, out.names, b.names);
  if (b.colors) out.colors = Object.assign({}, out.colors, b.colors);
  if (b.since != null) out.since = b.since;
  return out;
}
function setProfile(patch) {
  data.profile = mergeProfile(data.profile, patch);
  saveData();
  applyTheme();
  if (cloud.ready) cloud.fs.setDoc(docRef('meta', 'profile'), patch, { merge: true }).catch(onWriteErr);
  else if (cloud.on) { settings.pendingProfile = mergePatch(settings.pendingProfile, patch); saveSettings(); }
  scheduleRender();
}

/* =====================================================================
   5. 실시간 동기화 (Firebase Firestore)
   ===================================================================== */
const SYNC_LABEL = { local: '이 기기에만 저장', connecting: '연결 중…', on: '실시간 연결됨', offline: '오프라인 · 연결 대기', error: '연결 오류' };
function setStatus(s, msg) {
  cloud.status = s; cloud.msg = msg || '';
  updateSyncBadge();
}
function updateSyncBadge() {
  const b = $('#hdr-sync');
  b.dataset.s = cloud.status;
  $('span', b).textContent = SYNC_LABEL[cloud.status];
  const s = $('#sync-status');
  if (s) { s.dataset.s = cloud.status; s.textContent = SYNC_LABEL[cloud.status] + (cloud.msg ? ' · ' + cloud.msg : ''); }
}

async function connectCloud() {
  if (!cloud.on || cloud.ready || cloud.connecting) return;
  cloud.connecting = true;
  setStatus('connecting');
  let appMod, fs;
  try {
    [appMod, fs] = await Promise.all([import(FB_BASE + 'firebase-app.js'), import(FB_BASE + 'firebase-firestore.js')]);
  } catch (e) {
    cloud.connecting = false;
    setStatus('error', '인터넷 연결을 확인해 주세요');
    return;
  }
  try {
    const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(settings.fb);
    let db;
    try {
      db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
    } catch (e) {
      db = fs.getFirestore(app);
    }
    cloud.db = db; cloud.fs = fs; cloud.ready = true; cloud.connecting = false;
    const room = settings.room;

    // (1) 이 기기에만 있던 데이터를 처음 한 번 올림
    if (settings.migratedRoom !== room) {
      const docs = [];
      COLS.forEach(col => Object.values(data[col]).forEach(d => { if (d && d.id) docs.push([col, d]); }));
      Object.values(data.courseState).forEach(d => { if (d && d.id) docs.push(['courseState', d]); });
      if (docs.length) LS.set('cc.premigrate', data);
      const jobs = [];
      for (let i = 0; i < docs.length; i += 400) {
        const batch = fs.writeBatch(db);
        docs.slice(i, i + 400).forEach(([col, d]) => batch.set(docRef(col, d.id), d));
        jobs.push(batch.commit());
      }
      // 이 기기에만 있던 사진도 함께 올림
      Object.values(data.events).forEach(e => photosOf(e).forEach(p => {
        jobs.push(idbGet(p.id).then(rec => (rec && safeImg(rec.data) ? fs.setDoc(docRef('photos', p.id), rec) : null)));
      }));
      if (settings.onboarded) {
        const p = data.profile, me = settings.me;
        const patch = { names: { [me]: p.names[me] }, colors: { [me]: p.colors[me] } };
        if (p.since) patch.since = p.since;
        jobs.push(fs.setDoc(docRef('meta', 'profile'), patch, { merge: true }));
      }
      Promise.all(jobs).then(() => { settings.migratedRoom = room; saveSettings(); }).catch(onWriteErr);
    }
    // (2) 연결 전에 바꿔 둔 프로필 반영
    if (settings.pendingProfile) {
      fs.setDoc(docRef('meta', 'profile'), settings.pendingProfile, { merge: true }).catch(onWriteErr);
      settings.pendingProfile = null; saveSettings();
    }
    // (3) 실시간 구독
    const onErr = err => {
      const denied = err && err.code === 'permission-denied';
      setStatus('error', denied ? 'Firestore 규칙을 확인해 주세요' : '연결을 확인해 주세요');
    };
    COLS.forEach(col => {
      const opts = col === 'events' ? { includeMetadataChanges: true } : {};
      fs.onSnapshot(fs.collection(db, 'couples', room, col), opts, snap => {
        const map = {};
        snap.forEach(d => { map[d.id] = Object.assign({}, d.data(), { id: d.id }); });
        data[col] = map;
        saveData();
        if (col === 'events' && cloud.status !== 'error') setStatus(snap.metadata.fromCache ? 'offline' : 'on');
        scheduleRender();
      }, onErr);
    });
    fs.onSnapshot(docRef('meta', 'profile'), snap => {
      if (!snap.exists()) return;
      data.profile = mergeProfile(defaultProfile(), snap.data());
      saveData(); applyTheme(); scheduleRender();
    }, onErr);
    // 추천 코스: 동네 찜·메모(area_*)와 '가봤어요'(stop_*)를 문서 하나씩 나눠 실시간 동기화
    fs.onSnapshot(fs.collection(db, 'couples', room, 'courseState'), snap => {
      const map = {};
      snap.forEach(d => { map[d.id] = Object.assign({}, d.data(), { id: d.id }); });
      data.courseState = map;
      saveData();
      if (!snap.metadata.fromCache) flushAutoPending();
      if (state.tab === 'date' && dv.mode === 'course') {
        if (cs.area && cs.status === 'ready' && !currentRoutes().length && getAuto(cs.area).criteriaVersion !== COURSE_CRITERIA) selectAutoRegion(currentRegion());
        else renderCourse();
      }
    }, onErr);
  } catch (e) {
    cloud.connecting = false;
    setStatus('error', '설정값(firebaseConfig)을 확인해 주세요');
  }
}

function parseFbConfig(text) {
  const cfg = {};
  // 휴대폰 메모·메신저가 따옴표를 둥근 따옴표(“ ” ‘ ’)로 바꿔도 읽히도록 정리
  text = String(text || '').replace(/[“”„‟«»＂]/g, '"').replace(/[‘’‚‛`＇]/g, "'");
  const re =/["']?(apiKey|authDomain|projectId|storageBucket|messagingSenderId|appId|measurementId|databaseURL)["']?\s*:\s*["']([^"']+)["']/g;
  let m;
  while ((m = re.exec(text))) cfg[m[1]] = m[2];
  return cfg.apiKey && cfg.projectId && cfg.appId ? cfg : null;
}
const b64enc = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64dec = s => {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return decodeURIComponent(escape(atob(s)));
};
function parseInvite(text) {
  text = String(text || '');
  try { text = decodeURIComponent(text); } catch (e) { /* 그대로 사용 */ }
  // 메신저가 긴 링크 중간에 넣은 줄바꿈·공백 제거
  const at = text.indexOf('join=');
  if (at < 0) return null;
  const m = /join=([A-Za-z0-9_-]+)/.exec('join=' + text.slice(at + 5).replace(/\s+/g, ''));
  if (!m) return null;
  try {
    const o = JSON.parse(b64dec(m[1]));
    return o && o.fb && o.fb.apiKey && o.fb.projectId && o.room ? o : null;
  } catch (e) { return null; }
}
function inviteLink() {
  const payload = b64enc(JSON.stringify({ fb: settings.fb, room: settings.room, as: other() }));
  return `${location.origin}${location.pathname}#join=${payload}`;
}
function randomRoom() {
  const a = new Uint8Array(20);
  crypto.getRandomValues(a);
  return Array.from(a, b => (b % 36).toString(36)).join('');
}
function swapSides() {
  const sw = k => (k === 'a' ? 'b' : k === 'b' ? 'a' : k);
  const p = data.profile;
  data.profile = { names: { a: p.names.b, b: p.names.a }, colors: { a: p.colors.b, b: p.colors.a }, since: p.since };
  Object.values(data.events).forEach(e => { e.owner = sw(e.owner); if (e.by) e.by = sw(e.by); });
  Object.values(data.items).forEach(i => { if (i.by) i.by = sw(i.by); });
  saveData();
}
function applyInvite(inv) {
  const as = inv.as === 'a' ? 'a' : 'b';
  if (settings.me !== as) {
    if (settings.onboarded) swapSides();
    settings.me = as;
  }
  settings.fb = inv.fb; settings.room = inv.room; settings.migratedRoom = ''; settings.pendingProfile = null;
  saveSettings();
}
let bootToast = '';
function handleJoinHash() {
  if (location.hash.indexOf('join=') < 0) return;
  const inv = parseInvite(location.hash);
  try { history.replaceState(history.state, '', location.pathname + location.search); } catch (e) { /* file:// 등 */ }
  if (!inv) { bootToast = '초대 링크가 올바르지 않아요'; return; }
  if (settings.room === inv.room) return;
  if (settings.room && !confirm('이미 다른 캘린더에 연결되어 있어요. 초대받은 캘린더로 바꿀까요?')) return;
  applyInvite(inv);
  bootToast = '초대받은 캘린더에 연결했어요';
}

/* =====================================================================
   6. 렌더: 헤더 / 탭
   ===================================================================== */
let renderQueued = false;
function scheduleRender() {
  if (renderQueued) return;
  renderQueued = true;
  setTimeout(() => { renderQueued = false; render(); }, 0); // rAF는 백그라운드에서 멈추므로 타이머 사용
}
function render() {
  renderHeader();
  if (state.tab === 'cal') renderCal();
  else if (state.tab === 'trips') renderTrips();
  if (state.trip) renderTrip();
  if (sheetEl && sheetCtx && sheetCtx.day) $('.sheet-body', sheetEl).innerHTML = daySheetHTML(sheetCtx.day); // 열려 있는 하루 일정도 실시간 반영
}
function renderHeader() {
  const p = data.profile, me = settings.me, ot = other();
  $('#hdr-names').innerHTML = (p.names[me] || p.names[ot])
    ? `${esc(nameOf(me))} <span class="hrt">♥</span> ${esc(nameOf(ot))}`
    : '우리 캘린더';
  const t = todayStr();
  $('#hdr-dday').textContent = isYmd(p.since) && p.since <= t ? `함께한 지 ${diffDays(p.since, t) + 1}일째` : fmtMD(t);
  updateSyncBadge();
}

const TABS = ['cal', 'trips', 'date', 'settings'];
const TAB_LABEL = { cal: '캘린더', trips: '여행', date: '데이트', settings: '설정' };
function buildTabbar() {
  $('#tabbar').innerHTML = '<i class="tab-ind"></i>' + TABS.map(t =>
    `<button type="button" data-action="tab" data-tab="${t}">${ICON[t]}<span>${TAB_LABEL[t]}</span></button>`).join('');
}
function switchTab(tab) {
  const prev = TABS.indexOf(state.tab), next = TABS.indexOf(tab);
  if (next < 0) return;
  const changed = state.tab !== tab;
  const main = $('#main');
  if (changed && state.tab === 'cal') cal.scroll = main.scrollTop; // 달력 스크롤 위치 기억
  state.tab = tab;
  TABS.forEach(t => {
    const v = $('#view-' + t);
    v.classList.toggle('active', t === tab);
    v.classList.toggle('from-left', t === tab && next < prev);
  });
  $('#tabbar').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  $('.tab-ind').style.setProperty('--i', next);
  $('#fab').classList.toggle('hide', !(tab === 'cal' || tab === 'trips'));
  if (changed) main.scrollTop = 0;
  if (tab === 'cal') {
    const focus = state.focus;
    state.focus = '';
    renderCal();
    if (changed) {
      if (cal.scroll == null) { gotoMonth(todayStr(), false); settleToday(); } else main.scrollTop = cal.scroll;
      updateCalTitle();
    }
    if (focus) revealDay(focus);
  }
  else if (tab === 'trips') renderTrips();
  else if (tab === 'date') enterDate();
  else renderSettings();
}

/* =====================================================================
   7. 렌더: 캘린더
   ===================================================================== */
const cmpEvent = (x, y) => (x.time || '').localeCompare(y.time || '') || (x.createdAt || 0) - (y.createdAt || 0);
const passFilter = e => state.filter === 'all' || e.owner === state.filter || (state.filter !== 'both' && e.owner === 'both');
const ownerCls = o => (o === 'a' || o === 'b' ? 'o-' + o : 'o-both');

function eventsByDate(from, to) {
  const map = {};
  Object.values(data.events).forEach(e => {
    if (!e || !isYmd(e.date) || !passFilter(e)) return;
    const end = isYmd(e.endDate) && e.endDate > e.date ? e.endDate : e.date;
    if (end < from || e.date > to) return;
    let d = e.date < from ? from : e.date;
    const last = end > to ? to : end;
    while (d <= last) { (map[d] || (map[d] = [])).push(e); d = addDays(d, 1); }
  });
  Object.keys(map).forEach(k => map[k].sort(cmpEvent));
  return map;
}
const validTrips = () => Object.values(data.trips).filter(t => t && isYmd(t.start) && isYmd(t.end));

/* ----- 공휴일 (기기에서 직접 계산: 인터넷 불필요) ----- */
const LUNAR_FALLBACK = { // 음력 계산을 지원하지 않는 브라우저용
  seol: { 2025: '01-29', 2026: '02-17', 2027: '02-07', 2028: '01-27', 2029: '02-13', 2030: '02-03' },
  buddha: { 2025: '05-05', 2026: '05-24', 2027: '05-13', 2028: '05-02', 2029: '05-20', 2030: '05-09' },
  chuseok: { 2025: '10-06', 2026: '09-25', 2027: '09-15', 2028: '10-03', 2029: '09-22', 2030: '09-12' },
};
const EXTRA_HOLIDAYS = { '2026-06-03': '지방선거', '2028-04-12': '국회의원선거' };
const lunarFmt = (() => {
  for (const c of ['dangi', 'chinese']) {
    try {
      const f = new Intl.DateTimeFormat('en-u-ca-' + c, { month: 'numeric', day: 'numeric' });
      if (f.resolvedOptions().calendar === c) return f;
    } catch (e) { /* 다음 후보 */ }
  }
  return null;
})();
function lunarDate(y, key, lunarMD, m0, d0) { // 음력 lunarMD('1-1' 등)에 해당하는 양력 날짜
  if (lunarFmt) {
    try {
      for (let i = 0; i < 50; i++) {
        const dt = new Date(y, m0, d0 + i, 12);
        let m = '', d = '';
        lunarFmt.formatToParts(dt).forEach(p => { if (p.type === 'month') m = p.value; else if (p.type === 'day') d = p.value; });
        if (m + '-' + d === lunarMD) return ymd(dt); // 윤달은 '6bis'처럼 나와서 자동 제외
      }
    } catch (e) { /* 아래 표 사용 */ }
  }
  const fb = LUNAR_FALLBACK[key][y];
  return fb ? y + '-' + fb : '';
}
const holCache = {};
function holidaysOf(y) {
  if (holCache[y]) return holCache[y];
  const list = []; // r: 'w' 토·일이면 대체, 's' 일요일이면 대체
  const add = (d, n, r) => list.push({ d, n, r: r || '' });
  add(y + '-01-01', '새해');
  add(y + '-03-01', '삼일절', 'w');
  add(y + '-05-01', '노동절');
  add(y + '-05-05', '어린이날', 'w');
  add(y + '-06-06', '현충일');
  if (y >= 2026) add(y + '-07-17', '제헌절');
  add(y + '-08-15', '광복절', 'w');
  add(y + '-10-03', '개천절', 'w');
  add(y + '-10-09', '한글날', 'w');
  add(y + '-12-25', '성탄절', 'w');
  const seol = lunarDate(y, 'seol', '1-1', 0, 20);
  const buddha = lunarDate(y, 'buddha', '4-8', 3, 25);
  const chuseok = lunarDate(y, 'chuseok', '8-15', 8, 5);
  if (seol) [-1, 0, 1].forEach(o => add(addDays(seol, o), o ? '설날 연휴' : '설날', 's'));
  if (buddha) add(buddha, '부처님오신날', 'w');
  if (chuseok) [-1, 0, 1].forEach(o => add(addDays(chuseok, o), o ? '추석 연휴' : '추석', 's'));

  const map = {}, byDate = {};
  list.forEach(h => {
    map[h.d] = map[h.d] ? map[h.d] + '·' + h.n : h.n;
    (byDate[h.d] || (byDate[h.d] = [])).push(h);
  });
  Object.keys(EXTRA_HOLIDAYS).forEach(d => { if (d.slice(0, 4) === String(y) && !map[d]) map[d] = EXTRA_HOLIDAYS[d]; });
  // 대체공휴일: 해당 공휴일 다음의 첫 평일(다른 공휴일 제외)
  Object.keys(byDate).sort().forEach(d => {
    const hs = byDate[d], dow = parseYmd(d).getDay();
    const need = hs.some(h => (h.r === 'w' && (dow === 0 || dow === 6)) || (h.r === 's' && dow === 0))
      || (hs.length > 1 && hs.some(h => h.r === 's' || h.n === '어린이날'));
    if (!need) return;
    let s = addDays(d, 1);
    for (let i = 0; i < 10 && (map[s] || parseYmd(s).getDay() === 0 || parseYmd(s).getDay() === 6); i++) s = addDays(s, 1);
    map[s] = '대체공휴일';
  });
  return (holCache[y] = map);
}
const holidayName = d => (isYmd(d) ? holidaysOf(Number(d.slice(0, 4)))[d] || '' : '');

/* ----- 세로 스크롤 달력 ----- */
const cal = { built: false, from: 0, to: -1, bFrom: 0, bTo: -1, els: {}, html: {}, io: null, ttl: '', cur: null, scroll: null, ticking: false };
const mIdx = d => { const p = parseYmd(d); return p.getFullYear() * 12 + p.getMonth(); };
const idxFirst = i => ymd(new Date(Math.floor(i / 12), i % 12, 1));
const idxLast = i => ymd(new Date(Math.floor(i / 12), i % 12 + 1, 0));
const topIn = el => {
  const main = $('#main');
  if (el.offsetParent === main) return el.offsetTop; // 등장 애니메이션(transform) 중에도 정확
  return el.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop;
};
const calTopH = () => { const t = $('.cal-top'); return t ? t.offsetHeight : 0; };

function monthHTML(idx, map, trips, today) {
  const y = Math.floor(idx / 12), m = idx % 12;
  const lead = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate();
  const hol = holidaysOf(y);
  let cells = '';
  for (let i = 0; i < lead; i++) cells += '<i class="cell blank"></i>';
  for (let n = 1; n <= days; n++) {
    const d = `${y}-${pad(m + 1)}-${pad(n)}`;
    const evs = map[d] || [];
    const cover = trips.filter(t => t.start <= d && d <= t.end);
    const h = hol[d] || '';
    const cls = ['cell', 'd' + ((lead + n - 1) % 7)];
    if (h) cls.push('hol');
    if (d === today) cls.push('today');
    if (d === state.sel) cls.push('sel');
    const room = h ? 2 : 3; // 공휴일 이름이 한 줄을 차지
    const shown = evs.length > room ? evs.slice(0, room - 1) : evs;
    const pills = shown.map(e => `<span class="pill ${ownerCls(e.owner)}">${e.type === 'date' ? '♥' : ''}${esc(e.title)}</span>`).join('');
    const more = evs.length > shown.length ? `<span class="more">+${evs.length - shown.length}</span>` : '';
    const ph = firstThumb(evs);
    const phImg = ph ? `<img class="cph${ph.cut ? ' cut' : ''}" src="${ph.t}" alt="">` : '';
    const band = cover.length
      ? `<i class="tripband${cover.some(t => t.start === d) ? ' s' : ''}${cover.some(t => t.end === d) ? ' e' : ''}"></i>` : '';
    cells += `<button type="button" class="${cls.join(' ')}" data-action="pick-day" data-date="${d}" aria-label="${fmtMD(d)}${h ? ' ' + esc(h) : ''} 일정 ${evs.length}개"><span class="num">${n}</span>${phImg}${h ? `<span class="hname">${esc(h)}</span>` : ''}${pills}${more}${band}</button>`;
  }
  return `<h3 class="m-title"><b>${m + 1}</b>월<small>${y}</small></h3><div class="grid">${cells}</div>`;
}

function renderCal() {
  if (!cal.built) {
    const t = mIdx(todayStr());
    cal.from = t - 12; cal.to = t + 18;
    $('#view-cal').innerHTML = `
      <div class="cal-top">
        <div class="cal-head">
          <button type="button" class="cal-title" data-action="today" aria-label="오늘로 이동"><span id="cal-ttl"></span></button>
          <button type="button" class="btn sm ghost" data-action="today">오늘</button>
        </div>
        <div class="chips" id="cal-chips"></div>
        <div class="dow-row">${DOW.map(d => `<span>${d}</span>`).join('')}</div>
      </div>
      <div id="months"></div>`;
    cal.built = true;
    if ('IntersectionObserver' in window) {
      document.documentElement.classList.add('io');
      cal.io = new IntersectionObserver(es => es.forEach(e => {
        if (e.isIntersecting) { e.target.classList.add('seen'); cal.io.unobserve(e.target); }
      }), { root: $('#main'), rootMargin: '0px 0px -6% 0px' });
    }
  }
  const me = settings.me, ot = other();
  const fchip = (v, label, cls) => `<button type="button" class="chip ${cls} ${state.filter === v ? 'on' : ''}" data-action="filter" data-v="${v}">${v === 'all' ? '' : '<i></i>'}${esc(label)}</button>`;
  const chips = fchip('all', '전체', '') + fchip(me, nameOf(me), 'o-' + me) + fchip(ot, nameOf(ot), 'o-' + ot) + fchip('both', '함께', 'o-both');
  if (cal.chips !== chips) { $('#cal-chips').innerHTML = chips; cal.chips = chips; }

  const box = $('#months');
  const fromD = idxFirst(cal.from), toD = idxLast(cal.to);
  const map = eventsByDate(fromD, toD);
  const trips = validTrips().filter(t => t.end >= fromD && t.start <= toD);
  const today = todayStr();
  const hadAny = cal.bTo >= cal.bFrom, oldFrom = cal.bFrom;
  for (let i = cal.from; i <= cal.to; i++) {
    let el = cal.els[i];
    if (!el) {
      el = document.createElement('section');
      el.className = 'month';
      box.insertBefore(el, hadAny && i < oldFrom ? cal.els[oldFrom] : null);
      cal.els[i] = el;
      if (cal.io) cal.io.observe(el);
    }
    const html = monthHTML(i, map, trips, today);
    if (cal.html[i] !== html) { el.innerHTML = html; cal.html[i] = html; } // 바뀐 달만 다시 그림
  }
  cal.bFrom = cal.from; cal.bTo = cal.to;
  updateCalTitle();
  if (state.focus && state.tab === 'cal') { const d = state.focus; state.focus = ''; revealDay(d); }
}

function updateCalTitle() {
  if (!cal.built || state.tab !== 'cal') return;
  const line = $('#main').scrollTop + calTopH() + 40;
  let cur = cal.from;
  for (let i = cal.from; i <= cal.to; i++) {
    const el = cal.els[i];
    if (el && topIn(el) <= line) cur = i; else break;
  }
  const txt = `${Math.floor(cur / 12)}년 ${cur % 12 + 1}월`;
  if (txt === cal.ttl) return;
  const el = $('#cal-ttl');
  el.textContent = txt;
  if (cal.ttl) {
    el.classList.remove('up', 'dn');
    void el.offsetWidth;
    el.classList.add(cal.cur != null && cur < cal.cur ? 'dn' : 'up');
  }
  cal.ttl = txt; cal.cur = cur;
}

function growCal(dir) { // 스크롤이 끝에 가까워지면 6개월씩 이어 붙임
  const main = $('#main'), box = $('#months');
  if (dir < 0) {
    if (cal.from <= 1900 * 12) return;
    const h = box.offsetHeight;
    cal.from -= 6;
    renderCal();
    main.scrollTop += box.offsetHeight - h; // 위에 붙인 만큼 보정해서 화면이 튀지 않게
  } else {
    if (cal.to >= 2200 * 12) return;
    cal.to += 6;
    renderCal();
  }
}
function onMainScroll() {
  if (state.tab !== 'cal' || !cal.built || cal.ticking) return;
  cal.ticking = true;
  const run = () => {
    if (!cal.ticking) return;
    cal.ticking = false;
    if (state.tab !== 'cal') return;
    const main = $('#main');
    if (main.scrollTop < 600) growCal(-1);
    else if (main.scrollHeight - main.scrollTop - main.clientHeight < 900) growCal(1);
    updateCalTitle();
  };
  requestAnimationFrame(run);
  setTimeout(run, 150); // 화면 갱신이 멈춘 상태(백그라운드)에서도 처리되도록
}
function ensureMonth(idx) { // 그 달이 아직 안 그려졌으면 범위를 넓힘
  if (!cal.built || (idx >= cal.from && idx <= cal.to)) return;
  const main = $('#main'), box = $('#months');
  if (idx < cal.from - 36 || idx > cal.to + 36) { // 너무 멀면 그 달 주변으로 새로 그림
    if (cal.io) cal.io.disconnect();
    box.innerHTML = '';
    cal.els = {}; cal.html = {}; cal.bFrom = 0; cal.bTo = -1;
    cal.from = idx - 6; cal.to = idx + 12;
    renderCal();
  } else if (idx < cal.from) {
    const h = box.offsetHeight;
    cal.from = idx - 3;
    renderCal();
    main.scrollTop += box.offsetHeight - h;
  } else {
    cal.to = idx + 6;
    renderCal();
  }
}
function scrollMain(top, smooth) { // 화면이 꺼져 있을 땐 부드러운 스크롤이 멈추므로 즉시 이동
  $('#main').scrollTo({ top: Math.max(0, top), behavior: smooth && !document.hidden ? 'smooth' : 'auto' });
}
function gotoMonth(d, smooth) { // 그 달 제목이 맨 위에 오도록
  ensureMonth(mIdx(d));
  const el = cal.els[mIdx(d)];
  if (!el) return;
  const main = $('#main'), head = calTopH();
  let top = topIn(el) - head - 6;
  const cell = $(`#months [data-date="${d}"]`);
  if (cell) { // 월말처럼 그 날짜가 화면 아래로 잘리면, 날짜가 가운데 오도록
    const cellTop = topIn(cell);
    if (cellTop + cell.offsetHeight - top > main.clientHeight - 70) top = cellTop - head - (main.clientHeight - head - cell.offsetHeight) / 2;
  }
  scrollMain(top, smooth);
  updateCalTitle();
}
function goToday(smooth) { // 달력을 오늘 위치로
  const t = todayStr();
  state.sel = t;
  renderCal();
  gotoMonth(t, smooth);
}
// 앱을 열 때: 일부 기기(iOS)는 화면이 그려지기 전의 스크롤 지정을 무시하므로, 손대기 전까지 몇 번 다시 맞춘다
let userMoved = false;
function settleToday() {
  userMoved = false;
  [0, 60, 250, 700, 1500].forEach(ms => setTimeout(() => {
    if (userMoved || state.tab !== 'cal' || layers.length) return;
    const t = todayStr();
    if (state.sel !== t) { state.sel = t; renderCal(); }
    gotoMonth(t, false);
  }, ms));
}
function popCell(d) {
  const c = $(`#months [data-date="${d}"]`);
  if (!c) return;
  c.classList.remove('pop');
  void c.offsetWidth;
  c.classList.add('pop');
}
function revealDay(d) { // 저장한 날짜가 화면 밖이면 보이는 곳으로 이동
  if (!isYmd(d) || !cal.built) return;
  ensureMonth(mIdx(d));
  const cell = $(`#months [data-date="${d}"]`), main = $('#main');
  if (!cell) return;
  const r = cell.getBoundingClientRect(), mr = main.getBoundingClientRect();
  if (r.top < mr.top + calTopH() || r.bottom > mr.bottom - 90) {
    scrollMain(topIn(cell) - main.clientHeight / 2, true);
  }
  popCell(d);
}
function jumpTo(dateStr) {
  state.sel = dateStr; state.focus = dateStr;
}

/* ----- 날짜를 눌렀을 때 뜨는 하루 일정 시트 ----- */
function daySheetHTML(d) {
  const evs = eventsByDate(d, d)[d] || [];
  const trips = validTrips().filter(t => t.start <= d && d <= t.end);
  const h = holidayName(d);
  const gap = diffDays(todayStr(), d);
  const when = gap === 0 ? '오늘' : gap === 1 ? '내일' : gap === -1 ? '어제' : gap > 0 ? `${gap}일 뒤` : `${-gap}일 전`;
  const rows = trips.map(t => `
      <button type="button" class="ev-row trip" data-action="open-trip" data-id="${esc(t.id)}"><i class="bar"></i>
        <span class="ev-main"><span class="ev-title">✈ ${esc(t.title)}</span><span class="ev-sub">${fmtShort(t.start)} – ${fmtShort(t.end)}${t.dest ? ' · ' + esc(t.dest) : ''}</span></span>
        <span class="who trip">여행</span></button>`).join('') +
    evs.map(e => {
      const np = photosOf(e).length, ph = firstThumb([e]);
      const sub = [e.time, isYmd(e.endDate) && e.endDate > e.date ? `${fmtShort(e.date)} – ${fmtShort(e.endDate)}` : '', e.place, np ? `📷 ${np}` : ''].filter(Boolean).map(esc).join(' · ');
      return `
      <button type="button" class="ev-row ${ownerCls(e.owner)}" data-action="edit-event" data-id="${esc(e.id)}"><i class="bar"></i>
        <span class="ev-main"><span class="ev-title">${e.type === 'date' ? '<span class="hrt">♥</span> ' : ''}${esc(e.title)}</span>${sub ? `<span class="ev-sub">${sub}</span>` : ''}</span>
        ${ph ? `<img class="ev-ph${ph.cut ? ' cut' : ''}" src="${ph.t}" alt="">` : ''}
        <span class="who ${ownerCls(e.owner)}">${esc(nameOf(e.owner))}</span></button>`;
    }).join('');
  return `
    <div class="dp-head">
      <div><h3>${fmtMD(d)}</h3><span class="sub">${when}</span>${h ? `<span class="hbadge">${esc(h)}</span>` : ''}</div>
      <button type="button" class="btn sm" data-action="add-event">+ 일정</button>
    </div>
    <div class="day-list">${rows || '<div class="empty"><span class="big">🗓️</span>등록된 일정이 없어요</div>'}</div>`;
}
function openDaySheet(d) { openSheet(daySheetHTML(d), { day: d }); }

/* ----- 데이트 일정을 등록하면 하트가 날아오름 ----- */
function burstHearts() {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div');
  box.className = 'burst';
  box.style.left = window.innerWidth / 2 + 'px';
  box.style.top = window.innerHeight * 0.66 + 'px';
  let html = '';
  for (let i = 0; i < 18; i++) {
    const x = Math.round((Math.random() - 0.5) * 300), y = -Math.round(120 + Math.random() * 260);
    html += `<i style="--x:${x}px;--y:${y}px;--r:${Math.round((Math.random() - 0.5) * 80)}deg;--s:${14 + Math.round(Math.random() * 16)}px;--t:${900 + Math.round(Math.random() * 700)}ms;--dl:${Math.round(Math.random() * 180)}ms;--c:var(--c${i % 2 ? 'a' : 'b'})">♥</i>`;
  }
  box.innerHTML = html;
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 2000);
}

/* ----- 일정 등록/수정 시트 ----- */
function openEventSheet(existing, preset) {
  const isNew = !existing;
  const e = existing ? Object.assign({}, existing) : Object.assign({
    id: uid(), title: '', date: state.sel, endDate: '', time: '', owner: settings.me, type: 'normal',
    place: '', memo: '', by: settings.me, createdAt: Date.now(),
  }, preset || {});
  const me = settings.me, ot = other();
  const own = (v, cls) => `<label class="${cls}"><input type="radio" name="owner" value="${v}" ${e.owner === v ? 'checked' : ''}><span>${esc(nameOf(v))}</span></label>`;
  const hasMore = !!(e.endDate || e.place || e.memo);
  openSheet(`
    <form class="stack" data-form="event" novalidate>
      <input class="title-input" type="text" name="title" placeholder="일정 제목" maxlength="60" autocomplete="off" enterkeyhint="done" value="${esc(e.title)}" ${isNew ? 'data-autofocus' : ''}>
      <div class="seg">${own(me, 'o-' + me)}${own(ot, 'o-' + ot)}${own('both', 'o-both')}</div>
      <div class="seg">
        <label class="plain"><input type="radio" name="type" value="normal" ${e.type !== 'date' ? 'checked' : ''}><span>일반 일정</span></label>
        <label class="plain"><input type="radio" name="type" value="date" ${e.type === 'date' ? 'checked' : ''}><span>♥ 데이트</span></label>
      </div>
      <div class="row2">
        <label class="field"><span>날짜</span><input type="date" name="date" value="${esc(e.date)}"></label>
        <label class="field"><span>시간 (선택)</span><input type="time" name="time" value="${esc(e.time)}"></label>
      </div>
      <section class="ph-box">
        <div class="ph-h"><b>사진</b><small id="ph-count"></small>
          <button type="button" class="ph-plus" id="ph-pick" data-action="ph-add" aria-label="사진 추가">${ICON.camera}<i>+</i></button>
        </div>
        <div class="ph-gal" id="ph-row"></div>
        <input type="file" accept="image/*" id="ph-input" hidden>
        <div class="ph-edit" id="ph-edit" hidden></div>
      </section>
      <details class="more" ${hasMore ? 'open' : ''}>
        <summary>종료일 · 장소 · 메모</summary>
        <div class="stack">
          <label class="field"><span>종료일 (여러 날 일정일 때)</span><input type="date" name="endDate" value="${esc(e.endDate)}"></label>
          <label class="field"><span>장소</span><input type="text" name="place" maxlength="80" autocomplete="off" value="${esc(e.place)}"></label>
          <label class="field"><span>메모</span><textarea name="memo" maxlength="500">${esc(e.memo)}</textarea></label>
        </div>
      </details>
      <div class="sheet-actions">
        ${isNew ? '' : '<button type="button" class="btn danger" data-action="del-event" data-confirm>삭제</button>'}
        <button type="submit" class="btn">${isNew ? '등록' : '저장'}</button>
      </div>
    </form>`, {
    doc: e, isNew,
    photos: photosOf(e).map(p => ({ id: p.id, cut: !!p.cut, t: thumbOf(p), data: photoMem[p.id] || null })),
    removed: [], edit: null,
    onOpen() { renderPhotoRow(); loadSheetPhotos(this); },
  });
}

/* ----- 일정 시트 안의 사진 ----- */
function needThumb(p) { // 작은 미리보기가 없는 사진(예전 사진 포함)은 만들어 둠 → 저장할 때 같이 기록
  if (p.t || p.tp || !p.data) return;
  p.tp = makeThumb(p.data, p.cut).then(t => { p.t = t; p.tp = null; });
}
function loadSheetPhotos(ctx) {
  ctx.photos.forEach(needThumb);
  ctx.photos.filter(p => p.data == null).forEach(p => {
    loadPhoto(p.id).then(d => {
      p.data = d; // ''면 불러오지 못한 사진
      needThumb(p);
      if (sheetCtx === ctx) renderPhotoRow();
    });
  });
}
function renderPhotoRow() {
  const row = $('#ph-row');
  if (!row || !sheetCtx || !sheetCtx.photos) return;
  const ps = sheetCtx.photos, ed = sheetCtx.edit;
  const cnt = $('#ph-count'); if (cnt) cnt.textContent = `${ps.length} / ${PHOTO_MAX}`;
  row.innerHTML = ps.length ? ps.map((p, i) => `
    <div class="ph-card${p.cut ? ' cut' : ''}" style="--r:${[-3, 2, -1.5, 2.5, -2][i % 5]}deg">
      ${p.data ? `<img src="${p.data}" alt="">` : p.data === '' ? '<span class="ph-miss">불러올 수 없음</span>' : '<i class="ph-load"></i>'}
      ${p.data ? `<button type="button" class="ph-open" data-action="ph-view" data-i="${i}" aria-label="사진 크게 보기"></button>` : ''}
      <button type="button" class="ph-x" data-action="ph-del" data-i="${i}" aria-label="사진 빼기">✕</button>
    </div>`).join('')
    : `<p class="ph-empty">${ed ? '사진을 고르는 중이에요' : '오른쪽 위 카메라 버튼으로 사진을 넣어 보세요'}</p>`;
  const pick = $('#ph-pick');
  if (pick) { pick.disabled = !!ed; pick.classList.toggle('full', ps.length >= PHOTO_MAX); }
}
function makeThumb(src, cut) { // 달력용: 원본은 정사각형으로 잘라 64px, 누끼는 모양 그대로 64px
  return new Promise(res => {
    const im = new Image();
    im.onload = () => {
      try {
        let c = toCanvas(im, 256); // 한 번에 크게 줄이면 거칠어서 두 단계로
        if (!cut) {
          const s = Math.min(c.width, c.height), q = document.createElement('canvas');
          q.width = q.height = s;
          q.getContext('2d').drawImage(c, (c.width - s) / 2, (c.height - s) / 2, s, s, 0, 0, s, s);
          c = q;
        }
        c = toCanvas(c, 64);
        let url = cut ? c.toDataURL('image/webp', 0.8) : c.toDataURL('image/jpeg', 0.75);
        if (cut && url.indexOf('data:image/webp') !== 0) url = c.toDataURL('image/png');
        res(safeImg(url) && url.length < 24000 ? url : '');
      } catch (e) { res(''); }
    };
    im.onerror = () => res('');
    im.src = src;
  });
}
function renderPhotoEdit() {
  const box = $('#ph-edit');
  if (!box || !sheetCtx) return;
  const ed = sheetCtx.edit;
  box.hidden = !ed;
  if (!ed) { box.innerHTML = ''; return; }
  const cutMode = ed.mode === 'cut';
  const src = cutMode ? ed.cut : ed.orig;
  box.innerHTML = `
    <div class="ph-stage${cutMode ? ' sticker' : ''}">
      ${src ? `<img src="${src}" alt="미리보기">` : ''}
      ${ed.busy ? `<div class="ph-busy"><i class="spin"></i><span>${ed.busyMsg}</span></div>` : ''}
    </div>
    <div class="ph-btns">
      <button type="button" class="btn sm ghost" data-action="ph-cancel"${ed.busy ? ' disabled' : ''}>취소</button>
      ${cutMode
        ? `<button type="button" class="btn sm ghost" data-action="ph-orig"${ed.busy ? ' disabled' : ''}>원본으로</button>`
        : `<button type="button" class="btn sm ghost" data-action="ph-cut"${ed.busy || !ed.orig ? ' disabled' : ''}>✂ 인물 스티커</button>`}
      <button type="button" class="btn sm" data-action="ph-ok"${ed.busy || !src ? ' disabled' : ''}>이 사진 추가</button>
    </div>`;
  if (!box.dataset.shown) { box.dataset.shown = '1'; box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
}
async function onPhotoPicked(input) {
  const ctx = sheetCtx, file = input.files && input.files[0];
  input.value = ''; // 같은 사진을 다시 골라도 반응하도록
  if (!ctx || !ctx.photos || !file) return;
  if (!/^image\//.test(file.type || 'image/')) { toast('사진 파일만 넣을 수 있어요'); return; }
  ctx.edit = { img: null, orig: '', cut: '', mode: 'orig', busy: true, busyMsg: '사진 준비 중…' };
  const box = $('#ph-edit'); if (box) delete box.dataset.shown;
  renderPhotoRow(); renderPhotoEdit();
  try {
    const img = await loadImageFile(file);
    const orig = encodeFit(toCanvas(img, 1280), false);
    if (sheetCtx !== ctx || !ctx.edit) return;
    if (!orig) throw new Error('encode');
    Object.assign(ctx.edit, { img, orig, busy: false });
  } catch (e) {
    if (sheetCtx !== ctx) return;
    ctx.edit = null;
    toast('이 사진은 열 수 없어요. 다른 사진을 골라 주세요');
  }
  renderPhotoRow(); renderPhotoEdit();
}
async function runCutout() {
  const ctx = sheetCtx, ed = ctx && ctx.edit;
  if (!ed || ed.busy || !ed.img) return;
  if (ed.cut) { ed.mode = 'cut'; renderPhotoEdit(); return; }
  ed.busy = true;
  ed.busyMsg = segReady ? '인물을 찾는 중…' : '누끼 모델 내려받는 중… 처음 한 번만 조금 걸려요';
  renderPhotoEdit();
  await new Promise(r => setTimeout(r, 60)); // 안내 문구가 먼저 그려지도록
  try {
    const cut = await cutoutPerson(ed.img);
    if (sheetCtx !== ctx || ctx.edit !== ed) return;
    ed.busy = false;
    if (!cut) { toast('사진에서 사람을 찾지 못했어요'); renderPhotoEdit(); return; }
    ed.cut = cut; ed.mode = 'cut';
  } catch (e) {
    if (sheetCtx !== ctx || ctx.edit !== ed) return;
    ed.busy = false;
    toast(navigator.onLine === false ? '처음 누끼는 인터넷 연결이 필요해요' : '누끼를 만들지 못했어요. 잠시 후 다시 시도해 주세요');
  }
  renderPhotoEdit();
}
function openViewer(src, cut) {
  if (!src) return;
  whenIdle(() => {
    const el = document.createElement('div');
    el.className = 'viewer' + (cut ? ' cut' : '');
    el.dataset.action = 'close-layer';
    el.innerHTML = `<img src="${src}" alt=""><span class="viewer-x" aria-hidden="true">✕</span>`;
    document.body.appendChild(el);
    pushLayer(() => { el.classList.add('closing'); setTimeout(() => el.remove(), 230); });
  });
}

/* ----- 사진 줄이기 / 누끼 ----- */
function loadImageFile(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { res(img); setTimeout(() => URL.revokeObjectURL(url), 0); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('decode')); };
    img.src = url; // 브라우저가 사진의 회전 정보(EXIF)를 반영해 그려 줌
  });
}
function toCanvas(src, maxSide) {
  const w0 = src.naturalWidth || src.width, h0 = src.naturalHeight || src.height;
  const k = Math.min(1, maxSide / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, c.width, c.height);
  return c;
}
function encodeFit(canvas, alpha) { // 용량 한도 안에 들어올 때까지 줄여서 저장
  let c = canvas;
  for (let i = 0; i < 9; i++) {
    let url = '';
    if (alpha) {
      url = c.toDataURL('image/webp', 0.85); // 투명 배경 유지. 아이폰은 webp를 못 만들어 png로 대체
      if (url.indexOf('data:image/webp') !== 0) url = c.toDataURL('image/png');
    } else {
      url = c.toDataURL('image/jpeg', i < 2 ? 0.82 : 0.72);
    }
    if (url.length <= PHOTO_BUDGET) return url;
    c = toCanvas(c, Math.round(Math.max(c.width, c.height) * 0.8));
  }
  return '';
}
const MP_BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MP_MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite';
let segP = null, segReady = false;
function getSegmenter() {
  if (!segP) {
    segP = (async () => {
      const mp = await import(MP_BASE + '/vision_bundle.mjs');
      const files = await mp.FilesetResolver.forVisionTasks(MP_BASE + '/wasm');
      const make = delegate => mp.ImageSegmenter.createFromOptions(files, {
        baseOptions: { modelAssetPath: MP_MODEL, delegate },
        runningMode: 'IMAGE', outputCategoryMask: false, outputConfidenceMasks: true,
      });
      let seg;
      try { seg = await make('GPU'); } catch (e) { seg = await make('CPU'); }
      segReady = true;
      return seg;
    })();
    segP.catch(() => { segP = null; });
  }
  return segP;
}
async function cutoutPerson(img) {
  const seg = await getSegmenter();
  const c = toCanvas(img, 1024);
  let bg = null, mw = 0, mh = 0;
  seg.segment(c, r => { // 콜백 안에서 복사해야 메모리가 자동 정리됨
    const m = r.confidenceMasks && r.confidenceMasks[0]; // 0번 = 배경일 확률
    if (m) { mw = m.width; mh = m.height; bg = m.getAsFloat32Array().slice(); }
  });
  if (!bg || !mw || !mh) throw new Error('mask');
  // 1) 사람일 확률을 살짝 흐려서 계단 모양 경계를 없앰
  let fp = new Float32Array(mw * mh);
  for (let i = 0; i < fp.length; i++) fp[i] = 1 - bg[i];
  fp = blurMask(blurMask(fp, mw, mh), mw, mh);
  // 2) 따로 떨어진 작은 조각(배경 오인식)은 지우고 큰 덩어리(사람)만 남김
  if (!keepMainBlobs(fp, mw, mh)) return '';
  // 3) 사진 크기로 부드럽게 키운 뒤 경계를 또렷하게
  const W = c.width, H = c.height;
  const a = document.createElement('canvas');
  a.width = mw; a.height = mh;
  const id = a.getContext('2d').createImageData(mw, mh);
  for (let i = 0; i < fp.length; i++) id.data[i * 4 + 3] = Math.round(fp[i] * 255);
  a.getContext('2d').putImageData(id, 0, 0);
  const up = document.createElement('canvas');
  up.width = W; up.height = H;
  const ug = up.getContext('2d');
  ug.imageSmoothingQuality = 'high';
  ug.drawImage(a, 0, 0, W, H);
  const ua = ug.getImageData(0, 0, W, H).data;
  const cg = c.getContext('2d');
  const px = cg.getImageData(0, 0, W, H);
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      let v = (ua[i + 3] / 255 - 0.42) / 0.2; // 0.42~0.62 사이만 반투명 → 깔끔한 가장자리
      v = v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v);
      px.data[i + 3] = Math.round(v * 255);
      if (v > 0.02) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
  }
  if (x1 < 0) return '';
  cg.putImageData(px, 0, 0);
  // 4) 사람 부분만 잘라 냄
  const pw = x1 - x0 + 1, ph = y1 - y0 + 1;
  const person = document.createElement('canvas');
  person.width = pw; person.height = ph;
  person.getContext('2d').drawImage(c, x0, y0, pw, ph, 0, 0, pw, ph);
  // 5) 흰 테두리(스티커): 흰색 실루엣을 둥글게 돌려 찍어 두께를 만든 뒤 사람을 위에 올림
  const r = Math.max(5, Math.min(22, Math.round(Math.max(pw, ph) * 0.022)));
  const pad = r + 2;
  const sil = document.createElement('canvas');
  sil.width = pw; sil.height = ph;
  const sg = sil.getContext('2d');
  sg.drawImage(person, 0, 0);
  sg.globalCompositeOperation = 'source-in';
  sg.fillStyle = '#fff';
  sg.fillRect(0, 0, pw, ph);
  const out = document.createElement('canvas');
  out.width = pw + pad * 2; out.height = ph + pad * 2;
  const og = out.getContext('2d');
  [[r, 28], [r * 0.6, 16], [r * 0.3, 8]].forEach(([rad, n]) => {
    for (let s = 0; s < n; s++) {
      const t = (s / n) * Math.PI * 2;
      og.drawImage(sil, pad + Math.cos(t) * rad, pad + Math.sin(t) * rad);
    }
  });
  og.drawImage(person, pad, pad);
  return encodeFit(toCanvas(out, 900), true);
}
function blurMask(src, w, h) { // 3x3 평균 흐림
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    tmp[i] = (src[x > 0 ? i - 1 : i] + src[i] + src[x < w - 1 ? i + 1 : i]) / 3;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    out[i] = (tmp[y > 0 ? i - w : i] + tmp[i] + tmp[y < h - 1 ? i + w : i]) / 3;
  }
  return out;
}
function keepMainBlobs(fp, w, h) { // 가장 큰 덩어리의 15% 미만인 조각은 제거. 사람이 없으면 false
  const lab = new Int32Array(w * h), sizes = [0];
  const stack = [];
  for (let s = 0; s < lab.length; s++) {
    if (lab[s] || fp[s] < 0.5) continue;
    const id = sizes.length;
    let n = 0;
    lab[s] = id; stack.push(s);
    while (stack.length) {
      const i = stack.pop(); n++;
      const x = i % w;
      const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w];
      for (const j of nb) if (j >= 0 && j < lab.length && !lab[j] && fp[j] >= 0.5) { lab[j] = id; stack.push(j); }
    }
    sizes.push(n);
  }
  const big = Math.max(0, ...sizes);
  if (big < w * h * 0.01) return false;
  const keep = sizes.map(n => n >= big * 0.15);
  // 지운 조각 둘레의 옅은 부분까지 함께 지움(2칸)
  const drop = new Uint8Array(w * h);
  for (let i = 0; i < lab.length; i++) if (lab[i] && !keep[lab[i]]) drop[i] = 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (lab[i] && keep[lab[i]]) continue;
    let near = false;
    for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2; dx++) {
      const yy = y + dy, xx = x + dx;
      if (yy >= 0 && yy < h && xx >= 0 && xx < w && drop[yy * w + xx]) { near = true; break; }
    }
    if (near || drop[i]) fp[i] = 0;
  }
  return true;
}

/* =====================================================================
   8. 렌더: 여행
   ===================================================================== */
const tripDays = t => Math.max(1, Math.min(60, diffDays(t.start, t.end) + 1));
const itemsOf = id => Object.values(data.items).filter(i => i && i.tripId === id);
function tripBadge(t) {
  const today = todayStr();
  if (today < t.start) return `D-${diffDays(today, t.start)}`;
  if (today > t.end) return '다녀옴';
  return `여행 중 · ${diffDays(t.start, today) + 1}일차`;
}
function tripRange(t) {
  const n = tripDays(t);
  return `${fmtShort(t.start)} – ${fmtShort(t.end)} · ${n === 1 ? '당일' : `${n - 1}박 ${n}일`}`;
}
function renderTrips() {
  const today = todayStr();
  const all = validTrips();
  const up = all.filter(t => t.end >= today).sort((a, b) => a.start.localeCompare(b.start));
  const past = all.filter(t => t.end < today).sort((a, b) => b.start.localeCompare(a.start));
  const card = (t, cls) => {
    const its = itemsOf(t.id);
    const plan = its.filter(i => i.kind === 'plan').length;
    const chk = its.filter(i => i.kind === 'check');
    return `<button type="button" class="trip-card ${cls}" data-action="open-trip" data-id="${esc(t.id)}">
      <div class="tc-top"><b>${esc(t.title)}</b><span class="dbadge">${tripBadge(t)}</span></div>
      <div class="tc-sub">${t.dest ? esc(t.dest) + ' · ' : ''}${tripRange(t)}</div>
      <div class="tc-sub">일정 ${plan}개 · 준비물 ${chk.filter(i => i.done).length}/${chk.length}</div>
    </button>`;
  };
  $('#view-trips').innerHTML = `
    <div class="sec-head"><h2>여행</h2><button type="button" class="btn sm ghost" data-action="new-trip">+ 새 여행</button></div>
    ${all.length ? '' : '<div class="empty"><span class="big">✈️</span>함께 떠날 여행을 등록해 보세요<br><button type="button" class="btn" data-action="new-trip">여행 만들기</button></div>'}
    ${up.map(t => card(t, '')).join('')}
    ${past.length ? '<div class="group-label">지난 여행</div>' + past.map(t => card(t, 'past')).join('') : ''}`;
}

function openTripSheet(existing) {
  const isNew = !existing;
  const t = existing ? Object.assign({}, existing) : {
    id: uid(), title: '', dest: '', start: state.sel, end: addDays(state.sel, 1), memo: '', by: settings.me, createdAt: Date.now(),
  };
  openSheet(`
    <form class="stack" data-form="trip" novalidate>
      <input class="title-input" type="text" name="title" placeholder="여행 이름 (예: 제주 가을 여행)" maxlength="40" autocomplete="off" value="${esc(t.title)}" ${isNew ? 'data-autofocus' : ''}>
      <label class="field"><span>여행지</span><input type="text" name="dest" placeholder="예: 제주, 오사카" maxlength="40" autocomplete="off" value="${esc(t.dest)}"></label>
      <div class="row2">
        <label class="field"><span>출발</span><input type="date" name="start" value="${esc(t.start)}"></label>
        <label class="field"><span>도착</span><input type="date" name="end" value="${esc(t.end)}"></label>
      </div>
      <label class="field"><span>메모 (숙소, 예약번호 등)</span><textarea name="memo" maxlength="500">${esc(t.memo)}</textarea></label>
      <div class="sheet-actions">
        ${isNew ? '' : '<button type="button" class="btn danger" data-action="del-trip" data-confirm>삭제</button>'}
        <button type="submit" class="btn">${isNew ? '여행 만들기' : '저장'}</button>
      </div>
    </form>`, { doc: t, isNew });
}

function openTrip(id) {
  whenIdle(() => {
    const t = data.trips[id];
    if (!t || state.trip) return;
    state.trip = id; state.tripSeg = 'plan'; state.anim.list = true;
    const today = todayStr();
    state.tripDay = today >= t.start && today <= t.end ? Math.min(diffDays(t.start, today), tripDays(t) - 1) : 0;
    const el = document.createElement('div');
    el.className = 'page'; el.id = 'trip-page';
    el.innerHTML = `
      <div class="page-head">
        <button type="button" class="nav-btn" data-action="close-layer" aria-label="뒤로">${ICON.prev}</button>
        <div class="ph-title" id="tp-title"></div>
        <button type="button" class="btn sm ghost" data-action="edit-trip">수정</button>
      </div>
      <div class="page-body">
        <div class="hero" id="tp-hero"></div>
        <button type="button" class="link-row" data-action="trip-reco"><span id="tp-reco"></span><span>›</span></button>
        <div class="seg2" id="tp-seg" data-v="plan"><i class="thumb"></i>
          <button type="button" data-action="trip-seg" data-v="plan">일정</button>
          <button type="button" data-action="trip-seg" data-v="check">준비물</button>
        </div>
        <div class="chips" id="tp-days"></div>
        <form class="add-row" id="tp-form" data-form="item" novalidate>
          <input type="time" name="time" aria-label="시간">
          <input type="text" name="text" maxlength="80" autocomplete="off" enterkeyhint="done">
          <button type="submit" class="btn">추가</button>
        </form>
        <div id="tp-list"></div>
      </div>`;
    $('#page-root').appendChild(el);
    pushLayer(closeTripNow);
    renderTrip();
  });
}
function closeTripNow() {
  const el = $('#trip-page');
  state.trip = null;
  if (!el) return;
  el.removeAttribute('id');
  el.classList.add('closing');
  setTimeout(() => el.remove(), 270);
}
function renderTrip() {
  if (!state.trip || !$('#trip-page')) return;
  const t = data.trips[state.trip];
  if (!t || !isYmd(t.start) || !isYmd(t.end)) {
    $('#tp-title').textContent = '삭제된 여행';
    $('#tp-hero').innerHTML = '<p>이 여행은 삭제되었어요.</p>';
    $('#tp-days').innerHTML = ''; $('#tp-list').innerHTML = '';
    return;
  }
  const n = tripDays(t);
  if (state.tripDay >= n) state.tripDay = n - 1;
  const seg = state.tripSeg;
  $('#tp-title').textContent = t.title;
  $('#tp-hero').innerHTML = `<div class="big">${tripBadge(t)}</div><p>${t.dest ? esc(t.dest) + ' · ' : ''}${tripRange(t)}</p>${t.memo ? `<p>${esc(t.memo)}</p>` : ''}`;
  $('#tp-reco').textContent = `📍 ${t.dest || t.title} 주변 가볼 곳 찾아보기`;
  const segEl = $('#tp-seg');
  segEl.dataset.v = seg;
  segEl.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === seg));
  const form = $('#tp-form');
  form.classList.toggle('check', seg === 'check');
  form.elements.text.placeholder = seg === 'plan' ? '할 일 · 갈 곳 추가' : '챙길 것 추가 (예: 충전기)';

  const its = itemsOf(t.id);
  let list;
  if (seg === 'plan') {
    let chips = '';
    for (let i = 0; i < n; i++) {
      const d = addDays(t.start, i);
      chips += `<button type="button" class="chip ${i === state.tripDay ? 'on' : ''}" data-action="trip-day" data-i="${i}">${i + 1}일차 · ${fmtShort(d)}(${DOW[parseYmd(d).getDay()]})</button>`;
    }
    $('#tp-days').innerHTML = chips;
    $('#tp-days').style.display = '';
    list = its.filter(i => i.kind === 'plan' && Math.min(i.day || 0, n - 1) === state.tripDay)
      .sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99') || (a.createdAt || 0) - (b.createdAt || 0));
  } else {
    $('#tp-days').innerHTML = '';
    $('#tp-days').style.display = 'none';
    list = its.filter(i => i.kind === 'check').sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  }
  $('#tp-list').innerHTML = list.length
    ? `<div class="item-list ${state.anim.list ? 'in' : ''}">${list.map(i => `
        <div class="item ${i.done ? 'done' : ''}">
          <button type="button" class="item-toggle" data-action="toggle-item" data-id="${esc(i.id)}" aria-pressed="${i.done ? 'true' : 'false'}">
            <i class="tick">${ICON.check}</i><span class="txt">${i.time ? `<small>${esc(i.time)}</small>` : ''}${esc(i.text)}</span>
          </button>
          <button type="button" class="x" data-action="del-item" data-id="${esc(i.id)}" data-confirm="삭제" aria-label="삭제">✕</button>
        </div>`).join('')}</div>`
    : `<div class="empty">${seg === 'plan' ? '이 날의 일정을 추가해 보세요' : '준비물을 추가해 보세요'}</div>`;
  state.anim.list = false;
}

/* =====================================================================
   9. 렌더: 데이트 장소 (인터넷 연동)
   ===================================================================== */
const PRESETS = [
  ['성수', 37.5446, 127.0559], ['홍대', 37.5572, 126.9245], ['강남', 37.4979, 127.0276], ['잠실', 37.5133, 127.1001],
  ['이태원', 37.5345, 126.9946], ['여의도', 37.5216, 126.9242], ['익선동', 37.5744, 126.9896], ['수원 행궁동', 37.2823, 127.0145],
  ['인천 송도', 37.3923, 126.6395], ['부산 해운대', 35.1587, 129.1604], ['부산 광안리', 35.1532, 129.1187], ['대구 동성로', 35.8690, 128.5955],
  ['전주 한옥마을', 35.8150, 127.1530], ['경주 황리단길', 35.8377, 129.2098], ['강릉 안목', 37.7716, 128.9475], ['속초', 38.2046, 128.5903],
  ['제주시', 33.4996, 126.5312], ['제주 애월', 33.4625, 126.3096], ['서귀포', 33.2496, 126.5600],
].map(p => ({ name: p[0], lat: p[1], lon: p[2] }));
// nm: Nominatim 검색어 (영어 = 장소 종류로 검색, 한국어 = 이름에 들어간 말로 검색)
const CATS = {
  cafe: { label: '카페', r: 1000, nm: ['cafe', '카페', '베이커리'], br: true },
  food: { label: '맛집', r: 1000, nm: ['restaurant', '식당', '레스토랑'], ct: true, br: true },
  michelin: { label: '미쉐린', r: 0, local: true, ct: true, br: true },
  sight: { label: '볼거리', r: 3000, nm: ['attraction', 'museum', 'gallery'] },
  park: { label: '산책', r: 2000, nm: ['park', '공원'] },
  fun: { label: '놀거리', r: 3000, nm: ['cinema', '방탈출', '볼링'] },
  bar: { label: '술집', r: 1000, nm: ['bar', 'pub', '이자카야'], ct: true },
};
const POI = ['amenity', 'shop', 'tourism', 'leisure', 'historic', 'craft', 'club'];
const RADII = [[500, '500m'], [1000, '1km'], [2000, '2km'], [3000, '3km'], [5000, '5km'], [0, '도시 전체']];
// [값, 이름, 지도 정보의 음식 종류, 이름으로 알아보는 말, 더 찾아볼 검색어]
const CUIS_OPTS = [
  ['', '전체'],
  ['ko', '한식', /korean/i, /한식|국밥|갈비|찌개|백반|냉면|불고기|칼국수|막국수|비빔밥|한정식|보쌈|족발|곱창|순대|감자탕|설렁탕|곰탕/, ['한식', '국밥', '냉면', '칼국수']],
  ['ja', '일식', /japanese|sushi|ramen|udon|soba|yakitori|tonkatsu/i, /일식|스시|초밥|라멘|우동|소바|돈카츠|돈까스|이자카야|오마카세|텐동|규동|야키토리|sushi|ramen/i, ['스시', '라멘', '돈카츠', '우동']],
  ['zh', '중식', /chinese|dim_sum|hot_pot/i, /중식|중화|짜장|짬뽕|마라|딤섬|훠궈|양꼬치|반점/, ['중화', '마라', '양꼬치', '딤섬']],
  ['it', '이탈리안', /italian|pizza|pasta/i, /파스타|피자|이탈리|트라토리아|오스테리아|피제리아|pizza|pasta|trattoria|osteria/i, ['파스타', '피자', 'pizza', 'pasta']],
  ['we', '양식', /french|western|steak|american|spanish|european|mediterranean|brunch/i, /스테이크|비스트로|브런치|프렌치|그릴|다이닝|bistro|brunch|steak/i, ['스테이크', '브런치', '비스트로', 'bistro']],
  ['me', '고기', /barbecue|meat|grill/i, /고기|갈비|삼겹|한우|정육|숯불|구이|목살/, ['고기', '갈비', '삼겹살', '한우']],
  ['se', '해산물', /seafood|fish/i, /횟집|해물|조개|수산|대게|장어|낙지|해산물|굴/, ['횟집', '해물', '장어', '수산']],
  ['as', '아시안', /thai|vietnamese|indian|asian|pho/i, /쌀국수|태국|타이|베트남|인도|커리|카레|팟타이|pho|thai/i, ['쌀국수', '태국', '커리', 'pho']],
  ['bc', '버거·치킨', /burger|chicken/i, /버거|치킨|통닭|burger/i, ['버거', '치킨', 'burger']],
];
const AWARDS = [['', '전체'], ['star', '스타'], ['b', '빕 구르망'], ['s', '셀렉티드']];
const SORTS = [['dist', '가까운 순'], ['name', '이름 순'], ['rank', '등급 순']];
const AW_LABEL = { 3: '미쉐린 3스타', 2: '미쉐린 2스타', 1: '미쉐린 1스타', b: '빕 구르망', s: '미쉐린 셀렉티드' };
const AW_RANK = { 3: 0, 2: 1, 1: 2, b: 3, s: 4 };
const KIND = {
  cafe: '카페', ice_cream: '아이스크림', bakery: '베이커리', pastry: '디저트', confectionery: '디저트', restaurant: '음식점',
  attraction: '명소', museum: '박물관', gallery: '갤러리', viewpoint: '전망대', theme_park: '테마파크', zoo: '동물원', aquarium: '아쿠아리움',
  park: '공원', garden: '정원', cinema: '영화관', theatre: '공연장', arts_centre: '문화공간', bowling_alley: '볼링장',
  amusement_arcade: '오락실', escape_game: '방탈출', ice_rink: '아이스링크', water_park: '워터파크', bar: '바', pub: '펍', biergarten: '비어가든',
};
const CUISINE = {
  korean: '한식', japanese: '일식', chinese: '중식', italian: '이탈리안', pizza: '피자', burger: '버거', chicken: '치킨',
  sushi: '스시', noodle: '면요리', ramen: '라멘', barbecue: '고기구이', korean_barbecue: '고기구이', seafood: '해산물', western: '양식',
  thai: '태국 음식', vietnamese: '베트남 음식', indian: '인도 음식', mexican: '멕시칸', french: '프렌치', steak_house: '스테이크', dessert: '디저트',
  coffee_shop: '카페', pasta: '파스타', american: '양식', spanish: '스페인 음식', udon: '우동', soba: '소바', yakitori: '야키토리',
};
// 미쉐린 데이터는 영어라서 자주 나오는 말만 한국어로 바꿔 보여 준다
const M_CUIS = {
  Contemporary: '컨템퍼러리', Korean: '한식', French: '프렌치', Japanese: '일식', Barbecue: '바비큐', Naengmyeon: '냉면', Chinese: '중식',
  Italian: '이탈리안', 'Dwaeji-gukbap': '돼지국밥', Gomtang: '곰탕', 'French Contemporary': '프렌치 컨템퍼러리', 'Memil-guksu': '메밀국수',
  Mandu: '만두', Noodles: '면요리', Ramen: '라멘', Kalguksu: '칼국수', Innovative: '이노베이티브', 'Korean Contemporary': '한식 컨템퍼러리',
  Vegan: '비건', Sushi: '스시', Thai: '태국 음식', 'Modern Cuisine': '모던 퀴진', Yakitori: '야키토리', Mexican: '멕시칸', Seolleongtang: '설렁탕',
  'Unagi / Freshwater Eel': '장어', 'Italian Contemporary': '이탈리안 컨템퍼러리', Gejang: '게장', Steakhouse: '스테이크하우스', Bulgogi: '불고기',
  'Dim Sum': '딤섬', Soba: '소바', Samgyetang: '삼계탕', Asian: '아시안', Taiwanese: '대만 음식', European: '유러피언', 'Meats and Grills': '고기·그릴',
  Creative: '크리에이티브', 'Fugu / Pufferfish': '복어', Kushiage: '쿠시아게', Doganitang: '도가니탕', 'Mediterranean Cuisine': '지중해식',
  Vegetarian: '채식', Bibimbap: '비빔밥', Sujebi: '수제비', Chueotang: '추어탕', Dubu: '두부', Udon: '우동',
};
const GU_KO = {
  Gangnam: '강남', Jung: '중', Yongsan: '용산', Songpa: '송파', Haeundae: '해운대', Jongno: '종로', Seongdong: '성동', Suyeong: '수영',
  Seocho: '서초', Yeongdo: '영도', Busanjin: '부산진', Mapo: '마포', Nam: '남', Yeongdeungpo: '영등포', Saha: '사하', Gwangjin: '광진',
  Buk: '북', Yeonje: '연제', Dong: '동', Seongbuk: '성북', Gangseo: '강서', Gangdong: '강동', Gwanak: '관악', Dongjak: '동작',
  Seodaemun: '서대문', Eunpyeong: '은평', Guro: '구로', Geumcheon: '금천', Yangcheon: '양천', Dongdaemun: '동대문', Jungnang: '중랑',
  Nowon: '노원', Dobong: '도봉', Gangbuk: '강북', Seo: '서', Sasang: '사상', Geumjeong: '금정', Dongnae: '동래', Gijang: '기장',
};
const MICH_CITY = {
  seoul: { ko: '서울', list: 'seoul-capital-area/kr-seoul/restaurants', lat: 37.5665, lon: 126.978 },
  busan: { ko: '부산', list: 'busan-region/busan_1025838/restaurants', lat: 35.1796, lon: 129.0756 },
};
const WX = [
  [0, '☀️', '맑음'], [2, '🌤️', '구름 조금'], [3, '☁️', '흐림'], [48, '🌫️', '안개'], [57, '🌦️', '이슬비'], [67, '🌧️', '비'],
  [77, '🌨️', '눈'], [82, '🌧️', '소나기'], [86, '🌨️', '눈'], [99, '⛈️', '뇌우'],
];
const dv = {
  built: false, mode: 'place', region: null, cat: 'cafe', radius: null, kw: '', cuis: '', award: '', sort: 'dist',
  status: 'idle', places: [], note: '', pick: -1, wx: null, seq: 0, wxSeq: 0, map: null, layer: null, markers: [],
};
const placeCache = {};
const effRadius = () => (dv.radius == null ? CATS[dv.cat].r : dv.radius);
const kwSafe = s => String(s || '').replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20);
(function restoreDateOpts() { // 지난번 검색 조건 이어서 쓰기
  const o = settings.dateOpts || {};
  if (CATS[o.cat]) dv.cat = o.cat;
  if (RADII.some(r => r[0] === o.radius)) dv.radius = o.radius;
  dv.kw = kwSafe(o.kw);
  if (CUIS_OPTS.some(c => c[0] === o.cuis)) dv.cuis = o.cuis;
  if (AWARDS.some(a => a[0] === o.award)) dv.award = o.award;
  if (SORTS.some(s => s[0] === o.sort)) dv.sort = o.sort;
})();
function saveDateOpts() {
  settings.dateOpts = { cat: dv.cat, radius: dv.radius, kw: dv.kw, cuis: dv.cuis, award: dv.award, sort: dv.sort };
  saveSettings();
}

async function fetchT(url, opts, ms) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, Object.assign({}, opts, { signal: ctl.signal })); }
  finally { clearTimeout(timer); }
}
function haversine(aLat, aLon, bLat, bLon) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad, dLon = (bLon - aLon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
// OpenStreetMap Nominatim: 키 없이 쓰는 대신 요청 간격(초당 1회)을 반드시 지킨다
let nmChain = Promise.resolve(), nmLast = 0;
function nominatim(path) {
  const run = async () => {
    const gap = nmLast + 1100 - Date.now();
    if (gap > 0) await new Promise(r => setTimeout(r, gap));
    nmLast = Date.now();
    const res = await fetchT(`https://nominatim.openstreetmap.org/${path}${path.indexOf('?') < 0 ? '?' : '&'}format=jsonv2&accept-language=ko`, {}, 15000);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const arr = await res.json();
    return Array.isArray(arr) ? arr : [];
  };
  const p = nmChain.then(run, run);
  nmChain = p.catch(() => {});
  return p;
}
const fmtDist = m => (m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)}m` : `${(m / 1000).toFixed(1)}km`);
const enc = encodeURIComponent;
function fmtPhone(s) {
  let d = String(s || '').replace(/[^\d+]/g, '');
  if (d.indexOf('+82') === 0) d = '0' + d.slice(3);
  d = d.replace(/\D/g, '');
  if (d.length < 8) return String(s || '');
  const head = d.indexOf('02') === 0 ? 2 : 3;
  return `${d.slice(0, head)}-${d.slice(head, d.length - 4)}-${d.slice(-4)}`;
}
function koAddr(a) { // Nominatim 주소 → '서울 성동구 성수이로 10 (성수동2가)'
  if (!a) return '';
  const city = a.city || a.province || a.state || '';
  const gu = a.borough || a.city_district || a.county || a.district || '';
  const dong = a.quarter || a.suburb || a.neighbourhood || a.village || a.town || '';
  const road = a.road ? a.road + (a.house_number ? ' ' + a.house_number : '') : '';
  const head = [city, gu !== city ? gu : ''].filter(Boolean).join(' ');
  if (road) return `${head} ${road}${dong ? ` (${dong})` : ''}`.trim();
  return [head, dong].filter(Boolean).join(' ');
}
const safeWeb = u => (/^https?:\/\/[^\s"'<>]+$/i.test(String(u || '')) ? String(u) : '');

function enterDate() {
  if (!dv.built) {
    dv.built = true;
    const r = settings.region;
    dv.region = r && typeof r.lat === 'number' && typeof r.lon === 'number' && r.name ? r : PRESETS[0];
    $('#view-date').innerHTML = `
      <div class="sec-head dc-head"><h2>데이트</h2><span class="dc-stats" id="dc-stats" hidden>가본 곳 <strong>0</strong>/0</span></div>
      <div class="dc-switch" role="tablist" aria-label="데이트 화면 전환">
        <button type="button" role="tab" data-action="date-mode" data-v="place">장소 찾기</button>
        <button type="button" role="tab" data-action="date-mode" data-v="course">추천 코스</button>
      </div>
      <div id="date-place-pane" class="dc-pane">
        <button type="button" class="find-btn" data-action="place-search">
          <span class="fb-ic">🔍</span>
          <span class="fb-t"><b>장소 찾기</b><small id="date-cond"></small></span>
          <span class="fb-go">상세검색</span>
        </button>
        <div class="chips" id="date-cats"></div>
        <div class="weather" id="date-weather"></div>
        <div class="pmap" id="date-map"></div>
        <div class="links" id="date-links"></div>
        <div id="date-list"></div>
        <div class="credit">장소·지도 © OpenStreetMap 기여자<br>미쉐린 선정 목록: michelin-my-maps (MIT), 2026-11-09 기준 · 날씨 Open-Meteo</div>
      </div>
      <div id="date-course-pane" class="dc-pane" hidden></div>`;
    buildCoursePane();
  }
  applyDateMode();
  if (dv.mode === 'course') { initializeCourse(); renderCourse(); return; }
  reenterPlacePane();
}
function renderDateChips() {
  if (!dv.built) return;
  const r = dv.region, cat = CATS[dv.cat], rad = effRadius();
  const cond = [`📍 ${r.name}`, cat.label, (RADII.find(x => x[0] === rad) || [0, ''])[1]];
  if (dv.cat === 'food' && dv.cuis) cond.push((CUIS_OPTS.find(c => c[0] === dv.cuis) || ['', ''])[1]);
  if (dv.cat === 'michelin' && dv.award) cond.push((AWARDS.find(a => a[0] === dv.award) || ['', ''])[1]);
  if (dv.kw) cond.push(`'${dv.kw}'`);
  $('#date-cond').textContent = cond.filter(Boolean).join(' · ');
  $('#date-cats').innerHTML = Object.keys(CATS).map(k =>
    `<button type="button" class="chip ${k === dv.cat ? 'on' : ''}" data-action="cat" data-k="${k}">${k === 'michelin' ? '⭐ ' : ''}${CATS[k].label}</button>`).join('');
  const area = r.name === '내 위치' ? ((dv.places[0] && dv.places[0].area) || '') : r.name;
  const word = dv.kw || (dv.cat === 'michelin' ? '미쉐린' : cat.label);
  const q = `${area} ${word}`.trim();
  const city = nearCity(r);
  const a = (href, label, cls) => `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
  $('#date-links').innerHTML =
    a(`https://map.naver.com/p/search/${enc(q)}`, '네이버 지도', 's-naver') +
    a(ctUrl(q), '캐치테이블', 's-ct') +
    a(`https://www.google.com/search?q=${enc('site:bluer.co.kr ' + (area || '') + ' ' + (dv.kw || ''))}`, '블루리본', 's-br') +
    a(`https://guide.michelin.com/kr/ko/${(city || MICH_CITY.seoul).list}`, `미쉐린 가이드 ${(city || MICH_CITY.seoul).ko}`, 's-mich');
  const on = $('#date-cats .on');
  if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'center' });
}
const ctUrl = k => `https://app.catchtable.co.kr/ct/map/search-map?showTabs=true&serviceType=INTEGRATION&keyword=${enc(k)}&keywordSearch=${enc(k)}&isInitSearch=1`;
function nearCity(r) { // 지역이 서울/부산 근처인지 (미쉐린 목록 링크용)
  let best = null, bd = Infinity;
  Object.keys(MICH_CITY).forEach(k => { const c = MICH_CITY[k], d = haversine(r.lat, r.lon, c.lat, c.lon); if (d < bd) { bd = d; best = c; } });
  return bd < 45000 ? best : null;
}
function setRegion(r) {
  const same = dv.region && dv.region.lat === r.lat && dv.region.lon === r.lon;
  dv.region = r;
  settings.region = r; saveSettings();
  if (!same) dv.wx = null;
  if (!dv.built) return;
  renderDateChips();
  if (!same) loadWeather();
  loadPlaces();
}
async function geocode(q) {
  const hit = PRESETS.find(p => p.name === q);
  if (hit) return hit;
  const arr = await nominatim(`search?limit=1&q=${enc(q)}`);
  if (!arr.length || !isFinite(Number(arr[0].lat)) || !isFinite(Number(arr[0].lon))) return null;
  return { name: q, lat: Number(arr[0].lat), lon: Number(arr[0].lon) };
}
async function loadWeather() {
  const r = dv.region, seq = ++dv.wxSeq, el = $('#date-weather');
  if (!el) return;
  el.innerHTML = '';
  try {
    const res = await fetchT(`https://api.open-meteo.com/v1/forecast?latitude=${r.lat}&longitude=${r.lon}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=7`, {}, 12000);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const j = await res.json();
    if (seq !== dv.wxSeq || !j.daily || !Array.isArray(j.daily.time)) return;
    dv.wx = j.daily;
    el.innerHTML = j.daily.time.map((d, i) => {
      const code = j.daily.weather_code[i];
      const w = WX.find(x => code <= x[0]) || WX[2];
      const rain = j.daily.precipitation_probability_max ? j.daily.precipitation_probability_max[i] : null;
      const label = i === 0 ? '오늘' : i === 1 ? '내일' : `${fmtShort(d)}(${DOW[parseYmd(d).getDay()]})`;
      return `<div class="wx" style="animation-delay:${i * 35}ms" title="${w[2]}">${label}<b>${w[1]}</b><em>${Math.round(j.daily.temperature_2m_max[i])}° / ${Math.round(j.daily.temperature_2m_min[i])}°</em>${rain == null ? w[2] : '비 ' + rain + '%'}</div>`;
    }).join('');
  } catch (e) { /* 날씨는 부가 정보: 실패해도 조용히 넘어감 */ }
}

/* ----- 미쉐린 가이드 선정 식당 (앱에 함께 들어 있는 목록) ----- */
let michP = null;
function loadMichelin() {
  if (!michP) {
    michP = fetchT('./michelin-kr.json', {}, 15000)
      .then(res => { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); })
      .then(j => (j && Array.isArray(j.items) ? j.items : []));
    michP.catch(() => { michP = null; });
  }
  return michP;
}
function michPlace(m, r) {
  const lat = Number(m.lat), lon = Number(m.lon);
  if (typeof m.n !== 'string' || !m.n || !isFinite(lat) || !isFinite(lon) || !AW_LABEL[m.aw]) return null;
  const g = String(m.a || '').match(/([A-Za-z]+)-(gu|gun)\b/);
  const area = g && GU_KO[g[1]] ? GU_KO[g[1]] + (g[2] === 'gun' ? '군' : '구') : '';
  const city = (MICH_CITY[m.city] || MICH_CITY.seoul).ko;
  const cEn = String(m.c || '').split(/,\s*/).filter(Boolean);
  return {
    name: m.n.slice(0, 60), kind: cEn.map(c => M_CUIS[c] || c).join(' · ') || '레스토랑', cEn: cEn.join(' '),
    lat, lon, dist: haversine(r.lat, r.lon, lat, lon),
    addr: `${city} ${area}`.trim(), addrEn: String(m.a || '').slice(0, 120), area,
    phone: m.ph ? fmtPhone(m.ph) : '', hours: '', web: '',
    mich: { aw: m.aw, g: m.g === 1, p: Math.max(0, Math.min(4, Number(m.p) || 0)), u: /^[\w\-/]+$/.test(m.u || '') ? m.u : '' },
  };
}
const awBadge = mi => `<em class="aw aw-${mi.aw}">${mi.aw === 'b' ? '😋' : mi.aw === 's' ? '🍽' : '★'.repeat(Number(mi.aw))} ${esc(AW_LABEL[mi.aw])}</em>${mi.g ? '<em class="aw aw-g">🌿 그린스타</em>' : ''}`;

/* ----- 장소 불러오기 ----- */
function sortPlaces(list) {
  if (dv.sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  else if (dv.sort === 'rank') list.sort((a, b) => ((a.mich ? AW_RANK[a.mich.aw] : 9) - (b.mich ? AW_RANK[b.mich.aw] : 9)) || a.dist - b.dist);
  else list.sort((a, b) => a.dist - b.dist);
  return list;
}
async function loadPlaces() {
  const r = dv.region, cat = CATS[dv.cat];
  const seq = ++dv.seq;
  dv.status = 'loading'; dv.note = ''; dv.pick = -1;
  renderDateList();
  let list = null, note = '';
  if (cat.local) {
    try {
      const items = await loadMichelin();
      const city = nearCity(r), kw = dv.kw.toLowerCase();
      const rad = effRadius() || (city ? 45000 : 0); // '도시 전체' = 지금 지역과 같은 도시(서울 또는 부산)
      list = items.map(m => michPlace(m, r)).filter(p => p &&
        (!rad || p.dist <= rad) &&
        (!dv.award || (dv.award === 'star' ? ['1', '2', '3'].indexOf(p.mich.aw) >= 0 : p.mich.aw === dv.award)) &&
        (!kw || (p.name + ' ' + p.kind + ' ' + p.cEn).toLowerCase().indexOf(kw) >= 0));
      if (list.length && !city) note = '미쉐린 가이드는 서울·부산만 있어요. 가까운 순으로 보여 드려요.';
      if (!list.length) note = city ?'조건에 맞는 미쉐린 식당이 없어요. 반경을 넓히거나 등급을 "전체"로 바꿔 보세요.' : '미쉐린 가이드는 서울·부산만 있어요. 지역을 바꾸거나 반경을 "도시 전체"로 해 보세요.';
    } catch (e) { list = null; }
  } else {
    const rad = effRadius() || 5000;
    const cu = dv.cat === 'food' ? CUIS_OPTS.find(c => c[0] && c[0] === dv.cuis) : null;
    const key = [r.lat.toFixed(4), r.lon.toFixed(4), dv.cat, rad, dv.kw, cu ? cu[0] : ''].join('|');
    if (placeCache[key]) list = placeCache[key].slice();
    else {
      try {
        list = await searchPlaces(cat, rad, r, cu, () => seq !== dv.seq);
        placeCache[key] = list.slice();
      } catch (e) { list = null; }
    }
    if (list && !list.length) note = cu
      ? `근처에서 '${cu[1]}' 식당을 찾지 못했어요. 반경을 넓히거나 음식 종류를 "전체"로 바꿔 보세요.`
      : '조건에 맞는 곳이 없어요. 키워드를 바꾸거나 반경을 넓혀 보세요.';
    else if (list && list.length < 8) note = '지도(OpenStreetMap)에 등록된 곳만 나와서 몇 곳 안 보일 수 있어요. 바로 위 네이버 지도·캐치테이블 버튼으로 더 찾아보세요.';
  }
  if (seq !== dv.seq) return; // 그 사이 다른 조건으로 검색했으면 화면은 건드리지 않음
  if (!list) { dv.status = 'error'; renderDateList(); return; }
  dv.places = sortPlaces(list); dv.note = note; dv.status = 'ok';
  renderDateList();
  renderDateChips();
  if (state.tab === 'date') renderMap();
}
// OpenStreetMap에서 반경 안의 장소를 찾는다. 검색어마다 최대 40곳이라 여러 말로 나눠 찾아 합친다.
async function searchPlaces(cat, rad, r, cu, stale) {
  const dLat = rad / 111000, dLon = dLat / Math.max(0.2, Math.cos(r.lat * Math.PI / 180));
  const box = [r.lon - dLon, r.lat + dLat, r.lon + dLon, r.lat - dLat].map(n => n.toFixed(5)).join(',');
  const terms = dv.kw ? [dv.kw] : cu ? ['restaurant'].concat(cu[4]) : cat.nm;
  const best = {};
  let ok = 0;
  for (const term of terms) {
    if (stale()) break;
    try {
      const arr = await nominatim(`search?limit=40&extratags=1&addressdetails=1&bounded=1&viewbox=${box}&q=${enc(term)}`);
      ok++;
      arr.forEach(x => {
        if (POI.indexOf(x.category) < 0) return; // 도로·동네 이름 같은 결과는 뺌
        const name = String(x.name || '').trim().slice(0, 60), lat = Number(x.lat), lon = Number(x.lon);
        if (!name || !isFinite(lat) || !isFinite(lon)) return;
        const dist = haversine(r.lat, r.lon, lat, lon);
        if (dist > rad) return;
        const et = x.extratags || {};
        const cuisRaw = String(et.cuisine || '');
        if (cu && !(cu[2].test(cuisRaw) || cu[3].test(name))) return;
        const k = name + '@' + lat.toFixed(3) + ',' + lon.toFixed(3);
        if (best[k]) return;
        const a = x.address || {};
        best[k] = {
          name, kind: CUISINE[cuisRaw.split(';')[0].trim()] || (cu && cu[1]) || KIND[x.type] || cat.label, lat, lon, dist,
          addr: koAddr(a) || null, area: a.borough || a.city_district || a.quarter || a.suburb || '',
          phone: String(et.phone || et['contact:phone'] || '').slice(0, 30),
          hours: String(et.opening_hours || '').slice(0, 80), web: safeWeb(et.website || et['contact:website']),
        };
      });
    } catch (e) { /* 한 검색어가 실패해도 나머지 결과는 사용 */ }
  }
  if (!ok) throw new Error('nominatim');
  return Object.values(best).sort((a, b) => a.dist - b.dist).slice(0, 60);
}
const addrText = p => p.addr || '주소 정보 없음 · 지도로 위치를 확인해 주세요';

function renderDateList() {
  const el = $('#date-list');
  if (!el) return;
  if (dv.status === 'loading') { el.innerHTML = '<div class="skel"></div>'.repeat(6); return; }
  if (dv.status === 'error') {
    el.innerHTML = '<div class="empty">장소를 불러오지 못했어요.<br>위의 네이버 지도·캐치테이블 버튼으로 바로 찾을 수 있어요.<br><button type="button" class="btn ghost" data-action="reload-places">다시 시도</button></div>';
    return;
  }
  const note = dv.note ? `<p class="d-note">${esc(dv.note)}</p>` : '';
  if (!dv.places.length) { el.innerHTML = note || '<div class="empty">조건에 맞는 곳이 없어요.</div>'; return; }
  el.innerHTML = note + `<div class="d-count"><b>${dv.places.length}곳</b> · ${esc(SORTS.find(s => s[0] === dv.sort)[1])}</div>` +
    dv.places.map((p, i) => `
    <div class="place${p.mich ? ' mich' : ''}${dv.pick === i ? ' on' : ''}" id="pl-${i}" style="animation-delay:${Math.min(i, 10) * 30}ms">
      <button type="button" class="p-body" data-action="place-open" data-i="${i}">
        <span class="p-no">${i + 1}</span>
        <span class="p-main">
          <b>${esc(p.name)}</b>${p.mich ? `<span class="p-aw">${awBadge(p.mich)}</span>` : ''}
          <span class="p-kind">${esc(p.kind)} · ${fmtDist(p.dist)}</span>
          <span class="p-addr" data-i="${i}">${esc(addrText(p))}</span>
        </span>
      </button>
      <div class="p-act">
        <button type="button" class="btn sm ghost" data-action="place-map" data-i="${i}">지도</button>
        <button type="button" class="btn sm" data-action="place-add" data-i="${i}">+ 일정</button>
      </div>
    </div>`).join('');
}

/* ----- 지도 (Leaflet, 처음 필요할 때 한 번만 내려받음) ----- */
const LEAF = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/';
let leafP = null;
function loadLeaflet() {
  if (window.L && window.L.map) return Promise.resolve(window.L);
  if (!leafP) {
    leafP = new Promise((res, rej) => {
      if (!$('link[data-leaflet]')) {
        const css = document.createElement('link');
        css.rel = 'stylesheet'; css.href = LEAF + 'leaflet.css'; css.dataset.leaflet = '1';
        document.head.appendChild(css);
      }
      const s = document.createElement('script');
      s.src = LEAF + 'leaflet.js';
      s.onload = () => (window.L && window.L.map ? res(window.L) : rej(new Error('leaflet')));
      s.onerror = () => { s.remove(); rej(new Error('leaflet')); };
      document.head.appendChild(s);
    });
    leafP.catch(() => { leafP = null; });
  }
  return leafP;
}
async function renderMap() {
  const box = $('#date-map');
  if (!box || dv.status !== 'ok' || dv.mode !== 'place') return;
  let L;
  try { L = await loadLeaflet(); } catch (e) {
    box.classList.add('off');
    box.innerHTML = '<div class="map-off">지도를 불러오지 못했어요 · 인터넷 연결을 확인해 주세요</div>';
    return;
  }
  if (state.tab !== 'date' || dv.mode !== 'place' || !box.isConnected) return;
  const r = dv.region;
  if (!dv.map) {
    box.classList.remove('off');
    box.innerHTML = '';
    dv.map = L.map(box, { zoomControl: false, scrollWheelZoom: false, attributionControl: true }).setView([r.lat, r.lon], 15, { animate: false });
    L.control.zoom({ position: 'bottomright' }).addTo(dv.map);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
    }).addTo(dv.map);
    dv.map.attributionControl.setPrefix(false);
    dv.layer = L.layerGroup().addTo(dv.map);
  }
  dv.map.invalidateSize();
  dv.layer.clearLayers();
  dv.markers = [];
  L.marker([r.lat, r.lon], { icon: L.divIcon({ className: 'pin-me', html: '<i>♥</i>', iconSize: [30, 30], iconAnchor: [15, 15] }), interactive: false, keyboard: false }).addTo(dv.layer);
  dv.places.forEach((p, i) => {
    const m = L.marker([p.lat, p.lon], {
      icon: L.divIcon({ className: 'pin' + (p.mich ? ' mich' : ''), html: `<b><span>${i + 1}</span></b>`, iconSize: [28, 34], iconAnchor: [14, 34] }),
      title: p.name, riseOnHover: true,
    }).addTo(dv.layer);
    m.on('click', () => { pickPlace(i, false); openPlaceSheet(i); });
    dv.markers[i] = m;
  });
  // 결과가 많으면 가까운 25곳이 보이도록. 자동 맞춤은 애니메이션 없이(중간에 멈춰 지도가 비어 보이는 것 방지)
  const near = dv.places.slice().sort((a, b) => a.dist - b.dist).slice(0, 25);
  const pts = near.map(p => [p.lat, p.lon]).concat([[r.lat, r.lon]]);
  if (pts.length > 1) dv.map.fitBounds(pts, { padding: [28, 28], maxZoom: 16, animate: false });
  else dv.map.setView([r.lat, r.lon], 15, { animate: false });
}
function pickPlace(i, fly) {
  dv.pick = i;
  document.querySelectorAll('#date-list .place.on').forEach(el => el.classList.remove('on'));
  const row = $('#pl-' + i);
  if (row) row.classList.add('on');
  dv.markers.forEach((m, k) => { const el = m && m.getElement && m.getElement(); if (el) el.classList.toggle('on', k === i); });
  const p = dv.places[i], m = dv.markers[i];
  if (fly && p && dv.map) {
    const box = $('#date-map');
    if (box) box.scrollIntoView({ behavior: document.hidden ? 'auto' : 'smooth', block: 'center' });
    dv.map.setView([p.lat, p.lon], Math.max(dv.map.getZoom(), 17), { animate: !document.hidden });
    if (m && m.setZIndexOffset) m.setZIndexOffset(1000);
  }
}

/* ----- 장소 자세히 보기 ----- */
function placeLinks(p) {
  const cat = CATS[dv.cat];
  const area = p.area || (dv.region.name !== '내 위치' ? dv.region.name : '');
  const q = p.mich && p.phone ? p.phone : `${area} ${p.name}`.trim();
  const a = (href, label, cls) => `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
  return [
    a(`https://map.naver.com/p/search/${enc(q)}`, '네이버 지도', 's-naver'),
    a(`https://map.kakao.com/?q=${enc(q)}`, '카카오맵', 's-kakao'),
    cat.ct || p.mich ? a(ctUrl(p.name), '캐치테이블 예약', 's-ct') : '',
    cat.br || p.mich ? a(`https://www.google.com/search?q=${enc('site:bluer.co.kr ' + p.name)}`, '블루리본 찾기', 's-br') : '',
    p.mich && p.mich.u ? a(`https://guide.michelin.com/kr/ko/${p.mich.u}`, '미쉐린 가이드', 's-mich') : '',
    a(`https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lon}`, '구글 지도', 's-google'),
  ].join('');
}
function openPlaceSheet(i) {
  const p = dv.places[i];
  if (!p) return;
  const tel = String(p.phone || '').replace(/[^\d+]/g, '');
  openSheet(`
    <div class="pd">
      <div class="pd-head"><span class="p-no">${i + 1}</span><h3>${esc(p.name)}</h3></div>
      ${p.mich ? `<div class="pd-aw">${awBadge(p.mich)}</div>` : ''}
      <p class="pd-kind">${esc(p.kind)} · 여기서 ${fmtDist(p.dist)}${p.mich && p.mich.p ? ` · ${'₩'.repeat(p.mich.p)}` : ''}</p>
      <div class="pd-addr">
        <span>📍 <b>${esc(addrText(p))}</b>${p.addrEn ? `<small>${esc(p.addrEn)}</small>` : ''}</span>
        ${p.addr || p.addrEn ? `<button type="button" class="btn sm ghost" data-action="place-copy" data-i="${i}">복사</button>` : ''}
      </div>
      ${tel ? `<a class="pd-row" href="tel:${esc(tel)}">📞 ${esc(p.phone)}</a>` : ''}
      ${p.hours ? `<p class="pd-row">🕒 ${esc(p.hours)}</p>` : ''}
      ${p.web ? `<a class="pd-row" href="${esc(p.web)}" target="_blank" rel="noopener noreferrer">🔗 홈페이지</a>` : ''}
      <div class="pd-links">${placeLinks(p)}</div>
      <div class="sheet-actions">
        <button type="button" class="btn ghost" data-action="place-map" data-i="${i}">지도에서 보기</button>
        <button type="button" class="btn" data-action="place-add" data-i="${i}">+ 데이트 일정</button>
      </div>
    </div>`, { place: i });
}

/* ----- 상세 검색 ----- */
function openPlaceSearch() {
  const r = dv.region, rad = effRadius();
  const radio = (name, val, label, on) => `<label class="pchip"><input type="radio" name="${name}" value="${esc(val)}"${on ? ' checked' : ''}><span>${esc(label)}</span></label>`;
  openSheet(`
    <form class="stack ps" data-form="place-search" novalidate>
      <h3 class="ps-title">🔍 장소 찾기</h3>
      <div class="field"><span>지역</span>
        <div class="ps-region">
          <input type="search" name="q" value="${r.name === '내 위치' ? '' : esc(r.name)}" placeholder="${r.name === '내 위치' ? '📍 현재 위치로 찾아요' : '동네·역 이름 (예: 연남동, 서면역)'}" maxlength="40" autocomplete="off" enterkeyhint="search">
          <button type="button" class="btn sm ghost" data-action="ps-here">📍 내 위치</button>
        </div>
        <div class="pchips ps-presets">${PRESETS.map(p => `<button type="button" class="chip${p.name === r.name ? ' on' : ''}" data-action="ps-preset" data-name="${esc(p.name)}">${esc(p.name)}</button>`).join('')}</div>
      </div>
      <div class="field"><span>종류</span><div class="pchips">${Object.keys(CATS).map(k => radio('cat', k, (k === 'michelin' ? '⭐ ' : '') + CATS[k].label, k === dv.cat)).join('')}</div></div>
      <label class="field"><span>키워드 (이름에 들어간 말)</span><input type="search" name="kw" value="${esc(dv.kw)}" placeholder="예: 파스타, 루프탑, 브런치" maxlength="20" autocomplete="off" enterkeyhint="search"></label>
      <div class="field only-food"><span>음식 종류 (맛집)</span><div class="pchips">${CUIS_OPTS.map(c => radio('cuis', c[0], c[1], c[0] === dv.cuis)).join('')}</div></div>
      <div class="field only-mich"><span>미쉐린 등급</span><div class="pchips">${AWARDS.map(a => radio('award', a[0], a[1], a[0] === dv.award)).join('')}</div></div>
      <div class="field"><span>반경</span><div class="pchips">${RADII.map(x => radio('radius', String(x[0]), x[1], x[0] === rad)).join('')}</div></div>
      <div class="field"><span>정렬</span><div class="pchips">${SORTS.map(s => `<span class="${s[0] === 'rank' ? 'only-mich' : ''}">${radio('sort', s[0], s[1], s[0] === dv.sort)}</span>`).join('')}</div></div>
      <p class="ps-hint">· 음식 종류는 가게 이름과 지도 정보로 골라요.<br>· 미쉐린은 서울·부산 선정 식당이에요. "도시 전체"를 고르면 그 도시의 선정 식당이 모두 보여요.<br>· 캐치테이블·블루리본은 장소를 누르면 바로 찾아볼 수 있어요.</p>
      <div class="sheet-actions">
        <button type="button" class="btn ghost" data-action="ps-reset">초기화</button>
        <button type="submit" class="btn">이 조건으로 찾기</button>
      </div>
    </form>`, { search: true, here: null });
}
async function submitPlaceSearch(f, fd) {
  const ctx = sheetCtx;
  const pick = (name, list, fb) => { const v = fd.get(name); return list.some(x => String(x[0]) === v) ? v : fb; };
  const cat = CATS[fd.get('cat')] ? fd.get('cat') : dv.cat;
  const radius = Number(pick('radius', RADII, String(effRadius())));
  const opts = { cat, radius, kw: kwSafe(fd.get('kw')), cuis: pick('cuis', CUIS_OPTS, ''), award: pick('award', AWARDS, ''), sort: pick('sort', SORTS, 'dist') };
  if (opts.sort === 'rank' && cat !== 'michelin') opts.sort = 'dist';
  const q = String(fd.get('q') || '').trim().slice(0, 40);
  let region = dv.region;
  if (q && q !== dv.region.name) {
    const btn = f.querySelector('[type="submit"]');
    btn.disabled = true; btn.textContent = '지역 찾는 중…';
    try { region = await geocode(q); } catch (e) { region = undefined; }
    if (btn.isConnected) { btn.disabled = false; btn.textContent = '이 조건으로 찾기'; }
    if (sheetCtx !== ctx) return;
    if (region === undefined) { toast('검색에 실패했어요. 인터넷 연결을 확인해 주세요'); return; }
    if (!region) { toast(`'${q}' 지역을 찾지 못했어요. 다른 이름으로 해 보세요`); shake(f.elements.q); return; }
  } else if (!q && ctx && ctx.here) region = ctx.here;
  Object.assign(dv, opts);
  saveDateOpts();
  closeLayers(1);
  setRegion(region);
  const top = $('#date-map');
  if (top) whenIdle(() => top.scrollIntoView({ behavior: 'smooth', block: 'start' }));
}

/* =====================================================================
   9.5. 데이트 추천 코스 (서울 5개 동네 × 3곳, Firebase 공유 저장)
   ===================================================================== */
const AREAS = [
  {
    id: "mullae",
    name: "문래·영등포",
    short: "문래·영등포",
    color: "#C84B31",
    vibe: "철공소 골목 사이 감성 베이커리와 분위기 좋은 저녁 와인",
    station: "문래역 7번 출구",
    budget: "2인 약 9~13만 원",
    duration: "반나절 (4~5시간)",
    stops: [
      {
        id: "mullae-1",
        step: "1",
        time: "오후 2시",
        cat: "산책·구경",
        name: "문래근린공원",
        addr: "서울특별시 영등포구 문래동3가 60-2",
        lat: 37.515382,
        lng: 126.893672,
        rating: "4.0 (81)",
        hours: "24시간 개방",
        phone: "",
        desc: "문래창작촌 바로 옆이라 커피 사 들고 가볍게 걸으며 데이트 시작하기 좋아요.",
        url: "https://maps.google.com/?cid=13227042817755706611&g_mp=Cidnb29nbGUubWFwcy5wbGFjZXMudjEuUGxhY2VzLlNlYXJjaFRleHQQAhgEIAA"
      },
      {
        id: "mullae-2",
        step: "2",
        time: "오후 3시",
        cat: "베이커리·카페",
        name: "러스트 베이커리",
        addr: "서울특별시 영등포구 경인로79길 15",
        lat: 37.513182,
        lng: 126.893710,
        rating: "4.1 (774)",
        hours: "매일 11:00 – 22:00",
        phone: "+82 70-8805-0815",
        desc: "문래동 대표 베이커리 카페. 층고가 높아 답답하지 않고 빵 종류가 다양해요.",
        url: "https://maps.google.com/?cid=4856276373085928731&g_mp=Cidnb29nbGUubWFwcy5wbGFjZXMudjEuUGxhY2VzLlNlYXJjaFRleHQQAhgEIAA"
      },
      {
        id: "mullae-3",
        step: "3",
        time: "오후 6시",
        cat: "저녁·와인바",
        name: "베르데 문래",
        addr: "서울특별시 영등포구 도림로139가길 5 1층",
        lat: 37.513865,
        lng: 126.893674,
        rating: "4.8 (682)",
        hours: "평일 10:00–15:30, 17:00–22:50 · 주말 10:00–22:50",
        phone: "+82 2-6409-0090",
        desc: "브런치부터 저녁 와인까지 분위기 좋게 마무리하기 딱 좋은 문래 인기 다이닝이에요.",
        url: "https://maps.google.com/?cid=17655044895302841200&g_mp=Cidnb29nbGUubWFwcy5wbGFjZXMudjEuUGxhY2VzLlNlYXJjaFRleHQQAhgEIAA"
      }
    ]
  },
  {
    id: "seongsu",
    name: "성수·서울숲",
    short: "성수·서울숲",
    color: "#2D4F43",
    vibe: "서울숲 산책 후 수플레 디저트와 감각적인 저녁 식사",
    station: "서울숲역 5번 출구",
    budget: "2인 약 10~14만 원",
    duration: "반나절 (5~6시간)",
    stops: [
      {
        id: "seongsu-1",
        step: "1",
        time: "오후 2시",
        cat: "공원 산책",
        name: "서울숲공원",
        addr: "서울특별시 성동구 뚝섬로 273",
        lat: 37.544388,
        lng: 127.037442,
        rating: "4.6 (11,134)",
        hours: "24시간 개방",
        phone: "+82 2-460-2905",
        desc: "맑은 날 느긋하게 걷기 좋은 서울 대표 공원. 골목길 상점 구경 동선이 자연스럽게 이어져요.",
        url: "https://maps.google.com/?cid=15968524466520016538&g_mp=Cidnb29nbGUubWFwcy5wbGFjZXMudjEuUGxhY2VzLlNlYXJjaFRleHQQAhgEIAA"
      },
      {
        id: "seongsu-2",
        step: "2",
        time: "오후 3시 반",
        cat: "디저트 카페",
        name: "5TO7 성수본점",
        addr: "서울특별시 성동구 서울숲2길 44-13",
        lat: 37.546084,
        lng: 127.043323,
        rating: "4.8 (1,101)",
        hours: "매일 12:00 – 21:00",
        phone: "+82 70-4127-7616",
        desc: "부드러운 수플레 팬케이크로 유명한 서울숲 카페. 사진도 예쁘게 나와서 만족도가 높아요.",
        url: "https://maps.google.com/?cid=14170008591868291551&g_mp=Cidnb29nbGUubWFwcy5wbGFjZXMudjEuUGxhY2VzLlNlYXJjaFRleHQQAhgEIAA"
      },
      {
        id: "seongsu-3",
        step: "3",
        time: "오후 6시 반",
        cat: "저녁·다이닝",
        name: "희릿",
        addr: "서울특별시 성동구 왕십리로2길 34 1층",
        lat: 37.542603,
        lng: 127.048590,
        rating: "4.8 (198)",
        hours: "평일 11:30–23:00 · 주말 12:00–23:00",
        phone: "+82 2-466-9793",
        desc: "서울숲에서 성수역 방향으로 내려오며 들르기 좋은 차분한 분위기의 양식·와인 다이닝이에요.",
        url: "https://maps.google.com/?cid=10751018725253516707&g_mp=Cidnb29nbGUubWFwcy5wbGFjZXMudjEuUGxhY2VzLlNlYXJjaFRleHQQAhgEIAA"
      }
    ]
  },
  {
    id: "yeonnam",
    name: "연남동",
    short: "연남동",
    color: "#3A5A8C",
    vibe: "경의선숲길 걸으며 푸딩·구움과자, 아늑한 2층 양식당까지",
    station: "홍대입구역 3번 출구",
    budget: "2인 약 8~12만 원",
    duration: "반나절 (4~5시간)",
    stops: [
      {
        id: "yeonnam-1",
        step: "1",
        time: "오후 2시",
        cat: "숲길 산책",
        name: "경의선숲길",
        addr: "서울특별시 마포구 연남동 375",
        lat: 37.561952,
        lng: 126.922832,
        rating: "4.6 (464)",
        hours: "24시간 개방",
        phone: "",
        desc: "홍대입구 3번 출구에서 바로 이어지는 산책길. 소품샵과 골목으로 빠지기 딱 좋아요.",
        url: "https://maps.google.com/?cid=12570917643682008880&g_mp=Cidnb29nbGUubWFwcy5wbGFjZXMudjEuUGxhY2VzLlNlYXJjaFRleHQQAhgEIAA"
      },
      {
        id: "yeonnam-2",
        step: "2",
        time: "오후 3시",
        cat: "디저트 카페",
        name: "코코로카라 kokorokara",
        addr: "서울특별시 마포구 연남동 1길 41",
        lat: 37.559814,
        lng: 126.920928,
        rating: "4.8 (1,055)",
        hours: "매일 11:30 – 21:00",
        phone: "",
        desc: "다양한 맛의 수제 푸딩과 구움과자로 유명한 곳. 포장해서 숲길 벤치에 앉아 먹어도 좋아요.",
        url: "https://maps.google.com/?cid=12091946604788716430&g_mp=Cidnb29nbGUubWFwcy5wbGFjZXMudjEuUGxhY2VzLlNlYXJjaFRleHQQAhgEIAA"
      },
      {
        id: "yeonnam-3",
        step: "3",
        time: "오후 6시",
        cat: "저녁·양식",
        name: "양식구옥",
        addr: "서울특별시 마포구 연남동 390 25번지 2층",
        lat: 37.561729,
        lng: 126.925566,
        rating: "4.9 (192)",
        hours: "매일 11:30 – 22:00",
        phone: "+82 70-7537-3171",
        desc: "옛 주택 감성을 살린 2층 양식당. 연남동 골목 분위기와 잘 어울려 기념일 저녁으로도 좋아요.",
        url: "https://maps.google.com/?cid=15174372855967600169&g_mp=Cidnb29nbGUubWFwcy5wbGFjZXMudjEuUGxhY2VzLlNlYXJjaFRleHQQAhgEIAA"
      }
    ]
  },
  {
    id: "euljiro",
    name: "을지로",
    short: "을지로",
    color: "#6E3552",
    vibe: "낮에는 미술관 전시, 밤에는 조명 은은한 을지로 3층 와인바",
    station: "시청역 · 을지로3가역",
    budget: "2인 약 9~13만 원",
    duration: "반나절 (5시간)",
    stops: [
      {
        id: "euljiro-1",
        step: "1",
        time: "오후 2시",
        cat: "전시·산책",
        name: "서울시립미술관",
        addr: "서울특별시 중구 덕수궁길 61",
        lat: 37.564063,
        lng: 126.973813,
        rating: "4.6 (2,284)",
        hours: "화–목 10:00–20:00 · 금 10:00–21:00 · 주말 10:00–19:00 (월 휴무)",
        phone: "+82 2-2124-8800",
        desc: "덕수궁 돌담길 따라 걸어 들어가는 무료 전시 공간. 비 오거나 추운 날 실내 데이트로 최고예요.",
        url: "https://maps.google.com/?cid=7260393692713909679&g_mp=Cidnb29nbGUubWFwcy5wbGFjZXMudjEuUGxhY2VzLlNlYXJjaFRleHQQAhgEIAA"
      },
      {
        id: "euljiro-2",
        step: "2",
        time: "오후 4시",
        cat: "카페",
        name: "콘웨이커피 을지로점",
        addr: "서울특별시 중구 마른내로 8-1 1-2F",
        lat: 37.564536,
        lng: 126.988810,
        rating: "4.9 (76)",
        hours: "평일 08:00–22:00 · 주말 10:00–22:00",
        phone: "+82 70-8211-3439",
        desc: "1~2층 좌석이 넉넉하고 커피 맛 평이 좋은 을지로 카페. 저녁 먹기 전 쉬어 가기 알맞아요.",
        url: "https://maps.google.com/?cid=12334333049180649863&g_mp=Cidnb29nbGUubWFwcy5wbGFjZXMudjEuUGxhY2VzLlNlYXJjaFRleHQQAhgEIAA"
      },
      {
        id: "euljiro-3",
        step: "3",
        time: "오후 6시 반",
        cat: "와인바",
        name: "친앤노즈 chin&nose",
        addr: "서울특별시 중구 을지로 122 3F",
        lat: 37.566093,
        lng: 126.991466,
        rating: "5.0 (140)",
        hours: "월–목 17:00–24:00 · 금–토 17:00–01:00 (일 휴무)",
        phone: "+82 10-3824-2507",
        desc: "을지로3가 3층에 숨어 있는 감성 와인바. 일요일은 휴무니 방문 전 요일만 꼭 챙기세요.",
        url: "https://maps.google.com/?cid=13458694735531173833&g_mp=Cidnb29nbGUubWFwcy5wbGFjZXMudjEuUGxhY2VzLlNlYXJjaFRleHQQAhgEIAA"
      }
    ]
  },
  {
    id: "seochon",
    name: "서촌·안국",
    short: "서촌·안국",
    color: "#A6711C",
    vibe: "현대미술관 전시 관람 후 한옥 골목 베이커리와 조용한 저녁",
    station: "안국역 · 경복궁역",
    budget: "2인 약 10~15만 원",
    duration: "반나절 (5~6시간)",
    stops: [
      {
        id: "seochon-1",
        step: "1",
        time: "오후 1시 반",
        cat: "미술관 전시",
        name: "국립현대미술관 서울",
        addr: "서울특별시 종로구 삼청로 30",
        lat: 37.578833,
        lng: 126.980428,
        rating: "4.7 (4,540)",
        hours: "수·토 10:00–21:00 · 그 외 10:00–18:00",
        phone: "+82 2-3701-9500",
        desc: "수·토요일엔 밤 9시까지 야간 개장해요. 넓은 건축 공간과 중정만 걸어도 기분이 환기돼요.",
        url: "https://maps.google.com/?cid=18118236120373634053&g_mp=Cidnb29nbGUubWFwcy5wbGFjZXMudjEuUGxhY2VzLlNlYXJjaFRleHQQAhgEIAA"
      },
      {
        id: "seochon-2",
        step: "2",
        time: "오후 3시 반",
        cat: "베이커리·카페",
        name: "레스피레베이커리",
        addr: "서울특별시 종로구 효자로13길 40-7",
        lat: 37.582761,
        lng: 126.972135,
        rating: "4.9 (546)",
        hours: "평일 08:30–18:00 · 주말 09:00–19:00",
        phone: "",
        desc: "서촌 골목 안쪽의 아늑한 베이커리 브런치 카페. 경복궁 돌담 따라 걸어 이동하기 좋아요.",
        url: "https://maps.google.com/?cid=6302586033980394942&g_mp=Cidnb29nbGUubWFwcy5wbGFjZXMudjEuUGxhY2VzLlNlYXJjaFRleHQQAhgEIAA"
      },
      {
        id: "seochon-3",
        step: "3",
        time: "오후 6시",
        cat: "저녁·다이닝",
        name: "틴서울 tiiin seoul",
        addr: "서울특별시 종로구 체부동 133",
        lat: 37.577636,
        lng: 126.971072,
        rating: "5.0 (264)",
        hours: "매일 11:30 – 21:50",
        phone: "+82 10-2484-1206",
        desc: "구글 평점 5.0을 유지 중인 체부동 인기 레스토랑. 조용하고 특별한 저녁 코스로 딱이에요.",
        url: "https://maps.google.com/?cid=4323095683613417712&g_mp=Cidnb29nbGUubWFwcy5wbGFjZXMudjEuUGxhY2VzLlNlYXJjaFRleHQQAhgEIAA"
      }
    ]
  }
];

/* ----- 자동 추천 코스: 한 지역의 OSM 후보로 세 단계 조합 ----- */
const COURSE_STAGES = ['관광지·명소', '카페·디저트', '맛집·술집'];
const COURSE_RAD = 2500, SIGHT_RAD = 5000, COURSE_CRITERIA = 6;
const COURSE_COLOR = '#285cb8';
const courseHash = text => {
  let h = 2166136261;
  for (const c of String(text)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
};
const validRegion = r => r && typeof r.name === 'string' && Number.isFinite(r.lat) && Number.isFinite(r.lon) && Math.abs(r.lat) <= 90 && Math.abs(r.lon) <= 180;
function courseRegion(r, oldId) {
  return { name: String(r.name).slice(0, 80), lat: Number(r.lat), lon: Number(r.lon),
    id: oldId || ('r_' + courseHash(r.lat.toFixed(3) + ',' + r.lon.toFixed(3))) };
}
const courseRegions = new Map();
PRESETS.forEach(r => { const p = courseRegion(r); courseRegions.set(p.id, p); });
// 기존 큐레이션 ID는 유지하여 찜/메모/방문 기록을 잃지 않음.
AREAS.forEach(a => {
  const p = courseRegion({ name: a.name, lat: a.stops[0].lat, lon: a.stops[0].lng }, a.id);
  courseRegions.set(p.id, p);
});
const courseDoc = id => data.courseState[id] || {};
const isAreaFav = id => !!courseDoc('area_' + id).fav;
const areaMemoText = id => String(courseDoc('area_' + id).memo || '');
const isStopDone = id => !!courseDoc('stop_' + id).done;
const autoId = id => 'auto_' + id;
const getAuto = id => {
  const remote = courseDoc(autoId(id));
  const pending = cs.pending[autoId(id)];
  return pending && (pending.updatedAt || 0) >= (remote.updatedAt || 0) ? pending : remote;
};
const cs = {
  area: '', stop: '', route: 0, favOnly: false, status: 'idle', note: '', seq: 0, pools: new Map(),
  pending: LS.get('cc.coursePending', {}) || {}, memoTimer: 0, memoDraft: null,
  map: null, layer: null, pins: {}, pinsArea: '', mapSeq: 0, fittedArea: '',
};
function allCourseRegions() {
  Object.values(data.courseState).concat(Object.values(cs.pending)).forEach(d => {
    if (d && typeof d.regionSlug === 'string' && validRegion(d.region) &&
        /^[a-z0-9_-]+$/.test(d.regionSlug)) {
      courseRegions.set(d.regionSlug, { ...d.region, id: d.regionSlug });
    }
  });
  return [...courseRegions.values()];
}
const currentRegion = () => courseRegions.get(cs.area);
function currentRoutes() {
  const doc = getAuto(cs.area), routes = doc.routes;
  // 이전 동네 공원 기준으로 만들어진 캐시는 새 관광지 기준으로 다시 생성.
  if (doc.criteriaVersion !== COURSE_CRITERIA) return [];
  return Array.isArray(routes) ? routes.filter(r => r && Array.isArray(r.stops) && r.stops.length === 3 &&
    r.stops.every(s => s && typeof s.id === 'string' && Number.isFinite(s.lat) && Number.isFinite(s.lng))) : [];
}
function areaById(id) {
  const region = courseRegions.get(id);
  if (!region) return null;
  const saved = getAuto(id).routes;
  const routes = id === cs.area ? currentRoutes() : (Array.isArray(saved) ? saved : []);
  const r = routes[Math.min(cs.route, Math.max(0, routes.length - 1))];
  return { ...region, short: region.name, color: COURSE_COLOR, stops: r ? r.stops : [] };
}
const stopInArea = (area, id) => area && (area.stops.find(s => s.id === id) || area.stops[0]);
function persistAuto(region, routes, locks) {
  const id = autoId(region.id);
  const doc = { id, regionSlug: region.id, region: { name: region.name, lat: region.lat, lon: region.lon },
    routes, locks, criteriaVersion: COURSE_CRITERIA, updatedAt: Date.now() };
  if (cloud.on && !cloud.ready) {
    cs.pending[id] = doc; LS.set('cc.coursePending', cs.pending);
  } else {
    delete cs.pending[id]; LS.set('cc.coursePending', cs.pending);
    putDoc('courseState', doc);
  }
}
function flushAutoPending() {
  if (cloud.on && !cloud.ready) return;
  for (const [id, doc] of Object.entries(cs.pending)) {
    delete cs.pending[id];
    if ((courseDoc(id).updatedAt || 0) <= doc.updatedAt) putDoc('courseState', doc);
  }
  LS.set('cc.coursePending', cs.pending);
}
// 일반 동네 공원, 놀이터, 주소명 등은 관광 후보에서 제외한다.
const SIGHT_PARK_NAME = /서울숲|경의선숲길|수목원|식물원|호수공원|생태공원|역사공원|국립공원|도립공원|국가정원|올림픽공원|한강공원|남산공원|월드컵공원|부산시민공원|대공원|botanical|arboretum|national park/i;
function sightNameOK(name) {
  return !!name && !/어린이공원|놀이터|근린공원|소공원|쌈지공원|쉼터|광장공원|주민공원|아파트|빌라|주차장|SGI|왕국회관|기도원|포교|선교회|playground|neighbou?rhood park/i.test(name)
    && !/^(생태공원|호수공원|역사공원|공원|정원|문화회관|아트홀|전망대|갤러리|박물관|미술관)$/i.test(name)
    && !/^\s*\d/.test(name) && !/\d+\s*[-–]\s*\d+\s*(?:번지)?\s*$/.test(name);
}
function touristType(tags) {
  const name = String(tags['name:ko'] || tags.name || '').trim();
  if (!sightNameOK(name) || /^(playground|pitch|fitness_station|sports_centre|dog_park)$/.test(tags.leisure || '') ||
      /^(private|no)$/.test(tags.access || '')) return '';
  // 명소 성격을 명확히 하는 OSM 태그를 우선. 주소가 이름인 항목은 제외.
  const tourism = tags.tourism || '', historic = tags.historic || '';
  if ((tags.leisure === 'park' || /공원\s*$/.test(name)) && !SIGHT_PARK_NAME.test(name)) return '';
  if (/^(museum|gallery|viewpoint|zoo|aquarium|theme_park|attraction)$/.test(tourism)) return KIND[tourism] || '관광 명소';
  if (/^(castle|monument|ruins|archaeological_site)$/.test(historic)) return '역사·문화 명소';
  if (/^(beach|waterfall)$/.test(tags.natural || '')) return '자연 명소';
  if (/^(park|garden|nature_reserve)$/.test(tags.leisure || '') && SIGHT_PARK_NAME.test(name)) return '대표 산책 명소';
  if (/^(arts_centre|theatre)$/.test(tags.amenity || '') && /아트홀|미술관|박물관|갤러리|전시관|공연장|예술회관|예술의전당|문화예술|art hall|theat(re|er)|gallery|concert/i.test(name)) return '공연·전시 공간';
  return '';
}
function stageFor(tags) {
  if (/^(cafe|ice_cream)$/.test(tags.amenity || '') || /^(bakery|pastry|confectionery|chocolate)$/.test(tags.shop || '')) return 1;
  if (/^(restaurant|bar|pub|biergarten)$/.test(tags.amenity || '')) return 2;
  return touristType(tags) ? 0 : -1;
}
const normalName = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
// 데이트 코스에만 적용. 장소 찾기의 전체 결과는 그대로 유지.
const DATE_CHAINS = /스타벅스|starbucks|메가(?:mgc)?커피|메가엠지씨|megacoffee|megamgc|컴포즈|composecoffee|빽다방|paiks?coffee|이디야|ediya|투썸플레이스|투썸|atwosomeplace|할리스|hollys|탐앤탐스|tomntoms|더벤티|theventi|텐퍼센트|tenpercentcoffee|매머드커피|매머드익스프레스|mammothcoffee|커피베이|coffeebay|커피빈|thecoffeebean|공차|gongcha|쥬씨|juicycoffee|요거프레소|yogerpresso|카페베네|caffebene|바나프레소|banapresso|카페봄봄|더리터|theliter|감성커피|커피에반하다|하삼동커피|읍천리382|폴바셋|paulbassett|블루보틀|bluebottle|파리바게뜨|파리바게트|parisbaguette|뚜레쥬르|뚜레주르|touslesjours|던킨|dunkin|배스킨라빈스|베스킨라빈스|baskinrobbins|크리스피크림|krispykreme|맥도날드|mcdonald|버거킹|burgerking|롯데리아|lotteria|맘스터치|momstouch|서브웨이|써브웨이|subway|김밥천국|김밥나라|김가네|역전할머니맥주|새마을식당|홍루이젠|고봉민|본죽|본도시락|한솥|봉구스|홍콩반점|역전우동|새마을식당|미정국수|백다방|명륜진사갈비|엽기떡볶이|신전떡볶이|죠스떡볶이|고피자|피자스쿨|도미노피자|피자헛|bbq치킨|비비큐|bhc치킨|교촌치킨|굽네치킨|노랑통닭|아웃백|outback|빕스|vips|애슐리|ashley|쿠우쿠우|샤브올데이|두끼|보드람치킨|kfc|gs25|cu편의점|세븐일레븐|ministop/iu;
const DATE_GENERIC = /^(카페|커피숍|커피|디저트|베이커리|빵집|식당|음식점|분식|김밥|술집|호프|restaurant|cafe|coffee|bakery|bar|pub)$/i;
function dateVenueOK(name, tags = {}) {
  const n = String(name || '').trim();
  const branded = [n, tags.brand, tags.operator, tags.network].filter(Boolean).map(normalName).join(' ');
  return !!n && !DATE_GENERIC.test(n) && !DATE_CHAINS.test(branded)
    && !/^(private|no)$/.test(tags.access || '') && tags.dine_in !== 'no' && tags.takeaway !== 'only'
    && !/^(yes|permanently_closed)$/.test(tags.disused || tags.abandoned || tags.closed || '')
    && !/^(closed|disused|abandoned)$/.test(tags.amenity || '');
}
function dateVenueFeatures(t, stage) {
  const details = [t.cuisine,t.speciality,t.description,t['description:ko'],t.name,t['name:ko']].filter(Boolean).join(' ');
  const reasons = [];
  if (stage === 1 && /specialty|speciality|dessert|cake|pastry|bakery|brunch|roastery|스페셜티|로스터리|수제|디저트|베이커리|브런치|케이크|푸딩|한옥/i.test(details + ' ' + (t.shop || ''))) reasons.push('디저트·브런치·특화 카페');
  if (stage === 2 && /wine|cocktail|fine.dining|italian|french|bistro|steak|seafood|sushi|와인|칵테일|다이닝|비스트로|양식|파스타|스테이크|오마카세/i.test(details)) reasons.push('특색 있는 식사·주류');
  if (t.outdoor_seating === 'yes' || t['seating:outdoor'] === 'yes') reasons.push('야외 좌석 등록');
  if (/terrace|rooftop|lake.view|sea.view|garden|테라스|루프탑|정원|한옥|바다뷰|리버뷰/i.test(details)) reasons.push('공간 특색 단서');
  if (t['contact:instagram'] || t.instagram) reasons.push('인스타그램 정보 등록');
  return reasons;
}
// 리뷰는 네이버 방문자 리뷰와 카카오 리뷰를 따로 표시한다. 스냅샷의 날짜와 출처가
// 확인된 수치만 점수에 쓰며, API 미연동 지역을 인기순이라고 표시하지 않는다.
const CAFE_REVIEW_MAX_AGE = 90, CAFE_SNS_MAX_AGE = 30;
function recentCafeDate(date, maxAge, now = Date.now()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return false;
  const age = (now - Date.parse(date + 'T00:00:00+09:00')) / 86400000;
  return Number.isFinite(age) && age >= 0 && age <= maxAge;
}
function cafeReview(s, now = Date.now()) {
  const e = s?.cafeEvidence || {};
  const n = e.naver, k = e.kakao;
  const valid = (v, count) => v && Number.isInteger(count) && count >= 0 && safeWeb(v.source) &&
    recentCafeDate(v.date, CAFE_REVIEW_MAX_AGE, now);
  // 서로 다른 서비스의 리뷰 수는 더하지 않는다.
  return { naver: valid(n, n?.visitor) ? n : null, kakao: valid(k, k?.reviews) ? k : null,
    sns: e.sns && safeWeb(e.sns.source) && recentCafeDate(e.sns.date, CAFE_SNS_MAX_AGE, now) ? e.sns : null };
}
function cafeTier(s) {
  const e = cafeReview(s);
  return e.naver || e.kakao ? 2 : e.sns ? 1 : 0;
}
function cafeWeight(s) {
  const e = cafeReview(s);
  // 리뷰 수가 많을수록 추첨 확률을 높이되 플랫폼별 숫자 중 큰 값만 사용한다. 블로그 리뷰는 더하지 않는다.
  const count = Math.max(e.naver?.visitor ?? 0, e.kakao?.reviews ?? 0);
  return 1 + Math.sqrt(Math.max(0, count)) * (e.sns ? 1.12 : 1);
}
let cafeSignalsPromise = null;
async function loadCafeSignals() {
  if (!cafeSignalsPromise) cafeSignalsPromise = (async () => {
    try {
      const res = await fetchT('./cafe-signals.json', { cache: 'no-cache' }, 6000);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const j = await res.json();
      if (!Array.isArray(j.records)) throw new Error('invalid cafe data');
      return j.records;
    } catch(e) { cafeSignalsPromise = null; return []; }
  })();
  return cafeSignalsPromise;
}
function addCafeSignals(pool, records, region) {
  for (const p of records) {
    if (!p || !dateVenueOK(p.name) || !Number.isFinite(p.lat) || !Number.isFinite(p.lng) ||
      haversine(region.lat, region.lon, p.lat, p.lng) > COURSE_RAD) continue;
    const match = pool[1].find(s => samePlace(s, { id: p.id, name:p.name, lat:p.lat, lng:p.lng }));
    const s = makeCourseStop({ ...p, kind:'카페·디저트', hours: match?.hours, phone: match?.phone }, 1, match?.id || p.id, '공개 리뷰 자료');
    if (!s) continue;
    s.cafeEvidence = { ...(p.naver ? {naver:p.naver} : {}), ...(p.kakao ? {kakao:p.kakao} : {}), ...(p.sns ? {sns:p.sns} : {}) };
    // 오래된 자료로 인기 배지를 달지 않는다. 장소 자체도 기존 지도 후보에 있을 때만 유지.
    if (!cafeTier(s)) continue;
    s.desc = String(p.detail || '데이트 카페 후보').slice(0, 100) + ' · 실제 운영은 방문 전 확인';
    if (match) pool[1] = pool[1].filter(x => !samePlace(x,match));
    pool[1].unshift(s);
  }
}
const cachedDateOK = s => !!s && dateVenueOK(s.name);
const dateQuality = s => s.source === '기존 큐레이션' ? 3300 :
  s.source === '미쉐린' ? 3500 : Math.min(2500, (Array.isArray(s.dateFeatures) ? s.dateFeatures.length : 0) * 850);
function samePlace(a, b) {
  return a.id === b.id || (normalName(a.name) === normalName(b.name) &&
    haversine(a.lat, a.lng, b.lat, b.lng) < 150);
}
function existingStopId(name, lat, lng, fallback) {
  const found = AREAS.flatMap(a => a.stops).find(s => samePlace(s, { id: fallback, name, lat, lng }));
  return found ? found.id : fallback;
}
function makeCourseStop(p, stage, id, source) {
  const name = String(p.name || '').trim().slice(0, 80), lat = Number(p.lat), lng = Number(p.lon ?? p.lng);
  if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const stopId = existingStopId(name, lat, lng, id);
  const kind = String(p.kind || COURSE_STAGES[stage]).slice(0, 60);
  return { id: stopId, step: String(stage + 1), time: ['1차','2차','3차'][stage], cat: kind,
    name, lat, lng, addr: String(p.addr || '지도에서 위치 확인').slice(0, 140),
    hours: String(p.hours || '방문 전 확인').slice(0, 100), phone: String(p.phone || '').slice(0, 40),
    rating: '', desc: source === '미쉐린' ? '미쉐린 가이드 수록 후보 · 영업 여부는 방문 전 확인' : '지도에 등록된 ' + kind + ' · 운영 여부는 방문 전 확인',
    source, sightEligible: stage === 0 && p.sightEligible === true, url: 'https://www.google.com/maps/search/?api=1&query=' + enc(name + ' ' + lat + ',' + lng) };
}
function osmCourseStop(e, region) {
  const t = e.tags || {}, stage = stageFor(t);
  const lat = Number(e.lat ?? e.center?.lat), lon = Number(e.lon ?? e.center?.lon);
  if (stage < 0 || !Number.isFinite(lat) || !Number.isFinite(lon) || haversine(region.lat, region.lon, lat, lon) > (stage === 0 ? SIGHT_RAD : COURSE_RAD)) return null;
  if (stage > 0 && !dateVenueOK(t['name:ko'] || t.name, t)) return null;
  const kind = stage === 0 ? touristType(t) : (KIND[t.amenity] || KIND[t.shop] || COURSE_STAGES[stage]);
  const addr = [t['addr:city'], t['addr:district'], t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' ');
  const s = makeCourseStop({ name: t['name:ko'] || t.name, lat, lon, kind, addr,
    hours: t.opening_hours, phone: t.phone || t['contact:phone'], sightEligible: stage === 0 }, stage, 'osm-' + e.type + '-' + e.id, 'OpenStreetMap');
  if (s && stage > 0) {
    s.dateFeatures = dateVenueFeatures(t, stage);
    if (s.dateFeatures.length) s.desc = s.dateFeatures.join(' · ') + ' (지도 등록 정보). 최근 분위기·후기는 아래에서 확인해 주세요.';
    else s.desc = '개성 있는 데이트 장소 후보 · 사진과 최근 후기를 확인해 보세요.';
  }
  return s ? { stage, stop: s } : null;
}
function uniquePool(list) {
  const result = [];
  list.forEach(s => { if (s && !result.some(x => samePlace(x, s))) result.push(s); });
  return result;
}
async function loadCoursePool(region) {
  if (cs.pools.has(region.id)) return cs.pools.get(region.id);
  const cafeData = loadCafeSignals();
  // Nominatim은 직접 지역 검색에만 사용. 반경 POI는 한 번의 Overpass 검색으로 모음.
  const around = '(around:' + COURSE_RAD + ',' + region.lat + ',' + region.lon + ')';
  const sightAround = '(around:' + SIGHT_RAD + ',' + region.lat + ',' + region.lon + ')';
  const query = '[out:json][timeout:22];(' +
    'nwr' + sightAround + '["name"]["tourism"~"^(attraction|museum|gallery|viewpoint|zoo|aquarium|theme_park)$"];' +
    'nwr' + sightAround + '["name"~"서울숲|경의선숲길|수목원|식물원|호수공원|생태공원|역사공원|국립공원|도립공원|국가정원|올림픽공원|한강공원|남산공원|월드컵공원|부산시민공원|대공원|botanical|arboretum|national park",i]["leisure"~"^(park|garden|nature_reserve)$"];' +
    'nwr' + sightAround + '["name"]["historic"~"^(monument|castle|ruins|archaeological_site)$"];' +
    'nwr' + sightAround + '["name"]["natural"~"^(beach|waterfall)$"];' +
    'nwr' + sightAround + '["name"]["amenity"~"^(arts_centre|theatre)$"];' +
    'nwr' + around + '["name"]["amenity"~"^(cafe|ice_cream|restaurant|bar|pub|biergarten)$"];' +
    'nwr' + around + '["name"]["shop"~"^(bakery|pastry|confectionery|chocolate)$"];);out center;';
  const pool = [[], [], []];
  let osmOK = false;
  try {
    const res = await fetchT('https://overpass-api.de/api/interpreter?data=' + enc(query), {}, 28000);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const j = await res.json();
    if (!Array.isArray(j.elements) || j.remark) throw new Error('Overpass incomplete');
    j.elements.forEach(e => { const p = osmCourseStop(e, region); if (p) pool[p.stage].push(p.stop); });
    osmOK = true;
  } catch (e) { /* 연결 실패 시 기존 코스 및 검증된 큐레이션만 활용 */ }
  if (nearCity(region)) {
    try {
      const m = (await loadMichelin()).map(x => michPlace(x, region)).filter(x => x && x.dist <= COURSE_RAD);
      const ms = m.filter(p => dateVenueOK(p.name)).map(p => makeCourseStop(p, 2, 'mich-' + courseHash(p.name + p.lat.toFixed(4) + p.lon.toFixed(4)), '미쉐린'));
      // 미쉐린 후보를 먼저 넣어 OSM과 중복될 때 출처를 보존한다.
      pool[2] = ms.concat(pool[2]);
    } catch (e) { /* 부가 후보가 없더라도 OSM은 유지 */ }
  }
  // 가까운 기존 5개 코스의 장소는 큐레이션 후보이자 기존 방문 ID의 연결점.
  AREAS.forEach(a => a.stops.forEach((s, i) => {
    // 5개 수동 코스 중 문래근린공원은 제외, 대표 명소 4곳만 1차 후보로 유지.
    const isSight = i === 0 && ['seongsu-1','yeonnam-1','euljiro-1','seochon-1'].includes(s.id);
    if ((i !== 0 || isSight) && haversine(region.lat, region.lon, s.lat, s.lng) <= (i === 0 ? SIGHT_RAD : COURSE_RAD)) {
      const cur = makeCourseStop({ ...s, lon: s.lng, kind: isSight ? '대표 관광·산책 명소' : s.cat, hours: '', sightEligible: isSight }, i, s.id, '기존 큐레이션');
      if (cur && (i === 0 || cachedDateOK(cur))) {
        if (i > 0) cur.desc = '기존 데이트 큐레이션 · 특색 있는 카페/식당 후보. 최신 사진과 후기는 방문 전 확인해 주세요.';
        pool[i].unshift(cur);
      }
    }
  }));
  addCafeSignals(pool, await cafeData, region);
  const savedRoutes = getAuto(region.id).routes;
  const previous = Array.isArray(savedRoutes) ? savedRoutes : [];
  previous.forEach(r => (r && Array.isArray(r.stops) ? r.stops : []).forEach((s, i) => { if (s && i < 3 && (i === 0 ? cachedSightOK(s) : cachedDateOK(s))) pool[i].push(s); }));
  const result = { pool: pool.map((list, i) => uniquePool(list).sort((a,b) =>
    (i === 1 ? cafeTier(b) - cafeTier(a) || cafeWeight(b) - cafeWeight(a) : 0) ||
    (i > 0 ? dateQuality(b) - dateQuality(a) : 0) ||
    haversine(region.lat, region.lon, a.lat, a.lng) - haversine(region.lat, region.lon, b.lat, b.lng)).slice(0, 24)),
    osmOK };
  if (osmOK) cs.pools.set(region.id, result);
  return result;
}
const routeKey = r => r.stops.map(s => s.id).join('|');
const cachedSightOK = s => !!s && s.sightEligible === true && sightNameOK(s.name) &&
  (s.cat !== '공연·전시 공간' || /아트홀|미술관|박물관|갤러리|전시관|공연장|예술회관|예술의전당|문화예술|art hall|theat(re|er)|gallery|concert/i.test(s.name));
function buildAutoRoutes(pool, locks = {}, previous = null, randomize = false) {
  const stages = pool.map((list, i) => locks[i] ? [locks[i]] : uniquePool(i === 0 ? list.filter(cachedSightOK) : list.filter(cachedDateOK)));
  if (stages.some(l => !l.length)) return [];
  // 카페별로 한 번만 가중 랜덤 순번을 정한다. 조합 수가 많다고 특정 카페가
  // 과도하게 당첨되지는 않으며 같은 지역 내에서 리뷰 상위 후보의 확률이 높다.
  const cafeLottery = new Map(stages[1].map(s => [s.id, -Math.log(Math.max(1e-12, Math.random())) / cafeWeight(s)]));
  const candidates = [];
  for (const a of stages[0]) for (const b of stages[1]) for (const c of stages[2]) {
    if (samePlace(a,b) || samePlace(a,c) || samePlace(b,c)) continue;
    const stops = [a,b,c];
    const dist = haversine(a.lat,a.lng,b.lat,b.lng) + haversine(b.lat,b.lng,c.lat,c.lng);
    const qualityPenalty = a.cat === '관광 명소' || a.cat === '명소' ? 600 : a.cat === '공연·전시 공간' ? 300 : 0;
    const changed = previous ? stops.filter((s,i) => !locks[i] && !samePlace(s, previous.stops[i])).length : 0;
    candidates.push({ stops, dist, changed, score: dist + qualityPenalty - dateQuality(b) - dateQuality(c) + (randomize ? Math.random()*1200 : 0) });
  }
  candidates.sort((a,b) => (randomize ? b.changed-a.changed : 0) || a.score-b.score);
  const result = [], used = [new Set(),new Set(),new Set()];
  const seen = new Set();
  for (let i = 0; i < 5; i++) {
    const eligible = candidates.filter(r => !seen.has(routeKey(r)));
    if (!eligible.length) break;
    // 첫 코스는 거리/변경 수 우선, 이후 새로운 장소 조합을 최대한 보여준다.
    const diversity = r => r.stops.reduce((n,s,j) => n + (!locks[j] && !used[j].has(s.id) ? 1 : 0), 0);
    eligible.sort((a,b) => {
      const x = a.stops[1], y = b.stops[1];
      // 가능한 한 서로 다른 카페 5곳, 리뷰가 확인된 후보를 먼저 사용.
      const newCafe = s => !locks[1] && !used[1].has(s.id);
      const changedCafe = s => !locks[1] && previous && !samePlace(s,previous.stops[1]);
      return Number(newCafe(y))-Number(newCafe(x)) || cafeTier(y)-cafeTier(x) ||
        (randomize ? Number(!!changedCafe(y))-Number(!!changedCafe(x)) : 0) ||
        (cafeTier(x) || cafeTier(y) ? cafeLottery.get(x.id)-cafeLottery.get(y.id) : 0) ||
        (i ? diversity(b)-diversity(a) : 0) || (randomize ? b.changed-a.changed : 0) || a.score-b.score;
    });
    const pick = eligible[0];
    result.push({ stops: pick.stops, distance: Math.round(pick.dist) });
    seen.add(routeKey(pick)); pick.stops.forEach((s,j) => used[j].add(s.id));
  }
  return result;
}
function initializeCourse() {
  if (cs.area) return;
  allCourseRegions();
  const last = LS.get('cc.courseRegion', '');
  const known = courseRegions.get(last) || courseRegion(dv.region || PRESETS[0]);
  selectAutoRegion(known);
}
async function selectAutoRegion(region) {
  if (!validRegion(region)) return;
  flushMemo();
  const r = region.id ? region : courseRegion(region);
  courseRegions.set(r.id, r);
  cs.area = r.id; cs.route = 0; cs.stop = ''; cs.fittedArea = '';
  LS.set('cc.courseRegion', r.id);
  const seq = ++cs.seq;
  cs.status = currentRoutes().length ? 'ready' : 'loading'; cs.note = '';
  const input = $('#dc-region-input'); if (input) input.value = r.name;
  const msg = $('#dc-search-message'); if (msg) msg.textContent = '';
  renderCourse();
  if (currentRoutes().length) return; // 공유/로컬 캐시를 먼저 표시하고 재사용
  const result = await loadCoursePool(r);
  if (seq !== cs.seq || cs.area !== r.id) return;
  const prior = currentRoutes(); // 다른 기기에서 그 동안 저장했으면 덮어쓰지 않는다
  const locks = getAuto(r.id).locks || {};
  const routes = prior.length ? prior : buildAutoRoutes(result.pool, locks);
  cs.note = !result.osmOK ? '지도 검색 연결이 불안정해 저장된/큐레이션 후보만 사용했어요.' : '';
  cs.status = routes.length ? 'ready' : 'empty';
  if (!prior.length && routes.length) persistAuto(r, routes, locks);
  if (!routes.length && !result.osmOK) cs.note = '지도 검색에 실패했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.';
  renderCourse();
}
async function searchAutoRegion(value) {
  const q = String(value || '').trim().slice(0,80);
  if (!q) return toast('지역 이름을 입력해 주세요');
  const seq = ++cs.seq;
  const msg = $('#dc-search-message'); if (msg) msg.textContent = '지역 찾는 중…';
  try {
    const known = allCourseRegions().find(r => r.name === q);
    const r = known || await geocode(q);
    if (seq !== cs.seq) return;
    if (!r) { cs.status = currentRoutes().length ? 'ready' : 'empty'; renderCourse(); if (msg) msg.textContent = '지역을 찾지 못했어요. 구·동 또는 도시 이름을 확인해 주세요.'; return; }
    cs.favOnly = false;
    if (msg) msg.textContent = '';
    await selectAutoRegion(r);
  } catch (e) { if (seq === cs.seq) { cs.status = currentRoutes().length ? 'ready' : 'empty'; renderCourse(); if (msg) msg.textContent = '지역 검색 연결 실패 · 잠시 후 다시 시도해 주세요.'; } }
}
async function rerollCourse() {
  const r = currentRegion();
  if (!r || cs.status === 'loading') return;
  const prev = currentRoutes()[cs.route];
  const locks = getAuto(r.id).locks || {};
  if (Object.keys(locks).length === 3) return toast('세 장소가 모두 잠겨 있어요. 먼저 잠금을 하나 풀어 주세요.');
  const seq = ++cs.seq;
  cs.status = 'loading'; renderCourse();
  const result = await loadCoursePool(r);
  if (seq !== cs.seq || r.id !== cs.area) return;
  // 검색 중 상대방이 잠금을 변경했으면 최신 값 사용
  const latestLocks = getAuto(r.id).locks || {};
  const latest = currentRoutes()[cs.route] || prev;
  const routes = buildAutoRoutes(result.pool, latestLocks, latest, true);
  cs.status = routes.length || currentRoutes().length ? 'ready' : 'empty';
  cs.note = !result.osmOK ? '지도 검색 연결 실패 · 저장된/큐레이션 후보로 다시 조합했어요.' : '';
  if (routes.length) {
    cs.route = 0; cs.stop = ''; cs.fittedArea = '';
    persistAuto(r, routes, latestLocks);
    const changed = !latest || routeKey(routes[0]) !== routeKey(latest);
    toast(changed ? '현재 지역에서 새 코스를 골랐어요' : '다른 조합을 만들 후보가 부족해요');
  } else if (!currentRoutes().length) cs.note = '세 단계에 필요한 장소가 부족해요. 인근 지역을 검색해 보세요.';
  renderCourse();
}
function toggleCourseLock(index) {
  const r = currentRegion(), route = currentRoutes()[cs.route];
  if (!r || !route || ![0,1,2].includes(index) || cs.status === 'loading') return;
  const locks = { ...(getAuto(r.id).locks || {}) };
  const legacySightUnlocked = !!locks[index] && (index === 0 ? !cachedSightOK(locks[index]) : !cachedDateOK(locks[index]));
  if (locks[index]) delete locks[index]; else locks[index] = route.stops[index];
  // 잠금 직후에도 다른 탭에서 잠긴 장소가 바뀌지 않도록 전체 후보를 다시 조합한다.
  const pool = [[],[],[]];
  (cs.pools.get(r.id)?.pool || [[],[],[]]).forEach((a,i) => pool[i].push(...a));
  currentRoutes().forEach(a => a.stops.forEach((s,i) => pool[i].push(s)));
  route.stops.forEach((s,i) => pool[i].push(s));
  const others = buildAutoRoutes(pool, locks).filter(x => routeKey(x) !== routeKey(route));
  const routes = legacySightUnlocked ? buildAutoRoutes(pool, locks) : [{stops: route.stops, distance: route.distance || 0}, ...others].slice(0,5);
  cs.route = 0;
  persistAuto(r, routes, locks);
  if (legacySightUnlocked && !routes.length) { cs.status = 'ready'; rerollCourse(); } else renderCourse();
}

function applyDateMode() {
  const m = dv.mode === 'course' ? 'course' : 'place';
  const place = $('#date-place-pane'), course = $('#date-course-pane'), stats = $('#dc-stats');
  if (place) place.hidden = m !== 'place';
  if (course) course.hidden = m !== 'course';
  if (stats) stats.hidden = m !== 'course';
  document.querySelectorAll('.dc-switch [data-v]').forEach(b => {
    const on = b.dataset.v === m;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
}
function reenterPlacePane() {
  renderDateChips();
  if (dv.status === 'idle' || dv.status === 'error') loadPlaces();
  else requestAnimationFrame(() => renderMap());
  if (!dv.wx) loadWeather();
}
function setDateMode(mode) {
  const m = mode === 'course' ? 'course' : 'place';
  if (dv.mode === m) return;
  flushMemo();
  dv.mode = m;
  applyDateMode();
  if (!dv.built) return;
  if (m === 'course') { initializeCourse(); renderCourse(); }
  else reenterPlacePane();
}

function buildCoursePane() {
  const pane = $('#date-course-pane');
  if (!pane || pane.dataset.built) return;
  pane.dataset.built = '1';
  pane.innerHTML = `
    <form class="dc-region-form" data-form="dc-region-search">
      <label for="dc-region-input">어디에서 데이트할까요?</label>
      <div class="dc-region-row"><input id="dc-region-input" name="region" type="search" maxlength="80" placeholder="예: 오류동, 강릉, 교토" autocomplete="off" required>
      <button type="submit" class="dc-shuffle">검색</button></div>
      <p id="dc-search-message" role="status" class="dc-sub"></p>
    </form>
    <div class="dc-actionbar">
      <button type="button" class="dc-shuffle" data-action="dc-shuffle">🎲 랜덤 뽑기</button>
      <button type="button" class="dc-filter" id="dc-fav-filter" data-action="dc-fav-only" aria-pressed="false">♡ 찜만</button>
    </div>
    <div class="dc-tabs-wrap"><div class="dc-tabs" role="tablist" aria-label="지역 선택" id="dc-areas"></div></div>
    <div class="dc-empty" id="dc-empty" hidden>아직 찜한 지역이 없어요. 검색한 지역의 하트를 눌러 모아 두세요.</div>
    <div id="dc-body">
      <section class="dc-hero" id="dc-hero"></section>
      <section class="dc-route-picker" aria-label="추천 경로 비교">
        <h3>추천 경로</h3><p class="dc-sub" id="dc-course-status" role="status"></p>
        <div id="dc-routes" class="dc-routes" role="tablist" aria-label="추천 코스 선택"></div>
      </section>
      <div class="dc-stops" id="dc-stops"></div>
      <section class="dc-map-panel" id="dc-map-panel">
        <div class="dc-map-head">
          <h3 id="dc-map-title"></h3>
          <p class="dc-map-addr" id="dc-map-addr"></p>
          <p class="dc-map-hours" id="dc-map-hours"></p>
        </div>
        <div class="dc-map" id="dc-map"></div>
      </section>
      <section class="dc-memo" id="dc-memo-box">
        <label for="dc-memo" id="dc-memo-label">메모</label>
        <textarea id="dc-memo" maxlength="500" placeholder="예: 주말 3시에 만나기, 저녁 웨이팅 미리 확인하기"></textarea>
        <p class="dc-memo-hint">입력하면 둘 다 보이게 자동 저장돼요.</p>
      </section>
      <p class="dc-source">장소·좌표 © OpenStreetMap 기여자 · 미쉐린 목록(2026-11-09 기준) · 일부 기존 큐레이션<br>거리: 직선거리 합산(실제 도보 경로와 다름). 카페는 공개 리뷰 집계(시점별 자료)로 가중 추첨하며 SNS 최근 소개는 보조 자료입니다. 네이버·카카오 실시간 리뷰 API는 미연동 상태예요. 자료가 없는 지역은 지도 후보로 추천하며 최신 리뷰·영업 여부를 방문 전 확인해 주세요.</p>
    </div>`;
}

/* ----- courseState 문서 쓰기 -----
   couples/{room}/courseState/area_{areaId} : { id, areaId, fav, memo, updatedAt }
   couples/{room}/courseState/stop_{stopId} : { id, stopId, done, updatedAt }
   항목마다 문서가 달라서 한쪽이 별표를 눌러도 다른 쪽 메모·스탬프를 덮지 않는다. */
function toggleAreaFav(areaId) {
  const area = areaById(areaId);
  if (!area) return;
  const id = 'area_' + areaId;
  const cur = courseDoc(id);
  const draft = cs.memoDraft && cs.memoDraft.areaId === areaId ? cs.memoDraft.value.slice(0, 500) : null;
  const doc = Object.assign({}, cur, {
    id, areaId, fav: !cur.fav,
    memo: draft != null ? draft : String(cur.memo || ''),
  });
  if (putDoc('courseState', doc)) renderCourse();
}
function toggleStopDone(stopId) {
  if (!currentRoutes().some(a => a.stops.some(s => s.id === stopId))) return;
  const id = 'stop_' + stopId;
  const cur = courseDoc(id);
  const doc = Object.assign({}, cur, { id, stopId, done: !cur.done });
  if (putDoc('courseState', doc)) renderCourse();
}
function saveAreaMemo(areaId, memo) {
  const id = 'area_' + areaId;
  const cur = courseDoc(id);
  const text = String(memo || '').slice(0, 500);
  if (String(cur.memo || '') === text) return true;
  const doc = Object.assign({}, cur, { id, areaId, memo: text, fav: !!cur.fav });
  return putDoc('courseState', doc);
}
function flushMemo() {
  if (cs.memoTimer) { clearTimeout(cs.memoTimer); cs.memoTimer = 0; }
  const d = cs.memoDraft;
  if (!d) return;
  cs.memoDraft = null;
  if (!saveAreaMemo(d.areaId, d.value) && !cs.memoDraft) cs.memoDraft = d; // 연결 준비 중이면 초안 유지
}
function queueMemoSave(areaId, value) {
  cs.memoDraft = { areaId, value };
  if (cs.memoTimer) clearTimeout(cs.memoTimer);
  cs.memoTimer = setTimeout(() => {
    cs.memoTimer = 0;
    const d = cs.memoDraft;
    if (!d) return;
    cs.memoDraft = null;
    if (!saveAreaMemo(d.areaId, d.value) && !cs.memoDraft) cs.memoDraft = d;
  }, 600);
}

/* ----- 추천 코스 지도 (앱의 Leaflet 로더 재사용) ----- */
async function syncCourseMap(focus) {
  const box = $('#dc-map');
  const area = areaById(cs.area);
  const stop = stopInArea(area, cs.stop);
  if (!box || !area || !stop) return;
  const seq = ++cs.mapSeq;
  let L;
  try { L = await loadLeaflet(); } catch (e) {
    if (seq !== cs.mapSeq || !box.isConnected) return;
    box.classList.add('off');
    box.innerHTML = '<div class="map-off">지도를 불러오지 못했어요 · 인터넷 연결을 확인해 주세요</div>';
    cs.map = null; cs.layer = null; cs.pins = {}; cs.pinsArea = '';
    return;
  }
  if (seq !== cs.mapSeq || state.tab !== 'date' || dv.mode !== 'course' || !box.isConnected) return;
  if (!cs.map) {
    box.classList.remove('off');
    box.innerHTML = '';
    cs.map = L.map(box, { zoomControl: false, scrollWheelZoom: false, attributionControl: true }).setView([stop.lat, stop.lng], 15, { animate: false });
    L.control.zoom({ position: 'bottomright' }).addTo(cs.map);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
    }).addTo(cs.map);
    cs.map.attributionControl.setPrefix(false);
    cs.layer = L.layerGroup().addTo(cs.map);
    cs.pinsArea = ''; cs.fittedArea = '';
  }
  cs.map.invalidateSize();
  const pinKey = area.id + ':' + area.stops.map(s => s.id).join('|');
  if (cs.pinsArea !== pinKey) {
    cs.layer.clearLayers();
    cs.pins = {};
    area.stops.forEach(s => {
      const m = L.marker([s.lat, s.lng], {
        icon: L.divIcon({ className: 'dc-pin', html: `<b style="--pc:${area.color}"><span>${esc(s.step)}</span></b>`, iconSize: [28, 34], iconAnchor: [14, 34] }),
        title: s.name, riseOnHover: true,
      }).addTo(cs.layer);
      m.on('click', () => selectCourseStop(s.id, false));
      cs.pins[s.id] = m;
    });
    L.polyline(area.stops.map(s => [s.lat, s.lng]), { color: COURSE_COLOR, weight: 3, dashArray: '5 7', opacity: .75 }).addTo(cs.layer);
    cs.pinsArea = pinKey;
  }
  area.stops.forEach(s => {
    const m = cs.pins[s.id];
    if (!m) return;
    const on = s.id === stop.id;
    const el = m.getElement && m.getElement();
    if (el) el.classList.toggle('on', on);
    if (m.setZIndexOffset) m.setZIndexOffset(on ? 1000 : 0);
  });
  if (focus) {
    cs.map.setView([stop.lat, stop.lng], Math.max(cs.map.getZoom(), 17), { animate: !document.hidden });
    cs.fittedArea = pinKey;
  } else if (cs.fittedArea !== pinKey) {
    cs.map.fitBounds(area.stops.map(s => [s.lat, s.lng]), { padding: [32, 32], maxZoom: 16, animate: false });
    cs.fittedArea = pinKey;
  }
}
function selectCourseStop(id, focusMap) {
  const area = areaById(cs.area);
  if (!area || !area.stops.some(s => s.id === id)) return;
  cs.stop = id;
  renderCourse();
  if (focusMap) {
    syncCourseMap(true);
    const panel = $('#dc-map-panel');
    if (panel) panel.scrollIntoView({ behavior: document.hidden ? 'auto' : 'smooth', block: 'center' });
  }
}

/* ----- 추천 코스 화면 ----- */
function renderCourse() {
  const pane = $('#date-course-pane');
  if (!pane || !pane.dataset.built) return;
  const stats = $('#dc-stats');
  const all = allCourseRegions();
  const visible = cs.favOnly ? all.filter(a => isAreaFav(a.id)) : all;
  const filterBtn = $('#dc-fav-filter');
  if (filterBtn) {
    filterBtn.setAttribute('aria-pressed', cs.favOnly ? 'true' : 'false');
    filterBtn.textContent = cs.favOnly ? '♥ 찜만' : '♡ 찜만';
  }
  const tabsEl = $('#dc-areas');
  if (tabsEl) tabsEl.innerHTML = visible.map(a => `<button type="button" class="dc-area${a.id === cs.area ? ' on' : ''}" role="tab" aria-selected="${a.id === cs.area}" data-action="dc-area" data-area="${esc(a.id)}">
    <span class="t-name">${isAreaFav(a.id) ? '♥ ' : ''}${esc(a.name)}</span></button>`).join('');
  const empty = !visible.length;
  $('#dc-empty').hidden = !empty;
  $('#dc-body').hidden = empty;
  if (empty) { if (stats) stats.textContent = "가본 곳 0/0"; return; }
  if (!visible.some(a => a.id === cs.area)) {
    if (cs.favOnly) { selectAutoRegion(visible[0]); return; }
    if (!cs.area) return;
  }
  const routes = currentRoutes();
  cs.route = Math.min(cs.route, Math.max(0,routes.length-1));
  const area = areaById(cs.area);
  if (!area) return;
  const locks = getAuto(cs.area).locks || {};
  const stop = stopInArea(area, cs.stop);
  cs.stop = stop ? stop.id : '';
  const choices = uniquePool(routes.flatMap(r => r.stops));
  if (stats) stats.innerHTML = `가본 곳 <strong>${choices.filter(s => isStopDone(s.id)).length}</strong>/${choices.length}`;
  const faved = isAreaFav(area.id);
  const hero = $('#dc-hero');
  if (hero) hero.innerHTML = `<div class="dc-hero-top"><div>
      <h3>${esc(area.name)}</h3><p class="dc-hero-vibe">관광 명소 → 리뷰 많은 카페 → 특색 있는 맛집</p></div>
      <button type="button" class="dc-hero-fav" data-action="dc-fav" data-area="${esc(area.id)}" aria-label="이 지역 찜하기" aria-pressed="${faved}">${faved ? '♥' : '♡'}</button></div>
      <div class="dc-hero-facts"><span>📍 대형 프랜차이즈 제외 · 리뷰 우선 랜덤</span><span>🔒 ${Object.keys(locks).length}곳 잠금</span></div>`;
  const status = $('#dc-course-status');
  const shuffle = $('[data-action="dc-shuffle"]');
  if (shuffle) shuffle.disabled = cs.status === 'loading' || Object.keys(locks).length === 3;
  status.textContent = (cs.status === 'loading' ? '주변 장소를 찾고 있어요…' : routes.length ?
    routes.length + '개 경로 · 잠금은 이 지역의 모든 조합에 유지돼요.' :
    '조건에 맞는 관광 명소·카페·맛집 후보가 부족해요. 체인점으로 채우지 않으니 인근 지역을 검색하거나 다시 시도해 보세요.') + (cs.note ? ' ' + cs.note : '') + (Object.entries(locks).some(([i,s]) => Number(i) === 0 ? !cachedSightOK(s) : !cachedDateOK(s)) ? ' 기존에 잠근 장소는 유지해요. 새 추천 기준으로 바꾸려면 잠금을 풀고 랜덤 뽑기를 눌러 주세요.' : '');
  $('#dc-routes').innerHTML = routes.map((r,i) => `<button type="button" class="dc-route${i === cs.route ? ' on' : ''}" role="tab" aria-selected="${i === cs.route}" data-action="dc-route" data-route="${i}">
    <b>코스 ${i+1}</b><small>${fmtDist(r.distance || 0)} · 직선 합</small><span>${r.stops.map(s=>esc(s.name)).join(' → ')}</span></button>`).join('');
  const stopsEl = $('#dc-stops');
  if (stopsEl) {
    stopsEl.style.setProperty('--hero-color', area.color);
    stopsEl.innerHTML = area.stops.map(s => {
      const done = isStopDone(s.id), sel = s.id === cs.stop, locked = !!locks[Number(s.step)-1];
      const tel = String(s.phone || '').replace(/[^\d+]/g, '');
      const naverQ = `${area.name} ${s.name}`;
      const e = cafeReview(s);
      const cafeReviews = s.step === '2' ? `<div class="dc-stop-meta dc-review-meta">
        ${e.naver ? `<a target="_blank" rel="noopener noreferrer" href="${esc(safeWeb(e.naver.source))}">네이버 방문자 리뷰 ${e.naver.visitor.toLocaleString('ko-KR')}건 · ${esc(e.naver.date)} 집계</a>` : ''}
        ${e.kakao ? `<a target="_blank" rel="noopener noreferrer" href="${esc(safeWeb(e.kakao.source))}">카카오 리뷰 ${e.kakao.reviews.toLocaleString('ko-KR')}건 · ${esc(e.kakao.date)} 집계</a>` : ''}
        ${e.sns ? `<a target="_blank" rel="noopener noreferrer" href="${esc(safeWeb(e.sns.source))}">SNS 소개 자료 · ${esc(e.sns.date)}</a>` : ''}
        ${!e.naver && !e.kakao ? '<span>리뷰 수 미확인 · 지도 후보</span>' : '<span>공개 집계 자료 · 실시간 아님</span>'}</div>` : '';
      return `<article class="dc-stop${sel ? ' is-sel' : ''}${done ? ' is-done' : ''}${locked ? ' is-locked' : ''}" data-stop="${esc(s.id)}">
        <div class="dc-step">
          <div class="dc-step-num">${esc(s.step)}</div>
          <div class="dc-step-time">${esc(s.time)}</div>
        </div>
        <div class="dc-stop-body">
          <div class="dc-stop-head">
            <div class="dc-stop-titles">
              <h3 class="dc-stop-name">${esc(s.name)}</h3>
              <span class="dc-stop-cat">${esc(s.cat)}</span>
            </div>
            <div class="dc-stop-tools"><div class="dc-stamp-badge" aria-hidden="true">가봤어요</div>
            <button type="button" class="dc-lock" data-action="dc-lock" data-stage="${Number(s.step)-1}" aria-pressed="${locked}" aria-label="${esc(s.name)} ${locked ? '잠금 해제' : '잠금'}">${locked ? '🔒 잠김' : '🔓 잠금'}</button></div>
          </div>
          <p class="dc-stop-desc">${esc(s.desc)}</p>
          ${cafeReviews}
          <div class="dc-stop-meta"><span>${esc(s.source || "지도 등록")}</span><span>🕒 ${esc(s.hours)}</span></div>
          <p class="dc-stop-addr">📍 ${esc(s.addr)}</p>
          <div class="dc-stop-acts">
            <button type="button" class="dc-act dc-stamp-btn" data-action="dc-stamp" data-stop="${esc(s.id)}" aria-pressed="${done ? 'true' : 'false'}">${done ? '✓ 가봤어요 취소' : '○ 가봤어요'}</button>
            <button type="button" class="dc-act dc-map-btn${sel ? ' is-on' : ''}" data-action="dc-map" data-stop="${esc(s.id)}">📍 지도</button>
            <button type="button" class="dc-act dc-add" data-action="dc-add" data-stop="${esc(s.id)}">+ 데이트 일정</button>
            <a class="dc-act dc-link s-naver" href="${esc(safeWeb(e.naver?.place) || ("https://map.naver.com/p/search/" + enc(naverQ)))}" target="_blank" rel="noopener noreferrer">네이버 지도</a>
            <a class="dc-act dc-link s-google" href="${esc(safeWeb(s.url) || ("https://www.google.com/maps/search/?api=1&query=" + enc(s.name + " " + s.lat + "," + s.lng)))}" target="_blank" rel="noopener noreferrer">구글 지도</a>
            <a class="dc-act dc-link s-kakao" href="https://map.kakao.com/link/map/${enc(s.name)},${s.lat},${s.lng}" target="_blank" rel="noopener noreferrer">카카오맵</a>
            ${s.step !== '1' ? `<a class="dc-act dc-link" href="https://search.naver.com/search.naver?where=blog&query=${enc(area.name + ' ' + s.name + ' 후기')}" target="_blank" rel="noopener noreferrer">사진·블로그 후기</a>
            <a class="dc-act dc-link" href="https://www.google.com/search?q=${enc(area.name + ' ' + s.name + ' 인스타그램')}" target="_blank" rel="noopener noreferrer">인스타 검색</a>` : ''}
            ${tel ? `<a class="dc-act dc-link dc-tel" href="tel:${esc(tel)}">📞 전화</a>` : ''}
          </div>
        </div>
      </article>`;
    }).join('');
  }

  const panel = $('#dc-map-panel');
  if (panel) { panel.style.setProperty('--hero-color', area.color); panel.hidden = !stop; }
  const mt = $('#dc-map-title'); if (mt) mt.textContent = stop ? `${stop.step}. ${stop.name}` : "";
  const ma = $('#dc-map-addr'); if (ma) ma.textContent = stop ? stop.addr : "";
  const mh = $('#dc-map-hours'); if (mh) mh.textContent = stop ? `영업: ${stop.hours} · ${stop.source || "지도 등록"}` : "";

  const memoBox = $('#dc-memo-box');
  if (memoBox) memoBox.style.setProperty('--hero-color', area.color);
  const memoLabel = $('#dc-memo-label'); if (memoLabel) memoLabel.textContent = area.name + ' 메모';
  const memoEl = $('#dc-memo');
  if (memoEl) {
    const draft = cs.memoDraft && cs.memoDraft.areaId === area.id ? cs.memoDraft.value : null;
    const want = draft != null ? draft : areaMemoText(area.id);
    if (memoEl.dataset.area !== area.id) {
      memoEl.dataset.area = area.id;
      memoEl.value = want;
    } else if (document.activeElement !== memoEl && memoEl.value !== want) {
      memoEl.value = want;
    }
  }
  if (stop) syncCourseMap(false);
}

/* =====================================================================
   10. 렌더: 설정
   ===================================================================== */
const RULES = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /couples/{room}/{document=**} {
      allow read, write: if true;
    }
  }
}`;
let installEvt = null;
function renderSettings() {
  const p = data.profile, me = settings.me, ot = other();
  const sw = k => `<div class="swatches">${PALETTE.map(c =>
    `<button type="button" class="sw ${p.colors[k] === c ? 'on' : ''}" style="--c:${c}" data-action="set-color" data-k="${k}" data-c="${c}" aria-label="색상 ${c}"></button>`).join('')}</div>`;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const secure = location.protocol === 'https:' || ['localhost', '127.0.0.1'].indexOf(location.hostname) >= 0;

  const syncCard = cloud.on ? `
      <div class="status-line" id="sync-status" data-s="${cloud.status}"></div>
      <p class="sub" style="margin-bottom:12px">상대방은 아래 초대 링크를 열기만 하면 같은 캘린더에 연결돼요. 아이폰에서 홈 화면에 설치한 뒤라면, 설치한 앱의 설정 화면에 링크를 붙여넣어 주세요.</p>
      <div class="btn-col">
        <button type="button" class="btn block" data-action="share-invite">초대 링크 보내기</button>
        <button type="button" class="btn ghost block" data-action="copy-invite">초대 링크 복사</button>
        <button type="button" class="btn danger block" data-action="disconnect" data-confirm="한 번 더 누르면 연결 해제">연결 해제</button>
      </div>` : `
      <div class="status-line" id="sync-status" data-s="local"></div>
      <div class="guide">
        <p>지금은 이 기기에만 저장돼요. 아래를 한 번만 해 두면 두 사람 화면이 실시간으로 같이 바뀌어요. <b>초대받은 사람은 받은 링크만 붙여넣으면 끝</b>이에요.</p>
        <details class="more" style="margin-top:8px">
          <summary>처음 연결하는 방법 (무료, 약 5분)</summary>
          <ol>
            <li><b>console.firebase.google.com</b> 에서 프로젝트를 만들어요.</li>
            <li>왼쪽 메뉴 <b>빌드 → Firestore Database → 데이터베이스 만들기</b> (위치: asia-northeast3 서울).</li>
            <li>Firestore의 <b>규칙</b> 탭에 아래 내용을 붙여넣고 <b>게시</b>를 눌러요.
              <pre class="code">${esc(RULES)}</pre>
              <button type="button" class="btn sm ghost" data-action="copy-rules">규칙 복사</button></li>
            <li><b>프로젝트 설정(톱니바퀴) → 내 앱 → 웹(&lt;/&gt;)</b> 으로 앱을 추가하면 나오는 <b>firebaseConfig</b> 를 복사해요.</li>
            <li>아래 칸에 붙여넣고 <b>연결하기</b>를 눌러요.</li>
          </ol>
        </details>
      </div>
      <form class="stack" data-form="connect" novalidate style="margin-top:12px">
        <textarea name="cfg" placeholder="firebaseConfig 또는 초대 링크를 붙여넣으세요" autocomplete="off" spellcheck="false"></textarea>
        <button type="submit" class="btn block">연결하기</button>
      </form>`;

  $('#view-settings').innerHTML = `
    <div class="sec-head"><h2>설정</h2></div>
    <div class="card"><h3>프로필</h3>
      <div class="stack">
        <label class="field"><span>내 이름</span><input type="text" maxlength="12" autocomplete="off" value="${esc(p.names[me])}" data-change="name" data-k="${me}" placeholder="나"></label>
        ${sw(me)}
        <label class="field"><span>상대 이름</span><input type="text" maxlength="12" autocomplete="off" value="${esc(p.names[ot])}" data-change="name" data-k="${ot}" placeholder="상대"></label>
        ${sw(ot)}
        <label class="field"><span>처음 만난 날</span><input type="date" value="${esc(p.since)}" data-change="since"></label>
        <div class="field"><span>이 기기를 쓰는 사람</span>
          <div class="seg">
            <label class="o-${me}"><input type="radio" name="whoami" value="${me}" checked data-change="me"><span>${esc(nameOf(me))}</span></label>
            <label class="o-${ot}"><input type="radio" name="whoami" value="${ot}" data-change="me"><span>${esc(nameOf(ot))}</span></label>
          </div>
        </div>
      </div>
    </div>
    <div class="card"><h3>실시간 동기화</h3>${syncCard}</div>
    <div class="card"><h3>홈 화면에 설치</h3>
      <p class="sub">${standalone ? '이미 앱으로 설치되어 실행 중이에요.'
        : !secure ? '설치는 https 주소로 올린 뒤에 할 수 있어요.'
        : '안드로이드: 아래 버튼 또는 브라우저 메뉴 → 앱 설치<br>아이폰: Safari 공유 버튼 → 홈 화면에 추가'}</p>
      ${!standalone && installEvt ? '<button type="button" class="btn block" style="margin-top:12px" data-action="install">앱 설치하기</button>' : ''}
    </div>
    <div class="card"><h3>백업</h3>
      <p class="sub" style="margin-bottom:12px">일정·여행 전체를 파일로 저장해 둘 수 있어요.</p>
      <button type="button" class="btn ghost block" data-action="export">백업 파일 내려받기</button>
    </div>`;
  updateSyncBadge();
}

function openOnboarding(joined) {
  const me = settings.me, p = data.profile;
  openSheet(`
    <form class="stack" data-form="onboard" novalidate>
      <div><h3>${joined ? '초대받은 캘린더에 연결됐어요 💌' : '반가워요 👋'}</h3><p class="sub">이름과 내 색상만 정하면 바로 시작할 수 있어요.</p></div>
      <label class="field"><span>내 이름</span><input type="text" name="name" maxlength="12" autocomplete="off" value="${esc(p.names[me])}" placeholder="예: 민수"></label>
      <div class="field"><span>내 일정 색상</span>
        <div class="swatches">${PALETTE.map(c => `<label class="sw" style="--c:${c}"><input type="radio" name="color" value="${c}" ${p.colors[me] === c ? 'checked' : ''}></label>`).join('')}</div>
      </div>
      <button type="submit" class="btn block">시작하기</button>
    </form>`, { onboard: true });
}

/* =====================================================================
   11. 이벤트 처리
   ===================================================================== */
async function copyText(text, okMsg) {
  try {
    await navigator.clipboard.writeText(text);
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e2) { /* 무시 */ }
    ta.remove();
  }
  toast(okMsg);
}

const actions = {
  'tab': t => switchTab(t.dataset.tab),
  'go-settings': () => switchTab('settings'),
  'close-layer': () => closeLayers(1),
  'fab': () => { if (state.tab === 'trips') openTripSheet(); else openEventSheet(); },

  // 캘린더
  'today': () => {
    userMoved = true;
    goToday(true);
    popCell(todayStr());
  },
  'filter': t => { state.filter = t.dataset.v; renderCal(); },
  'pick-day': t => {
    const d = t.dataset.date;
    if (!isYmd(d)) return;
    state.sel = d;
    renderCal();
    popCell(d);
    openDaySheet(d);
  },
  'add-event': () => openEventSheet(),
  'edit-event': t => { const e = data.events[t.dataset.id]; if (e) openEventSheet(e); },
  'del-event': () => {
    if (!sheetCtx || !sheetCtx.doc || !canWrite()) return;
    const id = sheetCtx.doc.id;
    const cur = data.events[id] || sheetCtx.doc;
    if (!delDoc('events', id)) return;
    photosOf(cur).forEach(p => removePhoto(p.id)); // 일정과 함께 사진도 삭제
    closeLayers(1);
  },

  // 일정 사진
  'ph-add': () => {
    const i = $('#ph-input');
    if (!i || !sheetCtx || !sheetCtx.photos || sheetCtx.edit) return;
    if (sheetCtx.photos.length >= PHOTO_MAX) { toast(`사진은 일정마다 ${PHOTO_MAX}장까지 넣을 수 있어요`); return; }
    i.click();
  },
  'ph-del': t => {
    const ps = sheetCtx && sheetCtx.photos;
    const p = ps && ps[Number(t.dataset.i)];
    if (!p) return;
    ps.splice(ps.indexOf(p), 1);
    if (!p.isNew) sheetCtx.removed.push(p.id); // 실제 삭제는 '저장'을 눌렀을 때
    renderPhotoRow();
  },
  'ph-view': t => { const p = sheetCtx && sheetCtx.photos && sheetCtx.photos[Number(t.dataset.i)]; if (p) openViewer(p.data, p.cut); },
  'ph-cancel': () => { if (sheetCtx && sheetCtx.edit && !sheetCtx.edit.busy) { sheetCtx.edit = null; renderPhotoEdit(); renderPhotoRow(); } },
  'ph-cut': () => runCutout(),
  'ph-orig': () => { const ed = sheetCtx && sheetCtx.edit; if (ed && !ed.busy) { ed.mode = 'orig'; renderPhotoEdit(); } },
  'ph-ok': () => {
    const ed = sheetCtx && sheetCtx.edit;
    if (!ed || ed.busy || sheetCtx.photos.length >= PHOTO_MAX) return;
    const cut = ed.mode === 'cut' && !!ed.cut;
    const d = cut ? ed.cut : ed.orig;
    if (!d) return;
    const p = { id: uid(), cut, data: d, isNew: true };
    sheetCtx.photos.push(p);
    needThumb(p);
    sheetCtx.edit = null;
    renderPhotoEdit(); renderPhotoRow();
  },

  // 여행
  'new-trip': () => openTripSheet(),
  'open-trip': t => {
    const id = t.dataset.id;
    if (sheetEl) closeLayers(1); // 하루 일정 시트에서 눌렀으면 시트를 먼저 닫고 연다
    openTrip(id);
  },
  'edit-trip': () => { const t = data.trips[state.trip]; if (t) openTripSheet(t); },
  'del-trip': () => {
    if (!sheetCtx || !sheetCtx.doc || !canWrite()) return;
    const id = sheetCtx.doc.id;
    itemsOf(id).forEach(i => delDoc('items', i.id));
    delDoc('trips', id);
    closeLayers(layers.length);
  },
  'trip-seg': t => { state.tripSeg = t.dataset.v; state.anim.list = true; renderTrip(); },
  'trip-day': t => { state.tripDay = Number(t.dataset.i) || 0; state.anim.list = true; renderTrip(); },
  'toggle-item': t => { const i = data.items[t.dataset.id]; if (i) putDoc('items', Object.assign({}, i, { done: !i.done })); },
  'del-item': t => delDoc('items', t.dataset.id),
  'trip-reco': () => {
    const t = data.trips[state.trip];
    if (!t) return;
    const q = t.dest || t.title;
    closeLayers(layers.length);
    dv.mode = 'place';
    switchTab('date');
    toast(`'${q}' 주변을 찾는 중…`);
    geocode(String(q).trim().slice(0, 40))
      .then(r => { if (r) setRegion(r); else toast('여행지를 지도에서 찾지 못했어요. 장소 찾기에서 지역을 입력해 주세요'); })
      .catch(() => toast('검색에 실패했어요. 인터넷 연결을 확인해 주세요'));
  },

  // 데이트
  'cat': t => {
    if (!CATS[t.dataset.k]) return;
    dv.cat = t.dataset.k; dv.radius = null; // 종류마다 알맞은 기본 반경
    if (dv.sort === 'rank' && dv.cat !== 'michelin') dv.sort = 'dist';
    saveDateOpts(); renderDateChips(); loadPlaces();
  },
  'reload-places': () => loadPlaces(),
  'place-add': t => {
    const p = dv.places[Number(t.dataset.i)];
    if (p) openEventSheet(null, { title: p.name, place: ((p.mich ? p.addrEn : p.addr) || `${dv.region.name} ${p.name}`).slice(0, 80), type: 'date', owner: 'both' });
  },
  'place-open': t => { const i = Number(t.dataset.i); if (dv.places[i]) { pickPlace(i, false); openPlaceSheet(i); } },
  'place-map': t => {
    const i = Number(t.dataset.i);
    if (!dv.places[i]) return;
    if (!dv.map) { toast('지도를 불러오는 중이에요'); return; }
    if (sheetCtx && sheetCtx.place != null) { closeLayers(1); whenIdle(() => pickPlace(i, true)); } else pickPlace(i, true);
  },
  'place-copy': t => {
    const p = dv.places[Number(t.dataset.i)];
    if (p) copyText((p.mich ? p.addrEn : p.addr) || '', '주소를 복사했어요');
  },
  'place-search': () => openPlaceSearch(),
  'ps-here': t => {
    const ctx = sheetCtx;
    if (!navigator.geolocation) { toast('이 기기에서는 위치를 쓸 수 없어요'); return; }
    t.disabled = true; t.textContent = '찾는 중…';
    navigator.geolocation.getCurrentPosition(pos => {
      if (sheetCtx !== ctx || !t.isConnected) return;
      ctx.here = { name: '내 위치', lat: Number(pos.coords.latitude.toFixed(5)), lon: Number(pos.coords.longitude.toFixed(5)) };
      const q = t.form && t.form.elements.q;
      if (q) { q.value = ''; q.placeholder = '📍 현재 위치로 찾아요'; }
      document.querySelectorAll('.ps-presets .chip.on').forEach(c => c.classList.remove('on'));
      t.disabled = false; t.textContent = '📍 내 위치 ✓'; t.classList.add('on');
    }, err => {
      if (!t.isConnected) return;
      t.disabled = false; t.textContent = '📍 내 위치';
      toast(err && err.code === 1 ? '위치 권한을 허용해 주세요 (설정 → 개인정보 → 위치)' : '현재 위치를 찾지 못했어요');
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
  },
  'ps-preset': t => {
    const f = t.closest('form'), q = f && f.elements.q;
    if (!q) return;
    q.value = t.dataset.name || '';
    if (sheetCtx) sheetCtx.here = null;
    const here = f.querySelector('[data-action="ps-here"]');
    if (here) { here.textContent = '📍 내 위치'; here.classList.remove('on'); }
    f.querySelectorAll('.ps-presets .chip').forEach(c => c.classList.toggle('on', c === t));
  },
  'ps-reset': t => {
    const f = t.closest('form');
    if (!f) return;
    const cat = (f.querySelector('input[name="cat"]:checked') || {}).value;
    const set = (name, v) => { const el = f.querySelector(`input[name="${name}"][value="${v}"]`); if (el) el.checked = true; };
    f.elements.kw.value = '';
    set('cuis', ''); set('award', ''); set('sort', 'dist');
    set('radius', String(CATS[cat] ? CATS[cat].r : 1000));
  },
  'date-mode': t => setDateMode(t.dataset.v),
  'dc-area': t => {
    const r = courseRegions.get(t.dataset.area);
    if (r && r.id !== cs.area) selectAutoRegion(r);
  },
  'dc-fav-only': () => { cs.favOnly = !cs.favOnly; renderCourse(); },
  'dc-shuffle': () => rerollCourse(),
  'dc-route': t => {
    const n = Number(t.dataset.route);
    if (currentRoutes()[n]) { cs.route = n; cs.stop = ''; cs.fittedArea = ''; renderCourse(); }
  },
  'dc-lock': t => toggleCourseLock(Number(t.dataset.stage)),
  'dc-fav': t => toggleAreaFav(t.dataset.area),
  'dc-stamp': t => toggleStopDone(t.dataset.stop),
  'dc-map': t => selectCourseStop(t.dataset.stop, true),
  'dc-add': t => {
    const area = areaById(cs.area);
    const s = area && area.stops.find(x => x.id === t.dataset.stop);
    if (!s) return;
    openEventSheet(null, { title: s.name, place: `${s.name} (${area.name})`.slice(0, 80), type: 'date', owner: 'both' });
  },

  // 설정
  'set-color': t => { setProfile({ colors: { [t.dataset.k]: t.dataset.c } }); renderSettings(); },
  'copy-rules': () => copyText(RULES, '규칙을 복사했어요'),
  'copy-invite': () => copyText(inviteLink(), '초대 링크를 복사했어요'),
  'share-invite': () => {
    const url = inviteLink();
    if (navigator.share) navigator.share({ title: '우리 캘린더', text: '우리 캘린더에 초대할게 💌', url }).catch(() => {});
    else copyText(url, '초대 링크를 복사했어요');
  },
  'disconnect': () => {
    settings.fb = null; settings.room = ''; settings.migratedRoom = ''; settings.pendingProfile = null;
    saveSettings();
    location.reload();
  },
  'install': async () => {
    if (!installEvt) return;
    const evt = installEvt; installEvt = null;
    evt.prompt();
    try { await evt.userChoice; } catch (e) { /* 무시 */ }
    if (state.tab === 'settings') renderSettings();
  },
  'export': () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), data }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `우리캘린더-백업-${todayStr()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  },
};

const forms = {
  event: (f, fd) => {
    if (!sheetCtx || !sheetCtx.doc) return;
    const title = String(fd.get('title') || '').trim();
    if (!title) { shake(f.elements.title); return; }
    const date = isYmd(fd.get('date')) ? fd.get('date') : sheetCtx.doc.date;
    let endDate = isYmd(fd.get('endDate')) ? fd.get('endDate') : '';
    if (endDate <= date) endDate = '';
    if (endDate && diffDays(date, endDate) > 366) { toast('일정은 최대 1년까지 등록할 수 있어요'); return; }
    const owner = ['a', 'b', 'both'].indexOf(fd.get('owner')) >= 0 ? fd.get('owner') : settings.me;
    const doc = Object.assign({}, sheetCtx.doc, {
      title, date, endDate, owner,
      time: String(fd.get('time') || ''),
      type: fd.get('type') === 'date' ? 'date' : 'normal',
      place: String(fd.get('place') || '').trim(),
      memo: String(fd.get('memo') || '').trim(),
    });
    if (sheetCtx.photos) {
      if (sheetCtx.edit && !sheetCtx.edit.busy && (sheetCtx.edit.orig || sheetCtx.edit.cut)) {
        toast('미리보기 중인 사진은 "이 사진 추가"를 눌러야 들어가요'); return;
      }
      const pend = sheetCtx.photos.map(p => p.tp).filter(Boolean);
      if (pend.length) { // 달력용 미리보기를 다 만든 뒤 저장
        const ctx = sheetCtx;
        Promise.all(pend).then(() => { if (sheetCtx === ctx) forms.event(f, fd); });
        return;
      }
      if (!canWrite()) return;
      sheetCtx.photos.filter(p => p.isNew && p.data).forEach(p => {
        p.isNew = false;
        savePhoto({ id: p.id, eventId: doc.id, data: p.data, cut: p.cut, by: settings.me, createdAt: Date.now() })
          .catch(() => { if (!cloud.on) toast('이 기기에 사진을 저장하지 못했어요 (저장 공간 확인)'); });
      });
      doc.photos = sheetCtx.photos.map(p => (p.t ? { id: p.id, cut: !!p.cut, t: p.t } : { id: p.id, cut: !!p.cut }));
    }
    if (!putDoc('events', doc)) return;
    (sheetCtx.removed || []).forEach(removePhoto);
    if (state.filter !== 'all' && !passFilter(doc)) state.filter = 'all';
    jumpTo(date);
    if (sheetCtx.isNew && doc.type === 'date') burstHearts();
    closeLayers(1);
  },
  trip: (f, fd) => {
    if (!sheetCtx || !sheetCtx.doc) return;
    const title = String(fd.get('title') || '').trim();
    if (!title) { shake(f.elements.title); return; }
    const start = isYmd(fd.get('start')) ? fd.get('start') : sheetCtx.doc.start;
    let end = isYmd(fd.get('end')) ? fd.get('end') : start;
    if (end < start) end = start;
    if (diffDays(start, end) > 59) { toast('여행은 최대 60일까지 등록할 수 있어요'); return; }
    const doc = Object.assign({}, sheetCtx.doc, {
      title, start, end,
      dest: String(fd.get('dest') || '').trim(),
      memo: String(fd.get('memo') || '').trim(),
    });
    if (!putDoc('trips', doc)) return;
    closeLayers(1);
  },
  item: (f, fd) => {
    const t = data.trips[state.trip];
    if (!t) return;
    const text = String(fd.get('text') || '').trim();
    if (!text) { shake(f.elements.text); return; }
    const plan = state.tripSeg === 'plan';
    const ok = putDoc('items', {
      id: uid(), tripId: t.id, kind: plan ? 'plan' : 'check', day: plan ? state.tripDay : 0,
      time: plan ? String(fd.get('time') || '') : '', text, done: false, by: settings.me, createdAt: Date.now(),
    });
    if (!ok) return;
    f.elements.text.value = ''; f.elements.time.value = '';
    f.elements.text.focus();
  },
  'dc-region-search': (f, fd) => { searchAutoRegion(fd.get('region')); },
  'place-search': (f, fd) => {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    submitPlaceSearch(f, fd);
  },
  connect: (f, fd) => {
    const text = String(fd.get('cfg') || '');
    const inv = parseInvite(text);
    if (inv) { applyInvite(inv); location.reload(); return; }
    const cfg = parseFbConfig(text);
    if (!cfg) {
      shake(f.elements.cfg);
      toast(text.indexOf('join=') >= 0 ? '초대 링크가 잘렸어요. 링크 전체를 다시 복사해 주세요'
        : /apiKey|projectId|appId/.test(text) ? 'apiKey · projectId · appId 줄이 모두 들어가게 복사해 주세요'
        : 'firebaseConfig 또는 초대 링크를 붙여넣어 주세요');
      return;
    }
    settings.fb = cfg; settings.room = randomRoom(); settings.migratedRoom = ''; settings.pendingProfile = null;
    saveSettings();
    location.reload();
  },
  onboard: (f, fd) => {
    const name = String(fd.get('name') || '').trim().slice(0, 12);
    if (!name) { shake(f.elements.name); return; }
    const color = PALETTE.indexOf(fd.get('color')) >= 0 ? fd.get('color') : data.profile.colors[settings.me];
    settings.onboarded = true; saveSettings();
    setProfile({ names: { [settings.me]: name }, colors: { [settings.me]: color } });
    closeLayers(1);
  },
};

function bindEvents() {
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-action]');
    if (!t) return;
    const fn = actions[t.dataset.action];
    if (!fn) return;
    if (t.dataset.confirm !== undefined && !t.classList.contains('armed')) {
      const label = t.textContent;
      t.classList.add('armed');
      t.textContent = t.dataset.confirm || '한 번 더 누르면 삭제';
      setTimeout(() => { if (t.isConnected) { t.classList.remove('armed'); t.textContent = label; } }, 2600);
      return;
    }
    fn(t, e);
  });
  document.addEventListener('submit', e => {
    const f = e.target.closest('form[data-form]');
    if (!f) return;
    e.preventDefault();
    const fn = forms[f.dataset.form];
    if (fn) fn(f, new FormData(f));
  });
  document.addEventListener('change', e => {
    const t = e.target;
    if (!t || !t.dataset) return;
    if (t.id === 'ph-input') { onPhotoPicked(t); return; }
    if (t.dataset.change === 'name') setProfile({ names: { [t.dataset.k]: t.value.trim().slice(0, 12) } });
    else if (t.dataset.change === 'since') setProfile({ since: isYmd(t.value) ? t.value : '' });
    else if (t.dataset.change === 'me') { settings.me = t.value === 'b' ? 'b' : 'a'; saveSettings(); renderHeader(); renderSettings(); }
    else if (t.name === 'type' && t.value === 'date' && sheetCtx && sheetCtx.isNew && t.form) {
      const both = t.form.querySelector('input[name="owner"][value="both"]');
      if (both) both.checked = true;
    }
  });
  document.addEventListener('input', e => {
    const t = e.target;
    if (t && t.id === 'dc-memo' && cs.area) queueMemoSave(cs.area, t.value);
  });
  document.addEventListener('focusout', e => {
    const t = e.target;
    if (t && t.id === 'dc-memo' && cs.memoDraft) flushMemo();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && layers.length) closeLayers(1); });

  // 달력 세로 스크롤: 끝에 가까워지면 달을 이어 붙이고, 상단 제목을 현재 달로 갱신
  $('#main').addEventListener('scroll', onMainScroll, { passive: true });
  ['touchstart', 'wheel', 'pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => { userMoved = true; }, { passive: true, capture: true }));

  // 키보드가 올라올 때 시트가 가려지지 않게
  if (window.visualViewport) {
    const vv = window.visualViewport;
    const fit = () => document.documentElement.style.setProperty('--kb', Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) + 'px');
    vv.addEventListener('resize', fit);
    vv.addEventListener('scroll', fit);
  }

  // 앱이 열린 상태에서 초대 링크로 들어온 경우
  window.addEventListener('hashchange', () => {
    if (location.hash.indexOf('join=') < 0) return;
    const before = settings.room;
    handleJoinHash();
    if (settings.room !== before) location.reload();
    else if (bootToast) { toast(bootToast); bootToast = ''; }
  });
  window.addEventListener('online', () => { if (cloud.on && !cloud.ready) connectCloud(); });
  window.addEventListener('offline', () => { if (cloud.ready && cloud.status === 'on') setStatus('offline'); });
  // 다른 앱에 갔다가 돌아오면(10초 이상) 달력을 다시 오늘로
  let hiddenAt = 0;
  const onReturn = () => {
    scheduleRender();
    if (hiddenAt && Date.now() - hiddenAt > 10000 && state.tab === 'cal' && !layers.length) settleToday();
    hiddenAt = 0;
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { hiddenAt = Date.now(); if (cs.memoDraft) flushMemo(); } else onReturn(); });
  window.addEventListener('pageshow', e => { if (e.persisted) { hiddenAt = hiddenAt || 1; onReturn(); } });
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    installEvt = e;
    if (state.tab === 'settings') renderSettings();
  });
  window.addEventListener('appinstalled', () => { installEvt = null; if (state.tab === 'settings') renderSettings(); });
}

/* =====================================================================
   12. 시작
   ===================================================================== */
function boot() {
  try { history.replaceState({ cc: 0 }, ''); } catch (e) { histOK = false; }
  const hadRoom = settings.room;
  handleJoinHash();
  cloud.on = !!(settings.fb && settings.fb.projectId && settings.room);
  applyTheme();
  buildTabbar();
  bindEvents();
  switchTab('cal');
  renderHeader();
  if (cloud.on) connectCloud();
  if (!settings.onboarded) openOnboarding(cloud.on && settings.room !== hadRoom);
  if (bootToast) toast(bootToast);
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}
boot();
})();
