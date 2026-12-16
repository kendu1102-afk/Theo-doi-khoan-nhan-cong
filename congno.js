/* Chi phí chung, công nợ hoá đơn, tra công nợ theo hạn, báo cáo xem trong máy, gộp công việc, tra khối lượng.
 * Dùng chung dữ liệu và hàm của app.js (DB, save, fmt, nd, openSheet…). */
'use strict';

/* ================== THỜI HẠN TRẢ ================== */
// hanKieu: 'truoc' = phải trả trước ngày han; 'sau' = có thể trả sau ngày han
function hanFields(kieu, han, label) {
  return `<div class="fld"><label for="f_hanKieu">${label || 'Thời hạn trả'}</label><select id="f_hanKieu" name="hanKieu">
    <option value="">Chưa đặt hạn</option>
    <option value="truoc" ${kieu === 'truoc' ? 'selected' : ''}>Cần phải trả trước ngày…</option>
    <option value="sau" ${kieu === 'sau' ? 'selected' : ''}>Có thể trả sau ngày…</option></select></div>
    ${fld('han', 'Ngày', han || '', { type: 'date' })}`;
}
function readHan(d) {
  const k = d.hanKieu || '';
  if (!k) return { hanKieu: '', han: '' };
  if (!d.han) { toast('Hãy chọn ngày của thời hạn trả'); return null; }
  return { hanKieu: k, han: d.han };
}
const hanText = r => r && r.hanKieu && r.han ? (r.hanKieu === 'truoc' ? 'Cần trả trước ' : 'Có thể trả sau ') + fmtDate(r.han) : '';
const daysTo = iso => Math.round((Date.parse(iso) - Date.parse(todayISO())) / DAY_MS);
function hanState(r) {
  if (!r || !r.hanKieu || !r.han) return null;
  const d = daysTo(r.han);
  if (r.hanKieu === 'truoc') {
    if (d < 0) return { cls: 'r', t: `Quá hạn ${-d} ngày` };
    if (d === 0) return { cls: 'r', t: 'Hạn hôm nay' };
    return { cls: d <= 7 ? 'o' : 'b', t: `Còn ${d} ngày` };
  }
  return d > 0 ? { cls: 'g', t: `Được lùi, còn ${d} ngày` } : { cls: 'o', t: 'Đã đến lúc trả' };
}
const hanChip = r => { const s = hanState(r); return s ? `<span class="chip ${s.cls}">${esc(s.t)}</span>` : ''; };

/* ================== CHI PHÍ CHUNG ================== */
const NHOM_MAC = [
  { id: 'benA', ten: 'Chi phí bên A', kieu: 'tien' },
  { id: 'laixe', ten: 'Lương lái xe, lái máy', kieu: 'luong' },
  { id: 'vp', ten: 'Lương văn phòng', kieu: 'luong' },
];
const allNhom = () => [...NHOM_MAC, ...(DB.nhom || [])];
const nhomById = id => allNhom().find(g => g.id === id);
const nhomName = id => (nhomById(id) || {}).ten || '(Loại chi phí đã xoá)';
const cpPhai = r => r.luong ? round(r.luong * (+r.thang || 0)) : round(r.tien);
function sumList(list, phai, da) {
  const tong = list.reduce((a, r) => a + phai(r), 0), d = list.reduce((a, r) => a + da(r), 0);
  return { tong, da: d, con: tong - d };
}
const sumCP = list => sumList(list || DB.cp, cpPhai, r => round(r.daTra));

function debtBox(title, s, lb) {
  const p = pct(s.da, s.tong);
  return `<div class="card hero"><h2>${esc(title)}</h2>
    <div class="lbl">${lb[0]}</div><div class="big">${fmt(s.tong)}</div>
    <div class="row3"><div class="pill"><div class="lbl">${lb[1]}</div><div class="v">${fmt(s.da)}</div></div>
    <div class="pill"><div class="lbl">${s.con < 0 ? 'Trả thừa' : 'Còn nợ'}</div><div class="v">${fmt(Math.abs(s.con))}</div></div></div>
    <div class="bar"><i class="${s.da > s.tong ? 'over' : ''}" style="width:${p}%"></i></div><div class="meta">Đã trả ${p}%</div></div>`;
}
function cpItem(r, q) {
  const g = nhomById(r.nhom) || {};
  const con = cpPhai(r) - round(r.daTra);
  const detail = r.luong ? `${fmtN(r.luong)} đ/tháng × ${fmtKL(r.thang)} tháng = ${fmt(cpPhai(r))}` : `Phải trả ${fmt(cpPhai(r))}`;
  return `<button class="job" data-act="edit-cp" data-id="${r.id}">
    <div class="t"><span>${hl(r.ten, q)}</span><span style="color:${con > 0 ? 'var(--bad)' : 'var(--ok)'}">${con > 0 ? fmt(con) : 'Đã trả đủ'}</span></div>
    <div class="s"><span>${detail}</span>${r.daTra ? `<span class="chip g">Đã trả ${fmtShort(r.daTra)}</span>` : ''}${q ? `<span class="chip b">${esc(g.ten || '')}</span>` : ''}${hanChip(r)}</div>
    ${r.ghiChu || r.hanKieu ? `<div class="s muted" style="font-size:.82rem;margin-top:4px">${esc([hanText(r), r.ghiChu].filter(Boolean).join(' · '))}</div>` : ''}</button>`;
}
let cpQuery = '';
function vCP() {
  const s = sumCP();
  topbar('Chi phí chung', `Toàn công ty · còn nợ ${fmtShort(s.con)}`, true);
  app.innerHTML = `${debtBox('Chi phí chung toàn công ty', s, ['Tổng chi phí phải trả', 'Đã trả'])}
    ${searchBox('qcp', cpQuery, 'Tìm tên người, khoản chi…', true)}
    <div id="cplist">${cpListHTML()}</div>
    <div class="btns one"><button class="btn ghost" data-act="add-nhom">${ic('plus')} Thêm loại chi phí khác</button></div>`;
}
function cpListHTML() {
  const k = nd(cpQuery);
  return allNhom().map(g => {
    const items = DB.cp.filter(r => r.nhom === g.id);
    const shown = k && !nd(g.ten).includes(k) ? items.filter(r => nd(r.ten).includes(k) || nd(r.ghiChu).includes(k)) : items;
    if (k && !shown.length) return '';
    const s = sumCP(items);
    const custom = !NHOM_MAC.some(x => x.id === g.id);
    return `<div class="sec-title">${esc(g.ten)} <small>còn ${fmt(s.con)}</small></div>
      ${shown.map(r => cpItem(r, k ? cpQuery : '')).join('') || `<div class="card muted center">Chưa có khoản nào.</div>`}
      <div class="btns${custom ? '' : ' one'}"><button class="btn ok" data-act="add-cp" data-g="${g.id}">${ic('plus')} ${g.kieu === 'luong' ? 'Thêm người' : 'Thêm khoản chi'}</button>
      ${custom ? `<button class="btn ghost" data-act="edit-nhom" data-id="${g.id}">${ic('edit')} Sửa loại này</button>` : ''}</div>`;
  }).join('') || emptyBox('search', 'Không tìm thấy', 'Thử gõ ngắn hơn.');
}
function formCP(nhom, id) {
  const r = id ? DB.cp.find(x => x.id === id) : null;
  const g = nhomById(r ? r.nhom : nhom) || NHOM_MAC[0];
  const luong = g.kieu === 'luong';
  const names = [...new Set(DB.cp.filter(x => x.nhom === g.id).map(x => x.ten))];
  openSheet((r ? 'Sửa: ' : 'Thêm: ') + g.ten,
    fld('ten', luong ? 'Họ tên' : 'Nội dung chi', r ? r.ten : '', { req: true, list: 'dlCp', ph: luong ? 'Ví dụ: Nguyễn Văn Tài' : 'Ví dụ: Chi phí giám sát' }) + dlist('dlCp', names) +
    (luong ? `<div class="row2">${fld('luong', 'Lương tháng (đồng)', r && r.luong ? fmtN(r.luong) : '', { money: true, req: true, ph: '0' })}${fld('thang', 'Đã làm (tháng)', r ? String(r.thang || '').replace('.', ',') : '', { dec: true, req: true, ph: '0' })}</div>
      <div class="calc"><span>Phải trả</span><b id="cpOut">${fmt(r ? cpPhai(r) : 0)}</b></div>`
      : fld('tien', 'Số tiền phải trả (đồng)', r && r.tien ? fmtN(r.tien) : '', { money: true, req: true, ph: '0' })) +
    fld('daTra', 'Đã trả (đồng)', r && r.daTra ? fmtN(r.daTra) : '', { money: true, ph: '0' }) +
    hanFields(r && r.hanKieu, r && r.han) +
    fld('ghiChu', 'Ghi chú', r ? r.ghiChu : '', { ph: luong ? 'Lái máy xúc, từ tháng 3…' : '' }),
    d => {
      const h = readHan(d); if (!h) return false;
      const rec = Object.assign({ nhom: g.id, ten: d.ten.trim(), daTra: parseNum(d.daTra), ghiChu: d.ghiChu.trim() }, h);
      if (!rec.ten) return false;
      if (luong) { rec.luong = parseNum(d.luong); rec.thang = parseNum(d.thang); rec.tien = 0; } else { rec.tien = parseNum(d.tien); rec.luong = 0; rec.thang = 0; }
      if (r) Object.assign(r, rec); else DB.cp.push(Object.assign({ id: uid() }, rec));
      save(); render(); toast(`Đã lưu. Còn nợ ${fmt(cpPhai(rec) - rec.daTra)}`);
    }, { del: r ? 'del-cp' : '', delId: id });
}
function formNhom(id) {
  const g = id ? DB.nhom.find(x => x.id === id) : null;
  openSheet(g ? 'Sửa loại chi phí' : 'Thêm loại chi phí',
    fld('ten', 'Tên loại chi phí', g ? g.ten : '', { req: true, ph: 'Ví dụ: Thuê máy, Tiếp khách, Xăng dầu…' }) +
    `<div class="fld"><label for="f_kieu">Cách tính</label><select id="f_kieu" name="kieu">
      <option value="tien" ${g && g.kieu === 'tien' ? 'selected' : ''}>Nhập số tiền từng khoản</option>
      <option value="luong" ${g && g.kieu === 'luong' ? 'selected' : ''}>Theo lương tháng × số tháng</option></select></div>`,
    d => {
      const ten = d.ten.trim(); if (!ten) return false;
      if (allNhom().some(x => sameName(x.ten, ten) && x.id !== id)) { toast('Đã có loại chi phí trùng tên'); return false; }
      if (g) { g.ten = ten; if (!DB.cp.some(r => r.nhom === g.id)) g.kieu = d.kieu; } else DB.nhom.push({ id: uid(), ten, kieu: d.kieu });
      save(); render(); toast('Đã lưu');
    }, { del: g ? 'del-nhom' : '', delId: id });
}

/* ================== HOÁ ĐƠN ================== */
function hdUnits() {
  const m = new Map();
  [...DB.hd, ...DB.ck].forEach(r => { const k = nd(r.donVi); if (k && !m.has(k)) m.set(k, r.donVi.trim()); });
  return [...m.values()];
}
// Tiền đã chuyển trừ dần vào hoá đơn cũ nhất trước
function hdUnit(name) {
  const hds = DB.hd.filter(r => sameName(r.donVi, name)).sort((a, b) => (a.ngay || '').localeCompare(b.ngay || ''));
  const cks = DB.ck.filter(r => sameName(r.donVi, name)).sort((a, b) => (a.ngay || '').localeCompare(b.ngay || ''));
  const tong = hds.reduce((a, r) => a + round(r.tien), 0), da = cks.reduce((a, r) => a + round(r.tien), 0);
  let left = da;
  const alloc = hds.map(r => { const t = round(r.tien), p = Math.min(t, Math.max(0, left)); left -= p; return { r, tra: p, con: t - p }; });
  return { name, hds, cks, alloc, tong, da, con: tong - da, thua: Math.max(0, left) };
}
const sumHD = () => sumList(DB.hd, r => round(r.tien), () => 0).tong;
const sumHDAll = () => { const tong = sumHD(), da = DB.ck.reduce((a, r) => a + round(r.tien), 0); return { tong, da, con: tong - da }; };
let hdQuery = '';
function hdUnitItem(u, q) {
  const near = u.alloc.filter(x => x.con > 0).map(x => hanState(x.r)).filter(Boolean)[0];
  return `<a class="item" href="#hd/${encodeURIComponent(u.name)}">${avatar(u.name)}<div class="bd"><div class="t">${hl(u.name, q)}</div>
    <div class="s">${u.hds.length} hoá đơn · ${u.cks.length} lần chuyển tiền ${near ? `<span class="chip ${near.cls}">${esc(near.t)}</span>` : ''}</div>
    <div class="mini3"><div><small>Hoá đơn</small><b>${fmtShort(u.tong)}</b></div><div><small>Đã chuyển</small><b style="color:var(--ok)">${fmtShort(u.da)}</b></div><div><small>${u.con < 0 ? 'Trả thừa' : 'Còn nợ'}</small><b style="color:var(--bad)">${fmtShort(Math.abs(u.con))}</b></div></div></div></a>`;
}
function vHD() {
  const s = sumHDAll(), us = hdUnits();
  topbar('Công nợ hoá đơn', `${us.length} đơn vị · còn nợ ${fmtShort(s.con)}`, true);
  app.innerHTML = `${debtBox('Công nợ hoá đơn', s, ['Tổng hoá đơn (sau thuế)', 'Đã chuyển'])}
    <div class="btns"><button class="btn ok" data-act="add-hd">${ic('plus')} Nhập hoá đơn</button><button class="btn" data-act="add-ck">${ic('cash')} Tiền đã chuyển</button></div>
    ${us.length ? searchBox('qhd', hdQuery, 'Tìm đơn vị…', true) : ''}
    <div id="hdlist">${hdListHTML()}</div>`;
}
function hdListHTML() {
  const k = nd(hdQuery), us = hdUnits().filter(n => !k || nd(n).includes(k)).map(hdUnit).sort((a, b) => b.con - a.con);
  return us.map(u => hdUnitItem(u, hdQuery)).join('') || (DB.hd.length ? '<div class="card muted center">Không tìm thấy.</div>' : emptyBox('bill', 'Chưa có hoá đơn', 'Bấm “Nhập hoá đơn” để ghi hoá đơn của đơn vị (số tiền sau thuế). Khi chuyển tiền, bấm “Tiền đã chuyển”, phần mềm tự trừ ra số còn nợ.'));
}
function vHDUnit(name) {
  const real = hdUnits().find(n => sameName(n, name));
  if (!real) { go('hd'); return; }
  const u = hdUnit(real);
  topbar(real, `${u.hds.length} hoá đơn`, true);
  app.innerHTML = `${debtBox('Công nợ đơn vị', u, ['Tổng hoá đơn (sau thuế)', 'Đã chuyển'])}
    <div class="btns"><button class="btn ok" data-act="add-ck" data-dv="${esc(real)}">${ic('cash')} Tiền đã chuyển</button><button class="btn" data-act="add-hd" data-dv="${esc(real)}">${ic('plus')} Hoá đơn</button></div>
    <div class="sec-title">Hoá đơn <small>${fmt(u.tong)}</small></div>
    ${u.alloc.map(({ r, tra, con }) => `<button class="job" data-act="edit-hd" data-id="${r.id}">
      <div class="t"><span>${r.soHD ? 'HĐ số ' + esc(r.soHD) : 'Hoá đơn'} · ${fmtDate(r.ngay)}</span><span>${fmt(r.tien)}</span></div>
      <div class="s">${con > 0 ? `<span class="chip r">Còn nợ ${fmtShort(con)}</span>` : '<span class="chip g">Đã trả đủ</span>'}${tra && con ? `<span class="chip g">Đã trả ${fmtShort(tra)}</span>` : ''}${con > 0 ? hanChip(r) : ''}</div>
      ${r.ghiChu || r.hanKieu ? `<div class="s muted" style="font-size:.82rem;margin-top:4px">${esc([hanText(r), r.ghiChu].filter(Boolean).join(' · '))}</div>` : ''}</button>`).join('') || '<div class="card muted center">Chưa có hoá đơn.</div>'}
    <div class="sec-title">Tiền đã chuyển <small>${fmt(u.da)}</small></div>
    ${u.cks.slice().reverse().map(r => { const [y, m, d] = (r.ngay || '').split('-'); return `<button class="adv" data-act="edit-ck" data-id="${r.id}"><div class="d"><b>${d || '--'}</b><small>${m || ''}/${y || ''}</small></div><div class="bd"><div class="t">Chuyển tiền</div><div class="s">${esc(r.ghiChu || '')}</div></div><div class="m">${fmt(r.tien)}</div></button>`; }).join('') || '<div class="card muted center">Chưa chuyển lần nào.</div>'}
    ${u.thua ? `<div class="note">Đã chuyển thừa ${fmt(u.thua)} so với tổng hoá đơn.</div>` : ''}`;
}
function formHD(pre = {}, id) {
  const r = id ? DB.hd.find(x => x.id === id) : null;
  const dv = r ? r.donVi : (pre.dv || '');
  openSheet(r ? 'Sửa hoá đơn' : 'Nhập hoá đơn',
    fld('donVi', 'Tên đơn vị', dv, { req: true, list: 'dlDv', ph: 'Ví dụ: Công ty TNHH Vật liệu X' }) + dlist('dlDv', hdUnits()) + (dv ? '' : picks('donVi', hdUnits())) +
    `<div class="row2">${fld('soHD', 'Số hoá đơn', r ? r.soHD : '', { ph: '0001234' })}${fld('ngay', 'Ngày hoá đơn', r ? r.ngay : todayISO(), { type: 'date', req: true })}</div>` +
    fld('tien', 'Số tiền sau thuế (đồng)', r ? fmtN(r.tien) : '', { money: true, req: true, ph: '0' }) +
    hanFields(r && r.hanKieu, r && r.han) +
    fld('ghiChu', 'Ghi chú', r ? r.ghiChu : '', { ph: 'Vật tư, công trình…' }),
    d => {
      const h = readHan(d); if (!h) return false;
      const known = hdUnits().find(n => sameName(n, d.donVi));
      const rec = Object.assign({ donVi: known || d.donVi.trim(), soHD: d.soHD.trim(), ngay: d.ngay || todayISO(), tien: parseNum(d.tien), ghiChu: d.ghiChu.trim() }, h);
      if (!rec.donVi) return false;
      if (!(rec.tien > 0)) { toast('Số tiền phải lớn hơn 0'); return false; }
      if (r) Object.assign(r, rec); else DB.hd.push(Object.assign({ id: uid() }, rec));
      save(); render(); toast(`Đã lưu. ${rec.donVi} còn nợ ${fmt(hdUnit(rec.donVi).con)}`);
    }, { del: r ? 'del-hd' : '', delId: id, noFocus: !!dv });
}
function formCK(pre = {}, id) {
  const r = id ? DB.ck.find(x => x.id === id) : null;
  const dv = r ? r.donVi : (pre.dv || '');
  const us = hdUnits();
  openSheet(r ? 'Sửa lần chuyển tiền' : 'Nhập tiền đã chuyển',
    fld('donVi', 'Chuyển cho đơn vị', dv, { req: true, list: 'dlDv', ph: 'Gõ tên hoặc chọn bên dưới' }) + dlist('dlDv', us) + (dv ? '' : picks('donVi', us)) +
    (dv ? `<div class="note b">Hiện còn nợ ${esc(dv)}: <b>${fmt(hdUnit(dv).con)}</b></div>` : '') +
    fld('tien', 'Số tiền đã chuyển (đồng)', r ? fmtN(r.tien) : '', { money: true, req: true, ph: '0' }) +
    `<div class="row2">${fld('ngay', 'Ngày chuyển', r ? r.ngay : todayISO(), { type: 'date', req: true })}${fld('ghiChu', 'Ghi chú', r ? r.ghiChu : '', { ph: 'Chuyển khoản…' })}</div>`,
    d => {
      const known = us.find(n => sameName(n, d.donVi));
      const rec = { donVi: known || d.donVi.trim(), tien: parseNum(d.tien), ngay: d.ngay || todayISO(), ghiChu: d.ghiChu.trim() };
      if (!rec.donVi) return false;
      if (!(rec.tien > 0)) { toast('Số tiền phải lớn hơn 0'); return false; }
      if (r) Object.assign(r, rec); else DB.ck.push(Object.assign({ id: uid() }, rec));
      save(); render(); toast(`Đã lưu. ${rec.donVi} còn nợ ${fmt(hdUnit(rec.donVi).con)}`);
    }, { del: r ? 'del-ck' : '', delId: id, noFocus: !!dv });
}

/* ================== CÔNG NỢ TỔNG HỢP ================== */
const LOAI = { khoan: 'Khoán nhân công', cp: 'Chi phí chung', hd: 'Hoá đơn' };
// Mỗi dòng: một khoản còn phải trả của một người / một đơn vị
function debtLines() {
  const out = [];
  DB.ct.forEach(c => {
    const jobs = DB.hm.filter(h => h.ctId === c.id), advs = DB.tu.filter(t => t.ctId === c.id);
    const names = [];
    [...jobs.map(h => h.doi), ...advs.map(t => t.doi)].forEach(n => { if (n && n.trim() && !names.some(x => sameName(x, n))) names.push(n.trim()); });
    names.forEach(n => {
      const g = jobs.filter(h => sameName(h.doi, n)).reduce((a, h) => a + ttHM(h), 0);
      const u = advs.filter(t => sameName(t.doi, n)).reduce((a, t) => a + round(t.tien), 0);
      if (g - u > 0) out.push({ loai: 'khoan', ai: n, noiDung: c.ten, tien: g - u, han: c.han, hanKieu: c.hanKieu, link: 'ct/' + c.id });
    });
  });
  DB.cp.forEach(r => { const con = cpPhai(r) - round(r.daTra); if (con > 0) out.push({ loai: 'cp', ai: r.ten, noiDung: nhomName(r.nhom) + (r.ghiChu ? ' · ' + r.ghiChu : ''), tien: con, han: r.han, hanKieu: r.hanKieu, id: r.id }); });
  hdUnits().forEach(n => hdUnit(n).alloc.forEach(({ r, con }) => { if (con > 0) out.push({ loai: 'hd', ai: n, noiDung: (r.soHD ? 'HĐ số ' + r.soHD : 'Hoá đơn') + ' ngày ' + fmtDate(r.ngay) + (r.ghiChu ? ' · ' + r.ghiChu : ''), tien: con, han: r.han, hanKieu: r.hanKieu, link: 'hd/' + n }); }));
  return out;
}
function homeDebt() {
  const L = debtLines(); if (!L.length && !DB.cp.length && !DB.hd.length) return '';
  const by = k => L.filter(x => x.loai === k).reduce((a, x) => a + x.tien, 0);
  const tot = L.reduce((a, x) => a + x.tien, 0);
  const soon = L.filter(x => x.han && daysTo(x.han) <= 7).reduce((a, x) => a + x.tien, 0);
  return `<a class="card" href="#no" style="display:block;text-decoration:none;color:inherit"><h2>Tổng công nợ phải trả</h2>
    <div class="stat"><span class="k">Khoán nhân công</span><span class="v">${fmt(by('khoan'))}</span></div>
    <div class="stat"><span class="k">Chi phí chung</span><span class="v">${fmt(by('cp'))}</span></div>
    <div class="stat"><span class="k">Hoá đơn</span><span class="v">${fmt(by('hd'))}</span></div>
    <div class="stat"><span class="k"><b>Tổng cộng</b></span><span class="v bad">${fmt(tot)}</span></div>
    ${soon ? `<div class="note" style="margin:10px 0 0">${ic('bell')} Đến hạn trong 7 ngày tới (kể cả quá hạn): <b>${fmt(soon)}</b> — bấm để xem</div>` : ''}</a>`;
}
let noDays = 30, noNoHan = true, noLoai = 'all', noQuery = '';
function vNo() {
  topbar('Tra cứu công nợ', 'Các khoản cần phải trả', true);
  app.innerHTML = `<div class="card">
      <div class="fld" style="margin-bottom:8px"><label for="noDays">Cần trả trong bao nhiêu ngày tới?</label>
      <input id="noDays" type="number" inputmode="numeric" min="0" value="${noDays}" placeholder="Số ngày"></div>
      <div class="picks" style="margin:0 0 10px">${[7, 15, 30, 60, 90].map(n => `<button type="button" data-act="no-days" data-v="${n}" class="${n === noDays ? 'on' : ''}">${n} ngày</button>`).join('')}</div>
      <label class="chk"><input type="checkbox" id="noNoHan" ${noNoHan ? 'checked' : ''}> Gồm cả khoản chưa đặt hạn trả</label></div>
    <div class="seg seg4">${[['all', 'Tất cả'], ['khoan', 'Khoán'], ['cp', 'Chi phí'], ['hd', 'Hoá đơn']].map(([k, l]) => `<button class="${noLoai === k ? 'on' : ''}" data-act="no-loai" data-v="${k}">${l}</button>`).join('')}</div>
    ${searchBox('qno', noQuery, 'Tìm người, đơn vị, công trình…', true)}
    <div id="nores">${noResults()}</div>`;
}
function noResults() {
  const lim = noDays;
  const k = nd(noQuery);
  const L = debtLines().filter(x => (noLoai === 'all' || x.loai === noLoai) && (x.han ? daysTo(x.han) <= lim : noNoHan) && (!k || nd(x.ai + ' ' + x.noiDung).includes(k)));
  const groups = [];
  L.forEach(x => { let g = groups.find(y => y.loai === x.loai && sameName(y.ai, x.ai)); if (!g) groups.push(g = { ai: x.ai, loai: x.loai, lines: [], tien: 0 }); g.lines.push(x); g.tien += x.tien; });
  groups.sort((a, b) => b.tien - a.tien);
  const tot = L.reduce((a, x) => a + x.tien, 0);
  const by = t => L.filter(x => x.loai === t).reduce((a, x) => a + x.tien, 0);
  const over = L.filter(x => x.hanKieu === 'truoc' && x.han && daysTo(x.han) < 0).reduce((a, x) => a + x.tien, 0);
  const lim2 = new Date(Date.parse(todayISO()) + lim * DAY_MS).toISOString().slice(0, 10);
  return `<div class="card hero"><h2>Tổng công nợ cần trả đến ${fmtDate(lim2)}</h2><div class="big">${fmt(tot)}</div>
      <div class="meta">${groups.length} người / đơn vị · ${L.length} khoản${over ? ` · <b>quá hạn ${fmt(over)}</b>` : ''}</div>
      ${noLoai === 'all' ? `<div class="row3" style="grid-template-columns:1fr 1fr 1fr"><div class="pill"><div class="lbl">Khoán</div><div class="v">${fmtShort(by('khoan'))}</div></div><div class="pill"><div class="lbl">Chi phí</div><div class="v">${fmtShort(by('cp'))}</div></div><div class="pill"><div class="lbl">Hoá đơn</div><div class="v">${fmtShort(by('hd'))}</div></div></div>` : ''}</div>
    ${groups.map(g => `<div class="card debt">
      <div class="t-top"><span class="chip ${g.loai === 'khoan' ? '' : g.loai === 'cp' ? 'g' : 'b'}">${LOAI[g.loai]}</span><b class="dm">${fmt(g.tien)}</b></div>
      <div class="t-name">${hl(g.ai, noQuery)}</div>
      ${g.lines.sort((a, b) => (a.han || '9').localeCompare(b.han || '9')).map(x => `<${x.link ? `a href="#${esc(x.link)}"` : `button type="button" data-act="edit-cp" data-id="${x.id}"`} class="dl">
        <span class="dn">${hl(x.noiDung, noQuery)}<small>${x.han ? esc(hanText(x)) + ' ' + hanChip(x) : 'Chưa đặt hạn trả'}</small></span><b>${fmt(x.tien)}</b></${x.link ? 'a' : 'button'}>`).join('')}</div>`).join('')
      || emptyBox('bell', 'Không có khoản nào', `Không có công nợ cần trả trong ${lim} ngày tới${noNoHan ? '' : ' (chưa tính các khoản chưa đặt hạn)'}.`)}
    <div class="hint muted center" style="margin-bottom:12px">Đặt thời hạn trả: khoán ở “Sửa” công trình; chi phí, hoá đơn ở từng khoản.</div>`;
}

/* ================== TỔNG KHỐI LƯỢNG ================== */
function klGroups(jobs) {
  const m = new Map();
  jobs.forEach(h => {
    const key = nd(h.ten) + '|' + nd(h.dv) + '|' + round(h.dg);
    let g = m.get(key);
    if (!g) m.set(key, g = { ten: h.ten.trim(), dv: h.dv || '', dg: round(h.dg), kl: 0, tt: 0, dois: new Set(), cts: new Set(), n: 0 });
    g.kl += +h.kl || 0; g.tt += ttHM(h); g.n++;
    if (h.doi) g.dois.add(h.doi.trim()); g.cts.add(h.ctId);
  });
  return [...m.values()].sort((a, b) => nd(a.ten).localeCompare(nd(b.ten)) || b.dg - a.dg);
}
let klCt = 'all', klQuery = '';
function vKL() {
  topbar('Tra tổng khối lượng', 'Theo công trình hoặc toàn bộ', true);
  if (klCt !== 'all' && !ctById(klCt)) klCt = 'all';
  app.innerHTML = `<div class="fld"><select id="klCt" aria-label="Chọn công trình"><option value="all">Tất cả công trình</option>${DB.ct.map(c => `<option value="${c.id}" ${c.id === klCt ? 'selected' : ''}>${esc(c.ten)}</option>`).join('')}</select></div>
    ${searchBox('qkl', klQuery, 'Tìm công việc, ví dụ: bê tông…', true)}
    <div id="klres">${klResults()}</div>`;
}
function klResults() {
  const k = nd(klQuery);
  const jobs = DB.hm.filter(h => (klCt === 'all' || h.ctId === klCt) && (!k || nd(h.ten).includes(k)));
  const gs = klGroups(jobs), tot = gs.reduce((a, g) => a + g.tt, 0);
  if (!gs.length) return emptyBox('ruler', 'Không có công việc', k ? 'Không tìm thấy công việc này.' : 'Chưa có công việc giao khoán.');
  return `<div class="card"><div class="stat"><span class="k">${klCt === 'all' ? 'Tất cả công trình' : esc(ctName(klCt))}</span><span class="v pri">${fmt(tot)}</span></div><div class="stat"><span class="k">Số loại công việc</span><span class="v">${gs.length}</span></div></div>
    <div class="card" style="padding:10px;overflow-x:auto"><table class="pv rt"><tr><th>Công việc</th><th class="n">Khối lượng</th><th class="n">Đơn giá</th><th class="n">Thành tiền</th></tr>
    ${gs.map(g => `<tr><td><b>${hl(g.ten, klQuery)}</b><br><span class="muted">${g.n > 1 ? g.n + ' dòng · ' : ''}${klCt === 'all' && g.cts.size > 1 ? g.cts.size + ' công trình · ' : ''}${esc([...g.dois].join(', '))}</span></td>
      <td class="n">${g.kl ? fmtKL(g.kl) + ' ' + esc(g.dv) : ''}</td><td class="n">${g.dg ? fmtN(g.dg) : ''}</td><td class="n"><b>${fmtN(g.tt)}</b></td></tr>`).join('')}
    <tr class="tot"><td>TỔNG CỘNG</td><td></td><td></td><td class="n">${fmtN(tot)}</td></tr></table></div>
    <div class="hint muted center" style="margin-bottom:12px">Công việc cùng tên, cùng đơn vị tính và cùng đơn giá được cộng dồn khối lượng.</div>`;
}

/* ================== GỘP CÔNG VIỆC ================== */
// Gộp các công việc cùng công trình, cùng đội trưởng, cùng đơn giá, cùng đơn vị tính
function gopGroups(ctId) {
  const m = new Map();
  DB.hm.filter(h => h.ctId === ctId && h.kl && h.dg).forEach(h => {
    const key = nd(h.doi) + '|' + round(h.dg) + '|' + nd(h.dv);
    if (!m.has(key)) m.set(key, []);
    m.get(key).push(h);
  });
  return [...m.values()].filter(a => a.length > 1);
}
function formGop(ctId) {
  const gs = gopGroups(ctId);
  if (!gs.length) { toast('Không có công việc nào cùng đơn giá, cùng đội trưởng để gộp'); return; }
  openSheet('Gộp công việc', `<div class="note b">Các công việc cùng <b>đội trưởng</b>, cùng <b>đơn giá</b>, cùng <b>đơn vị tính</b> có thể gộp thành 1 dòng (cộng khối lượng). Bỏ chọn dòng không muốn gộp, sửa tên công việc sau khi gộp nếu cần.</div>
    ${gs.map((a, i) => `<div class="gop" data-g="${i}"><div class="gop-h">${esc(a[0].doi || 'Chưa giao đội')} · ${fmtN(a[0].dg)} đ/${esc(a[0].dv || '')}</div>
      ${a.map(h => `<label class="chk"><input type="checkbox" name="g${i}" value="${h.id}" checked> ${esc(h.ten)} — <b>${fmtKL(h.kl)} ${esc(h.dv || '')}</b> = ${fmt(ttHM(h))}</label>`).join('')}
      <div class="fld" style="margin:10px 0 8px"><label for="gten${i}">Tên công việc sau khi gộp</label><input id="gten${i}" value="${esc([...new Set(a.map(h => h.ten.trim()))].join(', '))}"></div>
      <button type="button" class="btn ok block" data-act="do-gop" data-g="${i}" data-ct="${ctId}">${ic('merge')} Gộp các dòng đã chọn</button></div>`).join('')}`, null, { noFocus: true });
}
function doGop(ctId, i) {
  const box = document.querySelector(`.gop[data-g="${i}"]`);
  const ids = [...box.querySelectorAll('input[type=checkbox]:checked')].map(x => x.value);
  const ten = box.querySelector('input:not([type=checkbox])').value.trim();
  if (ids.length < 2) { toast('Chọn ít nhất 2 dòng để gộp'); return; }
  if (!ten) { toast('Hãy nhập tên công việc'); return; }
  const list = ids.map(id => DB.hm.find(h => h.id === id)).filter(Boolean);
  const first = list[0];
  const kl = Math.round(list.reduce((a, h) => a + (+h.kl || 0), 0) * 1000) / 1000;
  const note = 'Gộp từ: ' + list.map(h => `${h.ten} ${fmtKL(h.kl)} ${h.dv || ''}`.trim()).join('; ');
  list.slice(1).forEach(h => trashOne('hm', h.id));
  Object.assign(first, { ten, kl, tt: 0, ghiChu: [first.ghiChu && !/^Gộp từ:/.test(first.ghiChu) ? first.ghiChu : '', note].filter(Boolean).join(' · ') });
  save(); closeSheet(); render();
  toast(`Đã gộp ${list.length} dòng thành “${ten}” ${fmtKL(kl)} ${first.dv || ''} (dòng cũ trong thùng rác)`);
}

/* ================== BÁO CÁO XEM TRONG MÁY ================== */
let bcQuery = '';
const tr = (cells, o = {}) => `<tr ${o.s != null ? `data-s="${esc(' ' + nd(o.s).replace(/[^a-z0-9]+/g, ' '))}"` : ''} ${o.g ? `data-g="${esc(o.g)}"` : ''} ${o.p ? `data-p="${esc(o.p)}"` : ''} class="${o.cls || ''}">${cells.map(c => Array.isArray(c) ? `<td class="${c[1] || ''}">${c[0]}</td>` : `<td>${c}</td>`).join('')}</tr>`;
const th = cols => `<tr>${cols.map(c => `<th class="${/tiền|giá|ứng|trả|nợ|khoán|lượng|chuyển|hoá đơn$/i.test(c) && c !== 'Công trình' ? 'n' : ''}">${c}</th>`).join('')}</tr>`;
const sec = (t, inner) => `<div class="rsec" data-t="${esc(nd(t))}"><div class="sec-title">${esc(t)}</div><div class="card" style="padding:10px;overflow-x:auto"><table class="pv rt">${inner}</table></div></div>`;
const N = v => [fmtN(v), 'n'];
function vBC() {
  topbar('Báo cáo', `Lập ngày ${new Date().toLocaleDateString('vi-VN')}`, true);
  const all = sumAll(), cp = sumCP(), hd = sumHDAll();
  let h = '';
  h += sec('Tổng hợp công nợ toàn công ty', th(['Khoản', 'Phải trả', 'Đã trả', 'Còn nợ']) +
    tr(['Khoán nhân công', N(all.giao), N(all.ung), N(all.con)], { s: 'khoan nhan cong' }) +
    tr(['Chi phí chung', N(cp.tong), N(cp.da), N(cp.con)], { s: 'chi phi chung' }) +
    tr(['Hoá đơn', N(hd.tong), N(hd.da), N(hd.con)], { s: 'hoa don' }) +
    tr(['TỔNG CỘNG', N(all.giao + cp.tong + hd.tong), N(all.ung + cp.da + hd.da), N(all.con + cp.con + hd.con)], { cls: 'tot' }));
  h += sec('Tổng hợp theo công trình', th(['Công trình', 'Giao khoán', 'Đã ứng', 'Còn phải trả']) +
    DB.ct.map(c => { const s = sumCT(c.id); return tr([`<a href="#ct/${encodeURIComponent(c.id)}">${esc(c.ten)}</a>${c.han ? `<br><small class="muted">${esc(hanText(c))}</small>` : ''}`, N(s.giao), N(s.ung), N(s.con)], { s: c.ten + ' ' + leadersOfCT(c.id).join(' ') }); }).join('') +
    tr(['TỔNG CỘNG', N(all.giao), N(all.ung), N(all.con)], { cls: 'tot' }));
  h += sec('Tổng hợp theo đội trưởng', th(['Đội trưởng / công trình', 'Giao khoán', 'Đã ứng', 'Còn phải trả']) +
    leaders().map((n, i) => { const s = sumDT(n); return tr([`<b>${esc(n)}</b>`, N(s.giao), N(s.ung), N(s.con)], { s: n, g: 'd' + i, cls: 'gh' }) + s.byCT.map(x => tr([esc(x.ten), N(x.giao), N(x.ung), N(x.con)], { s: x.ten + ' ' + n, p: 'd' + i, cls: 'sub' })).join(''); }).join(''));
  h += sec('Chi tiết giao khoán', th(['Công việc', 'Khối lượng', 'Đơn giá', 'Thành tiền']) +
    DB.ct.map((c, i) => tr([`<b>${toRoman(i + 1)}. ${esc(c.ten)}</b>`, '', '', N(sumCT(c.id).giao)], { s: c.ten, g: 'c' + i, cls: 'gh' }) +
      DB.hm.filter(x => x.ctId === c.id).map(x => tr([`${esc(x.ten)}<br><small class="muted">${esc(x.doi || 'Chưa giao đội')}</small>`, [x.kl ? fmtKL(x.kl) + ' ' + esc(x.dv || '') : '', 'n'], N(x.dg), N(ttHM(x))], { s: x.ten + ' ' + x.doi, p: 'c' + i })).join('')).join(''));
  h += sec('Tạm ứng', th(['Ngày', 'Đội trưởng / công trình', 'Số tiền']) +
    DB.tu.slice().sort((a, b) => (b.ngay || '').localeCompare(a.ngay || '')).map(t => tr([fmtDate(t.ngay), `${esc(t.doi)}<br><small class="muted">${esc(ctName(t.ctId))}${t.ghiChu ? ' · ' + esc(t.ghiChu) : ''}</small>`, N(t.tien)], { s: t.doi + ' ' + ctName(t.ctId) + ' ' + t.ghiChu + ' ' + fmtDate(t.ngay) })).join('') +
    tr(['', 'TỔNG CỘNG', N(all.ung)], { cls: 'tot' }));
  h += sec('Chi phí chung', th(['Khoản / người', 'Phải trả', 'Đã trả', 'Còn nợ']) +
    allNhom().map((g, i) => { const items = DB.cp.filter(r => r.nhom === g.id); if (!items.length) return ''; const s = sumCP(items);
      return tr([`<b>${esc(g.ten)}</b>`, N(s.tong), N(s.da), N(s.con)], { s: g.ten, g: 'p' + i, cls: 'gh' }) + items.map(r => tr([`${esc(r.ten)}<br><small class="muted">${r.luong ? `${fmtN(r.luong)} × ${fmtKL(r.thang)} tháng` : ''}${r.han ? ' ' + esc(hanText(r)) : ''}</small>`, N(cpPhai(r)), N(r.daTra), N(cpPhai(r) - round(r.daTra))], { s: r.ten + ' ' + r.ghiChu, p: 'p' + i })).join(''); }).join('') +
    tr(['TỔNG CỘNG', N(cp.tong), N(cp.da), N(cp.con)], { cls: 'tot' }));
  h += sec('Công nợ hoá đơn', th(['Đơn vị / hoá đơn', 'Hoá đơn', 'Đã trả', 'Còn nợ']) +
    hdUnits().map((n, i) => { const u = hdUnit(n);
      return tr([`<a href="#hd/${encodeURIComponent(n)}"><b>${esc(n)}</b></a>`, N(u.tong), N(u.da), N(u.con)], { s: n, g: 'h' + i, cls: 'gh' }) + u.alloc.map(({ r, tra, con }) => tr([`${r.soHD ? 'HĐ ' + esc(r.soHD) : 'Hoá đơn'} · ${fmtDate(r.ngay)}${r.han ? `<br><small class="muted">${esc(hanText(r))}</small>` : ''}`, N(r.tien), N(tra), N(con)], { s: n + ' ' + r.soHD + ' ' + r.ghiChu, p: 'h' + i })).join(''); }).join('') +
    tr(['TỔNG CỘNG', N(hd.tong), N(hd.da), N(hd.con)], { cls: 'tot' }));
  const kg = klGroups(DB.hm);
  h += sec('Tổng khối lượng theo công việc', th(['Công việc', 'Khối lượng', 'Đơn giá', 'Thành tiền']) +
    kg.map(g => tr([esc(g.ten), [g.kl ? fmtKL(g.kl) + ' ' + esc(g.dv) : '', 'n'], N(g.dg), N(g.tt)], { s: g.ten + ' ' + [...g.dois].join(' ') })).join('') +
    tr(['TỔNG CỘNG', '', '', N(kg.reduce((a, g) => a + g.tt, 0))], { cls: 'tot' }));
  app.innerHTML = `<div class="btns"><button class="btn ok" data-act="report">${ic('excel')} Xuất Excel</button><a class="btn" href="#no">${ic('bell')} Tra công nợ</a></div>
    ${searchBox('qbc', bcQuery, 'Tìm nhanh trong báo cáo…', true)}
    <div id="bcHint" class="muted center" style="margin:-4px 0 8px"></div>
    <div id="bcBody">${h}</div>`;
  if (bcQuery) filterReport(bcQuery);
}
function filterReport(q) {
  bcQuery = q; const k0 = nd(q).replace(/[^a-z0-9]+/g, ' ').trim(), k = k0 ? ' ' + k0 : ''; let total = 0;
  document.querySelectorAll('#bcBody .rsec').forEach(sc => {
    const titleHit = k && (' ' + sc.dataset.t).includes(k);
    const rows = [...sc.querySelectorAll('tr[data-s], tr.tot')];
    const hitG = new Set(rows.filter(r => r.dataset.g && r.dataset.s.includes(k)).map(r => r.dataset.g));
    let n = 0;
    rows.forEach(r => {
      if (r.classList.contains('tot')) { r.hidden = !!k && !titleHit; return; }
      const show = !k || titleHit || r.dataset.s.includes(k) || (r.dataset.p && hitG.has(r.dataset.p));
      r.hidden = !show; if (show) n++;
    });
    rows.filter(r => r.dataset.g && r.hidden && rows.some(c => c.dataset.p === r.dataset.g && !c.hidden)).forEach(r => { r.hidden = false; });
    sc.hidden = !!k && !n; total += n;
  });
  const hint = $('#bcHint'); if (hint) hint.textContent = k ? (total ? `Tìm thấy ${total} dòng` : `Không có dòng nào chứa “${q}”`) : '';
}

/* ================== XUẤT EXCEL: CÁC SHEET THÊM ================== */
function extraSheets(wb, today, mergeTitle) {
  const X = XLSX, add = (ws, n) => X.utils.book_append_sheet(wb, ws, n);
  const note = t => [`Ngày lập ${today}. ${t}`, ST.note];
  // ---- Chi phí chung ----
  const C = sheetB();
  C.row(0, [['BẢNG CHI PHÍ CHUNG TOÀN CÔNG TY', ST.title]]); C.row(1, [note('Lương = Lương tháng × Số tháng đã làm. Còn lại = Phải trả − Đã trả.')]);
  C.row(3, ['STT', 'Họ tên / Nội dung', 'Lương tháng', 'Số tháng', 'Phải trả', 'Đã trả', 'Còn lại', 'Thời hạn trả', 'Ghi chú'].map(h => [h, ST.head]));
  let r = 4, gi = 0;
  allNhom().forEach(g => {
    const items = DB.cp.filter(x => x.nhom === g.id); if (!items.length) return;
    const s = r + 2, e = r + 1 + items.length, S = sumCP(items);
    C.row(r, [[toRoman(++gi), ST.ctC], [g.ten, ST.ct], ['', ST.ct], ['', ST.ct], [{ f: `SUBTOTAL(9,E${s}:E${e})`, v: S.tong }, ST.ctN, ZM], [{ f: `SUBTOTAL(9,F${s}:F${e})`, v: S.da }, ST.ctN, ZM], [{ f: `SUBTOTAL(9,G${s}:G${e})`, v: S.con }, ST.ctN, ZM], ['', ST.ct], ['', ST.ct]]);
    r++;
    items.forEach((x, k) => {
      const er = r + 1;
      C.row(r, [[k + 1, ST.tdC], [x.ten, ST.td], [x.luong ? round(x.luong) : '', ST.tdN, ZM], [x.luong ? +x.thang || 0 : '', ST.tdC, zKL(x.thang)],
        [x.luong ? { f: `ROUND(C${er}*D${er},0)`, v: cpPhai(x) } : cpPhai(x), ST.tdN, ZM], [round(x.daTra), ST.tdN, ZM], [{ f: `E${er}-F${er}`, v: cpPhai(x) - round(x.daTra) }, ST.tdN, ZM], [hanText(x), ST.td], [x.ghiChu || '', ST.td]]);
      r++;
    });
  });
  const cp = sumCP();
  C.row(r, [['', ST.tot], ['TỔNG CỘNG', ST.tot], ['', ST.tot], ['', ST.tot], [{ f: `SUBTOTAL(9,E5:E${Math.max(r, 5)})`, v: cp.tong }, ST.totN, ZM], [{ f: `SUBTOTAL(9,F5:F${Math.max(r, 5)})`, v: cp.da }, ST.totN, ZM], [{ f: `SUBTOTAL(9,G5:G${Math.max(r, 5)})`, v: cp.con }, ST.totN, ZM], ['', ST.tot], ['', ST.tot]]);
  add(C.done([{ wch: 6 }, { wch: 32 }, { wch: 14 }, { wch: 9 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 26 }, { wch: 22 }], mergeTitle(8)), 'Chi phi chung');

  // ---- Hoá đơn ----
  const H = sheetB();
  H.row(0, [['BẢNG THEO DÕI CÔNG NỢ HOÁ ĐƠN', ST.title]]); H.row(1, [note('Tiền đã chuyển được trừ dần vào hoá đơn cũ nhất trước. Chi tiết các lần chuyển ở sheet "Chuyen tien HD".')]);
  H.row(3, ['STT', 'Đơn vị / Số hoá đơn', 'Ngày HĐ', 'Số tiền sau thuế', 'Đã chuyển', 'Còn nợ', 'Thời hạn trả', 'Ghi chú'].map(h => [h, ST.head]));
  r = 4; gi = 0;
  hdUnits().forEach(n => {
    const u = hdUnit(n), cnt = u.alloc.length + (u.thua ? 1 : 0);
    const s = r + 2, e = r + 1 + Math.max(cnt, 1);
    H.row(r, [[toRoman(++gi), ST.ctC], [n, ST.ct], ['', ST.ct], [{ f: `SUBTOTAL(9,D${s}:D${e})`, v: u.tong }, ST.ctN, ZM], [{ f: `SUBTOTAL(9,E${s}:E${e})`, v: u.da }, ST.ctN, ZM], [{ f: `SUBTOTAL(9,F${s}:F${e})`, v: u.con }, ST.ctN, ZM], ['', ST.ct], ['', ST.ct]]);
    r++;
    u.alloc.forEach(({ r: x, tra, con }, k) => {
      H.row(r, [[k + 1, ST.tdC], [x.soHD ? 'HĐ số ' + x.soHD : 'Hoá đơn', ST.td], [xlDate(x.ngay), ST.tdC, 'dd/mm/yyyy'], [round(x.tien), ST.tdN, ZM], [tra, ST.tdN, ZM], [{ f: `D${r + 1}-E${r + 1}`, v: con }, ST.tdN, ZM], [con > 0 ? hanText(x) : 'Đã trả đủ', ST.td], [x.ghiChu || '', ST.td]]);
      r++;
    });
    if (u.thua) { H.row(r, [['', ST.tdC], ['Chuyển thừa', ST.td], ['', ST.td], [0, ST.tdN, ZM], [u.thua, ST.tdN, ZM], [{ f: `D${r + 1}-E${r + 1}`, v: -u.thua }, ST.tdN, ZM], ['', ST.td], ['', ST.td]]); r++; }
    if (!cnt) { H.row(r, [['', ST.td], ['', ST.td], ['', ST.td], [0, ST.tdN, ZM], [0, ST.tdN, ZM], [0, ST.tdN, ZM], ['', ST.td], ['', ST.td]]); r++; }
  });
  const hd = sumHDAll();
  H.row(r, [['', ST.tot], ['TỔNG CỘNG', ST.tot], ['', ST.tot], [{ f: `SUBTOTAL(9,D5:D${Math.max(r, 5)})`, v: hd.tong }, ST.totN, ZM], [{ f: `SUBTOTAL(9,E5:E${Math.max(r, 5)})`, v: hd.da }, ST.totN, ZM], [{ f: `SUBTOTAL(9,F5:F${Math.max(r, 5)})`, v: hd.con }, ST.totN, ZM], ['', ST.tot], ['', ST.tot]]);
  add(H.done([{ wch: 6 }, { wch: 36 }, { wch: 12 }, { wch: 16 }, { wch: 15 }, { wch: 15 }, { wch: 26 }, { wch: 22 }], mergeTitle(7)), 'Hoa don');

  const K = sheetB();
  K.row(0, [['CÁC LẦN CHUYỂN TIỀN TRẢ HOÁ ĐƠN', ST.title]]); K.row(1, [note('')]);
  K.row(3, ['STT', 'Ngày', 'Đơn vị', 'Số tiền', 'Ghi chú'].map(h => [h, ST.head]));
  r = 4;
  DB.ck.slice().sort((a, b) => (a.ngay || '').localeCompare(b.ngay || '')).forEach((x, k) => { K.row(r, [[k + 1, ST.tdC], [xlDate(x.ngay), ST.tdC, 'dd/mm/yyyy'], [x.donVi, ST.td], [round(x.tien), ST.tdN, ZM], [x.ghiChu || '', ST.td]]); r++; });
  K.row(r, [['', ST.tot], ['', ST.tot], ['TỔNG CỘNG', ST.tot], [{ f: `SUBTOTAL(9,D5:D${Math.max(r, 5)})`, v: hd.da }, ST.totN, ZM], ['', ST.tot]]);
  add(K.done([{ wch: 6 }, { wch: 12 }, { wch: 36 }, { wch: 16 }, { wch: 26 }], mergeTitle(4)), 'Chuyen tien HD');

  // ---- Công nợ cần trả (khoán, chi phí chung, hoá đơn) kèm thời hạn ----
  const L = debtLines(), groups = [];
  L.forEach(x => { let g = groups.find(y => y.loai === x.loai && sameName(y.ai, x.ai)); if (!g) groups.push(g = { ai: x.ai, loai: x.loai, lines: [] }); g.lines.push(x); });
  const D = sheetB();
  D.row(0, [['TỔNG HỢP CÔNG NỢ CẦN PHẢI TRẢ', ST.title]]); D.row(1, [note('"Cần trả trước" = phải trả trước ngày ghi; "Có thể trả sau" = được lùi đến sau ngày ghi. Tình trạng tính đến ngày lập.')]);
  D.row(3, ['STT', 'Người / Đơn vị', 'Loại', 'Nội dung', 'Còn phải trả', 'Thời hạn trả', 'Tình trạng'].map(h => [h, ST.head]));
  r = 4; gi = 0;
  ['khoan', 'cp', 'hd'].forEach(loai => groups.filter(g => g.loai === loai).forEach(g => {
    const s = r + 2, e = r + 1 + g.lines.length;
    D.row(r, [[toRoman(++gi), ST.ldC], [g.ai, ST.ld], [LOAI[loai], ST.ld], [`${g.lines.length} khoản`, ST.ld], [{ f: `SUBTOTAL(9,E${s}:E${e})`, v: g.lines.reduce((a, x) => a + x.tien, 0) }, ST.ldN, ZM], ['', ST.ld], ['', ST.ld]]);
    r++;
    g.lines.sort((a, b) => (a.han || '9').localeCompare(b.han || '9')).forEach((x, k) => {
      const st = hanState(x);
      D.row(r, [[k + 1, ST.tdC], ['', ST.td], [LOAI[loai], ST.td], [x.noiDung, ST.td], [x.tien, ST.tdN, ZM], [x.han ? hanText(x) : 'Chưa đặt hạn', ST.td], [st ? st.t : '', ST.td]]);
      r++;
    });
  }));
  D.row(r, [['', ST.tot], ['TỔNG CỘNG', ST.tot], ['', ST.tot], ['', ST.tot], [{ f: `SUBTOTAL(9,E5:E${Math.max(r, 5)})`, v: L.reduce((a, x) => a + x.tien, 0) }, ST.totN, ZM], ['', ST.tot], ['', ST.tot]]);
  add(D.done([{ wch: 6 }, { wch: 28 }, { wch: 17 }, { wch: 44 }, { wch: 16 }, { wch: 26 }, { wch: 20 }], mergeTitle(6)), 'Cong no');

  // ---- Tổng khối lượng ----
  const Q = sheetB();
  Q.row(0, [['TỔNG HỢP KHỐI LƯỢNG GIAO KHOÁN', ST.title]]); Q.row(1, [note('Công việc cùng tên, cùng đơn vị, cùng đơn giá được cộng dồn khối lượng.')]);
  Q.row(3, ['STT', 'Công việc', 'Đơn vị', 'Khối lượng', 'Đơn giá', 'Thành tiền', 'Đội trưởng'].map(h => [h, ST.head]));
  r = 4; gi = 0;
  const block = (title, gs, sty) => {
    const s = r + 2, e = r + 1 + gs.length, hr = r + 1;
    Q.row(r, [[toRoman(++gi), sty[0]], [title, sty[1]], ['', sty[1]], ['', sty[1]], ['', sty[1]], [{ f: `SUBTOTAL(9,F${s}:F${Math.max(e, s)})`, v: gs.reduce((a, g) => a + g.tt, 0) }, sty[2], ZM], ['', sty[1]]]);
    r++;
    gs.forEach((g, k) => {
      const er = r + 1;
      Q.row(r, [[k + 1, ST.tdC], [g.ten, ST.td], [g.dv, ST.tdC], [g.kl || '', ST.tdN, zKL(g.kl)], [g.dg || '', ST.tdN, ZM], [g.kl && g.dg ? { f: `ROUND(D${er}*E${er},0)`, v: round(g.kl * g.dg) } : g.tt, ST.tdN, ZM], [[...g.dois].join(', '), ST.td]]);
      r++;
    });
    return hr;
  };
  DB.ct.forEach(c => block(c.ten, klGroups(DB.hm.filter(h => h.ctId === c.id)), [ST.ctC, ST.ct, ST.ctN]));
  const allRow = block('TỔNG HỢP TẤT CẢ CÔNG TRÌNH', klGroups(DB.hm), [ST.ldC, ST.ld, ST.ldN]);
  Q.row(r, [['', ST.tot], ['TỔNG CỘNG', ST.tot], ['', ST.tot], ['', ST.tot], ['', ST.tot], [{ f: `F${allRow}`, v: sumAll().giao }, ST.totN, ZM], ['', ST.tot]]);
  add(Q.done([{ wch: 6 }, { wch: 40 }, { wch: 8 }, { wch: 13 }, { wch: 13 }, { wch: 16 }, { wch: 28 }], mergeTitle(6)), 'Khoi luong');
}

/* ================== SỰ KIỆN ================== */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const id = b.dataset.id;
  switch (b.dataset.act) {
    case 'add-cp': formCP(b.dataset.g); break;
    case 'edit-cp': formCP(null, id); break;
    case 'del-cp': if (confirm(`Chuyển khoản chi phí này vào thùng rác?\nCó thể khôi phục trong ${TRASH_DAYS} ngày.`)) { trashOne('cp', id); save(); closeSheet(); render(); toast('Đã chuyển vào thùng rác', id); } break;
    case 'add-nhom': formNhom(); break;
    case 'edit-nhom': formNhom(id); break;
    case 'del-nhom': if (confirm(`Chuyển loại chi phí này (kèm ${DB.cp.filter(r => r.nhom === id).length} khoản) vào thùng rác?\nCó thể khôi phục trong ${TRASH_DAYS} ngày.`)) { trashNhom(id); save(); closeSheet(); render(); toast('Đã chuyển vào thùng rác', id); } break;
    case 'add-hd': formHD({ dv: b.dataset.dv }); break;
    case 'edit-hd': formHD({}, id); break;
    case 'del-hd': if (confirm(`Chuyển hoá đơn này vào thùng rác?\nCó thể khôi phục trong ${TRASH_DAYS} ngày.`)) { trashOne('hd', id); save(); closeSheet(); render(); toast('Đã chuyển vào thùng rác', id); } break;
    case 'add-ck': formCK({ dv: b.dataset.dv }); break;
    case 'edit-ck': formCK({}, id); break;
    case 'del-ck': if (confirm(`Chuyển lần chuyển tiền này vào thùng rác?\nCó thể khôi phục trong ${TRASH_DAYS} ngày.`)) { trashOne('ck', id); save(); closeSheet(); render(); toast('Đã chuyển vào thùng rác', id); } break;
    case 'no-days': noDays = +b.dataset.v; vNo(); break;
    case 'no-loai': noLoai = b.dataset.v; vNo(); break;
    case 'gop': formGop(b.dataset.ct); break;
    case 'do-gop': doGop(b.dataset.ct, b.dataset.g); break;
    case 'kl-ct': klCt = b.dataset.ct; klQuery = ''; break;
    case 'clear': {
      const f = b.dataset.for;
      if (f === 'qbc') bcQuery = ''; if (f === 'qno') noQuery = ''; if (f === 'qkl') klQuery = ''; if (f === 'qcp') cpQuery = ''; if (f === 'qhd') hdQuery = '';
      break; // app.js vẽ lại trang
    }
  }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'qbc') filterReport(t.value);
  if (t.id === 'qno') { noQuery = t.value; liveList('nores', noResults); }
  if (t.id === 'qkl') { klQuery = t.value; liveList('klres', klResults); }
  if (t.id === 'qcp') { cpQuery = t.value; liveList('cplist', cpListHTML); }
  if (t.id === 'qhd') { hdQuery = t.value; liveList('hdlist', hdListHTML); }
  if (t.id === 'noDays') { noDays = Math.max(0, parseInt(t.value, 10) || 0); document.querySelectorAll('[data-act="no-days"]').forEach(x => x.classList.toggle('on', +x.dataset.v === noDays)); liveList('nores', noResults); }
  if (t.form && t.form.id === 'sheetForm' && (t.name === 'luong' || t.name === 'thang')) { const o = $('#cpOut'); if (o) o.textContent = fmt(parseNum(t.form.luong.value) * parseNum(t.form.thang.value)); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'noNoHan') { noNoHan = t.checked; liveList('nores', noResults); }
  if (t.id === 'klCt') { klCt = t.value; liveList('klres', klResults); }
});
