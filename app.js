/* Theo dõi chi phí công trình — ứng dụng chạy trên điện thoại, dữ liệu lưu trên máy */
'use strict';

/* ================== DỮ LIỆU ================== */
const KEY = 'tdkhoan_v1';
let DB = loadDB();

function loadDB() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && Array.isArray(d.ct)) return Object.assign({ ct: [], hm: [], tu: [], cp: [], nhom: [], hd: [], ck: [], phone: {} }, d);
  } catch (e) { /* dữ liệu hỏng: bắt đầu mới */ }
  return { ct: [], hm: [], tu: [], cp: [], nhom: [], hd: [], ck: [], phone: {} };
}
/* Mỗi dòng dữ liệu có u = thời điểm sửa cuối; dòng bị xoá ghi vào DB.del — để gộp dữ liệu giữa các máy */
// ct công trình, hm công việc, tu tạm ứng, cp chi phí chung, nhom loại chi phí tự thêm, hd hoá đơn, ck tiền đã chuyển trả hoá đơn
const COLS = ['ct', 'hm', 'tu', 'cp', 'nhom', 'hd', 'ck'];
function stripU(r) { const { u, ...rest } = r; return JSON.stringify(rest); }
function snapshot(d) {
  const m = {};
  COLS.forEach(k => (d[k] || []).forEach(r => { m[k + ':' + r.id] = stripU(r); }));
  Object.keys(d.phone || {}).forEach(p => { m['ph:' + p] = d.phone[p]; });
  return m;
}
let SNAP = snapshot(DB);
function persist() { localStorage.setItem(KEY, JSON.stringify(DB)); }
function save() {
  const now = Date.now();
  DB.del = DB.del || {}; DB.phoneU = DB.phoneU || {}; DB.phone = DB.phone || {};
  const seen = new Set();
  COLS.forEach(k => (DB[k] = DB[k] || []).forEach(r => {
    const key = k + ':' + r.id; seen.add(key);
    if (SNAP[key] !== stripU(r)) { r.u = now; delete DB.del[r.id]; }
  }));
  Object.keys(DB.phone).forEach(p => { const key = 'ph:' + p; seen.add(key); if (SNAP[key] !== DB.phone[p]) DB.phoneU[p] = now; });
  Object.keys(SNAP).forEach(key => {
    if (seen.has(key)) return;
    const [k, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
    if (k === 'ph') DB.phoneU[id] = now; else DB.del[id] = now;
  });
  SNAP = snapshot(DB);
  DB.updated = new Date(now).toISOString();
  persist();
  if (window.onDataSaved) window.onDataSaved();
}
// Bộ dữ liệu trống nhưng giữ lại sổ xoá (để máy khác cũng xoá theo khi đồng bộ)
const freshDB = (extra = {}) => Object.assign({ ct: [], hm: [], tu: [], cp: [], nhom: [], hd: [], ck: [], phone: {}, del: DB.del || {}, phoneU: DB.phoneU || {}, trash: DB.trash || [], trashDel: DB.trashDel || {} }, extra);

/* ================== THÙNG RÁC (giữ 7 ngày) ================== */
const TRASH_DAYS = 7, DAY_MS = 86400000;
const clone = o => JSON.parse(JSON.stringify(o));
function trashAdd(kind, rec, kids) {
  DB.trash = (DB.trash || []).filter(t => t.id !== rec.id);
  if (DB.trashDel) delete DB.trashDel[rec.id];
  DB.trash.push({ id: rec.id, kind, rec: clone(rec), kids: kids ? clone(kids) : null, at: Date.now() });
}
function trashCT(id) {
  const c = ctById(id); if (!c) return;
  trashAdd('ct', c, { hm: DB.hm.filter(h => h.ctId === id), tu: DB.tu.filter(t => t.ctId === id) });
  DB.ct = DB.ct.filter(x => x.id !== id); DB.hm = DB.hm.filter(h => h.ctId !== id); DB.tu = DB.tu.filter(t => t.ctId !== id);
}
function trashOne(kind, id) {
  const r = DB[kind].find(x => x.id === id); if (!r) return;
  trashAdd(kind, r); DB[kind] = DB[kind].filter(x => x.id !== id);
}
function trashKhoan() {
  DB.ct.slice().forEach(c => trashCT(c.id));
  DB.hm.slice().forEach(h => trashOne('hm', h.id)); DB.tu.slice().forEach(t => trashOne('tu', t.id));
}
function trashNhom(id) {
  const g = DB.nhom.find(x => x.id === id); if (!g) return;
  trashAdd('nhom', g, { cp: DB.cp.filter(r => r.nhom === id) });
  DB.nhom = DB.nhom.filter(x => x.id !== id); DB.cp = DB.cp.filter(r => r.nhom !== id);
}
function trashAll() {
  trashKhoan();
  DB.nhom.slice().forEach(g => trashNhom(g.id));
  ['cp', 'hd', 'ck'].forEach(k => DB[k].slice().forEach(r => trashOne(k, r.id)));
}
function purgeTrash() {
  const lim = Date.now() - TRASH_DAYS * DAY_MS, n = (DB.trash || []).length;
  DB.trash = (DB.trash || []).filter(t => t.at > lim);
  return n !== DB.trash.length;
}
function trashForget(id) { DB.trash = (DB.trash || []).filter(t => t.id !== id); DB.trashDel = DB.trashDel || {}; DB.trashDel[id] = Date.now(); }
function restoreTrash(id) {
  const t = (DB.trash || []).find(x => x.id === id); if (!t) return false;
  let note = '';
  const custom = t.kind === 'cp' && !['benA', 'laixe', 'vp'].includes(t.rec.nhom) && !DB.nhom.some(g => g.id === t.rec.nhom);
  if (custom) {
    const p = DB.trash.find(x => x.kind === 'nhom' && x.id === t.rec.nhom);
    if (!p) { toast('Loại chi phí của mục này đã bị xoá vĩnh viễn, không khôi phục được'); return false; }
    DB.nhom.push(p.rec); trashForget(p.id);
    ((p.kids || {}).cp || []).forEach(r => { if (r.id !== t.id && !DB.trash.some(x => x.id === r.id)) DB.trash.push({ id: r.id, kind: 'cp', rec: r, kids: null, at: p.at }); });
    note = ` (khôi phục kèm loại chi phí “${p.rec.ten}”)`;
  }
  if ((t.kind === 'hm' || t.kind === 'tu') && !ctById(t.rec.ctId)) {
    const p = DB.trash.find(x => x.kind === 'ct' && x.id === t.rec.ctId);
    if (!p) { toast('Công trình của mục này đã bị xoá vĩnh viễn, không khôi phục được'); return false; }
    // Khôi phục công trình chứa mục này; các mục khác của công trình đó vẫn nằm trong thùng rác
    DB.ct.push(p.rec); trashForget(p.id);
    ['hm', 'tu'].forEach(k => ((p.kids || {})[k] || []).forEach(r => { if (r.id !== t.id && !DB.trash.some(x => x.id === r.id)) DB.trash.push({ id: r.id, kind: k, rec: r, kids: null, at: p.at }); }));
    note = ` (khôi phục kèm công trình “${p.rec.ten}”)`;
  }
  const put = (k, r) => { DB[k] = DB[k] || []; if (!DB[k].some(x => x.id === r.id)) DB[k].push(r); };
  put(t.kind, t.rec);
  Object.entries(t.kids || {}).forEach(([k, arr]) => (arr || []).forEach(r => put(k, r)));
  trashForget(id);
  save();
  toast('Đã khôi phục' + note);
  return true;
}
function trashCtName(ctId) { const c = ctById(ctId); if (c) return c.ten; const t = (DB.trash || []).find(x => x.id === ctId); return t ? t.rec.ten + ' (đã xoá)' : '(Công trình đã xoá)'; }
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const round = n => Math.round((+n || 0));

// Chuẩn hoá tiếng Việt: bỏ dấu, chữ thường — để tìm kiếm không phân biệt dấu
function nd(s) {
  return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
}
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sameName = (a, b) => nd(a) === nd(b);

/* --------- Tính toán --------- */
const ttHM = h => (h.kl && h.dg) ? round(h.kl * h.dg) : round(h.tt);
const ctById = id => DB.ct.find(c => c.id === id);
const ctName = id => (ctById(id) || {}).ten || '(Công trình đã xoá)';

function leaders() {
  const map = new Map();
  const add = n => { n = (n || '').trim(); if (n && !map.has(nd(n))) map.set(nd(n), n); };
  DB.hm.forEach(h => add(h.doi));
  DB.tu.forEach(t => add(t.doi));
  return [...map.values()].sort((a, b) => a.localeCompare(b, 'vi'));
}
function sumCT(id) {
  const giao = DB.hm.filter(h => h.ctId === id).reduce((s, h) => s + ttHM(h), 0);
  const ung = DB.tu.filter(t => t.ctId === id).reduce((s, t) => s + round(t.tien), 0);
  return { giao, ung, con: giao - ung };
}
function sumDT(name) {
  const k = nd(name);
  const hm = DB.hm.filter(h => nd(h.doi) === k);
  const tu = DB.tu.filter(t => nd(t.doi) === k);
  const giao = hm.reduce((s, h) => s + ttHM(h), 0);
  const ung = tu.reduce((s, t) => s + round(t.tien), 0);
  const ctIds = [...new Set([...hm.map(h => h.ctId), ...tu.map(t => t.ctId)])];
  const byCT = ctIds.map(id => {
    const g = hm.filter(h => h.ctId === id).reduce((s, h) => s + ttHM(h), 0);
    const u = tu.filter(t => t.ctId === id).reduce((s, t) => s + round(t.tien), 0);
    return { id, ten: ctName(id), giao: g, ung: u, con: g - u, soViec: hm.filter(h => h.ctId === id).length };
  });
  return { giao, ung, con: giao - ung, byCT, hm, tu };
}
function sumAll() {
  const giao = DB.hm.reduce((s, h) => s + ttHM(h), 0);
  const ung = DB.tu.reduce((s, t) => s + round(t.tien), 0);
  return { giao, ung, con: giao - ung };
}
const leadersOfCT = id => [...new Set(DB.hm.filter(h => h.ctId === id && h.doi).map(h => h.doi.trim()))];

/* --------- Định dạng --------- */
const fmt = n => round(n).toLocaleString('vi-VN') + ' đ';
const fmtN = n => round(n).toLocaleString('vi-VN');
const fmtKL = n => (+n || 0).toLocaleString('vi-VN', { maximumFractionDigits: 4 });
function fmtShort(n) {
  n = round(n); const a = Math.abs(n);
  if (a >= 1e9) return (n / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + ' tỷ';
  if (a >= 1e6) return (n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + ' triệu';
  return fmt(n);
}
// Đọc số tiền thành chữ ngắn để đọc to / hiển thị dưới ô nhập
function moneyWords(n) {
  n = round(n); if (!n) return '0 đồng';
  const neg = n < 0; n = Math.abs(n);
  const ty = Math.floor(n / 1e9), tr = Math.floor(n % 1e9 / 1e6), ng = Math.floor(n % 1e6 / 1e3), d = n % 1e3;
  const p = [];
  if (ty) p.push(ty.toLocaleString('vi-VN') + ' tỷ');
  if (tr) p.push(tr + ' triệu');
  if (ng) p.push(ng + ' nghìn');
  if (d) p.push(d + '');
  return (neg ? 'âm ' : '') + p.join(' ') + ' đồng';
}
// Đọc số từ Excel/ô nhập: chấp nhận 1.250.000 | 1,250,000 | 12,5 | 12.5
function parseNum(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  let s = String(v == null ? '' : v).replace(/[đdĐ\s₫]|vnd/gi, '').trim();
  if (!s) return 0;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  // Kiểu Việt Nam: dấu phẩy là phần thập phân ("53,408" = 53,408). Chỉ coi phẩy là tách nghìn khi có từ 2 dấu phẩy trở lên hoặc có thêm dấu chấm thập phân ("1,000,000" hoặc "1,234.5")
  else if (/^-?\d{1,3}(,\d{3}){2,}(\.\d+)?$/.test(s) || /^-?\d{1,3}(,\d{3})+\.\d+$/.test(s)) s = s.replace(/,/g, '');
  else if (/^-?\d*,\d+$/.test(s)) s = s.replace(',', '.');
  else s = s.replace(/,/g, '');
  const n = parseFloat(s);
  return isFinite(n) ? n : 0;
}
const todayISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const fmtDate = s => { if (!s) return ''; const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; };
const pct = (a, b) => b > 0 ? Math.min(100, Math.round(a / b * 100)) : (a > 0 ? 100 : 0);

/* ================== BIỂU TƯỢNG ================== */
const IC = {
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
  build: '<path d="M2 20h20"/><path d="M4 20V9l6-4v15"/><path d="M10 20V3l10 6v11"/><path d="M14 10h2M14 14h2"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17 14.5c2.4.2 4 1.8 4.5 4.5"/>',
  cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 10v4M18 10v4"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.5-4.5"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v4M8 22h8"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  chev: '<path d="M9 5l7 7-7 7"/>',
  excel: '<path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6"/><path d="M9 12l6 6M15 12l-6 6"/>',
  down: '<path d="M12 3v12M6 10l6 6 6-6"/><path d="M4 20h16"/>',
  up: '<path d="M12 16V4M6 9l6-6 6 6"/><path d="M4 20h16"/>',
  edit: '<path d="M4 20h4L20 8l-4-4L4 16z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  speaker: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 010 6M19 6a8 8 0 010 12"/>',
  phone: '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 006 6L16 13l5 2v4a2 2 0 01-2 2A16 16 0 013 5a2 2 0 012-2z"/>',
  report: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  shield: '<path d="M12 2l8 3v6c0 5-3.5 9.5-8 11-4.5-1.5-8-6-8-11V5z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  cloud: '<path d="M7 18h10.5a4.5 4.5 0 00.5-8.97A6 6 0 006.2 10.1 4 4 0 007 18z"/>',
  cloudOk: '<path d="M7 18h10.5a4.5 4.5 0 00.5-8.97A6 6 0 006.2 10.1 4 4 0 007 18z"/><path d="M9.5 13.5l2 2 3.5-3.5"/>',
  cloudOff: '<path d="M7 18h10.5a4.5 4.5 0 00.5-8.97A6 6 0 006.2 10.1 4 4 0 007 18z"/><path d="M12 10v3M12 15.5h.01"/>',
  sync: '<path d="M20 11a8 8 0 00-14.3-4.9L4 8M4 13a8 8 0 0014.3 4.9L20 16"/><path d="M4 4v4h4M20 20v-4h-4"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-5M12 8h.01"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
  bell: '<path d="M6 16V11a6 6 0 0112 0v5l2 2H4z"/><path d="M10 21h4"/>',
  wallet: '<rect x="2" y="6" width="20" height="14" rx="2"/><path d="M2 10h20M16 15h2M6 6l10-3 1 3"/>',
  bill: '<path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 7h6M9 11h6M9 15h4"/>',
  ruler: '<rect x="2" y="8" width="20" height="8" rx="1.5"/><path d="M6 8v3M10 8v4M14 8v3M18 8v4"/>',
  check: '<path d="M5 12l5 5 9-11"/>',
  merge: '<path d="M6 3v6a6 6 0 006 6h0a6 6 0 016 6M18 3v6a6 6 0 01-6 6"/>',
};
const ic = (k, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24">${IC[k] || ''}</svg>`;
const initials = s => { const w = String(s).trim().split(/\s+/); return (w.length > 1 ? w[w.length - 2][0] + w[w.length - 1][0] : (w[0] || '?').slice(0, 2)).toUpperCase(); };
const avColor = s => { const p = [['#E7F0F9', '#0B4F8A'], ['#FFF3E6', '#B45309'], ['#E6F5EC', '#14804A'], ['#F0E9FB', '#6B3FB0'], ['#FDECEC', '#B42318'], ['#E6F7F8', '#0E7490']]; let h = 0; for (const c of nd(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return p[h % p.length]; };
const avatar = s => { const [bg, fg] = avColor(s); return `<div class="av" style="background:${bg};color:${fg}">${esc(initials(s))}</div>`; };

/* ================== ĐIỀU HƯỚNG ================== */
const $ = s => document.querySelector(s);
const app = $('#app');
let homeQuery = '';

function route() {
  const h = decodeURIComponent(location.hash.slice(1) || 'home');
  const [p, ...rest] = h.split('/');
  return { p, arg: rest.join('/') };
}
function go(h) { location.hash = h; }
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

function topbar(title, sub, back) {
  const p = route().p, tabP = ['ct', 'dt', 'tu'].includes(p);
  const cloud = `<button class="tb-btn" id="syncChip" data-act="sync-btn" aria-label="Đồng bộ Google Drive">${window.syncChipHTML ? syncChipHTML() : ic('cloud')}</button>`;
  const arrow = `<button class="tb-btn qp" data-act="quick-pick" aria-label="Chuyển nhanh sang mục khác"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button>`;
  const right = tabP ? arrow : cloud;
  const mic = `<button class="tb-btn" data-act="voice" aria-label="Hỏi bằng giọng nói">${ic('mic')}</button>`;
  $('#topbar').innerHTML = back
    ? `<button class="tb-btn" data-act="back" aria-label="Quay lại">${ic('back')} </button><h1>${esc(title)}${sub ? `<span class="sub">${esc(sub)}</span>` : ''}</h1>${right}${mic}`
    : `<button class="tb-btn" data-act="go-more" aria-label="Cài đặt và mục khác">${ic('gear')}</button><h1>${esc(title)}<span class="sub">${esc(sub || '')}</span></h1>${right}${p === 'home' ? '' : mic}`;
}
function tabbar(p) {
  const tabs = [['home', 'home', 'Trang chủ'], ['ct', 'build', 'Công trình'], ['dt', 'users', 'Đội trưởng'], ['tu', 'cash', 'Tạm ứng'], ['no', 'bell', 'Tra công nợ']];
  $('#tabbar').innerHTML = tabs.map(([k, i, l]) => `<a href="#${k}" class="${p === k ? 'on' : ''}">${ic(i)}<span>${l}</span></a>`).join('');
}

function render() {
  if (window.migrateHan) migrateHan();
  const { p, arg } = route();
  tabbar(['trash', 'more'].includes(p) ? '' : ['bc', 'cp', 'hd', 'kl'].includes(p) ? 'home' : p);
  const fn = { home: vHome, ct: arg ? () => vCT(arg) : vCTList, dt: arg ? () => vDT(arg) : vDTList, tu: vTU, more: vMore, trash: vTrash,
    bc: vBC, cp: vCP, hd: arg ? () => vHDUnit(arg) : vHD, no: vNo, kl: vKL }[p] || vHome;
  fn();
}

/* ================== KHỐI GIAO DIỆN DÙNG CHUNG ================== */
function moneyBox({ giao, ung, con }, title) {
  const p = pct(ung, giao);
  return `<div class="card hero">
    <h2>${esc(title)}</h2>
    <div class="lbl">Tổng tiền giao khoán</div>
    <div class="big">${fmt(giao)}</div>
    <div class="row3">
      <div class="pill"><div class="lbl">Đã tạm ứng</div><div class="v">${fmt(ung)}</div></div>
      <div class="pill"><div class="lbl">${con < 0 ? 'Ứng vượt' : 'Còn phải trả'}</div><div class="v">${fmt(Math.abs(con))}</div></div>
    </div>
    <div class="bar"><i class="${ung > giao ? 'over' : ''}" style="width:${p}%"></i></div>
    <div class="meta">Đã ứng ${p}% giá trị giao khoán</div>
  </div>`;
}
function mini3(s) {
  return `<div class="mini3"><div><small>Giao khoán</small><b>${fmtShort(s.giao)}</b></div><div><small>Đã ứng</small><b style="color:var(--ok)">${fmtShort(s.ung)}</b></div><div><small>${s.con < 0 ? 'Ứng vượt' : 'Còn lại'}</small><b style="color:var(--bad)">${fmtShort(Math.abs(s.con))}</b></div></div>`;
}
function searchBox(id, val, ph, small) {
  return `<div class="search ${small ? 'small' : ''}"><span class="s-ico">${ic('search')}</span>
    <input id="${id}" type="search" value="${esc(val)}" placeholder="${esc(ph)}" autocomplete="off" enterkeyhint="search">
    ${val ? `<button class="s-clear" data-act="clear" data-for="${id}" aria-label="Xoá">${ic('x')}</button>` : ''}
    <button class="s-mic" data-act="voice-search" data-for="${id}" aria-label="Nói để tìm">${ic('mic')}</button></div>`;
}
function hl(text, q) {
  const t = String(text); if (!q) return esc(t);
  const nt = nd(t), nq = nd(q); const i = nt.indexOf(nq);
  if (i < 0 || nt.length !== t.length) return esc(t);
  return esc(t.slice(0, i)) + '<mark>' + esc(t.slice(i, i + nq.length)) + '</mark>' + esc(t.slice(i + nq.length));
}
function ctItem(c, q) {
  const s = sumCT(c.id); const ds = leadersOfCT(c.id);
  return `<a class="item" href="#ct/${encodeURIComponent(c.id)}">${avatar(c.ten)}<div class="bd"><div class="t">${hl(c.ten, q)}</div>
    <div class="s">${DB.hm.filter(h => h.ctId === c.id).length} công việc${ds.length ? ' · ' + esc(ds.join(', ')) : ''}</div>${mini3(s)}</div></a>`;
}
function dtItem(n, q) {
  const s = sumDT(n);
  return `<a class="item" href="#dt/${encodeURIComponent(n)}">${avatar(n)}<div class="bd"><div class="t">${hl(n, q)}</div>
    <div class="s">${s.byCT.length} công trình${DB.phone[nd(n)] ? ' · ' + esc(DB.phone[nd(n)]) : ''}</div>${mini3(s)}</div></a>`;
}
function jobItem(h, opts = {}) {
  return `<button class="job" data-act="edit-hm" data-id="${h.id}">
    <div class="t"><span>${hl(h.ten, opts.q)}</span><span>${fmt(ttHM(h))}</span></div>
    <div class="s">${h.kl ? `<span>${fmtKL(h.kl)} ${esc(h.dv || '')} × ${fmtN(h.dg)} đ</span>` : ''}
    ${opts.showCT ? `<span class="chip b">${esc(ctName(h.ctId))}</span>` : ''}
    ${h.doi && !opts.hideDoi ? `<span class="chip">${ic('users')} ${hl(h.doi, opts.q)}</span>` : (!h.doi ? '<span class="chip" style="background:#FDECEC;color:#B42318">Chưa giao đội</span>' : '')} ${h.han && h.hanKieu ? hanChip(h) : ''}<span class="edit-in" data-act="edit-hm" data-full="1" data-id="${h.id}">${ic('edit')} Sửa</span></div>${h.ghiChu ? `<div class="s muted" style="font-size:.82rem;margin-top:4px">${esc(h.ghiChu)}</div>` : ''}${h.gop && h.gop.length ? `<span class="gop-in" data-act="gop-xem" data-id="${h.id}">${ic('merge')} Gộp ${h.gop.length} hạng mục · xem chi tiết</span>` : ''}</button>`;
}
function advItem(t, opts = {}) {
  const [y, m, d] = (t.ngay || '').split('-');
  return `<button class="adv" data-act="edit-tu" data-id="${t.id}"><div class="d"><b>${d || '--'}</b><small>${m || ''}/${y || ''}</small></div>
    <div class="bd"><div class="t">${opts.hideDoi ? esc(ctName(t.ctId)) : esc(t.doi)}</div><div class="s">${opts.hideDoi ? '' : esc(ctName(t.ctId))}${t.ghiChu ? (opts.hideDoi ? '' : ' · ') + esc(t.ghiChu) : ''}</div></div>
    <div class="m">${fmt(t.tien)}</div></button>`;
}
function emptyBox(icon, title, text, btns = '') {
  return `<div class="card empty"><div class="big-ic">${ic(icon)}</div><b>${esc(title)}</b><div>${text}</div>${btns}</div>`;
}

/* ================== TRANG CHỦ ================== */
function vHome() {
  const d = new Date();
  topbar('Theo dõi chi phí công trình', `Hôm nay ${d.toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}`);
  const all = sumAll();
  const has = DB.ct.length > 0;
  app.innerHTML = `
    ${searchBox('q', homeQuery, 'Tìm công trình, đội trưởng, công việc…')}
    <div id="qres"></div>
    <div id="homeBody">
      <button class="voice-cta" data-act="voice"><div class="mic">${ic('mic')}</div><b>Hỏi bằng giọng nói</b><span>VD: “Đội anh Hùng còn bao nhiêu?”</span></button>
      ${homeSummary()}${window.chartsHome ? chartsHome() : ''}
      ${has ? `<div class="muted center" style="margin:-4px 0 12px">${DB.ct.length} công trình · ${leaders().length} đội trưởng · ${DB.tu.length} lần tạm ứng</div>`
        : `<div class="muted center" style="margin:0 0 12px">Chưa có dữ liệu — bấm <b>Thêm công trình</b> bên dưới, hoặc nhập file Excel ở mục <b>Thêm</b>.</div>`}
      <div class="qa">
        <button data-act="add-tu"><span class="ic c1">${ic('cash')}</span>Nhập tạm ứng</button>
        <button data-act="add-hm"><span class="ic c3">${ic('plus')}</span>Nhập công việc</button>
        <button data-act="add-ct"><span class="ic c2">${ic('build')}</span>Thêm công trình</button>
        <button data-act="go" data-to="cp"><span class="ic c1">${ic('wallet')}</span>Nhập chi phí chung</button>
        <button data-act="go" data-to="hd"><span class="ic c3">${ic('bill')}</span>Nhập hoá đơn</button>
        <button data-act="go" data-to="bc"><span class="ic c4">${ic('report')}</span>Xem báo cáo</button>
        <button data-act="go" data-to="no"><span class="ic c5">${ic('bell')}</span>Tra công nợ</button>
        <button data-act="go" data-to="kl"><span class="ic c2">${ic('ruler')}</span>Tra khối lượng</button>
        <button data-act="sync-btn"><span class="ic c2">${ic('cloud')}</span>Đồng bộ Drive</button>
      </div>
      ${has ? homeTop() : ''}
    </div>`;
  if (homeQuery) doSearch(homeQuery);
}
function homeTop() {
  const rows = DB.ct.map(c => ({ c, s: sumCT(c.id) })).sort((a, b) => b.s.con - a.s.con).slice(0, 5);
  const ds = leaders().map(n => ({ n, s: sumDT(n) })).sort((a, b) => b.s.con - a.s.con).slice(0, 5);
  return `<div class="sec-title">Công trình còn phải trả nhiều <a href="#ct" class="muted">Xem tất cả</a></div>${rows.map(r => ctItem(r.c)).join('')}
    ${ds.length ? `<div class="sec-title">Đội trưởng còn phải trả nhiều <a href="#dt" class="muted">Xem tất cả</a></div>${ds.map(r => dtItem(r.n)).join('')}` : ''}`;
}
function doSearch(q) {
  homeQuery = q;
  const box = $('#qres'), body = $('#homeBody');
  if (!box) return;
  const k = nd(q);
  if (!k) { box.innerHTML = ''; body.hidden = false; return; }
  body.hidden = true;
  const cts = DB.ct.filter(c => nd(c.ten).includes(k));
  const ds = leaders().filter(n => nd(n).includes(k));
  const jobs = DB.hm.filter(h => nd(h.ten).includes(k) || nd(h.doi).includes(k) || nd(ctName(h.ctId)).includes(k)).slice(0, 60);
  let html = '';
  if (cts.length) html += `<div class="res-group"><h3>Công trình (${cts.length})</h3>${cts.map(c => ctItem(c, q)).join('')}</div>`;
  if (ds.length) html += `<div class="res-group"><h3>Đội trưởng (${ds.length})</h3>${ds.map(n => dtItem(n, q)).join('')}</div>`;
  if (jobs.length) {
    const tot = jobs.reduce((s, h) => s + ttHM(h), 0);
    html += `<div class="res-group"><h3>Công việc (${jobs.length}) — cộng ${fmt(tot)}</h3>${jobs.map(h => jobItem(h, { q, showCT: true })).join('')}</div>`;
  }
  box.innerHTML = html || emptyBox('search', 'Không tìm thấy', `Không có kết quả cho “${esc(q)}”. Thử gõ ngắn hơn, ví dụ chỉ tên đội trưởng.`);
}

/* ================== CÔNG TRÌNH ================== */
let ctQuery = '';
function vCTList() {
  topbar('Công trình', `${DB.ct.length} công trình`);
  const k = nd(ctQuery);
  const list = DB.ct.filter(c => !k || nd(c.ten).includes(k) || leadersOfCT(c.id).some(n => nd(n).includes(k)));
  app.innerHTML = `${searchBox('qct', ctQuery, 'Tìm công trình…', true)}
    ${DB.ct.length ? moneyBox(sumAll(), 'Tất cả công trình') : ''}${window.chartsCTList ? chartsCTList() : ''}
    <div id="ctlist">${list.map(c => ctItem(c, ctQuery)).join('') || emptyBox('build', 'Chưa có công trình', 'Bấm nút “Thêm công trình” ở góc dưới.')}</div>
    <button class="fab" data-act="add-ct">${ic('plus')} Thêm công trình</button>`;
}
function vCT(id) {
  const c = ctById(id);
  if (!c) { go('ct'); return; }
  const s = sumCT(id);
  const jobs = DB.hm.filter(h => h.ctId === id);
  const advs = DB.tu.filter(t => t.ctId === id).sort((a, b) => (b.ngay || '').localeCompare(a.ngay || ''));
  const ds = [...new Set([...leadersOfCT(id), ...advs.map(t => t.doi)])];
  topbar(c.ten, `${jobs.length} công việc · ${ds.length} đội`, true);
  const byDoi = ds.map(n => {
    const g = jobs.filter(h => sameName(h.doi, n)).reduce((a, h) => a + ttHM(h), 0);
    const u = advs.filter(t => sameName(t.doi, n)).reduce((a, t) => a + round(t.tien), 0);
    return { n, giao: g, ung: u, con: g - u };
  });
  app.innerHTML = `${moneyBox(s, 'Tổng hợp công trình')}${window.chartsCT ? chartsCT(id, byDoi, jobs) : ''}
    <div class="btns"><button class="btn ok" data-act="add-tu" data-ct="${id}">${ic('cash')} Tạm ứng</button><button class="btn" data-act="add-hm" data-ct="${id}">${ic('plus')} Công việc</button></div>
    ${byDoi.length ? `<div class="sec-title">Theo đội trưởng</div>${byDoi.map(r => `<a class="item" href="#dt/${encodeURIComponent(r.n)}">${avatar(r.n)}<div class="bd"><div class="t">${esc(r.n)}</div>${mini3(r)}</div></a>`).join('')}` : ''}
    ${c.han ? `<div class="card" style="padding:12px 16px">${ic('bell')} <b>${esc(hanText(c))}</b> ${hanChip(c)}</div>` : ''}
    <div class="sec-title">Công việc giao khoán <small>${fmt(s.giao)}</small></div>
    ${jobs.length ? jobListHTML(id, jobs) : '<div class="card muted center">Chưa có công việc. Bấm “+ Công việc”.</div>'}
    ${jobs.length ? `<div class="btns">${jobs.length > 1 ? `<button class="btn ghost" data-act="gop" data-ct="${id}">${ic('merge')} Gộp công việc</button>` : ''}${DB.ct.length > 1 ? `<button class="btn ghost" data-act="sel-mode" data-ct="${id}">${ic('up')} Chuyển sang CT khác</button>` : ''}<a class="btn ghost" href="#kl" data-act="kl-ct" data-ct="${id}">${ic('ruler')} Tổng khối lượng</a></div>` : ''}
    <div class="sec-title">Các lần tạm ứng <small>${fmt(s.ung)}</small></div>
    ${advs.map(t => advItem(t)).join('') || '<div class="card muted center">Chưa tạm ứng lần nào.</div>'}
    <div class="btns mt"><button class="btn ghost" data-act="edit-ct" data-id="${id}">${ic('edit')} Sửa tên</button><button class="btn danger-ghost" data-act="del-ct" data-id="${id}">${ic('trash')} Xoá</button></div>`;
}

/* ================== ĐỘI TRƯỞNG ================== */
let dtQuery = '';
function vDTList() {
  const ls = leaders();
  topbar('Đội trưởng', `${ls.length} người nhận khoán`);
  const k = nd(dtQuery);
  const list = ls.filter(n => !k || nd(n).includes(k)).map(n => ({ n, s: sumDT(n) })).sort((a, b) => b.s.con - a.s.con);
  app.innerHTML = `${window.chartsDTList ? chartsDTList() : ''}${searchBox('qdt', dtQuery, 'Tìm tên đội trưởng…', true)}
    <div id="dtlist">${list.map(r => dtItem(r.n, dtQuery)).join('') || emptyBox('users', 'Chưa có đội trưởng', 'Tên đội trưởng sẽ tự xuất hiện khi bạn giao công việc cho họ.')}</div>`;
}
function vDT(name) {
  const real = leaders().find(n => sameName(n, name)) || name;
  const s = sumDT(real);
  if (!s.hm.length && !s.tu.length) { go('dt'); return; }
  topbar(real, `Nhận ${s.byCT.length} công trình`, true);
  const phone = DB.phone[nd(real)];
  app.innerHTML = `${moneyBox(s, 'Tổng hợp đội trưởng')}${window.chartsDT ? chartsDT(s) : ''}
    <div class="btns"><button class="btn ok" data-act="add-tu" data-doi="${esc(real)}">${ic('cash')} Tạm ứng</button><button class="btn" data-act="add-hm" data-doi="${esc(real)}">${ic('plus')} Thêm công việc</button>
    ${phone ? `<a class="btn ghost" href="tel:${esc(phone)}">${ic('phone')} Gọi</a>` : `<button class="btn ghost" data-act="edit-dt" data-name="${esc(real)}">${ic('phone')} Thêm SĐT</button>`}</div>
    <div class="sec-title">Theo từng công trình</div>
    ${s.byCT.map(r => { const js = s.hm.filter(h => h.ctId === r.id), key = real + '|' + r.id;
      return `<div class="ctw"><a class="item" href="#ct/${encodeURIComponent(r.id)}">${avatar(r.ten)}<div class="bd"><div class="t">${esc(r.ten)}</div><div class="s">${r.soViec} công việc</div>${mini3(r)}</div></a>
      ${js.length ? `<details class="ctj" data-k="${esc(key)}" ${window.dtOpen && dtOpen.has(key) ? 'open' : ''}><summary><span class="ctj-show">▾ Hiện ${js.length} công việc</span><span class="ctj-hide">▴ Ẩn công việc</span><b>${fmtShort(js.reduce((x, h) => x + ttHM(h), 0))}</b></summary>
      <div class="ctj-b">${js.map(h => jobItem(h, { hideDoi: true })).join('')}</div></details>` : ''}</div>`; }).join('')}
    ${s.hm.some(h => !s.byCT.some(r => r.id === h.ctId)) ? `<div class="sec-title">Công việc chưa gắn công trình</div>${s.hm.filter(h => !s.byCT.some(r => r.id === h.ctId)).map(h => jobItem(h, { showCT: true, hideDoi: true })).join('')}` : ''}
    <div class="sec-title">Các lần tạm ứng <small>${fmt(s.ung)}</small></div>
    ${s.tu.sort((a, b) => (b.ngay || '').localeCompare(a.ngay || '')).map(t => advItem(t, { hideDoi: true })).join('') || '<div class="card muted center">Chưa tạm ứng lần nào.</div>'}
    <div class="btns one mt"><button class="btn ghost" data-act="edit-dt" data-name="${esc(real)}">${ic('edit')} Sửa tên / số điện thoại</button></div>`;
}

/* ================== TẠM ỨNG ================== */
let tuFilter = 'all';
function vTU() {
  const all = DB.tu.slice().sort((a, b) => (b.ngay || '').localeCompare(a.ngay || ''));
  const now = todayISO().slice(0, 7);
  const list = tuFilter === 'month' ? all.filter(t => (t.ngay || '').startsWith(now)) : all;
  const tot = list.reduce((s, t) => s + round(t.tien), 0);
  topbar('Tạm ứng', `${DB.tu.length} lần · ${fmtShort(sumAll().ung)}`);
  app.innerHTML = `<div class="seg"><button class="${tuFilter === 'all' ? 'on' : ''}" data-act="tuf" data-v="all">Tất cả</button><button class="${tuFilter === 'month' ? 'on' : ''}" data-act="tuf" data-v="month">Tháng này</button></div>
    ${window.chartsTU ? chartsTU(list) : ''}
    <div class="card"><div class="stat"><span class="k">${tuFilter === 'month' ? 'Tạm ứng trong tháng' : 'Tổng đã tạm ứng'}</span><span class="v ok">${fmt(tot)}</span></div><div class="stat"><span class="k">Số lần</span><span class="v">${list.length}</span></div></div>
    ${list.map(t => advItem(t)).join('') || emptyBox('cash', 'Chưa có tạm ứng', 'Bấm nút “Nhập tạm ứng” để ghi lần ứng tiền cho đội trưởng.')}
    <button class="fab" data-act="add-tu">${ic('plus')} Nhập tạm ứng</button>`;
}

/* ================== THÙNG RÁC ================== */
function vTrash() {
  if (purgeTrash()) persist();
  const list = (DB.trash || []).slice().sort((a, b) => b.at - a.at);
  topbar('Thùng rác', `${list.length} mục · tự xoá sau ${TRASH_DAYS} ngày`, true);
  const kindName = { ct: 'Công trình', hm: 'Công việc', tu: 'Tạm ứng', cp: 'Chi phí chung', nhom: 'Loại chi phí', hd: 'Hoá đơn', ck: 'Chuyển tiền HĐ' };
  const row = t => {
    const r = t.rec, left = Math.max(1, Math.ceil((t.at + TRASH_DAYS * DAY_MS - Date.now()) / DAY_MS));
    let title, sub, money;
    if (t.kind === 'ct') {
      const hm = (t.kids || {}).hm || [], tu = (t.kids || {}).tu || [];
      title = r.ten; sub = `${hm.length} công việc · ${tu.length} lần tạm ứng`; money = hm.reduce((a, h) => a + ttHM(h), 0);
    } else if (t.kind === 'hm') { title = r.ten; sub = `${trashCtName(r.ctId)}${r.doi ? ' · ' + r.doi : ''}`; money = ttHM(r); }
    else if (t.kind === 'tu') { title = `${r.doi} — ${fmtDate(r.ngay)}`; sub = trashCtName(r.ctId) + (r.ghiChu ? ' · ' + r.ghiChu : ''); money = r.tien; }
    else if (t.kind === 'cp') { title = r.ten; sub = nhomName(r.nhom); money = cpPhai(r); }
    else if (t.kind === 'nhom') { const k = (t.kids || {}).cp || []; title = r.ten; sub = `${k.length} khoản chi phí`; money = k.reduce((a, x) => a + cpPhai(x), 0); }
    else if (t.kind === 'hd') { title = `${r.donVi}${r.soHD ? ' — HĐ ' + r.soHD : ''}`; sub = fmtDate(r.ngay); money = r.tien; }
    else { title = `${r.donVi} — ${fmtDate(r.ngay)}`; sub = 'Tiền đã chuyển' + (r.ghiChu ? ' · ' + r.ghiChu : ''); money = r.tien; }
    return `<div class="card trash-item">
      <div class="t-top"><span class="chip ${t.kind === 'ct' ? 'b' : t.kind === 'tu' ? 'g' : ''}">${kindName[t.kind]}</span><span class="left ${left <= 2 ? 'urgent' : ''}">Còn ${left} ngày</span></div>
      <div class="t-name">${esc(title)}</div><div class="muted">${esc(sub)}</div>
      <div class="t-money">${fmt(money)}</div>
      <div class="muted" style="font-size:.8rem">Xoá lúc ${new Date(t.at).toLocaleString('vi-VN')}</div>
      <div class="btns" style="margin-bottom:0"><button class="btn ok" data-act="trash-restore" data-id="${esc(t.id)}">${ic('back')} Khôi phục</button><button class="btn danger-ghost" data-act="trash-kill" data-id="${esc(t.id)}">Xoá hẳn</button></div></div>`;
  };
  app.innerHTML = `<div class="note b">${ic('info')} Mục đã xoá được giữ <b>${TRASH_DAYS} ngày</b>. Bấm <b>Khôi phục</b> để lấy lại. Quá ${TRASH_DAYS} ngày sẽ tự xoá vĩnh viễn.</div>
    ${list.map(row).join('') || emptyBox('trash', 'Thùng rác trống', 'Chưa có mục nào bị xoá.')}
    ${list.length ? `<div class="btns one"><button class="btn danger-ghost" data-act="trash-empty">${ic('trash')} Dọn sạch thùng rác</button></div>` : ''}`;
}

/* ================== THÊM / CÀI ĐẶT ================== */
function vMore() {
  topbar('Dữ liệu & tiện ích', DB.updated ? 'Cập nhật ' + new Date(DB.updated).toLocaleString('vi-VN') : '');
  app.innerHTML = `
    ${window.settingsHTML ? settingsHTML() : ''}
    <div class="sec-title">Đồng bộ giữa các máy</div>
    <div id="syncPanel">${window.syncPanelHTML ? syncPanelHTML() : ''}</div>
    <div class="sec-title">Nhập dữ liệu</div>
    <button class="item" data-act="template"><div class="av" style="background:var(--ok-l);color:var(--ok)">${ic('down')}</div><div class="bd"><div class="t">1. Tải file Excel mẫu về điền</div><div class="s">Mẫu có sẵn khung, công thức thành tiền</div></div>${ic('chev', 'chev')}</button>
    <button class="item" data-act="pick-file"><div class="av" style="background:var(--acc-l);color:#C25E0F">${ic('up')}</div><div class="bd"><div class="t">2. Tải file đã điền lên</div><div class="s">Nhập nhanh công trình, công việc, đơn giá, đội trưởng, tạm ứng</div></div>${ic('chev', 'chev')}</button>
    <div class="sec-title">Báo cáo</div>
    <a class="item" href="#bc"><div class="av" style="background:#F0E9FB;color:#6B3FB0">${ic('report')}</div><div class="bd"><div class="t">Xem báo cáo</div><div class="s">Xem ngay trong máy, có ô tìm kiếm nhanh</div></div>${ic('chev', 'chev')}</a>
    <button class="item" data-act="report"><div class="av" style="background:#F0E9FB;color:#6B3FB0">${ic('excel')}</div><div class="bd"><div class="t">Xuất báo cáo Excel</div><div class="s">Tổng hợp, chi tiết, tạm ứng, chi phí chung, hoá đơn, công nợ, khối lượng</div></div>${ic('chev', 'chev')}</button>
    <a class="item" href="#no"><div class="av" style="background:var(--bad-l);color:var(--bad)">${ic('bell')}</div><div class="bd"><div class="t">Tra cứu công nợ cần trả</div><div class="s">Nhập số ngày, xem chi tiết từng người, từng đơn vị</div></div>${ic('chev', 'chev')}</a>
    <a class="item" href="#kl"><div class="av" style="background:var(--pri-l);color:var(--pri)">${ic('ruler')}</div><div class="bd"><div class="t">Tra tổng khối lượng</div><div class="s">Theo từng công trình hoặc toàn bộ, kèm đơn giá, thành tiền</div></div>${ic('chev', 'chev')}</a>
    <div class="sec-title">Chi phí &amp; hoá đơn</div>
    <a class="item" href="#cp"><div class="av" style="background:var(--ok-l);color:var(--ok)">${ic('wallet')}</div><div class="bd"><div class="t">Chi phí chung công ty</div><div class="s">Chi phí bên A, lương lái xe lái máy, lương văn phòng…</div></div>${ic('chev', 'chev')}</a>
    <a class="item" href="#hd"><div class="av" style="background:var(--acc-l);color:#C25E0F">${ic('bill')}</div><div class="bd"><div class="t">Công nợ hoá đơn</div><div class="s">Hoá đơn theo đơn vị, tiền đã chuyển, còn nợ</div></div>${ic('chev', 'chev')}</a>
    <div class="sec-title">An toàn dữ liệu</div>
    <div class="note b">${ic('shield')} Dữ liệu lưu trên điện thoại này. Nếu chưa bật đồng bộ Google Drive, nên <b>sao lưu</b> mỗi tuần và gửi file qua Zalo/Email để cất giữ.</div>
    <button class="item" data-act="backup"><div class="av" style="background:var(--pri-l);color:var(--pri)">${ic('down')}</div><div class="bd"><div class="t">Sao lưu dữ liệu</div><div class="s">Tải về 1 file .json</div></div>${ic('chev', 'chev')}</button>
    <button class="item" data-act="restore"><div class="av" style="background:var(--pri-l);color:var(--pri)">${ic('up')}</div><div class="bd"><div class="t">Khôi phục từ bản sao lưu</div><div class="s">Chọn file .json đã sao lưu</div></div>${ic('chev', 'chev')}</button>
    <a class="item" href="#trash"><div class="av" style="background:#FFF3E6;color:#B45309">${ic('trash')}</div><div class="bd"><div class="t">Thùng rác${(DB.trash || []).length ? ` (${DB.trash.length})` : ''}</div><div class="s">Mục đã xoá được giữ ${TRASH_DAYS} ngày, có thể khôi phục</div></div>${ic('chev', 'chev')}</a>
    <button class="item" data-act="wipe"><div class="av" style="background:var(--bad-l);color:var(--bad)">${ic('trash')}</div><div class="bd"><div class="t" style="color:var(--bad)">Xoá toàn bộ dữ liệu</div><div class="s">Chuyển hết vào thùng rác, khôi phục được trong ${TRASH_DAYS} ngày</div></div></button>
    <div class="sec-title">Hướng dẫn nhanh</div>
    <div class="card" style="font-size:.95rem">
      <p style="margin-top:0"><b>1. Cài lên màn hình chính:</b> mở bằng Chrome (Android) hoặc Safari (iPhone) → bấm menu ⋮ hoặc nút Chia sẻ → “Thêm vào màn hình chính”.</p>
      <p><b>2. Nhập Excel:</b> cột Hạng mục, Khối lượng, Đơn vị, Đơn giá, Thành tiền, Đội trưởng. Dòng chỉ có tên (vd “Công trình A”) là tên công trình, các dòng bên dưới là công việc của công trình đó.</p>
      <p><b>3. Tạm ứng:</b> chọn đội trưởng, công trình, gõ số tiền. Ứng dụng tự trừ ra số còn phải trả.</p>
      <p style="margin-bottom:0"><b>4. Hỏi giọng nói:</b> bấm nút micro, nói ví dụ “công trình A đã tạm ứng bao nhiêu”, “đội anh Hùng còn lại bao nhiêu”, “tổng công ty còn nợ bao nhiêu”.</p>
    </div>
    <button class="item" data-act="whats-new"><div class="av" style="background:var(--pri-l);color:var(--pri)">${ic('info')}</div><div class="bd"><div class="t">Phiên bản ${APP_VERSION}</div><div class="s">Xem có gì mới</div></div>${ic('chev', 'chev')}</button>`;
}

/* ================== BẢNG NHẬP (SHEET) ================== */
let sheetSubmit = null;
let sheetConfirm = false, sheetTitle = '';
function openSheet(title, body, onSubmit, opts = {}) {
  const el = $('#sheet');
  if (el.hidden && window.pushLayer) pushLayer();
  sheetSubmit = onSubmit;
  sheetConfirm = !!onSubmit && /^(Sửa|Thêm|Nhập|Thông tin)/.test(title) && !/Excel/.test(title); sheetTitle = title;
  el.innerHTML = `<form class="sheet" id="sheetForm" autocomplete="off"><div class="grab"></div><h2>${esc(title)}<button type="button" class="x" data-act="close-sheet" aria-label="Đóng">${ic('x')}</button></h2>
    ${body}
    ${onSubmit ? `<button class="btn ${opts.cls || 'ok'} block" type="submit" style="margin-top:6px">${opts.ok || 'Lưu lại'}</button>` : ''}
    ${opts.del ? `<button class="btn danger-ghost block" type="button" data-act="${opts.del}" data-id="${opts.delId || ''}" style="margin-top:10px">${ic('trash')} Xoá</button>` : ''}
  </form>`;
  el.hidden = false;
  document.body.style.overflow = 'hidden';
  const f = el.querySelector('input:not([type=hidden]),select');
  if (f && !opts.noFocus) setTimeout(() => f.focus(), 250);
}
function closeSheet() { $('#sheet').hidden = true; $('#sheet').innerHTML = ''; document.body.style.overflow = ''; sheetSubmit = null; }
$('#sheet').addEventListener('submit', e => {
  e.preventDefault();
  if (!sheetSubmit) return;
  const fd = Object.fromEntries(new FormData(e.target).entries());
  const go = () => { if (sheetSubmit(fd, e.target) !== false) closeSheet(); };
  if (window.cfmOn && cfmOn() && sheetConfirm) cfmSave(e.target, go); else go();
});
$('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });

const fld = (name, label, val = '', o = {}) => `<div class="fld"><label for="f_${name}">${label}</label>
  <input id="f_${name}" name="${name}" value="${esc(val)}" ${o.type ? `type="${o.type}"` : ''} ${o.money ? 'inputmode="numeric" data-money="1"' : ''} ${o.dec ? 'inputmode="decimal"' : ''} ${o.list ? `list="${o.list}"` : ''} ${o.req ? 'required' : ''} placeholder="${esc(o.ph || '')}">
  ${o.money ? `<div class="money-say" id="say_${name}">${val ? moneyWords(parseNum(val)) : ''}</div>` : ''}${o.hint ? `<div class="hint">${o.hint}</div>` : ''}</div>`;
const dlist = (id, arr) => `<datalist id="${id}">${arr.map(v => `<option value="${esc(v)}">`).join('')}</datalist>`;
const ctSelect = (sel, ids) => {
  const list = ids ? DB.ct.filter(c => ids.includes(c.id)) : DB.ct;
  return `<div class="fld"><label for="f_ctId">Công trình</label><select id="f_ctId" name="ctId" required><option value="">— Chọn công trình —</option>${list.map(c => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.ten)}</option>`).join('')}</select></div>`;
};
const picks = (target, arr) => arr.length ? `<div class="picks" data-target="${target}">${arr.slice(0, 12).map(v => `<button type="button" data-act="pick" data-v="${esc(v)}">${esc(v)}</button>`).join('')}</div>` : '';

// Ô tiền: tự thêm dấu chấm phân cách nghìn, hiện số bằng chữ
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset && t.dataset.money) {
    const digits = t.value.replace(/[^\d]/g, '');
    t.value = digits ? (+digits).toLocaleString('vi-VN') : '';
    const say = document.getElementById('say_' + t.name);
    if (say) say.textContent = digits ? moneyWords(+digits) : '';
  }
  if (t.id === 'q') doSearch(t.value);
  if (t.id === 'qct') { ctQuery = t.value; liveList('ctlist', () => { const k = nd(ctQuery); return DB.ct.filter(c => !k || nd(c.ten).includes(k) || leadersOfCT(c.id).some(n => nd(n).includes(k))).map(c => ctItem(c, ctQuery)).join('') || '<div class="card muted center">Không tìm thấy.</div>'; }); }
  if (t.id === 'qdt') { dtQuery = t.value; liveList('dtlist', () => { const k = nd(dtQuery); return leaders().filter(n => !k || nd(n).includes(k)).map(n => dtItem(n, dtQuery)).join('') || '<div class="card muted center">Không tìm thấy.</div>'; }); }
  if (t.form && t.form.id === 'sheetForm' && (t.name === 'kl' || t.name === 'dg' || t.name === 'tt')) updCalc(t.form);
});
function liveList(id, fn) { const el = document.getElementById(id); if (el) el.innerHTML = fn(); }
function updCalc(f) {
  if (!f.kl || !f.dg) return;
  const kl = parseNum(f.kl.value), dg = parseNum(f.dg.value);
  const out = f.querySelector('#calcOut');
  if (out) out.textContent = fmt(kl && dg ? kl * dg : parseNum(f.tt ? f.tt.value : 0));
}

/* --------- Form: công trình --------- */
function formCT(id) {
  const c = id ? ctById(id) : null;
  openSheet(c ? 'Sửa công trình' : 'Thêm công trình', fld('ten', 'Tên công trình', c ? c.ten : '', { req: true, ph: 'Ví dụ: Công trình A' }) + fld('ghiChu', 'Ghi chú <small>(không bắt buộc)</small>', c ? c.ghiChu : '', { ph: 'Lý trình, địa điểm…' }),
    d => {
      const ten = d.ten.trim(); if (!ten) return false;
      const h = {};
      const dup = DB.ct.find(x => sameName(x.ten, ten) && x.id !== id);
      if (dup) { toast('Đã có công trình trùng tên này'); return false; }
      if (c) { Object.assign(c, { ten, ghiChu: d.ghiChu }, h); save(); render(); toast('Đã lưu'); }
      else { const n = Object.assign({ id: uid(), ten, ghiChu: d.ghiChu }, h); DB.ct.push(n); save(); toast('Đã thêm công trình'); go('ct/' + n.id); }
    });
}

/* --------- Form: công việc giao khoán --------- */
const UNITS = ['m2', 'm3', 'm', 'md', 'tấn', 'cái', 'công', 'rọ', 'm3 rọ', 'km', 'tim'];
let lastHmCt = '';
function formHM(ctId, id, preDoi) {
  const h = id ? DB.hm.find(x => x.id === id) : null;
  if (h) ctId = h.ctId;
  const jobNames = [...new Set(DB.hm.map(x => x.ten))];
  openSheet(h ? 'Sửa công việc' : 'Thêm công việc giao khoán',
    ctSelect(ctId) + (h && DB.ct.length > 1 ? '<div class="hint muted" style="margin:-8px 2px 12px">Nhập nhầm công trình? Chọn lại công trình đúng ở trên rồi bấm Lưu để chuyển sang.</div>' : '') +
    (h && window.gopBtnHTML ? gopBtnHTML(h) : '') +
    (h && h.gop ? `<div class="note b">Dòng này gộp từ ${h.gop.length} hạng mục. <button type="button" class="linkbtn" data-act="gop-xem" data-id="${h.id}">Xem chi tiết</button></div>` : '') +
    fld('ten', 'Tên công việc', h ? h.ten : '', { req: true, ph: 'Ví dụ: Láng nhựa' }) +
    `<div class="row2">${fld('kl', 'Khối lượng', h && h.kl ? String(h.kl).replace('.', ',') : '', { dec: true, ph: '0' })}${fld('dv', 'Đơn vị', h ? h.dv : '', { list: 'dlUnit', ph: 'm2' })}</div>` + dlist('dlUnit', UNITS) +
    fld('dg', 'Đơn giá khoán (đồng)', h && h.dg ? fmtN(h.dg) : '', { money: true, ph: '0' }) +
    `<div class="calc"><span>Thành tiền</span><b id="calcOut">${fmt(h ? ttHM(h) : 0)}</b></div>` +
    fld('tt', 'Hoặc nhập thẳng thành tiền <small>(khi không có KL, đơn giá)</small>', h && !h.dg && h.tt ? fmtN(h.tt) : '', { money: true, ph: '0' }) +
    fld('doi', 'Đội trưởng nhận khoán', h ? h.doi : (preDoi || ''), { list: 'dlDoi', ph: 'Gõ tên hoặc chọn bên dưới' }) + dlist('dlDoi', leaders()) + picks('doi', leaders()) +
    fld('ghiChu', 'Ghi chú <small>(không bắt buộc)</small>', h ? h.ghiChu || '' : '', { ph: 'Lý trình, vị trí…' }) +
    hanFields(h && h.hanKieu, h && h.han, 'Thời hạn trả tiền khoán cho công việc này'),
    d => {
      if (!d.ctId) { toast('Hãy chọn công trình'); return false; }
      const hn = readHan(d); if (!hn) return false;
      const rec = { ctId: d.ctId, ten: d.ten.trim(), kl: parseNum(d.kl), dv: d.dv.trim(), dg: parseNum(d.dg), tt: parseNum(d.tt), doi: d.doi.trim(), ghiChu: d.ghiChu.trim(), hanKieu: hn.hanKieu, han: hn.han };
      if (!rec.ten) return false;
      const moved = h && h.ctId !== rec.ctId;
      if (h) Object.assign(h, rec); else DB.hm.push(Object.assign({ id: uid() }, rec));
      lastHmCt = rec.ctId;
      save(); render(); toast(moved ? `Đã chuyển công việc sang “${ctName(rec.ctId)}”` : h ? 'Đã lưu công việc' : `Đã thêm công việc vào “${ctName(rec.ctId)}”`);
    }, { del: h ? 'del-hm' : '', delId: id });
  if (window.enhanceTen) enhanceTen(ctId);
}

/* --------- Form: tạm ứng --------- */
function formTU(pre = {}, id) {
  const t = id ? DB.tu.find(x => x.id === id) : null;
  const doi = t ? t.doi : (pre.doi || '');
  const ctId = t ? t.ctId : (pre.ct || '');
  let ids = null;
  if (doi && !ctId) { const s = sumDT(doi); if (s.byCT.length) ids = s.byCT.map(r => r.id); }
  const sel = ctId || (ids && ids.length === 1 ? ids[0] : '');
  const doiList = ctId ? leadersOfCT(ctId) : leaders();
  openSheet(t ? 'Sửa lần tạm ứng' : 'Nhập tạm ứng',
    fld('doi', 'Đội trưởng nhận tiền', doi, { req: true, list: 'dlDoi', ph: 'Gõ tên hoặc chọn bên dưới' }) + dlist('dlDoi', leaders()) + picks('doi', doiList.length ? doiList : leaders()) +
    `<div id="ctSelWrap">${ctSelect(sel, ids)}</div>` +
    fld('tien', 'Số tiền tạm ứng (đồng)', t ? fmtN(t.tien) : '', { money: true, req: true, ph: '0' }) +
    `<div class="row2">${fld('ngay', 'Ngày', t ? t.ngay : todayISO(), { type: 'date', req: true })}${fld('ghiChu', 'Ghi chú', t ? t.ghiChu : '', { ph: 'Đợt 1, chuyển khoản…' })}</div>`,
    d => {
      const rec = { doi: d.doi.trim(), ctId: d.ctId, tien: parseNum(d.tien), ngay: d.ngay || todayISO(), ghiChu: d.ghiChu.trim() };
      if (!rec.doi) { toast('Hãy nhập tên đội trưởng'); return false; }
      if (!rec.ctId) { toast('Hãy chọn công trình'); return false; }
      if (!(rec.tien > 0)) { toast('Số tiền phải lớn hơn 0'); return false; }
      const known = leaders().find(n => sameName(n, rec.doi)); if (known) rec.doi = known;
      if (t) Object.assign(t, rec); else DB.tu.push(Object.assign({ id: uid() }, rec));
      save(); render();
      const s = sumDT(rec.doi);
      toast(`Đã lưu. ${rec.doi} còn phải trả ${fmt(s.con)}`);
    }, { del: t ? 'del-tu' : '', delId: id, noFocus: !!doi });
  // Khi đổi đội trưởng: lọc lại danh sách công trình của đội đó
  const inp = $('#f_doi');
  const refilter = () => {
    const s = sumDT(inp.value);
    const cur = $('#f_ctId').value;
    const list = s.byCT.length ? s.byCT.map(r => r.id) : null;
    $('#ctSelWrap').innerHTML = ctSelect(list && list.length === 1 ? list[0] : (list && !list.includes(cur) ? '' : cur), list);
  };
  if (!ctId) inp.addEventListener('change', refilter);
  inp._refilter = ctId ? null : refilter;
}

/* --------- Form: đội trưởng (đổi tên, SĐT) --------- */
function formDT(name) {
  openSheet('Thông tin đội trưởng', fld('ten', 'Họ tên', name, { req: true }) + fld('sdt', 'Số điện thoại', DB.phone[nd(name)] || '', { type: 'tel', ph: '09xx xxx xxx' }) +
    '<div class="hint muted">Đổi tên sẽ cập nhật cho tất cả công việc và tạm ứng của người này.</div><br>',
    d => {
      const nn = d.ten.trim(); if (!nn) return false;
      const k = nd(name);
      DB.hm.forEach(h => { if (nd(h.doi) === k) h.doi = nn; });
      DB.tu.forEach(t => { if (nd(t.doi) === k) t.doi = nn; });
      delete DB.phone[k]; // save() tự ghi nhận việc xoá
      if (d.sdt.trim()) DB.phone[nd(nn)] = d.sdt.trim();
      save(); toast('Đã lưu');
      if (nd(nn) !== k) go('dt/' + encodeURIComponent(nn)); else render();
    });
}

/* ================== SỰ KIỆN CHUNG ================== */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const a = b.dataset.act, id = b.dataset.id;
  switch (a) {
    case 'back': history.length > 1 ? history.back() : go('home'); break;
    case 'close-sheet': closeSheet(); break;
    case 'voice': openVoice(); break;
    case 'voice-search': voiceSearch(b.dataset.for); break;
    case 'clear': {
      const f = b.dataset.for;
      if (f === 'q') homeQuery = ''; if (f === 'qct') ctQuery = ''; if (f === 'qdt') dtQuery = '';
      render(); const i = document.getElementById(f); if (i) i.focus(); break;
    }
    case 'add-ct': formCT(); break;
    case 'edit-ct': formCT(id); break;
    case 'del-ct': {
      const c = ctById(id), s = sumCT(id);
      if (confirm(`Chuyển "${c.ten}" vào thùng rác?\nKèm ${DB.hm.filter(h => h.ctId === id).length} công việc và ${DB.tu.filter(t => t.ctId === id).length} lần tạm ứng (${fmt(s.ung)}).\nCó thể khôi phục trong ${TRASH_DAYS} ngày.`)) {
        trashCT(id); save(); toast('Đã chuyển công trình vào thùng rác', id); go('ct');
      }
      break;
    }
    case 'add-hm':
      if (!DB.ct.length) { toast('Hãy thêm công trình trước'); formCT(); break; }
      { let c0 = b.dataset.ct; const dd = b.dataset.doi;
        if (!c0 && dd) { const ids = sumDT(dd).byCT.map(r => r.id); c0 = ids.length === 1 ? ids[0] : (ids.includes(lastHmCt) ? lastHmCt : ''); }
        formHM(c0 || (ctById(lastHmCt) ? lastHmCt : (DB.ct.length === 1 ? DB.ct[0].id : '')), null, dd); break; }
    case 'edit-hm': formHM(null, id); break;
    case 'del-hm': if (confirm(`Chuyển công việc này vào thùng rác?\nCó thể khôi phục trong ${TRASH_DAYS} ngày.`)) { trashOne('hm', id); save(); closeSheet(); render(); toast('Đã chuyển vào thùng rác', id); } break;
    case 'add-tu':
      if (!DB.ct.length) { toast('Hãy thêm công trình trước'); formCT(); break; }
      formTU({ ct: b.dataset.ct, doi: b.dataset.doi }); break;
    case 'edit-tu': formTU({}, id); break;
    case 'del-tu': if (confirm(`Chuyển lần tạm ứng này vào thùng rác?\nCó thể khôi phục trong ${TRASH_DAYS} ngày.`)) { trashOne('tu', id); save(); closeSheet(); render(); toast('Đã chuyển vào thùng rác', id); } break;
    case 'trash-restore': if (restoreTrash(id)) { $('#toast').hidden = true; render(); } break;
    case 'trash-kill': if (confirm('Xoá vĩnh viễn mục này? Không thể lấy lại.')) { trashForget(id); persist(); window.onDataSaved && onDataSaved(); render(); toast('Đã xoá vĩnh viễn'); } break;
    case 'trash-empty': if (confirm(`Xoá vĩnh viễn toàn bộ ${(DB.trash || []).length} mục trong thùng rác? Không thể lấy lại.`)) { (DB.trash || []).slice().forEach(t => trashForget(t.id)); persist(); window.onDataSaved && onDataSaved(); render(); toast('Đã dọn sạch thùng rác'); } break;
    case 'edit-dt': formDT(b.dataset.name); break;
    case 'pick': {
      const wrap = b.closest('.picks'); const inp = wrap.parentElement.querySelector(`[name="${wrap.dataset.target}"]`);
      inp.value = b.dataset.v; wrap.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      if (inp._refilter) inp._refilter();
      break;
    }
    case 'tuf': tuFilter = b.dataset.v; render(); break;
    case 'import': importGuide(); break;
    case 'pick-file': closeSheet(); $('#fileExcel').value = ''; $('#fileExcel').click(); break;
    case 'do-update': doUpdate(); break;
    case 'whats-new': showWhatsNew(true); break;
    case 'template': downloadTemplate(); break;
    case 'report': exportReport(); break;
    case 'go': go(b.dataset.to); break;
    case 'backup': backup(); break;
    case 'restore': $('#fileBackup').value = ''; $('#fileBackup').click(); break;
    case 'wipe':
      if (confirm(`Chuyển TOÀN BỘ dữ liệu vào thùng rác?\nCó thể khôi phục trong ${TRASH_DAYS} ngày.`)) { trashAll(); save(); toast('Đã chuyển toàn bộ vào thùng rác'); go('home'); render(); }
      break;
    case 'demo': loadDemo(); break;
    case 'do-import': applyImport(b.dataset.mode); break;
    case 'v-close': closeVoice(); break;
    case 'v-again': listenVoice(); break;
    case 'v-speak': speak(b.dataset.say); break;
    case 'v-go': closeVoice(); if (location.hash.slice(1) === b.dataset.to) render(); else go(b.dataset.to); break;
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (!$('#voice').hidden) closeVoice(); else closeSheet(); }
});

function toast(msg, undoId) {
  const t = $('#toast');
  t.innerHTML = esc(msg) + (undoId ? ` <button class="toast-undo" data-act="trash-restore" data-id="${esc(undoId)}">Hoàn tác</button>` : '');
  t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, undoId ? 7000 : 2800);
}

/* ================== EXCEL ================== */
const XL = () => { if (!window.XLSX) { toast('Đang tải bộ đọc Excel, thử lại sau giây lát'); return null; } return window.XLSX; };

function headerKind(cell) {
  const s = nd(cell);
  if (!s) return null;
  if (/^(stt|tt|so tt)$/.test(s)) return 'stt';
  if (/^ma\b|^ma dong|^id$/.test(s)) return 'ma';
  if (/thanh tien/.test(s)) return 'tt';
  if (/don gia/.test(s)) return 'dg';
  if (/khoi luong|^kl$/.test(s)) return 'kl';
  if (/don vi|^dvt$|^dv$/.test(s)) return 'dv';
  if (/doi truong|nguoi nhan|to truong|^doi$|doi thi cong|nhan khoan/.test(s)) return 'doi';
  if (/so tien|tien tam ung|tam ung|^tien$/.test(s)) return 'tien';
  if (/^ngay|ngay ung|ngay tam ung/.test(s)) return 'ngay';
  if (/ghi chu|dien giai|noi dung ung/.test(s)) return 'ghiChu';
  if (/^(ten )?cong trinh$|ten cong trinh|^du an$|^goi thau$/.test(s)) return 'ct';
  if (/hang muc|cong viec|noi dung|ten viec|danh muc/.test(s)) return 'ten';
  return null;
}
function findHeader(rows) {
  for (let r = 0; r < Math.min(rows.length, 15); r++) {
    const map = {};
    (rows[r] || []).forEach((c, i) => { const k = headerKind(c); if (k && map[k] == null) map[k] = i; });
    const isJob = map.ten != null && (map.kl != null || map.dg != null || map.tt != null);
    const isAdv = map.tien != null && map.doi != null && map.dg == null;
    if (isJob || isAdv) return { r, map, type: isJob ? 'job' : 'adv' };
  }
  return null;
}
function toISO(v) {
  if (v instanceof Date && !isNaN(v)) { const d = new Date(v.getTime() - v.getTimezoneOffset() * 60000 + 43200000); return d.toISOString().slice(0, 10); }
  if (typeof v === 'number' && window.XLSX) { const p = XLSX.SSF.parse_date_code(v); if (p) return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`; }
  const m = String(v || '').match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
  if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  return todayISO();
}
// Ký hiệu dòng công trình: cột STT ghi số La Mã (I, II, III…) hoặc "CT"
const isRoman = v => { const t = String(v == null ? '' : v).trim().replace(/[.)]$/, ''); return !!t && /^(?=[IVXLC]+$)C{0,3}(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/i.test(t); };
const toRoman = n => { const m = [[100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]; let r = ''; m.forEach(([v, c]) => { while (n >= v) { r += c; n -= v; } }); return r; };
const isTotalText = t => /^(tong cong|tong so|tong|cong)(\s*:|\s*$|\s+(tien|chi phi|gia tri|cac))/.test(nd(t));
function parseWorkbook(wb) {
  const out = { cts: [], ctIds: {}, jobs: [], advs: [], skipped: 0, jobIds: false, advIds: false, cp: [], cpGroups: [], hd: [], hdUnits: [], ck: [] };
  const ctKey = new Map();
  const getCT = name => { name = String(name).trim(); const k = nd(name); if (!ctKey.has(k)) { ctKey.set(k, name); out.cts.push(name); } return ctKey.get(k); };
  wb.SheetNames.forEach(sn => {
    const nsn = nd(sn);
    if (/^th\b|tong hop|huong dan|cong no|khoi luong/.test(nsn)) return; // sheet tổng hợp/hướng dẫn: chỉ để xem, không nhập
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: '' });
    if (/chi phi|hoa don|chuyen tien/.test(nsn)) { parseCostSheet(nsn, rows, out); return; }
    const hd = findHeader(rows);
    if (!hd) return;
    const m = hd.map, cell = (row, k) => m[k] == null ? '' : row[m[k]];
    if (m.ma != null) { if (hd.type === 'job') out.jobIds = true; else out.advIds = true; }
    let curCT = null, curDoi = '';
    for (let r = hd.r + 1; r < rows.length; r++) {
      const row = rows[r] || [];
      const ma = String(cell(row, 'ma') || '').trim();
      if (hd.type === 'adv') {
        const tien = parseNum(cell(row, 'tien')), doi = String(cell(row, 'doi')).trim();
        if (!tien || !doi || isTotalText(doi)) { if (row.some(v => v !== '') && !isTotalText(doi)) out.skipped++; continue; }
        out.advs.push({ id: ma, doi, ct: cell(row, 'ct') ? getCT(cell(row, 'ct')) : '', tien, ngay: toISO(cell(row, 'ngay')), ghiChu: String(cell(row, 'ghiChu') || '').trim() });
        continue;
      }
      const ten = String(cell(row, 'ten')).trim();
      const kl = parseNum(cell(row, 'kl')), dg = parseNum(cell(row, 'dg')), tt = parseNum(cell(row, 'tt'));
      const doi = String(cell(row, 'doi') || '').trim();
      const ctCol = m.ct != null ? String(cell(row, 'ct')).trim() : '';
      const stt = String(cell(row, 'stt') || '').trim();
      if (!ten) continue;
      const nt = nd(ten);
      if (isTotalText(ten) && !kl && !dg) continue;
      let isCT;
      if (stt) isCT = isRoman(stt) || /^ct\b/i.test(stt);
      else isCT = !ctCol && !kl && !dg && (/^(cong trinh|ct[\s.:\d]|goi thau|du an|hang muc cong trinh|[ivx]+[.\s)])/.test(nt) || (!tt && !curCT) || (!doi && !cell(row, 'dv')));
      if (isCT) {
        // Dòng tên công trình (có thể kèm ô tổng tiền)
        curCT = getCT(ten.replace(/^[IVX]+[.\s)]+/, '').trim() || ten); curDoi = doi;
        if (ma) out.ctIds[nd(curCT)] = ma;
        continue;
      }
      const ct = ctCol ? getCT(ctCol) : (curCT || getCT(sn));
      out.jobs.push({ id: ma, ct, ten, kl, dv: String(cell(row, 'dv') || '').trim(), dg, tt: (kl && dg) ? 0 : tt, doi: doi || (ctCol ? '' : curDoi), ghiChu: m.ghiChu != null ? String(cell(row, 'ghiChu') || '').trim() : undefined });
    }
  });
  return out;
}
let pendingImport = null;
$('#fileExcel').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const X = XL(); if (!X) return;
  try {
    const buf = await f.arrayBuffer();
    const wb = X.read(buf, { type: 'array', cellDates: true });
    const res = parseWorkbook(wb);
    if (!res.jobs.length && !res.advs.length && !res.cts.length && !res.cp.length && !res.cpGroups.length && !res.hd.length && !res.ck.length) {
      openSheet('Không đọc được file', `<div class="note">Không tìm thấy dòng tiêu đề phù hợp. File cần có các cột: <b>STT</b>, <b>Hạng mục</b>, <b>Khối lượng</b>, <b>Đơn vị</b>, <b>Đơn giá</b>, <b>Thành tiền</b>, <b>Đội trưởng</b>.</div><button type="button" class="btn ok block" data-act="template">${ic('down')} Tải file mẫu</button>`, null);
      return;
    }
    pendingImport = res; showImportPreview(res, f.name);
  } catch (err) { console.error(err); toast('Lỗi đọc file: ' + err.message); }
});
function showImportPreview(res, fname) {
  const tot = res.jobs.reduce((s, j) => s + ((j.kl && j.dg) ? round(j.kl * j.dg) : round(j.tt)), 0);
  const totU = res.advs.reduce((s, a) => s + round(a.tien), 0);
  const st = applyImport('merge', true);
  let rows = '';
  res.cts.forEach((ct, i) => {
    const js = res.jobs.filter(j => j.ct === ct);
    rows += `<tr class="ct"><td colspan="3">${toRoman(i + 1)}. ${esc(ct)}</td></tr>` + js.map(j => `<tr><td>${esc(j.ten)}${j.doi ? `<br><span class="muted">${esc(j.doi)}</span>` : ''}</td><td class="n">${j.kl ? fmtKL(j.kl) + ' ' + esc(j.dv) + '<br>' : ''}${j.dg ? '× ' + fmtN(j.dg) : ''}</td><td class="n"><b>${fmtN((j.kl && j.dg) ? j.kl * j.dg : j.tt)}</b></td></tr>`).join('');
  });
  const noDoi = res.jobs.filter(j => !j.doi).length;
  const hasData = DB.ct.length > 0 || DB.cp.length > 0 || DB.hd.length > 0 || DB.ck.length > 0;
  const byFile = res.jobIds || res.cpIds || res.hdIds || res.ckIds;
  const cost = costPreviewLines(res, st), hasK = res.cts.length || res.jobs.length || res.advs.length;
  const chg = [];
  if (st.ctNew) chg.push(`<b>${st.ctNew}</b> công trình mới`);
  if (st.ctRen) chg.push(`đổi tên <b>${st.ctRen}</b> công trình`);
  if (st.add) chg.push(`thêm <b>${st.add}</b> công việc`);
  if (st.upd) chg.push(`sửa <b>${st.upd}</b> công việc`);
  if (st.del) chg.push(`<span style="color:#FFB4AC">chuyển <b>${st.del}</b> công việc đã xoá trong file vào thùng rác</span>`);
  if (st.tuAdd) chg.push(`thêm <b>${st.tuAdd}</b> lần tạm ứng`);
  if (st.tuUpd) chg.push(`sửa <b>${st.tuUpd}</b> lần tạm ứng`);
  if (st.tuDel) chg.push(`<span style="color:#FFB4AC">chuyển <b>${st.tuDel}</b> tạm ứng đã xoá trong file vào thùng rác</span>`);
  chg.push(...cost.chg);
  openSheet('Kiểm tra trước khi nhập', `
    <div class="note b">File <b>${esc(fname)}</b>:${hasK ? ` ${res.cts.length} công trình, ${res.jobs.length} công việc (${fmt(tot)})${res.advs.length ? `, ${res.advs.length} lần tạm ứng (${fmt(totU)})` : ''}.` : ''}${cost.info.map(x => '<br>' + x).join('')}</div>
    ${byFile ? `<div class="note">File này xuất từ phần mềm: dữ liệu sẽ được <b>cập nhật theo file</b>.</div>` : ''}
    <div class="calc" style="display:block;font-weight:600;line-height:1.6">Sẽ thay đổi: ${chg.length ? chg.join(' · ') : 'không có gì khác so với dữ liệu hiện tại'}</div>
    ${noDoi ? `<div class="note">${noDoi} công việc chưa có tên đội trưởng — có thể bổ sung sau bằng cách bấm vào công việc.</div>` : ''}
    ${res.skipped ? `<div class="note">Bỏ qua ${res.skipped} dòng thiếu số tiền hoặc tên.</div>` : ''}
    <div style="max-height:40vh;overflow:auto;margin-bottom:14px${rows ? '' : ';display:none'}"><table class="pv"><tr><th>Công việc</th><th class="n">KL × Đơn giá</th><th class="n">Thành tiền</th></tr>${rows}</table></div>
    <button type="button" class="btn ok block" data-act="do-import" data-mode="merge">${ic('plus')} ${byFile ? 'Cập nhật theo file' : hasData ? 'Thêm vào dữ liệu hiện có' : 'Nhập dữ liệu'}</button>
    ${hasData ? `<div class="hint muted" style="margin:6px 2px 12px">${byFile ? `Dòng sửa trong file được cập nhật, dòng thêm được thêm mới, dòng đã xoá trong file chuyển vào thùng rác (giữ ${TRASH_DAYS} ngày). Công trình, loại chi phí, đơn vị không có trong file giữ nguyên.` : 'Công trình trùng tên sẽ được gộp; công việc trùng (cùng tên, cùng đội) sẽ được cập nhật số liệu mới.'}</div>
    <button type="button" class="btn danger-ghost block" data-act="do-import" data-mode="replace">Thay thế dữ liệu cũ bằng file này</button>` : ''}`, null);
}
// Áp dụng file Excel vào dữ liệu. dry = true: chỉ đếm thay đổi để xem trước, không lưu.
function applyImport(mode, dry) {
  const res = pendingImport; if (!res) return {};
  if (mode === 'replace' && !dry && !confirm(`Chuyển dữ liệu cũ vào thùng rác (giữ ${TRASH_DAYS} ngày) và thay bằng file này?`)) return {};
  const bak = dry ? JSON.stringify(DB) : null;
  if (mode === 'replace' && (res.cts.length || res.jobs.length || res.advs.length)) trashKhoan();
  const st = { ctNew: 0, ctRen: 0, add: 0, upd: 0, del: 0, tuAdd: 0, tuUpd: 0, tuDel: 0, nhomNew: 0, nhomRen: 0, cpAdd: 0, cpUpd: 0, cpDel: 0, dvRen: 0, hdAdd: 0, hdUpd: 0, hdDel: 0, ckAdd: 0, ckUpd: 0, ckDel: 0 };
  const norm = v => (v == null || v === 0 || v === '') ? '' : String(v);
  const changed = (ex, rec) => Object.keys(rec).some(k => norm(ex[k]) !== norm(rec[k]));
  // Công trình: theo mã (cho phép đổi tên), không có mã thì theo tên
  const fileCt = new Map();
  res.cts.forEach(name => {
    const id = res.ctIds[nd(name)];
    let c = id ? ctById(id) : null;
    if (c) {
      if (c.ten !== name && !DB.ct.some(x => x !== c && sameName(x.ten, name))) { c.ten = name; st.ctRen++; }
    } else {
      c = DB.ct.find(x => sameName(x.ten, name));
      if (!c) { c = { id: uid(), ten: name, ghiChu: '' }; DB.ct.push(c); st.ctNew++; }
    }
    fileCt.set(nd(name), c.id);
  });
  const ctOf = name => fileCt.get(nd(name)) || (DB.ct.find(x => sameName(x.ten, name)) || {}).id || null;
  // Công việc
  const pre = new Set(DB.hm.map(h => h.id)), used = new Set(), idsInFile = new Set(res.jobs.map(j => j.id).filter(Boolean));
  res.jobs.forEach(j => {
    const rec = { ctId: fileCt.get(nd(j.ct)), ten: j.ten, kl: j.kl, dv: j.dv, dg: j.dg, tt: j.tt, doi: j.doi };
    if (j.ghiChu !== undefined) rec.ghiChu = j.ghiChu;
    let ex = j.id && !used.has(j.id) ? DB.hm.find(h => h.id === j.id) : null;
    if (!ex) ex = DB.hm.find(h => pre.has(h.id) && !used.has(h.id) && !idsInFile.has(h.id) && h.ctId === rec.ctId && sameName(h.ten, j.ten) && sameName(h.doi, j.doi));
    if (rec.ghiChu !== undefined) rec.ghiChu = stripGopNote(rec.ghiChu);
    if (ex) { if (changed(ex, rec)) { Object.assign(ex, rec); st.upd++; } used.add(ex.id); }
    else { const n = Object.assign({ id: uid() }, rec); DB.hm.push(n); used.add(n.id); st.add++; }
  });
  const fileCtIds = new Set(fileCt.values());
  if (res.jobIds && mode !== 'replace') DB.hm.filter(h => fileCtIds.has(h.ctId) && !used.has(h.id)).forEach(h => { trashOne('hm', h.id); st.del++; });
  // Tạm ứng
  const usedT = new Set(), tIdsInFile = new Set(res.advs.map(a => a.id).filter(Boolean));
  res.advs.forEach(a => {
    let ex = a.id && !usedT.has(a.id) ? DB.tu.find(t => t.id === a.id) : null;
    let ctId = a.ct ? ctOf(a.ct) : null;
    if (ex && !ctId) ctId = ex.ctId;
    if (!ctId && a.ct && !ex) { const c = { id: uid(), ten: a.ct, ghiChu: '' }; DB.ct.push(c); ctId = c.id; st.ctNew++; }
    if (!ctId) { const s = sumDT(a.doi); if (s.byCT.length === 1) ctId = s.byCT[0].id; }
    if (!ctId) return;
    const known = leaders().find(n => sameName(n, a.doi));
    const rec = { doi: known || a.doi, ctId, tien: a.tien, ngay: a.ngay, ghiChu: a.ghiChu };
    if (!ex) ex = DB.tu.find(t => !usedT.has(t.id) && !tIdsInFile.has(t.id) && t.ctId === ctId && sameName(t.doi, a.doi) && t.ngay === a.ngay && round(t.tien) === round(a.tien));
    if (ex) { if (changed(ex, rec)) { Object.assign(ex, rec); st.tuUpd++; } usedT.add(ex.id); }
    else { const n = Object.assign({ id: uid() }, rec); DB.tu.push(n); usedT.add(n.id); st.tuAdd++; }
  });
  if (res.advIds && mode !== 'replace') DB.tu.filter(t => fileCtIds.has(t.ctId) && !usedT.has(t.id)).forEach(t => { trashOne('tu', t.id); st.tuDel++; });
  applyCostImport(res, mode, st);
  if (dry) { DB = JSON.parse(bak); return st; }
  save(); pendingImport = null; closeSheet();
  const parts = [];
  if (st.add) parts.push(`thêm ${st.add} công việc`); if (st.upd) parts.push(`sửa ${st.upd}`); if (st.del) parts.push(`xoá ${st.del} (vào thùng rác)`);
  if (st.tuAdd) parts.push(`${st.tuAdd} tạm ứng mới`); if (st.tuUpd) parts.push(`sửa ${st.tuUpd} tạm ứng`); if (st.tuDel) parts.push(`xoá ${st.tuDel} tạm ứng`);
  const cc = costPreviewLines(res, st).chg.map(x => x.replace(/<[^>]+>/g, ''));
  toast('Đã nhập: ' + ([...parts, ...cc].join(', ') || 'không có thay đổi'));
  go('home'); render();
  return st;
}
function importGuide() {
  openSheet('Nhập dữ liệu từ Excel', `
    <div class="step"><span class="num">1</span><div><b>Tải file mẫu về điền</b><div class="muted">Dòng công trình ghi STT số La Mã (I, II, III…), các công việc bên dưới ghi 1, 2, 3… Một file chứa được nhiều công trình. Cũng có thể sửa file <b>Xuất báo cáo</b> rồi nhập lại để cập nhật.</div></div></div>
    <button type="button" class="btn ok block" data-act="template">${ic('down')} Tải file Excel mẫu</button>
    <div class="step mt"><span class="num">2</span><div><b>Chọn file đã điền để tải lên</b><div class="muted">Ứng dụng sẽ cho xem trước, kiểm tra xong mới nhập.</div></div></div>
    <button type="button" class="btn acc block" data-act="pick-file">${ic('up')} Chọn file Excel đã điền</button>`, null);
}
function downloadTemplate() {
  // File mẫu dựng sẵn có định dạng (khung, màu, công thức) — tạo bằng tools/tao_file_mau.py
  const a = document.createElement('a');
  a.href = 'mau/Mau_giao_khoan.xlsx'; a.download = 'Mau_giao_khoan.xlsx';
  document.body.appendChild(a); a.click(); a.remove();
  toast('Đang tải file mẫu — xem trong mục Tải xuống của máy');
}
/* --------- Xuất báo cáo Excel có định dạng + công thức; nhập lại được để cập nhật --------- */
const XS_B = { style: 'thin', color: { rgb: '000000' } };
function xs(o = {}) {
  return {
    font: Object.assign({ name: 'Times New Roman', sz: 12 }, o.font || {}),
    alignment: Object.assign({ vertical: 'center', wrapText: true }, o.nb || (o.al && o.al.horizontal === 'center') ? {} : { indent: 1 }, o.al || {}),
    border: o.nb ? undefined : { top: XS_B, bottom: XS_B, left: XS_B, right: XS_B },
    fill: o.fill ? { patternType: 'solid', fgColor: { rgb: o.fill } } : undefined,
  };
}
const ST = {
  title: xs({ nb: 1, font: { bold: true, sz: 14, color: { rgb: '0B4F8A' } }, al: { horizontal: 'center' } }),
  note: xs({ nb: 1, font: { italic: true, sz: 11, color: { rgb: '555555' } }, al: { horizontal: 'left' } }),
  head: xs({ font: { bold: true }, fill: 'D9E1F2', al: { horizontal: 'center' } }),
  ct: xs({ font: { bold: true }, fill: 'F2DCDB' }), ctC: xs({ font: { bold: true }, fill: 'F2DCDB', al: { horizontal: 'center' } }), ctN: xs({ font: { bold: true }, fill: 'F2DCDB', al: { horizontal: 'right' } }),
  td: xs(), tdC: xs({ al: { horizontal: 'center' } }), tdN: xs({ al: { horizontal: 'right' } }),
  sub: xs({ font: { italic: true } }), subN: xs({ font: { italic: true }, al: { horizontal: 'right' } }),
  tot: xs({ font: { bold: true }, fill: 'FFF2CC' }), totN: xs({ font: { bold: true }, fill: 'FFF2CC', al: { horizontal: 'right' } }),
  ld: xs({ font: { bold: true }, fill: 'E2EFDA' }), ldN: xs({ font: { bold: true }, fill: 'E2EFDA', al: { horizontal: 'right' } }), ldC: xs({ font: { bold: true }, fill: 'E2EFDA', al: { horizontal: 'center' } }),
  hid: xs({ font: { sz: 9, color: { rgb: '999999' } } }),
};
const ZM = '#,##0';
const zKL = v => { const d = (String(v).split('.')[1] || '').length; return d ? '#,##0.' + '0'.repeat(Math.min(d, 4)) : ZM; };
function sheetB() {
  const ws = {}; let R = 0, C = 0;
  const put = (r, c, v, s, z) => {
    const cell = {};
    if (v && typeof v === 'object' && 'f' in v) { cell.f = v.f; cell.v = v.v == null ? 0 : v.v; cell.t = typeof cell.v === 'number' ? 'n' : 's'; }
    else if (typeof v === 'number') { cell.t = 'n'; cell.v = v; }
    else { cell.t = 's'; cell.v = v == null ? '' : String(v); }
    if (s) cell.s = Object.assign({}, s); if (z) { cell.z = z; if (cell.s) cell.s.numFmt = z; }
    ws[XLSX.utils.encode_cell({ r, c })] = cell; R = Math.max(R, r); C = Math.max(C, c);
  };
  const row = (r, cells) => cells.forEach((x, c) => { if (x !== undefined) put(r, c, ...(Array.isArray(x) ? x : [x])); });
  const done = (cols, merges) => { ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: R, c: C } }); ws['!cols'] = cols; ws['!rows'] = [{ hpt: 24 }, { hpt: 46 }]; if (merges) ws['!merges'] = merges; return ws; };
  return { put, row, done };
}
const xlDate = iso => { const [y, m, d] = (iso || todayISO()).split('-').map(Number); return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000; };
function exportReport() {
  const X = XL(); if (!X) return;
  if (!DB.ct.length && !DB.cp.length && !DB.hd.length && !DB.ck.length) { toast('Chưa có dữ liệu để xuất'); return; }
  const today = new Date().toLocaleDateString('vi-VN');
  const SCT = "'Chi tiet giao khoan'", STU = "'Tam ung'";
  const all = sumAll();
  const mergeTitle = n => [{ s: { r: 0, c: 0 }, e: { r: 0, c: n } }, { s: { r: 1, c: 0 }, e: { r: 1, c: n } }];

  // ---- Sheet Chi tiết giao khoán (dữ liệu chính, sửa ở đây rồi nhập lại) ----
  const D = sheetB();
  D.row(0, [['BẢNG CHI TIẾT GIAO KHOÁN NHÂN CÔNG', ST.title]]);
  D.row(1, [[`Ngày xuất ${today}. Dòng có STT số La Mã (I, II, III…) là CÔNG TRÌNH; các dòng 1, 2, 3… bên dưới là công việc của công trình đó. Thêm công trình: thêm dòng STT số La Mã. Không sửa cột Mã (ẩn).`, ST.note]]);
  D.row(3, ['STT', 'Hạng mục', 'Khối lượng', 'Đơn vị', 'Đơn giá', 'Thành tiền', 'Đội trưởng', 'Ghi chú', 'Mã (không sửa)'].map(h => [h, ST.head]));
  let r = 4; const ctRow = {}, ctRange = {};
  DB.ct.forEach((c, i) => {
    const jobs = DB.hm.filter(h => h.ctId === c.id);
    const cr = r; ctRow[c.id] = cr + 1;
    const s = cr + 2, e = cr + 1 + jobs.length; ctRange[c.id] = jobs.length ? [s, e] : [cr + 1, cr + 1];
    D.row(cr, [[toRoman(i + 1), ST.ctC], [c.ten, ST.ct], ['', ST.ct], ['', ST.ct], ['', ST.ct],
      [jobs.length ? { f: `SUBTOTAL(9,F${s}:F${e})`, v: sumCT(c.id).giao } : 0, ST.ctN, ZM], ['', ST.ct], [hanText(c), ST.ct], [c.id, ST.hid]]);
    r++;
    jobs.forEach((h, k) => {
      const er = r + 1, both = h.kl && h.dg;
      D.row(r, [[k + 1, ST.tdC], [h.ten, ST.td], [h.kl || '', ST.tdN, zKL(h.kl)], [h.dv || '', ST.tdC], [h.dg || '', ST.tdN, ZM],
        [both ? { f: `ROUND(C${er}*E${er},0)`, v: ttHM(h) } : ttHM(h), ST.tdN, ZM], [h.doi || '', ST.tdC], [hmNote(h), ST.td], [h.id, ST.hid]]);
      r++;
    });
  });
  const lastD = r;
  D.row(r, [['', ST.tot], ['TỔNG CỘNG', ST.tot], ['', ST.tot], ['', ST.tot], ['', ST.tot], [{ f: `SUBTOTAL(9,F5:F${lastD})`, v: all.giao }, ST.totN, ZM], ['', ST.tot], ['', ST.tot], ['', ST.tot]]);
  const totRowD = r + 1;
  const wsD = D.done([{ wch: 6 }, { wch: 48 }, { wch: 11 }, { wch: 8 }, { wch: 12 }, { wch: 15 }, { wch: 18 }, { wch: 24 }, { wch: 14, hidden: true }], mergeTitle(7));

  // ---- Sheet Tạm ứng ----
  const T = sheetB();
  T.row(0, [['BẢNG THEO DÕI TẠM ỨNG', ST.title]]);
  T.row(1, [[`Ngày xuất ${today}. Mỗi lần tạm ứng một dòng. Cột Công trình ghi đúng tên như sheet Chi tiết. Không sửa cột Mã (ẩn).`, ST.note]]);
  T.row(3, ['STT', 'Ngày', 'Đội trưởng', 'Công trình', 'Số tiền', 'Ghi chú', 'Mã (không sửa)'].map(h => [h, ST.head]));
  r = 4;
  DB.tu.slice().sort((a, b) => (a.ngay || '').localeCompare(b.ngay || '')).forEach((t, k) => {
    const cref = ctRow[t.ctId] ? { f: `${SCT}!B${ctRow[t.ctId]}`, v: ctName(t.ctId) } : ctName(t.ctId);
    T.row(r, [[k + 1, ST.tdC], [xlDate(t.ngay), ST.tdC, 'dd/mm/yyyy'], [t.doi, ST.td], [cref, ST.td], [round(t.tien), ST.tdN, ZM], [t.ghiChu || '', ST.td], [t.id, ST.hid]]);
    r++;
  });
  T.row(r, [['', ST.tot], ['', ST.tot], ['TỔNG CỘNG', ST.tot], ['', ST.tot], [{ f: `SUBTOTAL(9,E5:E${Math.max(r, 5)})`, v: all.ung }, ST.totN, ZM], ['', ST.tot], ['', ST.tot]]);
  const wsT = T.done([{ wch: 6 }, { wch: 12 }, { wch: 22 }, { wch: 40 }, { wch: 15 }, { wch: 22 }, { wch: 14, hidden: true }], mergeTitle(5));

  // ---- Sheet Tổng hợp công trình (công thức lấy từ 2 sheet trên) ----
  const A = sheetB();
  A.row(0, [['TỔNG HỢP GIAO KHOÁN THEO CÔNG TRÌNH', ST.title]]);
  A.row(1, [[`Ngày lập ${today}. Số liệu tự tính từ sheet "Chi tiet giao khoan" và "Tam ung".`, ST.note]]);
  A.row(3, ['STT', 'Công trình', 'Đội trưởng', 'Tổng giao khoán', 'Đã tạm ứng', 'Còn phải trả', 'Thời hạn trả'].map(h => [h, ST.head]));
  r = 4;
  DB.ct.forEach((c, i) => {
    const s = sumCT(c.id), er = r + 1;
    A.row(r, [[i + 1, ST.tdC], [{ f: `${SCT}!B${ctRow[c.id]}`, v: c.ten }, ST.td], [leadersOfCT(c.id).join(', '), ST.td],
      [{ f: `${SCT}!F${ctRow[c.id]}`, v: s.giao }, ST.tdN, ZM], [{ f: `SUMIFS(${STU}!$E:$E,${STU}!$D:$D,B${er})`, v: s.ung }, ST.tdN, ZM], [{ f: `D${er}-E${er}`, v: s.con }, ST.tdN, ZM], [hanText(c), ST.td]]);
    r++;
  });
  A.row(r, [['', ST.tot], ['TỔNG CỘNG', ST.tot], ['', ST.tot], [{ f: `SUM(D5:D${r})`, v: all.giao }, ST.totN, ZM], [{ f: `SUM(E5:E${r})`, v: all.ung }, ST.totN, ZM], [{ f: `SUM(F5:F${r})`, v: all.con }, ST.totN, ZM], ['', ST.tot]]);
  sign(A, r + 2, [1, 3, 5]);
  const wsA = A.done([{ wch: 6 }, { wch: 48 }, { wch: 26 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 26 }], mergeTitle(6));

  // ---- Sheet Tổng hợp đội trưởng ----
  const B = sheetB();
  B.row(0, [['TỔNG HỢP GIAO KHOÁN THEO ĐỘI TRƯỞNG', ST.title]]);
  B.row(1, [[`Ngày lập ${today}. Số liệu tự tính từ sheet "Chi tiet giao khoan" và "Tam ung".`, ST.note]]);
  B.row(3, ['STT', 'Đội trưởng', 'Công trình', 'Giao khoán', 'Đã tạm ứng', 'Còn phải trả'].map(h => [h, ST.head]));
  r = 4; const ldRows = [];
  leaders().forEach((n, i) => {
    const s = sumDT(n), lr = r + 1; ldRows.push(lr);
    B.row(r, [[i + 1, ST.ldC], [n, ST.ld], [`${s.byCT.length} công trình`, ST.ld],
      [{ f: `SUMIFS(${SCT}!$F:$F,${SCT}!$G:$G,$B${lr})`, v: s.giao }, ST.ldN, ZM], [{ f: `SUMIFS(${STU}!$E:$E,${STU}!$C:$C,$B${lr})`, v: s.ung }, ST.ldN, ZM], [{ f: `D${lr}-E${lr}`, v: s.con }, ST.ldN, ZM]]);
    r++;
    s.byCT.forEach(x => {
      const er = r + 1, [a, b] = ctRange[x.id] || [1, 1];
      B.row(r, [['', ST.sub], ['', ST.sub], [ctRow[x.id] ? { f: `${SCT}!B${ctRow[x.id]}`, v: x.ten } : x.ten, ST.sub],
        [{ f: `SUMIFS(${SCT}!$F$${a}:$F$${b},${SCT}!$G$${a}:$G$${b},$B$${lr})`, v: x.giao }, ST.subN, ZM],
        [{ f: `SUMIFS(${STU}!$E:$E,${STU}!$C:$C,$B$${lr},${STU}!$D:$D,C${er})`, v: x.ung }, ST.subN, ZM], [{ f: `D${er}-E${er}`, v: x.con }, ST.subN, ZM]]);
      r++;
    });
  });
  const sumOf = col => ldRows.length ? `SUM(${ldRows.map(x => col + x).join(',')})` : '0';
  const ls = leaders().map(sumDT), sg = ls.reduce((a, x) => a + x.giao, 0), su = ls.reduce((a, x) => a + x.ung, 0);
  B.row(r, [['', ST.tot], ['TỔNG CỘNG', ST.tot], ['', ST.tot], [{ f: sumOf('D'), v: sg }, ST.totN, ZM], [{ f: sumOf('E'), v: su }, ST.totN, ZM], [{ f: sumOf('F'), v: sg - su }, ST.totN, ZM]]);
  sign(B, r + 2, [1, 3, 5]);
  const wsB = B.done([{ wch: 6 }, { wch: 24 }, { wch: 48 }, { wch: 16 }, { wch: 16 }, { wch: 16 }], mergeTitle(5));

  const wb = X.utils.book_new();
  X.utils.book_append_sheet(wb, wsA, 'TH cong trinh');
  X.utils.book_append_sheet(wb, wsB, 'TH doi truong');
  X.utils.book_append_sheet(wb, wsD, 'Chi tiet giao khoan');
  X.utils.book_append_sheet(wb, wsT, 'Tam ung');
  extraSheets(wb, today, mergeTitle);
  saveStyled(wb, `Bao_cao_khoan_${todayISO()}.xlsx`);
  toast('Đã xuất báo cáo Excel. Sửa sheet Chi tiết, Tạm ứng rồi nhập lại để cập nhật');
}
function backup() {
  const blob = new Blob([JSON.stringify(DB, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `Sao_luu_khoan_${todayISO()}.json`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Đã tải file sao lưu');
}
$('#fileBackup').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!d || !Array.isArray(d.ct) || !Array.isArray(d.hm) || !Array.isArray(d.tu)) throw new Error('File không đúng định dạng sao lưu');
    if (!confirm(`Khôi phục ${d.ct.length} công trình, ${d.hm.length} công việc, ${d.tu.length} tạm ứng?\nDữ liệu hiện tại sẽ bị thay thế.`)) return;
    const del = Object.assign({}, DB.del || {}, d.del || {});
    DB = Object.assign(freshDB(), d, { del }); save(); toast('Đã khôi phục'); go('home'); render();
  } catch (err) { toast('Lỗi: ' + err.message); }
});
function loadDemo() {
  const A = uid(), B = uid();
  DB = freshDB({
    ct: [{ id: A, ten: 'Công trình A', ghiChu: 'Dữ liệu mẫu' }, { id: B, ten: 'Công trình B', ghiChu: 'Dữ liệu mẫu' }],
    hm: [
      { id: uid(), ctId: A, ten: 'Láng nhựa', kl: 1200, dv: 'm2', dg: 25000, doi: 'Nguyễn Văn Hùng' },
      { id: uid(), ctId: A, ten: 'Bê tông kè', kl: 85.5, dv: 'm3', dg: 450000, doi: 'Nguyễn Văn Hùng' },
      { id: uid(), ctId: A, ten: 'Bê tông lề', kl: 40, dv: 'm3', dg: 420000, doi: 'Trần Văn Nam' },
      { id: uid(), ctId: A, ten: 'Xếp rọ đá', kl: 60, dv: 'rọ', dg: 180000, doi: 'Trần Văn Nam' },
      { id: uid(), ctId: B, ten: 'Láng nhựa', kl: 900, dv: 'm2', dg: 25000, doi: 'Lê Văn Bình' },
      { id: uid(), ctId: B, ten: 'Bê tông kè', kl: 50, dv: 'm3', dg: 450000, doi: 'Nguyễn Văn Hùng' },
    ],
    tu: [
      { id: uid(), doi: 'Nguyễn Văn Hùng', ctId: A, tien: 30000000, ngay: todayISO().slice(0, 8) + '01', ghiChu: 'Đợt 1' },
      { id: uid(), doi: 'Trần Văn Nam', ctId: A, tien: 15000000, ngay: todayISO().slice(0, 8) + '05', ghiChu: 'Đợt 1' },
      { id: uid(), doi: 'Lê Văn Bình', ctId: B, tien: 10000000, ngay: todayISO(), ghiChu: '' },
    ],
    phone: {},
  });
  save(); toast('Đã nạp dữ liệu mẫu'); render();
}

/* ================== GIỌNG NÓI ================== */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, lastAns = null;

function voiceUI(state, heard, ansHTML) {
  const el = $('#voice');
  el.innerHTML = `<div class="voice-top"><b style="font-size:1.1rem">Hỏi bằng giọng nói</b><button class="x" data-act="v-close" aria-label="Đóng">${ic('x')}</button></div>
    <div class="v-center">
      ${ansHTML || ''}
      <button class="v-mic ${state === 'listen' ? 'live' : ''}" data-act="v-again" aria-label="Nói">${ic('mic')}</button>
      <div class="v-status">${state === 'listen' ? 'Đang nghe… mời nói' : state === 'nosr' ? 'Máy này chưa hỗ trợ nhận giọng nói' : ansHTML ? 'Bấm micro để hỏi tiếp' : 'Bấm vào micro rồi nói'}</div>
      <div class="v-heard">${heard ? '“' + esc(heard) + '”' : ''}</div>
      ${!ansHTML ? `<div class="v-ex"><b>Có thể hỏi:</b>“Công trình A còn phải trả bao nhiêu?”<br>“Đội anh Hùng đã tạm ứng bao nhiêu?”<br>“Tổng công ty còn nợ bao nhiêu?”<br>“Lương văn phòng còn nợ bao nhiêu?”<br>“Hoá đơn công ty X còn nợ bao nhiêu?”<br>“Công nợ cần trả trong 15 ngày tới?”<br>“Khoản nào quá hạn?”<br>“Tìm bê tông kè”</div>` : ''}
      <form class="v-type" id="vType"><input name="q" placeholder="Hoặc gõ câu hỏi vào đây…" autocomplete="off"><button>Hỏi</button></form>
    </div>`;
  el.hidden = false; document.body.style.overflow = 'hidden';
  $('#vType').addEventListener('submit', e => { e.preventDefault(); const q = e.target.q.value.trim(); if (q) answer(q); });
}
function openVoice() { voiceUI(SR ? 'idle' : 'nosr'); if (SR) listenVoice(); }
function closeVoice() {
  stopRec();
  if (window.speechSynthesis) speechSynthesis.cancel();
  $('#voice').hidden = true; $('#voice').innerHTML = ''; document.body.style.overflow = '';
}
function makeRec(onFinal, onInterim, onEnd) {
  const r = new SR();
  r.lang = 'vi-VN'; r.interimResults = true; r.maxAlternatives = 1; r.continuous = false;
  let finalText = '';
  r.onresult = e => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      if (e.results[i].isFinal) finalText += e.results[i][0].transcript; else interim += e.results[i][0].transcript;
    }
    onInterim && onInterim(finalText + interim);
  };
  r.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') toast('Hãy cho phép ứng dụng dùng micro trong cài đặt trình duyệt'); else if (e.error === 'no-speech') toast('Chưa nghe thấy gì, hãy nói to hơn'); else if (e.error === 'network') toast('Nhận giọng nói cần có mạng Internet'); };
  r.onend = () => { if (finalText.trim()) onFinal(finalText.trim()); onEnd && onEnd(finalText); };
  return r;
}
function listenVoice() {
  if (!SR) { voiceUI('nosr'); return; }
  if (window.speechSynthesis) speechSynthesis.cancel();
  stopRec();
  voiceUI('listen');
  const me = makeRec(t => { if (rec === me) answer(t); }, t => { const h = $('.v-heard'); if (h && rec === me) h.textContent = '“' + t + '”'; },
    t => { if (rec === me) { rec = null; if (!t.trim() && !$('#voice').hidden) voiceUI('idle'); } });
  rec = me;
  try { me.start(); } catch (e) { rec = null; voiceUI('idle'); }
}
function voiceSearch(inputId) {
  if (!SR) { toast('Máy chưa hỗ trợ nhận giọng nói — hãy gõ chữ'); return; }
  const inp = document.getElementById(inputId);
  inp.placeholder = 'Đang nghe… mời nói tên cần tìm';
  const btn = inp.parentElement.querySelector('.s-mic'); btn.style.background = 'var(--acc)'; btn.style.color = '#fff';
  const r = makeRec(t => { inp.value = t.replace(/[.?!]$/, ''); inp.dispatchEvent(new Event('input', { bubbles: true })); },
    t => { inp.value = t; }, () => { btn.style.background = ''; btn.style.color = ''; inp.placeholder = 'Tìm…'; });
  try { r.start(); } catch (e) { }
}
function speak(text) {
  if (!window.speechSynthesis || !text) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'vi-VN'; u.rate = 0.95;
  const v = speechSynthesis.getVoices().find(v => /^vi/i.test(v.lang));
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}

// Hiểu câu hỏi: tìm đối tượng (công ty / công trình / đội trưởng / công việc) và ý hỏi (tổng / đã ứng / còn lại)
const STOP = new Set(['cong', 'trinh', 'doi', 'anh', 'chi', 'ong', 'ba', 'chu', 'bac', 'co', 'em', 'truong', 'van', 'thi', 'xa', 'tuyen', 'duong']);
function matchScore(textN, name) {
  const words = ' ' + textN + ' ';
  const nn = nd(name);
  if (words.includes(' ' + nn + ' ')) return 10 + nn.length;
  const toks = nn.split(' ').filter(Boolean);
  const core = toks.filter(t => !STOP.has(t) || t.length === 1);
  const last = toks[toks.length - 1];
  let sc = 0;
  if (last && words.includes(' ' + last + ' ') && (!STOP.has(last) || last.length === 1)) sc += 5;
  const hit = core.filter(t => words.includes(' ' + t + ' ')).length;
  if (core.length) sc += 4 * hit / core.length;
  return sc;
}
function understand(q) {
  const t = nd(q).replace(/[.,?!]/g, ' ').replace(/\s+/g, ' ');
  const focus = /(con lai|con no|con phai|phai tra|chua tra|con thieu|con bao nhieu|thanh toan|no bao nhieu)/.test(t) ? 'con'
    : /(tam ung|da ung|ung bao nhieu|da tra|da chi|ung roi)/.test(t) ? 'ung'
    : /(giao khoan|tong|gia tri|bao nhieu tien|lam duoc|nhan khoan)/.test(t) ? 'giao' : 'all';
  const wantSearch = /^(tim|tra cuu|tim kiem|xem)\b/.test(t);
  let best = null;
  const consider = (kind, id, name, bonus) => { const s = matchScore(t, name) + bonus; if (s >= 4 && (!best || s > best.s)) best = { kind, id, name, s }; };
  const saysDoi = /\b(doi|anh|chi|ong|chu|bac|to truong)\b/.test(t);
  const saysCT = /cong trinh|du an|goi/.test(t);
  DB.ct.forEach(c => consider('ct', c.id, c.ten, saysCT ? 1 : 0));
  leaders().forEach(n => consider('dt', n, n, saysDoi && !saysCT ? 1 : 0));
  if (!best && /(cong ty|tat ca|toan bo|tong hop|toan cong ty|chung)/.test(t)) return { kind: 'all', focus };
  if (!best && !wantSearch && /(tong|bao nhieu)/.test(t) && !DB.hm.some(h => t.includes(nd(h.ten)))) return { kind: 'all', focus };
  if (best) return Object.assign(best, { focus });
  const term = t.replace(/^(tim kiem|tim|tra cuu|xem)\s*/, '').replace(/\b(bao nhieu|tien|o dau|cua|nhung|cac)\b/g, '').trim();
  return { kind: 'search', term, focus };
}
function sentence(subject, s, focus) {
  const con = s.con < 0 ? `đã ứng vượt ${moneyWords(-s.con)}` : `còn phải trả ${moneyWords(s.con)}`;
  if (focus === 'ung') return `${subject} đã tạm ứng ${moneyWords(s.ung)}, trên tổng giao khoán ${moneyWords(s.giao)}, ${con}.`;
  if (focus === 'con') return `${subject} ${con}. Tổng giao khoán ${moneyWords(s.giao)}, đã tạm ứng ${moneyWords(s.ung)}.`;
  return `${subject} có tổng giao khoán ${moneyWords(s.giao)}, đã tạm ứng ${moneyWords(s.ung)}, ${con}.`;
}
function ansCard(q, text, s, link, linkLabel) {
  return `<div class="v-ans"><div class="q">Bạn hỏi: “${esc(q)}”</div><div class="a">${esc(text)}</div>
    ${s && s.rows ? `<div class="stats">${s.rows.map(([k, v, c]) => `<div class="stat"><span class="k">${esc(k)}</span><span class="v ${c || ''}">${fmt(v)}</span></div>`).join('')}</div>` : ''}
    ${s && !s.rows ? `<div class="stats"><div class="stat"><span class="k">Giao khoán</span><span class="v pri">${fmt(s.giao)}</span></div><div class="stat"><span class="k">Đã tạm ứng</span><span class="v ok">${fmt(s.ung)}</span></div><div class="stat"><span class="k">${s.con < 0 ? 'Ứng vượt' : 'Còn phải trả'}</span><span class="v bad">${fmt(Math.abs(s.con))}</span></div></div>` : ''}
    <div class="btns">${link ? `<button class="btn" data-act="v-go" data-to="${esc(link)}">${linkLabel || 'Xem chi tiết'}</button>` : ''}<button class="btn light" data-act="v-speak" data-say="${esc(text)}">${ic('speaker')} Đọc lại</button></div></div>`;
}
function stopRec() { const r = rec; rec = null; try { r && r.abort(); } catch (e) { } }
function answer(q) {
  stopRec();
  if (!DB.ct.length && !DB.cp.length && !DB.hd.length && !DB.ck.length) { const m = 'Chưa có dữ liệu. Hãy nhập file Excel hoặc thêm công trình trước.'; voiceUI('done', '', ansCard(q, m)); speak(m); return; }
  const u = understand(q);
  const x = voiceExtra(q, u);
  let text, s = null, link = '', label = '';
  if (x) { text = x.text; link = x.link || ''; label = x.label || ''; s = x.rows ? { rows: x.rows } : null; }
  else if (u.kind === 'all') { s = sumAll(); text = sentence(`Toàn công ty, ${DB.ct.length} công trình,`, s, u.focus); link = 'home'; label = 'Về trang chủ'; }
  else if (u.kind === 'ct') { s = sumCT(u.id); text = sentence(ctName(u.id), s, u.focus); link = 'ct/' + u.id; }
  else if (u.kind === 'dt') { s = sumDT(u.id); text = sentence(`Đội ${u.id}, nhận ${s.byCT.length} công trình,`, s, u.focus); link = 'dt/' + encodeURIComponent(u.id); }
  else {
    const k = u.term;
    const jobs = k ? DB.hm.filter(h => nd(h.ten).includes(k) || k.includes(nd(h.ten))) : [];
    if (jobs.length) {
      const tot = jobs.reduce((a, h) => a + ttHM(h), 0);
      const cts = [...new Set(jobs.map(h => ctName(h.ctId)))];
      text = `Tìm thấy ${jobs.length} công việc "${jobs[0].ten}" ở ${cts.length} công trình: ${cts.join(', ')}. Tổng thành tiền ${moneyWords(tot)}.`;
      homeQuery = jobs[0].ten; link = 'home'; label = 'Xem danh sách';
    } else {
      text = 'Xin lỗi, tôi chưa hiểu câu hỏi. Hãy nói rõ tên công trình hoặc tên đội trưởng, ví dụ: đội anh Hùng còn lại bao nhiêu.';
    }
  }
  lastAns = text;
  voiceUI('done', '', ansCard(q, text, s, link, label));
  speak(text.replace(/"/g, ''));
}

/* ================== PHIÊN BẢN & CẬP NHẬT ================== */
// Mỗi lần phát hành: tăng APP_VERSION, thêm dòng vào CHANGELOG, sửa version.json và VERSION trong sw.js cho khớp
const APP_VERSION = '2.2.2';
const CHANGELOG = [
  { v: '2.2.2', d: '17/12/2026', notes: ['Trang công trình: công việc giao khoán xếp theo từng đội trưởng, có nút Hiện/Ẩn cho từng đội'] },
  { v: '2.2.1', d: '17/12/2026', notes: ['Trang đội trưởng: công việc nhận khoán nằm trong từng công trình, có nút Hiện/Ẩn cho từng công trình'] },
  { v: '2.2.0', d: '16/12/2026', notes: ['Góc trái là nút răng cưa (Cài đặt, Thêm); thanh dưới thay “Thêm” bằng “Tra công nợ”', 'Tab Công trình/Đội trưởng/Tạm ứng bỏ biểu tượng đồng bộ, thay bằng mũi tên chọn nhanh (nay hiện đủ tên)', 'Trang đội trưởng có nút “Thêm công việc” cho đúng đội đó'] },
  { v: '2.1.0', d: '16/12/2026', notes: ['Công trình / Đội trưởng / Tạm ứng: thay biểu tượng góc trái bằng mũi tên ▾ chọn nhanh sang mục khác', 'Mỗi lần lưu có hộp thoại nhắc việc sắp làm với 2 nút Chấp nhận / Từ chối (tắt được ở Thêm → Cài đặt)'] },
  { v: '2.0.3', d: '16/12/2026', notes: ['Biểu đồ tròn tách đôi: bỏ cụm “đã ứng / còn phải trả” thừa ở tiêu đề'] },
  { v: '2.0.2', d: '16/12/2026', notes: ['Biểu đồ tròn/treemap: “Đã trả” và “Còn phải trả” thành hai biểu đồ riêng, không trộn chung một vòng tròn'] },
  { v: '2.0.1', d: '16/12/2026', notes: ['Biểu đồ tròn/treemap: tách “Đã trả” và “Còn phải trả” thành hai phần riêng (trước đây bị gộp thành tổng chi phí)'] },
  { v: '2.0.0', d: '16/12/2026', notes: ['Chọn nhiều: dòng khác đơn giá/đội/đơn vị với dòng chọn đầu bị mờ và không chọn được'] },
  { v: '1.9.9', d: '16/12/2026', notes: ['Tra công nợ: tính cả công việc/tạm ứng chưa ghi đội trưởng (trước đây bị sót), chữ chú thích rõ nét hơn'] },
  { v: '1.9.8', d: '16/12/2026', notes: ['Tra công nợ: bỏ bộ lọc số ngày; “Tổng cần trả” khớp số “Còn phải trả” ngoài màn hình chính'] },
  { v: '1.9.7', d: '16/12/2026', notes: ['Trang chủ: bỏ nút micro trên cùng (đã có thanh “Hỏi bằng giọng nói” bên dưới)'] },
  { v: '1.9.6', d: '16/12/2026', notes: ['Tra công nợ: đầu trang hiện các ngày đến hạn trả, bấm vào từng ngày mới xổ ra các khoản phải trả; bộ lọc thu gọn'] },
  { v: '1.9.5', d: '16/12/2026', notes: ['Chọn kiểu biểu đồ ngay trong Thêm → Cài đặt: thanh ngang, cột đứng, tròn, vành khuyên, đường, vùng, treemap, thác nước, mạng nhện (radar), Pareto — có xem trước'] },
  { v: '1.9.4', d: '16/12/2026', notes: ['Ô tìm kiếm: bấm phím Tìm trên bàn phím sẽ đóng bàn phím và cuộn tới kết quả', 'Báo cáo: khi tìm kiếm ẩn biểu đồ, có nút “Tìm thấy N dòng — bấm để xem”'] },
  { v: '1.9.3', d: '16/12/2026', notes: ['Đổi tên phần mềm thành “Theo dõi chi phí công trình”'] },
  { v: '1.9.2', d: '16/12/2026', notes: ['Trang chủ: đổi vị trí và tên các nút — Nhập chi phí chung, Nhập hoá đơn, Xem báo cáo, Tra công nợ', 'Bật biểu đồ: có biểu đồ ở cả danh sách công trình, trong từng công trình, danh sách đội trưởng, từng đội trưởng, tạm ứng, từng đơn vị hoá đơn, khối lượng'] },
  { v: '1.9.1', d: '16/12/2026', notes: ['Mục Thêm → Cài đặt → “Dùng biểu đồ”: bật thì trang chủ, báo cáo, công nợ, khối lượng, chi phí chung, hoá đơn hiển thị kèm biểu đồ tròn / cột; tắt thì hiển thị như cũ', 'Cài đặt này lưu riêng trên từng máy'] },
  { v: '1.9.0', d: '16/12/2026', notes: ['Thời hạn trả tiền khoán chuyển từ công trình sang từng công việc (Thêm / Sửa công việc)', 'Công nợ khoán tính theo hạn của từng công việc, tạm ứng trừ vào việc có hạn sớm nhất trước', 'Hạn đã đặt ở công trình cũ được tự chuyển xuống các công việc'] },
  { v: '1.8.9', d: '16/12/2026', notes: ['Ô tên công việc có nút ✕ xoá nhanh và mũi tên ▼ gợi ý tên: các công việc đã gộp hiện trước, rồi đến tên đã dùng; gõ chữ để lọc'] },
  { v: '1.8.8', d: '16/12/2026', notes: ['Trong Sửa công việc có nút “Gộp với công việc khác”: chỉ liệt kê các công việc cùng công trình, cùng đơn giá (cùng đơn vị, cùng đội) để tích chọn gộp'] },
  { v: '1.8.7', d: '16/12/2026', notes: ['Nút Back của điện thoại: đang Chọn nhiều thì bấm Back để thoát chọn, bấm tiếp mới về trang trước', 'Đang mở bảng nhập/sửa thì bấm Back để đóng bảng, không thoát trang'] },
  { v: '1.8.6', d: '16/12/2026', notes: ['Sửa lỗi đọc số: dấu phẩy là phần thập phân (53,408 m3 = 53 phẩy 408), dấu chấm là tách hàng nghìn', 'Dòng Cộng trong chi tiết gộp hiển thị gọn, không vỡ chữ'] },
  { v: '1.8.5', d: '16/12/2026', notes: ['Mỗi công việc có nút “Sửa” nhỏ ở góc phải, nằm trong khung'] },
  { v: '1.8.4', d: '16/12/2026', notes: ['Dòng “Gộp N hạng mục” thu nhỏ, nằm gọn trong khung công việc'] },
  { v: '1.8.3', d: '16/12/2026', notes: ['Chọn nhiều: dòng khác đơn giá (hoặc khác đội, đơn vị) với dòng chọn đầu tiên được tô đỏ, ghi rõ lý do và báo ngay khi tích; nút Gộp bị khoá cho tới khi bỏ chọn các dòng đó'] },
  { v: '1.8.2', d: '16/12/2026', notes: ['Bấm vào dòng đã gộp để xem chi tiết từng hạng mục, vị trí', 'Sửa ngay trong đó: tên dòng gộp, đơn giá chung, tên, khối lượng, vị trí từng hạng mục — tự cộng lại khối lượng, thành tiền', 'Ở chế độ Chọn nhiều vẫn có nút xem chi tiết dòng gộp'] },
  { v: '1.8.1', d: '16/12/2026', notes: ['Gộp công việc: ô tên chỉ gợi ý phần chữ chung của các dòng (bỏ lý trình), không chung thì để trống cho anh tự gõ'] },
  { v: '1.8.0', d: '16/12/2026', notes: ['Trang chủ: nút hỏi giọng nói thu gọn', 'Tổng hợp toàn công ty gồm Tổng chi phí (nhân công khoán, chi phí chung, lương, hoá đơn), Đã trả / tạm ứng, Còn phải trả', 'Bấm từng dòng tổng để xem chi tiết từng khoản theo công trình, loại chi phí, người nhận, đơn vị hoá đơn'] },
  { v: '1.7.1', d: '16/12/2026', notes: ['Trang công trình: nút “Chọn nhiều” để tích chọn nhiều công việc một lúc rồi chuyển sang công trình khác, gộp hoặc xoá', 'Ô lọc nhanh công việc trong công trình (gõ lý trình như KM297, tên đội…) và nút chọn tất cả đang hiện'] },
  { v: '1.7.0', d: '16/12/2026', notes: ['Trang chủ: nút Nhập công việc (chọn công trình, hạng mục, khối lượng, đơn vị, đơn giá, đội trưởng)', 'Gộp công việc giữ lại chi tiết từng hạng mục, từng vị trí: bấm “Xem chi tiết” để xem, có thể tách ra như cũ', 'Báo cáo, tổng hợp chỉ hiện dòng đã gộp', 'Chuyển công việc nhập nhầm sang công trình khác (chọn nhiều dòng một lúc, hoặc đổi công trình khi sửa)'] },
  { v: '1.6.0', d: '16/12/2026', notes: ['Nhập Excel cho chi phí chung, hoá đơn, tiền đã chuyển; sửa file báo cáo rồi nhập lại để cập nhật', 'File mẫu có thêm sheet Chi phí chung, Hoá đơn, Chuyển tiền', 'Hỏi giọng nói về chi phí chung, lương, hoá đơn, công nợ theo số ngày, khoản quá hạn', 'File Excel trình bày đẹp hơn: font Times New Roman, kẻ ô, cố định dòng tiêu đề, in A4 ngang vừa trang, đánh số trang, khối ký tên'] },
  { v: '1.5.0', d: '16/12/2026', notes: ['Báo cáo xem ngay trong máy, có ô tìm kiếm nhanh', 'Chi phí chung công ty: chi phí bên A, lương lái xe lái máy, lương văn phòng (lương tháng × số tháng), thêm loại chi phí tuỳ ý', 'Công nợ hoá đơn theo đơn vị: nhập hoá đơn sau thuế, tiền đã chuyển, tự trừ ra còn nợ', 'Thời hạn trả: cần trả trước ngày / có thể trả sau ngày (khoán, chi phí, hoá đơn)', 'Tra cứu công nợ cần trả trong N ngày tới, chi tiết từng người, từng đơn vị', 'Gộp công việc cùng đơn giá, cùng đội trưởng (đổi được tên)', 'Tra tổng khối lượng theo công trình và toàn bộ, kèm đơn giá, thành tiền', 'File Excel thêm các sheet: Chi phí chung, Hoá đơn, Công nợ, Khối lượng'] },
  { v: '1.4.0', d: '16/12/2026', notes: ['Báo cáo Excel trình bày đẹp, có công thức: sửa trong Excel thì số tổng hợp tự tính lại', 'Sửa file báo cáo rồi nhập lại: phần mềm tự cập nhật theo file (thêm, sửa, xoá vào thùng rác)', 'Ký hiệu công trình bằng STT số La Mã (I, II, III…) để nhập nhiều công trình một lúc', 'Bảng xem trước cho biết số dòng sẽ thêm, sửa, xoá'] },
  { v: '1.3.2', d: '16/12/2026', notes: ['Nền chuyển sang tông xanh dương sáng hơn'] },
  { v: '1.3.1', d: '16/12/2026', notes: ['Các hộp nhập liệu cũng đổi sang nền navy sang trọng'] },
  { v: '1.3.0', d: '16/12/2026', notes: ['Giao diện mới: nền xanh navy chuyển sắc, lưới bản vẽ, điểm nhấn vàng đồng'] },
  { v: '1.2.3', d: '16/12/2026', notes: ['Bỏ ô “Tải file mẫu” ở trang chủ (vẫn có trong mục Thêm)'] },
  { v: '1.2.2', d: '16/12/2026', notes: ['Trang chủ gọn hơn: bỏ khung hướng dẫn khi chưa có dữ liệu'] },
  { v: '1.2.1', d: '16/12/2026', notes: ['Chuyển nút tải file mẫu và tải file Excel lên vào mục Thêm cho trang chủ gọn hơn'] },
  { v: '1.2.0', d: '16/12/2026', notes: ['Thùng rác: công trình, công việc, tạm ứng bị xoá được giữ 7 ngày, khôi phục được', 'Nút “Hoàn tác” ngay sau khi xoá', 'Quá 7 ngày tự xoá vĩnh viễn; thùng rác cũng đồng bộ qua Google Drive'] },
  { v: '1.1.1', d: '16/12/2026', notes: ['Cài sẵn mã kết nối Google Drive, không cần dán trên từng máy', 'Thêm trang giới thiệu và chính sách quyền riêng tư'] },
  { v: '1.1.0', d: '16/12/2026', notes: ['Đồng bộ dữ liệu giữa các máy qua Google Drive (tự gộp, không đè mất dữ liệu)', 'Mỗi ngày tự lưu 1 bản sao lưu lên Google Drive', 'Nút “Tải file mẫu” ngay ở trang chủ; nhập Excel có hướng dẫn 2 bước', 'Tự báo khi có phiên bản mới'] },
  { v: '1.0.0', d: '16/12/2026', notes: ['Phiên bản đầu tiên: công trình, đội trưởng, tạm ứng, nhập/xuất Excel, hỏi bằng giọng nói'] },
];
const cmpVer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };
function showWhatsNew(all) {
  const seen = localStorage.getItem('knc_seen') || '0';
  const list = all ? CHANGELOG : CHANGELOG.filter(c => cmpVer(c.v, seen) > 0);
  openSheet(all ? 'Lịch sử cập nhật' : `Đã cập nhật lên phiên bản ${APP_VERSION}`,
    `${all ? '' : '<div class="note b">Phần mềm vừa được cập nhật. Dữ liệu của bạn vẫn giữ nguyên.</div>'}` +
    list.map(c => `<div class="card" style="box-shadow:none;border:1px solid var(--line)"><b>Phiên bản ${c.v}</b> <span class="muted">· ${c.d}</span><ul style="margin:8px 0 0;padding-left:20px">${c.notes.map(n => `<li style="margin-bottom:4px">${esc(n)}</li>`).join('')}</ul></div>`).join(''),
    () => { }, { ok: 'Đã hiểu', cls: '', noFocus: true });
  localStorage.setItem('knc_seen', APP_VERSION);
}
function checkWhatsNew() {
  let seen = localStorage.getItem('knc_seen');
  if (!seen) { seen = DB.ct.length ? '1.0.0' : APP_VERSION; localStorage.setItem('knc_seen', seen); }
  if (cmpVer(APP_VERSION, seen) > 0) showWhatsNew(false);
}
let lastCheck = 0;
async function checkUpdate() {
  if (!location.protocol.startsWith('http') || Date.now() - lastCheck < 60000) return;
  lastCheck = Date.now();
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
    const v = await r.json();
    if (v.version && cmpVer(v.version, APP_VERSION) > 0) showUpdateBanner(v);
  } catch (e) { /* mất mạng: bỏ qua */ }
}
function showUpdateBanner(v) {
  let el = $('#updBar');
  if (!el) { el = document.createElement('div'); el.id = 'updBar'; el.className = 'upd-bar'; document.body.appendChild(el); }
  el.innerHTML = `<div>${ic('info')}</div><div class="bd"><b>Có phiên bản mới ${esc(v.version)}</b><span>${esc((v.notes || [])[0] || 'Bấm cập nhật để dùng tính năng mới')}</span></div><button data-act="do-update">Cập nhật</button>`;
}
async function doUpdate() {
  const b = $('#updBar button'); if (b) b.textContent = 'Đang tải…';
  try {
    if ('caches' in window) { const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); }
    const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
    if (reg) await reg.update().catch(() => { });
  } catch (e) { }
  location.reload();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(); });

/* ================== KHỞI ĐỘNG ================== */
if (purgeTrash()) persist();
render();
checkWhatsNew();
setTimeout(checkUpdate, 1500);
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
}
if (window.speechSynthesis) speechSynthesis.getVoices();
