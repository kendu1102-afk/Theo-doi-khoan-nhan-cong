/* Đồng bộ dữ liệu qua Google Drive của người dùng.
 * - Đăng nhập Google (quyền drive.file: ứng dụng chỉ thấy file do chính nó tạo, không đọc được file khác trên Drive).
 * - Dữ liệu: Google Drive › "Khoán nhân công" › du_lieu_khoan_nhan_cong.json
 * - Gộp theo từng dòng: dòng nào sửa sau thì lấy dòng đó; dòng đã xoá ở máy nào thì xoá ở mọi máy.
 * - Mỗi ngày lưu thêm 1 bản sao lưu: sao_luu_YYYY-MM-DD.json
 */
'use strict';

const DRIVE_FILE = 'du_lieu_khoan_nhan_cong.json';
const DRIVE_FOLDER = 'Khoán nhân công';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const SYNC_KEY = 'knc_sync', TOK_KEY = 'knc_tok';

const SY = {
  cfg: (() => { try { return JSON.parse(localStorage.getItem(SYNC_KEY)) || {}; } catch (e) { return {}; } })(),
  state: 'idle', // idle | busy | ok | need-login | error | off
  msg: '', busy: false, again: false, timer: null, tokenClient: null,
};
const saveCfg = () => localStorage.setItem(SYNC_KEY, JSON.stringify(SY.cfg));
const clientId = () => ((window.KNC_CONFIG && KNC_CONFIG.googleClientId) || SY.cfg.clientId || '').trim();
const getTok = () => { try { const t = JSON.parse(localStorage.getItem(TOK_KEY)); return t && t.exp > Date.now() + 60000 ? t.t : null; } catch (e) { return null; } };
const setTok = (t, sec) => localStorage.setItem(TOK_KEY, JSON.stringify({ t, exp: Date.now() + (sec || 3600) * 1000 }));

/* ---------- Gộp dữ liệu hai phía ---------- */
function mergeDB(a, b) {
  const del = Object.assign({}, a.del || {});
  Object.entries(b.del || {}).forEach(([id, t]) => { if (!del[id] || t > del[id]) del[id] = t; });
  const out = { del, phone: {}, phoneU: {} };
  ['ct', 'hm', 'tu'].forEach(k => {
    const m = new Map();
    [...(a[k] || []), ...(b[k] || [])].forEach(r => { const o = m.get(r.id); if (!o || (r.u || 0) > (o.u || 0)) m.set(r.id, r); });
    out[k] = [...m.values()].filter(r => !(del[r.id] && del[r.id] >= (r.u || 0)));
  });
  // Giữ thứ tự hiển thị: theo thứ tự máy này, dòng mới từ máy khác nối vào cuối
  ['ct', 'hm', 'tu'].forEach(k => {
    const pos = new Map((a[k] || []).map((r, i) => [r.id, i]));
    out[k].sort((x, y) => (pos.has(x.id) ? pos.get(x.id) : 1e9) - (pos.has(y.id) ? pos.get(y.id) : 1e9));
  });
  const pa = a.phone || {}, pb = b.phone || {}, ua = a.phoneU || {}, ub = b.phoneU || {};
  new Set([...Object.keys(pa), ...Object.keys(pb), ...Object.keys(ua), ...Object.keys(ub)]).forEach(p => {
    const useB = (ub[p] || 0) > (ua[p] || 0);
    const v = useB ? pb[p] : pa[p];
    out.phoneU[p] = Math.max(ua[p] || 0, ub[p] || 0);
    if (v) out.phone[p] = v;
  });
  // Thùng rác: gộp theo mục; bỏ mục đã khôi phục (đang có trong dữ liệu), đã xoá hẳn, hoặc quá 7 ngày
  const tdel = Object.assign({}, a.trashDel || {});
  Object.entries(b.trashDel || {}).forEach(([id, t]) => { if (!tdel[id] || t > tdel[id]) tdel[id] = t; });
  const old = Date.now() - 30 * 86400000;
  Object.keys(tdel).forEach(id => { if (tdel[id] < old) delete tdel[id]; });
  const live = new Set([...out.ct, ...out.hm, ...out.tu].map(r => r.id));
  const lim = Date.now() - 7 * 86400000, tm = new Map();
  [...(a.trash || []), ...(b.trash || [])].forEach(t => { const o = tm.get(t.id); if (!o || t.at > o.at) tm.set(t.id, t); });
  out.trash = [...tm.values()].filter(t => !live.has(t.id) && !(tdel[t.id] >= t.at) && t.at > lim);
  out.trashDel = tdel;
  out.updated = [a.updated, b.updated].filter(Boolean).sort().pop();
  return out;
}

/* ---------- Đăng nhập Google ---------- */
function loadGIS() {
  if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
  return new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => ok(); s.onerror = () => fail(new Error('Không tải được trang đăng nhập Google (kiểm tra mạng)'));
    document.head.appendChild(s);
  });
}
async function login(consent) {
  const id = clientId();
  if (!id) throw new Error('Chưa cài mã kết nối Google (Client ID)');
  await loadGIS();
  return new Promise((ok, fail) => {
    SY.tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: id, scope: SCOPE,
      callback: r => { if (r.error) fail(new Error(r.error_description || r.error)); else { setTok(r.access_token, r.expires_in); ok(r.access_token); } },
      error_callback: e => fail(new Error(e.type === 'popup_closed' ? 'Bạn đã đóng cửa sổ đăng nhập' : (e.message || 'Đăng nhập không thành công'))),
    });
    SY.tokenClient.requestAccessToken({ prompt: consent ? 'consent' : '', login_hint: SY.cfg.email || undefined });
  });
}

/* ---------- Gọi Google Drive ---------- */
class AuthErr extends Error { }
async function gd(path, opt = {}) {
  const tok = getTok(); if (!tok) throw new AuthErr('Cần đăng nhập lại');
  const url = path.startsWith('http') ? path : 'https://www.googleapis.com/drive/v3/' + path;
  const r = await fetch(url, Object.assign({}, opt, { headers: Object.assign({ Authorization: 'Bearer ' + tok }, opt.headers || {}) }));
  if (r.status === 401) { localStorage.removeItem(TOK_KEY); throw new AuthErr('Phiên đăng nhập Google đã hết hạn'); }
  if (!r.ok) { let m = ''; try { m = (await r.json()).error.message; } catch (e) { } const er = new Error(`Google Drive báo lỗi ${r.status}${m ? ': ' + m : ''}`); er.status = r.status; throw er; }
  return r;
}
const q = s => encodeURIComponent(s);
async function findOne(query) {
  const r = await gd(`files?q=${q(query + ' and trashed=false')}&fields=files(id,name,modifiedTime)&orderBy=modifiedTime desc&pageSize=10&spaces=drive`);
  return ((await r.json()).files || [])[0] || null;
}
async function ensureFolder() {
  if (SY.cfg.folderId) return SY.cfg.folderId;
  let f = await findOne(`name='${DRIVE_FOLDER}' and mimeType='application/vnd.google-apps.folder'`);
  if (!f) {
    const r = await gd('files?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: DRIVE_FOLDER, mimeType: 'application/vnd.google-apps.folder' }) });
    f = await r.json();
  }
  SY.cfg.folderId = f.id; saveCfg();
  return f.id;
}
async function createFile(name, text, folderId) {
  const b = 'knc' + Math.random().toString(36).slice(2);
  const body = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [folderId], mimeType: 'application/json' })}\r\n--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${text}\r\n--${b}--`;
  const r = await gd('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body });
  return (await r.json()).id;
}
const updateFile = (id, text) => gd(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media&fields=id`, { method: 'PATCH', headers: { 'Content-Type': 'application/json; charset=UTF-8' }, body: text });

/* ---------- Đồng bộ ---------- */
async function syncNow(fromUser) {
  if (!clientId()) { setState('off'); if (fromUser) go('more'); return; }
  if (!SY.cfg.on && !fromUser) return;
  if (SY.busy) { SY.again = true; return; }
  if (!navigator.onLine) { setState('error', 'Đang mất mạng — sẽ đồng bộ khi có mạng'); return; }
  SY.busy = true; setState('busy');
  try {
    if (!getTok()) {
      if (!fromUser) { setState('need-login'); return; }
      await login(!SY.cfg.on);
    }
    if (!SY.cfg.on) { SY.cfg.on = true; saveCfg(); }
    if (!SY.cfg.email) {
      try { const u = (await (await gd('about?fields=user(emailAddress,displayName)')).json()).user; SY.cfg.email = u.emailAddress; SY.cfg.name = u.displayName; saveCfg(); } catch (e) { }
    }
    const folder = await ensureFolder();
    let fid = SY.cfg.fileId;
    let remote = null;
    if (fid) {
      try { remote = await (await gd(`files/${fid}?alt=media`)).json(); }
      catch (e) { if (e.status === 404) { fid = null; } else throw e; }
    }
    if (!fid) {
      const f = await findOne(`name='${DRIVE_FILE}'`);
      if (f) { fid = f.id; remote = await (await gd(`files/${fid}?alt=media`)).json(); }
    }
    // Gộp vào dữ liệu đang có trên máy (đọc DB tại thời điểm này để không mất thao tác vừa làm)
    if (remote && Array.isArray(remote.ct)) {
      DB = Object.assign(DB, mergeDB(DB, remote));
      SNAP = snapshot(DB); persist();
    }
    const text = JSON.stringify(DB);
    if (fid) await updateFile(fid, text); else fid = await createFile(DRIVE_FILE, text, folder);
    SY.cfg.fileId = fid;
    // Bản sao lưu theo ngày
    const day = todayISO();
    if (SY.cfg.backupDay !== day) {
      try { await createFile(`sao_luu_${day}.json`, text, folder); SY.cfg.backupDay = day; } catch (e) { }
    }
    SY.cfg.last = Date.now(); saveCfg();
    setState('ok');
    if (!document.querySelector('#sheet:not([hidden])')) render();
    if (fromUser) toast('Đã đồng bộ với Google Drive');
  } catch (e) {
    console.warn(e);
    if (e instanceof AuthErr) setState('need-login', e.message);
    else setState('error', e.message);
    if (fromUser) toast(e.message);
  } finally {
    SY.busy = false;
    if (SY.again) { SY.again = false; setTimeout(() => syncNow(false), 500); }
  }
}
function setState(s, msg) {
  SY.state = s; SY.msg = msg || '';
  const chip = document.getElementById('syncChip'); if (chip) chip.innerHTML = syncChipHTML();
  const p = document.getElementById('syncPanel'); if (p) p.innerHTML = syncPanelHTML();
}
function scheduleSync() {
  if (!SY.cfg.on) return;
  clearTimeout(SY.timer);
  SY.timer = setTimeout(() => { if (getTok()) syncNow(false); else setState('need-login'); }, 3000);
}
window.onDataSaved = scheduleSync;

/* ---------- Giao diện ---------- */
const timeAgo = t => { if (!t) return 'chưa lần nào'; const m = Math.round((Date.now() - t) / 60000); if (m < 1) return 'vừa xong'; if (m < 60) return m + ' phút trước'; const h = Math.round(m / 60); if (h < 24) return h + ' giờ trước'; return new Date(t).toLocaleString('vi-VN'); };
function syncChipHTML() {
  if (!SY.cfg.on) return ic('cloud');
  if (SY.state === 'busy') return ic('sync', 'spin');
  if (SY.state === 'need-login' || SY.state === 'error') return ic('cloudOff') + '<i class="dot"></i>';
  return ic('cloudOk');
}
function syncPanelHTML() {
  const id = clientId();
  if (!id) return `<div class="card">
    <div class="note">Để đồng bộ nhiều máy qua Google Drive cần <b>mã kết nối Google (Client ID)</b> — chỉ cần tạo 1 lần cho cả công ty. Xem hướng dẫn trong file README của phần mềm.</div>
    <div class="fld"><label for="cidIn">Dán mã Client ID vào đây</label><input id="cidIn" placeholder="xxxx.apps.googleusercontent.com" autocomplete="off"></div>
    <button class="btn block" data-act="sync-setid">Lưu mã</button></div>`;
  const st = { idle: ['', 'Chưa kết nối'], busy: ['pri', 'Đang đồng bộ…'], ok: ['ok', 'Đã đồng bộ'], 'need-login': ['bad', 'Cần đăng nhập lại Google'], error: ['bad', 'Lỗi đồng bộ'], off: ['', 'Chưa kết nối'] }[SY.cfg.on ? SY.state : 'idle'] || ['', ''];
  if (!SY.cfg.on) return `<div class="card">
    <div class="note b">${ic('cloud')} Đăng nhập Google để lưu dữ liệu lên <b>Google Drive</b> và dùng chung trên nhiều máy (điện thoại, máy tính). Các máy cần đăng nhập <b>cùng một tài khoản Google</b>.</div>
    <button class="btn block" data-act="sync-btn">${ic('cloud')} Kết nối Google Drive</button>
    <div class="hint muted mt">Ứng dụng chỉ đọc/ghi file do chính nó tạo trong thư mục “${DRIVE_FOLDER}”, không xem được file khác trên Drive của bạn.</div></div>`;
  return `<div class="card">
    <div class="stat"><span class="k">Trạng thái</span><span class="v ${st[0]}">${st[1]}</span></div>
    ${SY.msg ? `<div class="hint" style="color:var(--bad);margin:4px 0">${esc(SY.msg)}</div>` : ''}
    <div class="stat"><span class="k">Tài khoản</span><span class="v" style="font-size:.9rem">${esc(SY.cfg.email || '—')}</span></div>
    <div class="stat"><span class="k">Lần đồng bộ gần nhất</span><span class="v" style="font-size:.9rem">${timeAgo(SY.cfg.last)}</span></div>
    <div class="hint muted" style="margin:8px 0">Lưu tại: Google Drive › ${DRIVE_FOLDER} › ${DRIVE_FILE}. Tự đồng bộ khi mở phần mềm và sau mỗi lần sửa.</div>
    <div class="btns"><button class="btn ok" data-act="sync-btn">${ic('sync')} Đồng bộ ngay</button><button class="btn danger-ghost" data-act="sync-off">Ngắt kết nối</button></div></div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act;
  if (a === 'sync-btn') {
    if (!clientId()) { go('more'); setTimeout(() => { const el = document.getElementById('syncPanel'); el && el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 200); return; }
    syncNow(true);
  }
  if (a === 'sync-setid') {
    const v = (document.getElementById('cidIn').value || '').trim();
    if (!/\.apps\.googleusercontent\.com$/.test(v)) { toast('Mã chưa đúng — phải kết thúc bằng .apps.googleusercontent.com'); return; }
    SY.cfg.clientId = v; saveCfg(); setState('idle'); toast('Đã lưu mã. Bấm “Kết nối Google Drive”.');
  }
  if (a === 'sync-off') {
    if (!confirm('Ngắt kết nối Google Drive trên máy này?\nDữ liệu trên máy và trên Drive vẫn giữ nguyên.')) return;
    const tok = getTok();
    if (tok && window.google && google.accounts) try { google.accounts.oauth2.revoke(tok); } catch (er) { }
    localStorage.removeItem(TOK_KEY);
    SY.cfg = { clientId: SY.cfg.clientId }; saveCfg(); setState('idle'); toast('Đã ngắt kết nối');
  }
});
// Tự đồng bộ: khi mở phần mềm, khi quay lại phần mềm, khi có mạng trở lại
function autoSync() { if (SY.cfg.on) { if (getTok()) syncNow(false); else setState('need-login', 'Bấm nút đám mây để đăng nhập lại và đồng bộ'); } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - (SY.cfg.last || 0) > 60000) autoSync(); });
window.addEventListener('online', autoSync);
setState(SY.cfg.on ? 'idle' : 'off');
autoSync();
