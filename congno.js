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
    ${chartsList('cp')}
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
    ${chartsList('hd')}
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
  app.innerHTML = `${debtBox('Công nợ đơn vị', u, ['Tổng hoá đơn (sau thuế)', 'Đã chuyển'])}${chartsHDUnit(u)}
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
    if ([...jobs, ...advs].some(x => !(x.doi || '').trim())) names.push('');
    names.forEach(n => {
      // Tạm ứng trừ dần vào các việc có hạn sớm nhất; mỗi nhóm hạn thành một dòng công nợ
      const mine = jobs.filter(h => sameName(h.doi, n)).sort((a, b) => (a.han || '9999').localeCompare(b.han || '9999'));
      let left = advs.filter(t => sameName(t.doi, n)).reduce((a, t) => a + round(t.tien), 0);
      const grp = new Map();
      mine.forEach(h => {
        const t = ttHM(h), p = Math.min(t, Math.max(0, left)); left -= p;
        if (t - p <= 0) return;
        const k = (h.hanKieu || '') + '|' + (h.han || '');
        if (!grp.has(k)) grp.set(k, { han: h.han, hanKieu: h.hanKieu, tien: 0, names: [] });
        const G = grp.get(k); G.tien += t - p; G.names.push(h.ten);
      });
      grp.forEach(G => out.push({ loai: 'khoan', ai: n || '(Chưa ghi đội trưởng)', noiDung: c.ten + (grp.size > 1 ? ` · ${G.names.length} việc` : ''), tien: G.tien, han: G.han, hanKieu: G.hanKieu, link: 'ct/' + c.id }));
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
let noDays = null, noLoai = 'all', noQuery = '';
function vNo() {
  topbar('Tra cứu công nợ', 'Các khoản cần phải trả', true);
  app.innerHTML = `<div class="seg seg4" style="margin-bottom:10px">${[['all', 'Tất cả'], ['khoan', 'Khoán'], ['cp', 'Chi phí'], ['hd', 'Hoá đơn']].map(([k, l]) => `<button class="${noLoai === k ? 'on' : ''}" data-act="no-loai" data-v="${k}">${l}</button>`).join('')}</div>
    ${searchBox('qno', noQuery, 'Tìm người, đơn vị, công trình…', true)}
    <div id="nores">${noResults()}</div>`;
}
function noResults() {
  const k = nd(noQuery);
  const L = debtLines().filter(x => (noLoai === 'all' || x.loai === noLoai) && (noDays == null || (x.han && daysTo(x.han) <= noDays)) && (!k || nd(x.ai + ' ' + x.noiDung).includes(k)));
  const groups = [];
  L.forEach(x => { let g = groups.find(y => y.loai === x.loai && sameName(y.ai, x.ai)); if (!g) groups.push(g = { ai: x.ai, loai: x.loai, lines: [], tien: 0 }); g.lines.push(x); g.tien += x.tien; });
  groups.sort((a, b) => b.tien - a.tien);
  const lsum = L.reduce((a, x) => a + x.tien, 0);
  const G = sumGroups(), gk = { khoan: 'kh', cp: 'cp', hd: 'hd' };
  const homeTot = G.filter(g => noLoai === 'all' || g.k === gk[noLoai]).reduce((a, g) => a + g.con, 0);
  const filt = !!(k || noDays != null);
  const tot = filt ? lsum : homeTot;
  const diff = !filt ? homeTot - lsum : 0;
  const over = L.filter(x => x.hanKieu === 'truoc' && x.han && daysTo(x.han) < 0).reduce((a, x) => a + x.tien, 0);
  return `<div class="notot"><div><small>Tổng cần trả${filt ? ' (đang lọc)' : ''}</small><b>${fmt(tot)}</b></div><span>${L.length} khoản${over ? ` · <em>quá hạn ${fmtShort(over)}</em>` : ''}</span></div>
    ${noDays != null ? `<button type="button" class="chip" data-act="no-clear" style="margin:0 0 8px">Đang lọc trong ${noDays} ngày tới — bỏ lọc ✕</button>` : ''}
    ${Math.abs(diff) > 0 ? `<div class="notot-note">Số này khớp “Còn phải trả” ngoài màn hình chính; ${diff < 0 ? `đã trừ ${fmt(-diff)} tạm ứng/trả vượt` : `còn ${fmt(diff)} chưa chia vào danh sách bên dưới`}.</div>` : ''}
    ${dateGroups(L) || emptyBox('bell', 'Không có khoản nào', 'Không có công nợ phù hợp.')}
    ${chartsNo(L)}
    <div class="hint muted center" style="margin-bottom:12px">Đặt thời hạn trả: khoán ở “Sửa” từng công việc; chi phí, hoá đơn ở từng khoản.</div>`;
}
/* Danh sách các ngày đến hạn: bấm vào một ngày để xem các khoản phải trả của ngày đó */
let noOpen = new Set();
function dateGroups(L) {
  if (!L.length) return '';
  const m = new Map();
  L.forEach(x => { const k = x.han || ''; if (!m.has(k)) m.set(k, []); m.get(k).push(x); });
  const keys = [...m.keys()].sort((a, b) => (a || '9999').localeCompare(b || '9999'));
  const WD = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
  return `<div class="sec-title">Các ngày đến hạn trả <small>bấm vào ngày để xem khoản phải trả</small></div>` + keys.map(k => {
    const ls = m.get(k).sort((a, b) => b.tien - a.tien), tien = ls.reduce((a, x) => a + x.tien, 0);
    const ref = ls.find(x => x.hanKieu) || ls[0];
    const dt = k ? `<b>${fmtDate(k)}</b><small>${WD[new Date(k + 'T00:00:00').getDay()]}</small>` : `<b>Chưa đặt hạn</b><small>chưa có ngày trả</small>`;
    const stt = k ? hanChip({ han: k, hanKieu: ref.hanKieu || 'truoc' }) : '';
    return `<details class="nd" data-k="${esc(k || 'none')}" ${noOpen.has(k || 'none') || noQuery ? 'open' : ''}><summary><span class="nd-d">${dt}</span><span class="nd-m">${stt}<small>${ls.length} khoản</small></span><span class="nd-t">${fmtShort(tien)}</span></summary>
      <div class="nd-b">${ls.map(x => `<${x.link ? `a href="#${esc(x.link)}"` : `button type="button" data-act="edit-cp" data-id="${x.id}"`} class="dl">
        <span class="dn">${hl(x.ai, noQuery)}<small><span class="chip ${x.loai === 'khoan' ? '' : x.loai === 'cp' ? 'g' : 'b'}">${LOAI[x.loai]}</span> ${hl(x.noiDung, noQuery)}${x.han ? ' · ' + esc(hanText(x)) : ''}</small></span><b>${fmt(x.tien)}</b></${x.link ? 'a' : 'button'}>`).join('')}
        <div class="nd-tot">Cộng ngày này: <b>${fmt(tien)}</b></div></div></details>`;
  }).join('');
}
document.addEventListener('toggle', e => { const d = e.target; if (d.classList && d.classList.contains('nd')) { if (d.open) noOpen.add(d.dataset.k); else noOpen.delete(d.dataset.k); } }, true);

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
  return chartsKL(gs) + `<div class="card"><div class="stat"><span class="k">${klCt === 'all' ? 'Tất cả công trình' : esc(ctName(klCt))}</span><span class="v pri">${fmt(tot)}</span></div><div class="stat"><span class="k">Số loại công việc</span><span class="v">${gs.length}</span></div></div>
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
      <div class="fld" style="margin:10px 0 8px"><label for="gten${i}">Tên công việc sau khi gộp</label><input id="gten${i}" value="${esc(gopTenChung(a))}" placeholder="Gõ tên chung, VD: Xếp rọ đá"></div>
      <button type="button" class="btn ok block" data-act="do-gop" data-g="${i}" data-ct="${ctId}">${ic('merge')} Gộp các dòng đã chọn</button></div>`).join('')}`, null, { noFocus: true });
}
// Dòng gộp giữ lại chi tiết từng hạng mục gốc trong h.gop (để xem lại hoặc tách ra như cũ)
const gopPart = h => ({ id: h.id, ten: h.ten, kl: +h.kl || 0, dv: h.dv || '', dg: round(h.dg), tt: round(h.tt), doi: h.doi || '', ghiChu: h.ghiChu || '' });
const gopNote = h => h.gop && h.gop.length ? 'Gộp từ: ' + h.gop.map(g => `${g.ten} ${fmtKL(g.kl)} ${g.dv}${g.ghiChu ? ' (' + g.ghiChu + ')' : ''}`.replace(/\s+/g, ' ').trim()).join('; ') : '';
const hmNote = h => [h.ghiChu, gopNote(h)].filter(Boolean).join(' · ');
const stripGopNote = t => String(t || '').replace(/\s*·?\s*Gộp từ:.*$/, '').trim();
/* Tên gợi ý khi gộp: chỉ giữ các chữ đầu giống nhau ở mọi dòng, bỏ phần lý trình trong ngoặc */
function gopTenChung(list) {
  const W = list.map(h => (h.ten || '').replace(/\([^)]*\)/g, ' ').replace(/[,;:\-–—]+\s*$/, '').trim().split(/\s+/).filter(Boolean));
  if (!W.length) return '';
  const out = [];
  for (let k = 0; k < W[0].length; k++) { const w = W[0][k]; if (W.every(x => x[k] && nd(x[k]) === nd(w))) out.push(w); else break; }
  return out.join(' ').replace(/[,;:\-–—]+$/, '').trim();
}
function doGop(ctId, i) {
  const box = document.querySelector(`.gop[data-g="${i}"]`);
  const ids = [...box.querySelectorAll('input[type=checkbox]:checked')].map(x => x.value);
  const ten = box.querySelector('input:not([type=checkbox])').value.trim();
  if (ids.length < 2) { toast('Chọn ít nhất 2 dòng để gộp'); return; }
  if (!ten) { toast('Hãy nhập tên công việc'); return; }
  gopIds(ids, ten);
}
function gopIds(ids, ten) {
  const list = ids.map(id => DB.hm.find(h => h.id === id)).filter(Boolean);
  const first = list[0];
  const parts = list.flatMap(h => h.gop && h.gop.length ? h.gop : [gopPart(h)]);
  const kl = Math.round(list.reduce((a, h) => a + (+h.kl || 0), 0) * 1e6) / 1e6;
  const drop = new Set(list.slice(1).map(h => h.id));
  DB.hm = DB.hm.filter(h => !drop.has(h.id));
  Object.assign(first, { ten, kl, tt: 0, gop: parts, ghiChu: '' });
  save(); closeSheet(); render();
  toast(`Đã gộp ${parts.length} hạng mục thành “${ten}” ${fmtKL(kl)} ${first.dv || ''}. Bấm vào dòng đó để xem, sửa từng hạng mục.`);
}
function gopView(id) {
  const h = DB.hm.find(x => x.id === id); if (!h || !h.gop) return;
  const dv = esc(h.dv || '');
  const rows = h.gop.map((g, k) => `<div class="gpart">
      <div class="gpn">${k + 1}</div>
      <div class="gpb"><input name="p_ten_${k}" value="${esc(g.ten)}" aria-label="Tên hạng mục ${k + 1}">
        <div class="gpr"><label>KL<input name="p_kl_${k}" inputmode="decimal" value="${esc(fmtKL(g.kl))}"></label><span class="gdv">${esc(g.dv || h.dv || '')}</span><b class="gtt" data-k="${k}"></b></div>
        <input name="p_gc_${k}" value="${esc(g.ghiChu || '')}" placeholder="Vị trí / ghi chú (VD: KM295+200)" class="gpgc">
        ${g.doi && !sameName(g.doi, h.doi) ? `<div class="muted" style="font-size:.8rem">${esc(g.doi)}</div>` : ''}</div></div>`).join('');
  openSheet('Hạng mục đã gộp', `<div class="note b">${esc(ctName(h.ctId))}${h.doi ? ' · ' + esc(h.doi) : ''}<br><small>Sửa tên, đơn giá, khối lượng rồi bấm Lưu. Khối lượng dòng gộp = tổng các hạng mục.</small></div>
    ${fld('ten', 'Tên dòng gộp (hiện trong báo cáo)', h.ten)}
    ${fld('dg', `Đơn giá chung (đ/${dv || 'đv'})`, h.dg ? fmtN(h.dg) : '', { money: true })}
    <div class="sec-title" style="margin-top:4px">Chi tiết ${h.gop.length} hạng mục / vị trí</div>
    <div class="gopf">${rows}</div>
    <div class="calc" id="gopOut"></div>`, (d) => {
      const ten = (d.ten || '').trim(); if (!ten) { toast('Hãy nhập tên dòng gộp'); return false; }
      const dg = parseNum(d.dg);
      h.gop.forEach((g, k) => {
        g.ten = (d['p_ten_' + k] || '').trim() || g.ten;
        g.kl = parseNum(d['p_kl_' + k]); g.ghiChu = (d['p_gc_' + k] || '').trim();
        if (dg) g.dg = dg;
        g.tt = g.kl && g.dg ? round(g.kl * g.dg) : g.tt;
      });
      Object.assign(h, { ten, dg, kl: Math.round(h.gop.reduce((a, g) => a + (+g.kl || 0), 0) * 1e6) / 1e6, tt: 0, u: Date.now() });
      save(); render(); toast(`Đã lưu “${ten}”: ${fmtKL(h.kl)} ${h.dv || ''} = ${fmt(ttHM(h))}`);
    }, { noFocus: true });
  const f = $('#sheetForm');
  f.insertAdjacentHTML('beforeend', `<button type="button" class="btn block" style="margin-top:10px" data-act="edit-hm" data-full="1" data-id="${h.id}">${ic('edit')} Đổi đội trưởng, công trình, đơn vị…</button>
    <button type="button" class="btn danger-ghost block" style="margin-top:10px" data-act="gop-tach" data-id="${h.id}">Tách ra như cũ (${h.gop.length} dòng)</button>`);
  const calc = () => {
    const dg = parseNum(f.dg.value); let kl = 0, tt = 0;
    h.gop.forEach((g, k) => { const q = parseNum(f['p_kl_' + k].value), gdg = dg || g.dg, t = q && gdg ? round(q * gdg) : (q ? 0 : round(g.tt)); kl += q; tt += t;
      f.querySelector(`.gtt[data-k="${k}"]`).textContent = '= ' + fmt(t); });
    $("#gopOut").innerHTML = `Cộng khối lượng: <b>${fmtKL(Math.round(kl * 1e6) / 1e6)} ${dv}</b><br>Thành tiền: <b>${fmt(tt)}</b> <small>(đơn giá ${fmtN(dg)} đ)</small>`;
  };
  f.addEventListener('input', calc); calc();
}
function gopTach(id) {
  const h = DB.hm.find(x => x.id === id); if (!h || !h.gop) return;
  if (!confirm(`Tách “${h.ten}” ra lại thành ${h.gop.length} dòng như trước khi gộp?`)) return;
  const i = DB.hm.indexOf(h);
  const rows = h.gop.map((g, k) => Object.assign({}, g, { id: k === 0 ? h.id : (DB.hm.some(x => x.id === g.id) ? uid() : g.id), ctId: h.ctId }));
  DB.hm.splice(i, 1, ...rows);
  save(); closeSheet(); render(); toast(`Đã tách thành ${rows.length} dòng`);
}

/* ================== CHỌN NHIỀU CÔNG VIỆC (chuyển công trình, gộp, xoá) ================== */
let selCt = null, jobQ = '', jobQCt = null;
const sel = new Set();
const gopKey = h => nd(h.doi) + '|' + round(h.dg) + '|' + nd(h.dv);
const jobS = h => ' ' + nd([h.ten, h.doi, h.dv, h.ghiChu, (h.gop || []).map(g => g.ten + ' ' + g.ghiChu).join(' ')].join(' ')).replace(/[^a-z0-9+]+/g, ' ');
function jobListHTML(id, jobs, byDoi) {
  if (selCt && selCt !== id) { selCt = null; sel.clear(); }
  if (jobQCt !== id) { jobQ = ''; jobQCt = id; }
  const on = selCt === id, k = nd(jobQ).trim();
  const item = h => on ? jobItem(h, { hideDoi: true }).replace('class="job" data-act="edit-hm"', `class="job selj${sel.has(h.id) ? ' on' : ''}" data-act="sel-tog"`) : jobItem(h, { hideDoi: true });
  return `${jobs.length ? `<div class="jtools">${jobs.length > 5 ? `<div class="search small jq"><span class="s-ico">${ic('search')}</span><input id="qjob" type="search" value="${esc(jobQ)}" placeholder="Lọc công việc, lý trình, đội…" autocomplete="off"></div>` : ''}
      <button class="btn ${on ? 'ok' : 'ghost'} selbtn" data-act="sel-mode" data-ct="${id}">${on ? 'Xong' : ic('check') + ' Chọn nhiều'}</button></div>` : ''}
    ${on ? `<div class="selhead"><button data-act="sel-all">${ic('check')} Chọn tất cả đang hiện</button><button data-act="sel-none">Bỏ chọn hết</button></div>` : ''}
    <div id="jlist">${(() => {
      const names = byDoi.map(r => r.n);
      jobs.forEach(h => { const n = (h.doi || '').trim(); if (!names.some(x => sameName(x, n))) names.push(n); });
      const hid = h => k && !jobS(h).includes(' ' + k.replace(/[^a-z0-9+]+/g, ' ')) && !jobS(h).includes(k);
      return names.map(n => { const js = jobs.filter(h => sameName(h.doi, n)), key = 'c:' + id + '|' + n, vis = js.filter(h => !hid(h)).length;
        const open = on || !!k || dtOpen.has(key), r = byDoi.find(x => sameName(x.n, n)), tong = js.reduce((a, h) => a + ttHM(h), 0);
        const head = n && r ? `<a class="item" href="#dt/${encodeURIComponent(n)}">${avatar(n)}<div class="bd"><div class="t">${esc(n)}</div><div class="s">${js.length} công việc</div>${mini3(r)}</div></a>`
          : `<div class="item">${avatar('?')}<div class="bd"><div class="t">Chưa giao đội</div><div class="s">${js.length} công việc</div></div></div>`;
        return `<div class="ctw"${k && !vis ? ' hidden' : ''}>${head}
        ${js.length ? `<details class="ctj" data-k="${esc(key)}"${open ? ' open' : ''}><summary><span class="ctj-show">▾ Hiện ${js.length} công việc</span><span class="ctj-hide">▴ Ẩn công việc</span><b>${fmtShort(tong)}</b></summary>
        <div class="ctj-b">${js.map(h => `<div class="jw" data-s="${esc(jobS(h))}"${hid(h) ? ' hidden' : ''}>${item(h)}</div>`).join('')}</div></details>` : ''}</div>`; }).join('');
    })()}</div>
    <div class="muted center" id="jcount" style="margin:-4px 0 8px">${k ? '' : ''}</div>
    ${on ? `<div style="height:96px"></div><div class="selbar" id="selbar">${selBarHTML()}</div>` : ''}`;
}
function selBarHTML() {
  const list = DB.hm.filter(h => sel.has(h.id));
  const tot = list.reduce((a, h) => a + ttHM(h), 0);
  const canGop = list.length > 1 && list.every(h => h.kl && h.dg) && new Set(list.map(gopKey)).size === 1;
  const f = selFirst(), nk = list.filter(h => gopKhac(h, f)).length;
  return `<div class="sb-t">Đã chọn <b>${list.length}</b> công việc${list.length ? ` · ${fmt(tot)}` : ''}</div>
    ${nk ? `<div class="sb-w">⚠ ${nk} dòng khác đơn giá/đội/đơn vị với dòng chọn đầu — không gộp được</div>` : ''}
    <div class="sb-b"><button class="btn ok" data-act="sel-move" ${list.length ? '' : 'disabled'}>${ic('up')} Chuyển CT</button>
    <button class="btn" data-act="sel-gop" ${canGop ? '' : 'disabled'} title="Gộp được khi cùng đội, cùng đơn giá, cùng đơn vị">${ic('merge')} Gộp</button>
    <button class="btn danger-ghost" data-act="sel-del" ${list.length ? '' : 'disabled'}>${ic('trash')} Xoá</button></div>`;
}
/* Dòng đầu tiên được chọn làm chuẩn để gộp: dòng khác đơn giá / đội / đơn vị bị đánh dấu */
const selFirst = () => { for (const id of sel) { const h = DB.hm.find(x => x.id === id); if (h) return h; } return null; };
function gopKhac(h, f) {
  if (!f || h === f) return '';
  const r = [];
  if (round(h.dg) !== round(f.dg)) r.push(`đơn giá ${fmtN(h.dg)} đ khác ${fmtN(f.dg)} đ`);
  if (nd(h.dv) !== nd(f.dv)) r.push(`đơn vị “${h.dv || '—'}” khác “${f.dv || '—'}”`);
  if (nd(h.doi) !== nd(f.doi)) r.push(`đội ${h.doi || 'chưa giao'} khác ${f.doi || 'chưa giao'}`);
  if (!h.kl || !h.dg) r.push('chưa có khối lượng hoặc đơn giá');
  return r.join(', ');
}
const updSel = () => {
  const f = selFirst();
  document.querySelectorAll('#jlist .selj').forEach(b => {
    const on = sel.has(b.dataset.id); b.classList.toggle('on', on);
    const h = on && DB.hm.find(x => x.id === b.dataset.id);
    const k = h ? gopKhac(h, f) : '';
    b.classList.toggle('khac', !!k);
    const hh = DB.hm.find(x => x.id === b.dataset.id);
    b.classList.toggle('khoa', !!(f && !on && hh && gopKhac(hh, f)));
    let w = b.querySelector('.khac-w'); if (w) w.remove();
    if (k) b.insertAdjacentHTML('beforeend', `<div class="khac-w">⚠ Không gộp được với dòng chọn đầu: ${esc(k)}</div>`);
  });
  const bar = $('#selbar'); if (bar) bar.innerHTML = selBarHTML();
};
function filterJobs(q) {
  jobQ = q; const k = nd(q).trim(), k2 = ' ' + k.replace(/[^a-z0-9+]+/g, ' ');
  let n = 0, all = 0;
  document.querySelectorAll('#jlist .jw').forEach(w => { const show = !k || w.dataset.s.includes(k2) || w.dataset.s.includes(k); w.hidden = !show; all++; if (show) n++; });
  document.querySelectorAll('#jlist .ctw').forEach(w => { w.hidden = !!k && !w.querySelector('.jw:not([hidden])'); const d = w.querySelector('details'); if (d) d.open = !!k || selCt ? true : dtOpen.has(d.dataset.k); });
  const c = $('#jcount'); if (c) c.textContent = k ? `Đang hiện ${n}/${all} công việc` : '';
}
function selMove() {
  const ids = [...sel]; const others = DB.ct.filter(c => c.id !== selCt);
  if (!others.length) { toast('Chưa có công trình khác. Hãy thêm công trình trước.'); return; }
  const list = DB.hm.filter(h => sel.has(h.id));
  openSheet(`Chuyển ${ids.length} công việc`, `<div class="note b">Chuyển <b>${ids.length}</b> công việc (${fmt(list.reduce((a, h) => a + ttHM(h), 0))}) từ <b>${esc(ctName(selCt))}</b> sang:</div>
    <div class="fld"><label for="mvTo">Công trình đúng</label><select id="mvTo"><option value="">— Chọn công trình —</option>${others.map(c => `<option value="${c.id}">${esc(c.ten)}</option>`).join('')}</select></div>
    <div class="muted" style="max-height:30vh;overflow:auto;margin-bottom:12px;font-size:.9rem">${list.map(h => `• ${esc(h.ten)} — ${h.kl ? fmtKL(h.kl) + ' ' + esc(h.dv || '') : fmt(ttHM(h))}`).join('<br>')}</div>
    <button type="button" class="btn ok block" data-act="sel-move-ok">Chuyển</button>`, null, { noFocus: true });
}
function selGop() {
  const list = DB.hm.filter(h => sel.has(h.id));
  openSheet(`Gộp ${list.length} công việc`, `<div class="note b">${list.map(h => `${esc(h.ten)} — <b>${fmtKL(h.kl)} ${esc(h.dv || '')}</b>`).join('<br>')}<br>Đội ${esc(list[0].doi || '')} · ${fmtN(list[0].dg)} đ/${esc(list[0].dv || '')}</div>
    <div class="fld"><label for="selGopTen">Tên công việc sau khi gộp</label><input id="selGopTen" value="${esc(gopTenChung(list))}" placeholder="Gõ tên chung, VD: Xếp rọ đá"></div>
    <button type="button" class="btn ok block" data-act="sel-gop-ok">${ic('merge')} Gộp</button>`, null);
}

/* ================== CHUYỂN CÔNG VIỆC SANG CÔNG TRÌNH KHÁC ================== */
function formMove(ctId, onlyId) {
  const jobs = DB.hm.filter(h => h.ctId === ctId);
  const others = DB.ct.filter(c => c.id !== ctId);
  if (!others.length) { toast('Chưa có công trình khác để chuyển sang. Hãy thêm công trình trước.'); return; }
  openSheet('Chuyển công việc sang công trình khác', `<div class="note b">Chọn các công việc nhập nhầm của <b>${esc(ctName(ctId))}</b>, rồi chọn công trình đúng.</div>
    <div class="fld"><label for="mvTo">Chuyển sang công trình</label><select id="mvTo"><option value="">— Chọn công trình —</option>${others.map(c => `<option value="${c.id}">${esc(c.ten)}</option>`).join('')}</select></div>
    <div class="mv-list">${jobs.map(h => `<label class="chk"><input type="checkbox" name="mv" value="${h.id}" ${onlyId ? (onlyId === h.id ? 'checked' : '') : ''}> <span>${esc(h.ten)} — <b>${h.kl ? fmtKL(h.kl) + ' ' + esc(h.dv || '') : fmt(ttHM(h))}</b>${h.doi ? ` · ${esc(h.doi)}` : ''}${h.gop ? ` · gộp ${h.gop.length}` : ''}</span></label>`).join('')}</div>
    <button type="button" class="btn ok block" style="margin-top:12px" data-act="do-move" data-ct="${ctId}">Chuyển các dòng đã chọn</button>`, null, { noFocus: true });
}
function doMove(ctId) {
  const to = $('#mvTo').value;
  const ids = [...document.querySelectorAll('input[name="mv"]:checked')].map(x => x.value);
  if (!ids.length) { toast('Hãy chọn công việc cần chuyển'); return; }
  if (!to) { toast('Hãy chọn công trình chuyển sang'); return; }
  DB.hm.forEach(h => { if (ids.includes(h.id)) h.ctId = to; });
  save(); closeSheet(); render();
  toast(`Đã chuyển ${ids.length} công việc sang “${ctName(to)}”`);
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
      DB.hm.filter(x => x.ctId === c.id).map(x => tr([`${esc(x.ten)}${x.gop ? ` <small class="muted">(gộp ${x.gop.length})</small>` : ''}<br><small class="muted">${esc(x.doi || 'Chưa giao đội')}</small>`, [x.kl ? fmtKL(x.kl) + ' ' + esc(x.dv || '') : '', 'n'], N(x.dg), N(ttHM(x))], { s: x.ten + ' ' + x.doi, p: 'c' + i })).join('')).join(''));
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
    <div id="bcCharts">${chartsBC()}</div>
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
  const hint = $('#bcHint'); if (hint) hint.innerHTML = k ? (total ? `<button type="button" class="see-res" data-act="see-res" data-for="qbc">Tìm thấy ${total} dòng — bấm để xem ↓</button>` : `Không có dòng nào chứa “${esc(q)}”`) : '';
  const ch = $('#bcCharts'); if (ch) ch.hidden = !!k;
}

/* ================== XUẤT EXCEL: CÁC SHEET THÊM ================== */
function extraSheets(wb, today, mergeTitle) {
  const X = XLSX, add = (ws, n) => X.utils.book_append_sheet(wb, ws, n);
  const note = t => [`Ngày lập ${today}. ${t}`, ST.note];
  // ---- Chi phí chung (nhập lại được: sửa, thêm, xoá dòng rồi tải file lên) ----
  const kieuTxt = x => x.hanKieu === 'truoc' && x.han ? 'Trả trước' : x.hanKieu === 'sau' && x.han ? 'Trả sau' : '';
  const hanCell = (x, s) => x.han && x.hanKieu ? [xlDate(x.han), s || ST.tdC, 'dd/mm/yyyy'] : ['', s || ST.tdC];
  const C = sheetB();
  C.row(0, [['BẢNG CHI PHÍ CHUNG TOÀN CÔNG TY', ST.title]]);
  C.row(1, [note('Dòng STT số La Mã (I, II…) là LOẠI CHI PHÍ; dòng 1, 2, 3… là từng người / từng khoản. Lương: điền Lương tháng và Số tháng. Khoản khác: điền Phải trả. Kiểu hạn ghi "Trả trước" hoặc "Trả sau" kèm Ngày hạn. Sửa xong nhập lại file để cập nhật. Không sửa cột Mã (ẩn).')]);
  C.row(3, ['STT', 'Họ tên / Nội dung', 'Lương tháng', 'Số tháng', 'Phải trả', 'Đã trả', 'Còn lại', 'Kiểu hạn', 'Ngày hạn', 'Ghi chú', 'Mã (không sửa)'].map(h => [h, ST.head]));
  let r = 4, gi = 0;
  allNhom().forEach(g => {
    const items = DB.cp.filter(x => x.nhom === g.id); if (!items.length) return;
    const s = r + 2, e = r + 1 + items.length, S = sumCP(items);
    C.row(r, [[toRoman(++gi), ST.ctC], [g.ten, ST.ct], ['', ST.ct], ['', ST.ct], [{ f: `SUBTOTAL(9,E${s}:E${e})`, v: S.tong }, ST.ctN, ZM], [{ f: `SUBTOTAL(9,F${s}:F${e})`, v: S.da }, ST.ctN, ZM], [{ f: `SUBTOTAL(9,G${s}:G${e})`, v: S.con }, ST.ctN, ZM], ['', ST.ct], ['', ST.ct], ['', ST.ct], [g.id, ST.hid]]);
    r++;
    items.forEach((x, k) => {
      const er = r + 1;
      C.row(r, [[k + 1, ST.tdC], [x.ten, ST.td], [x.luong ? round(x.luong) : '', ST.tdN, ZM], [x.luong ? +x.thang || 0 : '', ST.tdC, zKL(x.thang)],
        [x.luong ? { f: `ROUND(C${er}*D${er},0)`, v: cpPhai(x) } : cpPhai(x), ST.tdN, ZM], [round(x.daTra), ST.tdN, ZM], [{ f: `E${er}-F${er}`, v: cpPhai(x) - round(x.daTra) }, ST.tdN, ZM],
        [kieuTxt(x), ST.tdC], hanCell(x), [x.ghiChu || '', ST.td], [x.id, ST.hid]]);
      r++;
    });
  });
  const cp = sumCP();
  C.row(r, [['', ST.tot], ['TỔNG CỘNG', ST.tot], ['', ST.tot], ['', ST.tot], [{ f: `SUBTOTAL(9,E5:E${Math.max(r, 5)})`, v: cp.tong }, ST.totN, ZM], [{ f: `SUBTOTAL(9,F5:F${Math.max(r, 5)})`, v: cp.da }, ST.totN, ZM], [{ f: `SUBTOTAL(9,G5:G${Math.max(r, 5)})`, v: cp.con }, ST.totN, ZM], ['', ST.tot], ['', ST.tot], ['', ST.tot], ['', ST.tot]]);
  add(C.done([{ wch: 6 }, { wch: 32 }, { wch: 14 }, { wch: 9 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 11 }, { wch: 12 }, { wch: 24 }, { wch: 14, hidden: true }], mergeTitle(9)), 'Chi phi chung');

  // ---- Hoá đơn (nhập lại được) ----
  const H = sheetB();
  H.row(0, [['BẢNG THEO DÕI CÔNG NỢ HOÁ ĐƠN', ST.title]]);
  H.row(1, [note('Dòng STT số La Mã là TÊN ĐƠN VỊ; dòng 1, 2… là hoá đơn (cột B ghi số hoá đơn). Đã chuyển, Còn nợ tự tính: tiền chuyển trừ dần vào hoá đơn cũ nhất — ghi tiền đã chuyển ở sheet "Chuyen tien HD". Không sửa cột Mã (ẩn).')]);
  H.row(3, ['STT', 'Đơn vị / Số hoá đơn', 'Ngày HĐ', 'Số tiền sau thuế', 'Đã chuyển', 'Còn nợ', 'Kiểu hạn', 'Ngày hạn', 'Ghi chú', 'Mã (không sửa)'].map(h => [h, ST.head]));
  r = 4; gi = 0;
  hdUnits().forEach(n => {
    const u = hdUnit(n), cnt = u.alloc.length + (u.thua ? 1 : 0);
    const s = r + 2, e = r + 1 + Math.max(cnt, 1);
    H.row(r, [[toRoman(++gi), ST.ctC], [n, ST.ct], ['', ST.ct], [{ f: `SUBTOTAL(9,D${s}:D${e})`, v: u.tong }, ST.ctN, ZM], [{ f: `SUBTOTAL(9,E${s}:E${e})`, v: u.da }, ST.ctN, ZM], [{ f: `SUBTOTAL(9,F${s}:F${e})`, v: u.con }, ST.ctN, ZM], ['', ST.ct], ['', ST.ct], ['', ST.ct], ['dv:' + n, ST.hid]]);
    r++;
    u.alloc.forEach(({ r: x, tra, con }, k) => {
      H.row(r, [[k + 1, ST.tdC], [x.soHD || '', ST.td], [xlDate(x.ngay), ST.tdC, 'dd/mm/yyyy'], [round(x.tien), ST.tdN, ZM], [tra, ST.tdN, ZM], [{ f: `D${r + 1}-E${r + 1}`, v: con }, ST.tdN, ZM], [kieuTxt(x), ST.tdC], hanCell(x), [x.ghiChu || '', ST.td], [x.id, ST.hid]]);
      r++;
    });
    if (u.thua) { H.row(r, [['', ST.tdC], ['Chuyển thừa', ST.td], ['', ST.td], [0, ST.tdN, ZM], [u.thua, ST.tdN, ZM], [{ f: `D${r + 1}-E${r + 1}`, v: -u.thua }, ST.tdN, ZM], ['', ST.td], ['', ST.td], ['', ST.td], ['thua', ST.hid]]); r++; }
    if (!cnt) { H.row(r, [['', ST.td], ['', ST.td], ['', ST.td], [0, ST.tdN, ZM], [0, ST.tdN, ZM], [0, ST.tdN, ZM], ['', ST.td], ['', ST.td], ['', ST.td], ['', ST.hid]]); r++; }
  });
  const hd = sumHDAll();
  H.row(r, [['', ST.tot], ['TỔNG CỘNG', ST.tot], ['', ST.tot], [{ f: `SUBTOTAL(9,D5:D${Math.max(r, 5)})`, v: hd.tong }, ST.totN, ZM], [{ f: `SUBTOTAL(9,E5:E${Math.max(r, 5)})`, v: hd.da }, ST.totN, ZM], [{ f: `SUBTOTAL(9,F5:F${Math.max(r, 5)})`, v: hd.con }, ST.totN, ZM], ['', ST.tot], ['', ST.tot], ['', ST.tot], ['', ST.tot]]);
  add(H.done([{ wch: 6 }, { wch: 36 }, { wch: 12 }, { wch: 16 }, { wch: 15 }, { wch: 15 }, { wch: 11 }, { wch: 12 }, { wch: 24 }, { wch: 14, hidden: true }], mergeTitle(8)), 'Hoa don');

  const K = sheetB();
  K.row(0, [['CÁC LẦN CHUYỂN TIỀN TRẢ HOÁ ĐƠN', ST.title]]);
  K.row(1, [note('Mỗi lần chuyển tiền một dòng. Cột Đơn vị ghi đúng tên như sheet "Hoa don". Không sửa cột Mã (ẩn).')]);
  K.row(3, ['STT', 'Ngày', 'Đơn vị', 'Số tiền', 'Ghi chú', 'Mã (không sửa)'].map(h => [h, ST.head]));
  r = 4;
  DB.ck.slice().sort((a, b) => (a.ngay || '').localeCompare(b.ngay || '')).forEach((x, k) => { K.row(r, [[k + 1, ST.tdC], [xlDate(x.ngay), ST.tdC, 'dd/mm/yyyy'], [x.donVi, ST.td], [round(x.tien), ST.tdN, ZM], [x.ghiChu || '', ST.td], [x.id, ST.hid]]); r++; });
  K.row(r, [['', ST.tot], ['', ST.tot], ['TỔNG CỘNG', ST.tot], [{ f: `SUBTOTAL(9,D5:D${Math.max(r, 5)})`, v: hd.da }, ST.totN, ZM], ['', ST.tot], ['', ST.tot]]);
  add(K.done([{ wch: 6 }, { wch: 12 }, { wch: 36 }, { wch: 16 }, { wch: 26 }, { wch: 14, hidden: true }], mergeTitle(4)), 'Chuyen tien HD');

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
  sign(D, r + 2, [1, 3, 5]);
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
  sign(Q, r + 2, [1, 3, 5]);
  add(Q.done([{ wch: 6 }, { wch: 40 }, { wch: 8 }, { wch: 13 }, { wch: 13 }, { wch: 16 }, { wch: 28 }], mergeTitle(6)), 'Khoi luong');
}

// Khối ký tên cuối bảng tổng hợp
function sign(B, r, cols) {
  const d = new Date(), sty = o => xs(Object.assign({ nb: 1, al: { horizontal: 'center', wrapText: false } }, o));
  const row = (rr, arr) => { const a = []; arr.forEach(([c, v, st]) => { a[c] = [v, st]; }); B.row(rr, a); };
  row(r, [[cols[cols.length - 1], `Ngày ${d.getDate()} tháng ${d.getMonth() + 1} năm ${d.getFullYear()}`, sty({ font: { italic: true } })]]);
  row(r + 1, cols.map((c, i) => [c, ['NGƯỜI LẬP BIỂU', 'KẾ TOÁN', 'GIÁM ĐỐC'][i] || '', sty({ font: { bold: true } })]));
  row(r + 2, cols.map(c => [c, '(Ký, ghi rõ họ tên)', sty({ font: { italic: true, sz: 11 } })]));
}
// Hoàn thiện file Excel: font mặc định Times New Roman, cố định dòng tiêu đề, bỏ lưới nền,
// in khổ A4 ngang vừa 1 trang bề rộng, lặp dòng tiêu đề mỗi trang, đánh số trang.
function saveStyled(wb, fname) {
  const X = XLSX;
  wb.SheetNames.forEach(n => { wb.Sheets[n]['!margins'] = { left: 0.45, right: 0.35, top: 0.55, bottom: 0.6, header: 0.3, footer: 0.3 }; });
  let data = X.write(wb, { bookType: 'xlsx', type: 'array' });
  try {
    const z = X.CFB.read(new Uint8Array(data), { type: 'array' });
    const dec = new TextDecoder(), enc = new TextEncoder();
    const get = p => { const i = z.FullPaths.findIndex(f => f.endsWith('/' + p)); return i < 0 ? null : dec.decode(new Uint8Array(z.FileIndex[i].content)); };
    const set = (p, t) => X.CFB.utils.cfb_add(z, '/' + p, enc.encode(t));
    const st = get('xl/styles.xml');
    if (st) set('xl/styles.xml', st.split('<sz val="11"/><name val="Calibri"/>').join('<sz val="12"/><name val="Times New Roman"/>'));
    const names = [];
    wb.SheetNames.forEach((n, i) => {
      const p = `xl/worksheets/sheet${i + 1}.xml`; let x = get(p); if (!x) return;
      const rows = X.utils.decode_range(wb.Sheets[n]['!ref'] || 'A1').e.r + 1;
      const pane = rows > 5 ? '<pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A5" sqref="A5"/>' : '';
      x = x.replace('<sheetView workbookViewId="0"/>', `<sheetView showGridLines="0" workbookViewId="0">${pane}</sheetView>`);
      if (!x.includes('<sheetPr')) x = x.replace(/(<worksheet[^>]*>)/, '$1<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>');
      x = x.replace(/(<pageMargins[^>]*\/>)/, '$1<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;CTrang &amp;P/&amp;N</oddFooter></headerFooter>');
      set(p, x);
      names.push(`<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${n}'!$4:$4</definedName>`);
    });
    const w = get('xl/workbook.xml');
    if (w && !w.includes('<definedNames')) set('xl/workbook.xml', w.replace('</sheets>', `</sheets><definedNames>${names.join('')}</definedNames>`));
    data = X.CFB.write(z, { fileType: 'zip', type: 'array', compression: true });
  } catch (e) { console.warn('Không hoàn thiện được định dạng in', e); }
  const blob = new Blob([new Uint8Array(data)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fname;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

/* ================== NHẬP EXCEL: CHI PHÍ CHUNG, HOÁ ĐƠN, CHUYỂN TIỀN ================== */
function costKind(h) {
  const s = nd(h); if (!s) return null;
  if (/^(stt|tt|so tt)$/.test(s)) return 'stt';
  if (/^ma\b|^id$/.test(s)) return 'ma';
  if (/don vi ?\/ ?so/.test(s)) return 'grp';
  if (/kieu han|loai han/.test(s)) return 'kieu';
  if (/ngay han|han tra|thoi han/.test(s)) return 'han';
  if (/con lai|con no|da chuyen/.test(s)) return null;
  if (/da tra|da chi|da thanh toan/.test(s)) return 'daTra';
  if (/luong thang|muc luong|^luong$/.test(s)) return 'luong';
  if (/so thang|thang lam|^thang$/.test(s)) return 'thang';
  if (/ngay/.test(s)) return 'ngay';
  if (/so hoa don|so hd|^so$/.test(s)) return 'so';
  if (/^don vi$|ten don vi|nha cung cap|ben ban/.test(s)) return 'dv';
  if (/phai tra|so tien|sau thue|thanh tien|gia tri/.test(s)) return 'tien';
  if (/ghi chu|dien giai/.test(s)) return 'ghiChu';
  if (/ho ten|noi dung|ten|khoan chi/.test(s)) return 'ten';
  return null;
}
const cellDate = v => (v instanceof Date || (typeof v === 'number' && v > 20000) || /\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}/.test(String(v))) ? toISO(v) : '';
function readHanCells(kv, hv) {
  const han = hv === '' || hv == null ? '' : cellDate(hv);
  let k = nd(kv);
  if (!k && typeof hv === 'string') k = nd(hv); // file cũ: "Cần trả trước 20/12/2026"
  const hanKieu = !han ? '' : /truoc/.test(k) ? 'truoc' : /sau/.test(k) ? 'sau' : 'truoc';
  return { hanKieu, han: hanKieu ? han : '' };
}
function parseCostSheet(nsn, rows, out) {
  const type = /chuyen tien/.test(nsn) ? 'ck' : /hoa don/.test(nsn) ? 'hd' : 'cp';
  let hr = -1, m = null;
  for (let r = 0; r < Math.min(rows.length, 15) && hr < 0; r++) {
    const mm = {}; (rows[r] || []).forEach((c, i) => { const k = costKind(c); if (k && mm[k] == null) mm[k] = i; });
    const ok = type === 'cp' ? mm.ten != null && (mm.tien != null || mm.luong != null) : type === 'hd' ? (mm.grp != null || mm.dv != null) && mm.tien != null : mm.dv != null && mm.tien != null;
    if (ok) { hr = r; m = mm; }
  }
  if (hr < 0) return;
  const cell = (row, k) => m[k] == null ? '' : row[m[k]];
  const str = (row, k) => String(cell(row, k) == null ? '' : cell(row, k)).trim();
  if (m.ma != null) out[type + 'Ids'] = true;
  out['has' + type] = true;
  let grp = null;
  for (let r = hr + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const stt = str(row, 'stt'), ma = str(row, 'ma');
    if (type === 'ck') {
      const dv = str(row, 'dv'), tien = parseNum(cell(row, 'tien'));
      if (!dv || isTotalText(dv) || !tien) continue;
      out.ck.push({ id: ma, donVi: dv, tien, ngay: cellDate(cell(row, 'ngay')) || todayISO(), ghiChu: str(row, 'ghiChu') });
      continue;
    }
    if (type === 'cp') {
      const ten = str(row, 'ten'); if (!ten || isTotalText(ten)) continue;
      const luong = parseNum(cell(row, 'luong')), thang = parseNum(cell(row, 'thang')), tien = parseNum(cell(row, 'tien')), daTra = parseNum(cell(row, 'daTra'));
      const isG = stt ? isRoman(stt) : (!luong && !tien && !daTra);
      if (isG) { grp = { ten: ten.replace(/^[IVX]+[.\s)]+/, '').trim() || ten, ma, luong: false }; out.cpGroups.push(grp); continue; }
      if (!grp) { grp = { ten: 'Chi phí khác', ma: '', luong: false }; out.cpGroups.push(grp); }
      if (luong) grp.luong = true;
      out.cp.push(Object.assign({ id: ma, grp, ten, luong, thang, tien, daTra, ghiChu: str(row, 'ghiChu') }, readHanCells(cell(row, 'kieu'), cell(row, 'han'))));
      continue;
    }
    // hoá đơn
    const flat = m.grp == null;
    const b = flat ? str(row, 'so') : str(row, 'grp'), tien = parseNum(cell(row, 'tien'));
    if (ma === 'thua' || /^chuyen thua/.test(nd(b))) continue;
    if (!flat && b && isTotalText(b)) continue;
    if (!flat && (stt ? isRoman(stt) : (b && !tien))) { grp = { ten: b.replace(/^[IVX]+[.\s)]+/, '').trim() || b, ma }; out.hdUnits.push(grp); continue; }
    if (!tien) continue;
    const donVi = flat ? str(row, 'dv') : grp && grp.ten; if (!donVi || isTotalText(donVi)) continue;
    out.hd.push(Object.assign({ id: ma, donVi, soHD: b.replace(/^hđ số\s*/i, ''), ngay: cellDate(cell(row, 'ngay')) || todayISO(), tien, ghiChu: str(row, 'ghiChu') }, readHanCells(cell(row, 'kieu'), cell(row, 'han'))));
    if (flat && !out.hdUnits.some(u => sameName(u.ten, donVi))) out.hdUnits.push({ ten: donVi, ma: '' });
  }
}
// Áp dụng phần chi phí / hoá đơn của file vào dữ liệu (gọi trong applyImport)
function applyCostImport(res, mode, st) {
  const norm = v => (v == null || v === 0 || v === '') ? '' : String(v);
  const changed = (ex, rec) => Object.keys(rec).some(k => norm(ex[k]) !== norm(rec[k]));
  if (mode === 'replace') {
    if (res.hascp) { DB.nhom.slice().forEach(g => trashNhom(g.id)); DB.cp.slice().forEach(r => trashOne('cp', r.id)); }
    if (res.hashd || res.hasck) ['hd', 'ck'].forEach(k => DB[k].slice().forEach(r => trashOne(k, r.id)));
  }
  // ---- Chi phí chung ----
  const gIds = new Set();
  res.cpGroups.forEach(g => {
    let n = g.ma ? nhomById(g.ma) : null;
    if (n && !NHOM_MAC.includes(n) && n.ten !== g.ten && !allNhom().some(x => x !== n && sameName(x.ten, g.ten))) { n.ten = g.ten; st.nhomRen++; }
    if (!n) n = allNhom().find(x => sameName(x.ten, g.ten));
    if (!n) { n = { id: uid(), ten: g.ten, kieu: g.luong ? 'luong' : 'tien' }; DB.nhom.push(n); st.nhomNew++; }
    g.id = n.id; gIds.add(n.id);
  });
  const idsCp = new Set(res.cp.map(x => x.id).filter(Boolean)), usedCp = new Set();
  res.cp.forEach(x => {
    const lg = x.luong > 0;
    const rec = { nhom: x.grp.id, ten: x.ten, luong: lg ? x.luong : 0, thang: lg ? x.thang : 0, tien: lg ? 0 : x.tien, daTra: x.daTra, hanKieu: x.hanKieu, han: x.han, ghiChu: x.ghiChu };
    let ex = x.id && !usedCp.has(x.id) ? DB.cp.find(r => r.id === x.id) : null;
    if (!ex) ex = DB.cp.find(r => !usedCp.has(r.id) && !idsCp.has(r.id) && r.nhom === rec.nhom && sameName(r.ten, rec.ten));
    if (ex) { if (changed(ex, rec)) { Object.assign(ex, rec); st.cpUpd++; } usedCp.add(ex.id); }
    else { const n = Object.assign({ id: uid() }, rec); DB.cp.push(n); usedCp.add(n.id); st.cpAdd++; }
  });
  if (res.cpIds && mode !== 'replace') DB.cp.filter(r => gIds.has(r.nhom) && !usedCp.has(r.id)).forEach(r => { trashOne('cp', r.id); st.cpDel++; });
  // ---- Hoá đơn: đổi tên đơn vị theo dòng La Mã (mã "dv:tên cũ") ----
  const ren = [];
  res.hdUnits.forEach(u => {
    const old = u.ma && u.ma.startsWith('dv:') ? u.ma.slice(3) : '';
    if (old && !sameName(old, u.ten)) { ren.push([old, u.ten]); let n = 0; [...DB.hd, ...DB.ck].forEach(r => { if (sameName(r.donVi, old)) { r.donVi = u.ten; n++; } }); if (n) st.dvRen++; }
  });
  const unitName = n => { const rn = ren.find(([o]) => sameName(o, n)); n = rn ? rn[1] : n; return hdUnits().find(x => sameName(x, n)) || res.hdUnits.map(x => x.ten).find(x => sameName(x, n)) || n; };
  const units = new Set([...res.hdUnits.map(u => nd(u.ten)), ...res.ck.map(c => nd(unitName(c.donVi)))]);
  const sync = (key, list, hasIds, mk, same, stA, stU, stD) => {
    const ids = new Set(list.map(x => x.id).filter(Boolean)), used = new Set();
    list.forEach(x => {
      const rec = mk(x);
      let ex = x.id && !used.has(x.id) ? DB[key].find(r => r.id === x.id) : null;
      if (!ex) ex = DB[key].find(r => !used.has(r.id) && !ids.has(r.id) && same(r, rec));
      if (ex) { if (changed(ex, rec)) { Object.assign(ex, rec); st[stU]++; } used.add(ex.id); }
      else { const n = Object.assign({ id: uid() }, rec); DB[key].push(n); used.add(n.id); st[stA]++; }
    });
    if (hasIds && mode !== 'replace') DB[key].filter(r => units.has(nd(r.donVi)) && !used.has(r.id)).forEach(r => { trashOne(key, r.id); st[stD]++; });
  };
  if (res.hashd) sync('hd', res.hd, res.hdIds, x => ({ donVi: unitName(x.donVi), soHD: x.soHD, ngay: x.ngay, tien: x.tien, hanKieu: x.hanKieu, han: x.han, ghiChu: x.ghiChu }),
    (r, rec) => sameName(r.donVi, rec.donVi) && String(r.soHD || '') === String(rec.soHD || '') && r.ngay === rec.ngay && round(r.tien) === round(rec.tien), 'hdAdd', 'hdUpd', 'hdDel');
  if (res.hasck) sync('ck', res.ck, res.ckIds, x => ({ donVi: unitName(x.donVi), ngay: x.ngay, tien: x.tien, ghiChu: x.ghiChu }),
    (r, rec) => sameName(r.donVi, rec.donVi) && r.ngay === rec.ngay && round(r.tien) === round(rec.tien), 'ckAdd', 'ckUpd', 'ckDel');
}
function costPreviewLines(res, st) {
  const L = [];
  if (res.hascp) L.push(`Chi phí chung: <b>${res.cp.length}</b> khoản trong ${res.cpGroups.length} loại (${fmt(res.cp.reduce((a, x) => a + (x.luong ? round(x.luong * x.thang) : round(x.tien)), 0))})`);
  if (res.hashd) L.push(`Hoá đơn: <b>${res.hd.length}</b> hoá đơn của ${res.hdUnits.length} đơn vị (${fmt(res.hd.reduce((a, x) => a + round(x.tien), 0))})`);
  if (res.hasck) L.push(`Chuyển tiền trả hoá đơn: <b>${res.ck.length}</b> lần (${fmt(res.ck.reduce((a, x) => a + round(x.tien), 0))})`);
  const chg = [];
  const c = (n, t, red) => { if (n) chg.push(red ? `<span style="color:#FFB4AC">${t.replace('#', `<b>${n}</b>`)}</span>` : t.replace('#', `<b>${n}</b>`)); };
  c(st.nhomNew, '# loại chi phí mới'); c(st.nhomRen, 'đổi tên # loại chi phí'); c(st.cpAdd, 'thêm # khoản chi phí'); c(st.cpUpd, 'sửa # khoản chi phí'); c(st.cpDel, 'chuyển # khoản chi phí đã xoá trong file vào thùng rác', 1);
  c(st.dvRen, 'đổi tên # đơn vị'); c(st.hdAdd, 'thêm # hoá đơn'); c(st.hdUpd, 'sửa # hoá đơn'); c(st.hdDel, 'chuyển # hoá đơn đã xoá trong file vào thùng rác', 1);
  c(st.ckAdd, 'thêm # lần chuyển tiền'); c(st.ckUpd, 'sửa # lần chuyển tiền'); c(st.ckDel, 'chuyển # lần chuyển tiền đã xoá trong file vào thùng rác', 1);
  return { info: L, chg };
}

/* ================== HỎI GIỌNG NÓI: CHI PHÍ, HOÁ ĐƠN, CÔNG NỢ ================== */
const mw = n => moneyWords(n);
function voiceExtra(q, u) {
  const t = ' ' + nd(q).replace(/[.,?!]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  const tl = t.replace(/khoi luong/g, ' ');
  const khoanHit = (u.kind === 'ct' || u.kind === 'dt') && u.s >= 6;
  const pick = (list, nameOf, min) => { let best = null; list.forEach(x => { const sc = matchScore(t.trim(), nameOf(x)); if (sc >= min && (!best || sc > best.sc)) best = { x, sc }; }); return best; };
  const sumBy = (L, k) => L.filter(x => x.loai === k).reduce((a, x) => a + x.tien, 0);
  // 1. Quá hạn
  if (/qua han|tre han|tre hen/.test(t)) {
    const L = debtLines().filter(x => x.hanKieu === 'truoc' && x.han && daysTo(x.han) < 0).sort((a, b) => b.tien - a.tien);
    const tot = L.reduce((a, x) => a + x.tien, 0);
    noDays = 0; noLoai = 'all'; noQuery = '';
    return { text: L.length ? `Có ${L.length} khoản đã quá hạn trả, tổng ${mw(tot)}. ${L.slice(0, 3).map(x => `${x.ai} ${mw(x.tien)}, quá hạn ${-daysTo(x.han)} ngày`).join('; ')}${L.length > 3 ? '; và các khoản khác' : ''}.` : 'Không có khoản nào quá hạn trả.',
      rows: L.length ? [['Tổng quá hạn', tot, 'bad']] : null, link: 'no', label: 'Xem công nợ' };
  }
  // 2. Công nợ theo số ngày tới
  let days = null;
  const m = t.match(/(\d+)\s*(ngay|tuan|thang)/);
  if (m) days = +m[1] * (m[2] === 'tuan' ? 7 : m[2] === 'thang' ? 30 : 1);
  else if (/ (mot|1) tuan|tuan toi|tuan nay/.test(t)) days = 7;
  else if (/thang toi|thang nay|mot thang/.test(t)) days = 30;
  if (!khoanHit && (days != null || /cong no|den han/.test(t) || (u.kind === 'all' && u.focus === 'con' && (DB.cp.length || DB.hd.length))) && !/hoa don|chi phi| luong /.test(tl)) {
    const all = debtLines();
    const L = days == null ? all : all.filter(x => x.han && daysTo(x.han) <= days);
    const tot = L.reduce((a, x) => a + x.tien, 0);
    noDays = days; noLoai = 'all'; noQuery = '';
    const lim = days == null ? '' : fmtDate(new Date(Date.parse(todayISO()) + days * DAY_MS).toISOString().slice(0, 10));
    const head = days == null ? 'Tổng công nợ phải trả' : `Công nợ có hạn trả trong ${days} ngày tới, đến ngày ${lim},`;
    return { text: `${head} là ${mw(tot)}: khoán nhân công ${mw(sumBy(L, 'khoan'))}, chi phí chung ${mw(sumBy(L, 'cp'))}, hoá đơn ${mw(sumBy(L, 'hd'))}.${days != null ? ' Chưa tính các khoản chưa đặt hạn.' : ''}`,
      rows: [['Khoán nhân công', sumBy(L, 'khoan')], ['Chi phí chung', sumBy(L, 'cp')], ['Hoá đơn', sumBy(L, 'hd')], ['Tổng cộng', tot, 'bad']], link: 'no', label: 'Xem chi tiết' };
  }
  const unitAns = n => {
    const x = hdUnit(n), nx = x.alloc.filter(a => a.con > 0 && a.r.han).sort((a, b) => a.r.han.localeCompare(b.r.han))[0];
    return { text: `${n}: ${x.hds.length} hoá đơn, tổng ${mw(x.tong)}, đã chuyển ${mw(x.da)}, ${x.con < 0 ? 'chuyển thừa ' + mw(-x.con) : 'còn nợ ' + mw(x.con)}.${nx ? ` Hoá đơn gần hạn nhất: ${hanText(nx.r).toLowerCase()}.` : ''}`,
      rows: [['Tổng hoá đơn', x.tong, 'pri'], ['Đã chuyển', x.da, 'ok'], ['Còn nợ', x.con, 'bad']], link: 'hd/' + n, label: 'Xem đơn vị' };
  };
  const cpAns = r => ({ text: `${r.ten}, ${nhomName(r.nhom).toLowerCase()}: ${r.luong ? `lương ${mw(r.luong)} một tháng, đã làm ${fmtKL(r.thang)} tháng, ` : ''}phải trả ${mw(cpPhai(r))}, đã trả ${mw(r.daTra)}, còn nợ ${mw(cpPhai(r) - round(r.daTra))}.${r.han ? ' ' + hanText(r) + '.' : ''}`,
    rows: [['Phải trả', cpPhai(r), 'pri'], ['Đã trả', round(r.daTra), 'ok'], ['Còn nợ', cpPhai(r) - round(r.daTra), 'bad']], link: 'cp', label: 'Xem chi phí chung' });
  // 3. Hoá đơn
  if (/hoa don/.test(t)) {
    const b = pick(hdUnits(), n => n, 4);
    if (b) return unitAns(b.x);
    const s = sumHDAll();
    return { text: `Hoá đơn của ${hdUnits().length} đơn vị tổng ${mw(s.tong)}, đã chuyển ${mw(s.da)}, còn nợ ${mw(s.con)}.`, rows: [['Tổng hoá đơn', s.tong, 'pri'], ['Đã chuyển', s.da, 'ok'], ['Còn nợ', s.con, 'bad']], link: 'hd', label: 'Xem hoá đơn' };
  }
  // 4. Chi phí chung / lương
  if (/chi phi| luong /.test(tl) && !khoanHit) {
    const it = pick(DB.cp, r => r.ten, 6);
    if (it) return cpAns(it.x);
    const g = pick(allNhom(), x => x.ten, 6);
    if (g) {
      const items = DB.cp.filter(r => r.nhom === g.x.id), s = sumCP(items);
      return { text: `${g.x.ten}: ${items.length} ${g.x.kieu === 'luong' ? 'người' : 'khoản'}, phải trả ${mw(s.tong)}, đã trả ${mw(s.da)}, còn nợ ${mw(s.con)}.`, rows: [['Phải trả', s.tong, 'pri'], ['Đã trả', s.da, 'ok'], ['Còn nợ', s.con, 'bad']], link: 'cp', label: 'Xem chi phí chung' };
    }
    const s = sumCP();
    return { text: `Chi phí chung toàn công ty phải trả ${mw(s.tong)}, đã trả ${mw(s.da)}, còn nợ ${mw(s.con)}.`, rows: [['Phải trả', s.tong, 'pri'], ['Đã trả', s.da, 'ok'], ['Còn nợ', s.con, 'bad']], link: 'cp', label: 'Xem chi phí chung' };
  }
  // 5. Gọi đúng tên người hưởng lương / đơn vị bán hàng
  if (!khoanHit) {
    const it = pick(DB.cp, r => r.ten, 7), un = pick(hdUnits(), n => n, 7);
    const best = it && (!un || it.sc >= un.sc) ? ['cp', it] : un ? ['hd', un] : null;
    if (best && (u.kind === 'search' || u.kind === 'all' || best[1].sc > (u.s || 0))) return best[0] === 'cp' ? cpAns(best[1].x) : unitAns(best[1].x);
  }
  return null;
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
    case 'no-clear': noDays = null; vNo(); break;
    case 'no-loai': noLoai = b.dataset.v; vNo(); break;
    case 'gop': formGop(b.dataset.ct); break;
    case 'do-gop': doGop(b.dataset.ct, b.dataset.g); break;
    case 'gop-xem': gopView(id); break;
    case 'gop-tach': gopTach(id); break;
    case 'move': formMove(b.dataset.ct, id); break;
    case 'do-move': doMove(b.dataset.ct); break;
    case 'sel-mode': {
      const ct = b.dataset.ct;
      if (selCt === ct) { selCt = null; sel.clear(); } else { selCt = ct; sel.clear(); pushLayer(); }
      render();
      if (selCt) { const t = $('.jtools'); if (t) t.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
      break;
    }
    case 'sel-tog': if (sel.has(id)) sel.delete(id); else {
        const f = selFirst(), h = DB.hm.find(x => x.id === id), k = h && f ? gopKhac(h, f) : '';
        if (k) { toast(`Không chọn được: ${k}`); break; }
        sel.add(id);
      } updSel(); break;
    case 'sel-all': { let nk = 0;
      document.querySelectorAll('#jlist .jw:not([hidden]) .selj').forEach(x => { const h = DB.hm.find(y => y.id === x.dataset.id), f = selFirst(); if (!h) return; if (f && gopKhac(h, f)) nk++; else sel.add(h.id); });
      updSel(); if (nk) toast(`Đã bỏ qua ${nk} dòng khác đơn giá/đội/đơn vị với dòng chọn đầu.`); break; }
    case 'sel-none': sel.clear(); updSel(); break;
    case 'sel-move': if (sel.size) selMove(); break;
    case 'sel-move-ok': {
      const to = $('#mvTo').value; if (!to) { toast('Hãy chọn công trình chuyển sang'); break; }
      const n = sel.size; DB.hm.forEach(h => { if (sel.has(h.id)) h.ctId = to; });
      sel.clear(); selCt = null; save(); closeSheet(); render();
      toast(`Đã chuyển ${n} công việc sang “${ctName(to)}”`); break;
    }
    case 'sel-gop': selGop(); break;
    case 'sel-gop-ok': {
      const ten = $('#selGopTen').value.trim(); if (!ten) { toast('Hãy nhập tên công việc'); break; }
      const ids = DB.hm.filter(h => sel.has(h.id)).map(h => h.id);
      sel.clear(); selCt = null; gopIds(ids, ten); break;
    }
    case 'sel-del': {
      const n = sel.size; if (!n || !confirm(`Chuyển ${n} công việc đã chọn vào thùng rác?\nCó thể khôi phục trong ${TRASH_DAYS} ngày.`)) break;
      [...sel].forEach(x => trashOne('hm', x)); sel.clear(); selCt = null; save(); render();
      toast(`Đã chuyển ${n} công việc vào thùng rác`); break;
    }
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
  if (t.id === 'qjob') filterJobs(t.value);
  if (t.id === 'qno') { noQuery = t.value; liveList('nores', noResults); }
  if (t.id === 'qkl') { klQuery = t.value; liveList('klres', klResults); }
  if (t.id === 'qcp') { cpQuery = t.value; liveList('cplist', cpListHTML); }
  if (t.id === 'qhd') { hdQuery = t.value; liveList('hdlist', hdListHTML); }
  if (t.form && t.form.id === 'sheetForm' && (t.name === 'luong' || t.name === 'thang')) { const o = $('#cpOut'); if (o) o.textContent = fmt(parseNum(t.form.luong.value) * parseNum(t.form.thang.value)); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'klCt') { klCt = t.value; liveList('klres', klResults); }
});

/* ================== TỔNG HỢP TRANG CHÍNH ================== */
function sumGroups() {
  const kh = DB.ct.map(c => { const s = sumCT(c.id); return { ten: c.ten, h: '#ct/' + c.id, tong: s.giao, da: s.ung, con: s.con }; });
  const cp = allNhom().map(g => {
    const L = DB.cp.filter(r => r.nhom === g.id), s = sumCP(L);
    return { ten: g.ten, h: '#cp', ...s, sub: L.map(r => ({ ten: r.ten, tong: cpPhai(r), da: round(r.daTra), con: cpPhai(r) - round(r.daTra) })) };
  }).filter(x => x.sub.length);
  const hd = hdUnits().map(n => { const u = hdUnit(n); return { ten: n, h: '#hd/' + encodeURIComponent(n), tong: u.tong, da: u.da, con: u.con }; });
  const tot = L => L.reduce((a, x) => ({ tong: a.tong + x.tong, da: a.da + x.da, con: a.con + x.con }), { tong: 0, da: 0, con: 0 });
  return [
    { k: 'kh', ten: 'Nhân công khoán', h: '#ct', lb: ['Giao khoán', 'Đã tạm ứng', 'Còn phải trả'], items: kh, ...tot(kh) },
    { k: 'cp', ten: 'Chi phí chung (lương, bên A…)', h: '#cp', lb: ['Phải trả', 'Đã trả', 'Còn nợ'], items: cp, ...tot(cp) },
    { k: 'hd', ten: 'Hoá đơn', h: '#hd', lb: ['Tiền hoá đơn', 'Đã chuyển', 'Còn nợ'], items: hd, ...tot(hd) },
  ].filter(g => g.items.length);
}
const SUM_S = { tong: 'Tổng chi phí', da: 'Đã trả / tạm ứng', con: 'Còn phải trả' };
const SUM_K = { tong: 'Tổng chi phí', da: 'Tổng đã trả / tạm ứng', con: 'Tổng còn phải trả' };
function homeSummary() {
  const G = sumGroups(); if (!G.length) return '';
  const T = G.reduce((a, g) => ({ tong: a.tong + g.tong, da: a.da + g.da, con: a.con + g.con }), { tong: 0, da: 0, con: 0 });
  const p = pct(T.da, T.tong);
  const L = debtLines(), soon = L.filter(x => x.han && daysTo(x.han) <= 7).reduce((a, x) => a + x.tien, 0);
  const row = (k, cls) => `<button type="button" class="srow ${cls}" data-act="sum-open" data-k="${k}"><span class="sl">${SUM_S[k]}</span><span class="sv">${fmt(k === 'con' ? Math.abs(T.con) : T[k])}</span>${ic('chev')}</button>`;
  return `<div class="card hero sumhero"><h2>Tổng hợp toàn công ty</h2>
    ${row('tong', 'big1')}${row('da', '')}${row('con', 'red')}
    <div class="bar"><i class="${T.da > T.tong ? 'over' : ''}" style="width:${p}%"></i></div>
    <div class="meta">Đã trả ${p}% tổng chi phí · bấm từng dòng để xem chi tiết</div>
    ${soon ? `<a class="soon" href="#no">${ic('bell')} Đến hạn trong 7 ngày (kể cả quá hạn): <b>${fmt(soon)}</b></a>` : ''}</div>`;
}
function sumOpen(k) {
  const G = sumGroups(), idx = { tong: 0, da: 1, con: 2 }[k];
  const v = x => k === 'con' ? x.con : x[k];
  const tot = G.reduce((a, g) => a + v(g), 0);
  const body = G.map(g => {
    const items = g.items.filter(x => v(x)).sort((a, b) => v(b) - v(a));
    return `<div class="sgrp"><button type="button" class="sgh" data-act="sum-go" data-h="${g.h}"><span>${esc(g.ten)}<small>${g.lb[idx]}</small></span><b>${fmt(v(g))}</b></button>
      ${items.length ? items.map(x => `<button type="button" class="sgi" data-act="sum-go" data-h="${x.h}"><span>${esc(x.ten)}</span><b>${fmt(v(x))}</b></button>
        ${x.sub ? x.sub.filter(s => v(s)).map(s => `<div class="sgs"><span>${esc(s.ten)}</span><span>${fmtN(v(s))}</span></div>`).join('') : ''}`).join('')
        : '<div class="muted" style="padding:6px 4px">Không có khoản nào.</div>'}</div>`;
  }).join('');
  openSheet(SUM_K[k], `<div class="note b">${SUM_K[k]}: <b>${fmt(tot)}</b><br><small>Bấm một dòng để mở trang chi tiết.</small></div>${body}`, null, { noFocus: true });
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  if (b.dataset.act === 'sum-open') sumOpen(b.dataset.k);
  else if (b.dataset.act === 'sum-go') { closeSheet(); location.hash = b.dataset.h; }
});

/* Bấm vào dòng đã gộp → mở chi tiết (sửa được) thay cho form sửa thường */
document.addEventListener('click', e => {
  if (e.target.closest('[data-full]')) return;
  const b = e.target.closest('.job[data-act="edit-hm"]'); if (!b) return;
  const h = DB.hm.find(x => x.id === b.dataset.id);
  if (h && h.gop && h.gop.length) { e.stopPropagation(); e.preventDefault(); gopView(h.id); }
}, true);

/* ===== Nút Back của điện thoại: đóng bảng đang mở / thoát chế độ chọn trước, rồi mới về trang trước ===== */
let lastHash = location.hash;
function pushLayer() { history.pushState({ knc: 1 }, '', location.href); }
window.pushLayer = pushLayer;
window.addEventListener('hashchange', () => { lastHash = location.hash; });
window.addEventListener('popstate', () => {
  const same = location.hash === lastHash; lastHash = location.hash;
  const cf = $('#cfm'); if (cf) { cf.remove(); return; }
  const sh = $('#sheet');
  if (sh && !sh.hidden) { closeSheet(); return; }
  if (selCt) { selCt = null; sel.clear(); if (same) render(); return; }
  // Bước lùi không đổi trang, không có gì để đóng (lớp cũ đã tự đóng) → lùi tiếp để một lần bấm là về trang trước
  if (same) history.back();
});

/* ===== Gộp ngay từ màn Sửa công việc: chỉ các việc cùng công trình, cùng đơn giá/đơn vị/đội ===== */
const gopCands = h => (h && h.kl && h.dg) ? DB.hm.filter(x => x.id !== h.id && x.ctId === h.ctId && x.kl && x.dg && gopKey(x) === gopKey(h)) : [];
function gopBtnHTML(h) {
  const c = gopCands(h); if (!c.length) return '';
  return `<button type="button" class="btn block gop-from" data-act="gop-from" data-id="${h.id}" style="margin:-4px 0 14px">${ic('merge')} Gộp với công việc khác (${c.length} việc cùng đơn giá ${fmtN(h.dg)} đ/${esc(h.dv || '')})</button>`;
}
window.gopBtnHTML = gopBtnHTML;
function gopFrom(id) {
  const h = DB.hm.find(x => x.id === id); const c = gopCands(h); if (!c.length) return;
  const row = (x, on) => `<label class="chk gf-row"><input type="checkbox" name="gf" value="${x.id}" ${on ? 'checked disabled' : ''}><span><b>${esc(x.ten)}</b><br><small>${fmtKL(x.kl)} ${esc(x.dv || '')} = ${fmt(ttHM(x))}${x.gop ? ` · đã gộp ${x.gop.length} hạng mục` : ''}</small></span></label>`;
  openSheet('Gộp với công việc khác', `<div class="note b">Chỉ hiện công việc cùng công trình, cùng đơn giá <b>${fmtN(h.dg)} đ/${esc(h.dv || '')}</b>${h.doi ? `, cùng đội <b>${esc(h.doi)}</b>` : ''}.<br><small>Tích các dòng muốn gộp vào dòng đang sửa.</small></div>
    <div class="gf-list">${row(h, true)}${c.map(x => row(x, false)).join('')}</div>
    <div class="fld" style="margin-top:12px"><label for="gfTen">Tên công việc sau khi gộp</label><input id="gfTen" name="gfTen" value="${esc(h.ten)}" placeholder="Gõ tên chung, VD: Xếp rọ đá"></div>
    <div class="calc" id="gfOut" style="display:block"></div>`, (d, f) => {
      const ids = [...f.querySelectorAll('input[name=gf]:checked:not([disabled])')].map(x => x.value);
      if (!ids.length) { toast('Hãy tích ít nhất 1 công việc để gộp'); return false; }
      const ten = (d.gfTen || '').trim(); if (!ten) { toast('Hãy nhập tên công việc'); return false; }
      gopIds([h.id, ...ids], ten); return false;
    }, { ok: `${ic('merge')} Gộp các dòng đã chọn`, noFocus: true });
  const f = $('#sheetForm');
  const upd = () => {
    const ids = [...f.querySelectorAll('input[name=gf]:checked')].map(x => x.value);
    const L = DB.hm.filter(x => ids.includes(x.id));
    const kl = Math.round(L.reduce((a, x) => a + (+x.kl || 0), 0) * 1e6) / 1e6;
    if (ids.length > 1) f.gfTen.value = f.gfTen.dataset.touched ? f.gfTen.value : (gopTenChung(L) || h.ten);
    $('#gfOut').innerHTML = `Gộp <b>${ids.length}</b> dòng: <b>${fmtKL(kl)} ${esc(h.dv || '')}</b><br>Thành tiền: <b>${fmt(L.reduce((a, x) => a + ttHM(x), 0))}</b>`;
  };
  f.gfTen.addEventListener('input', () => { f.gfTen.dataset.touched = 1; });
  f.addEventListener('change', upd); upd();
}
document.addEventListener('click', e => { const b = e.target.closest('[data-act="gop-from"]'); if (b) gopFrom(b.dataset.id); });

/* ===== Ô tên công việc: nút ✕ xoá nhanh + ▼ gợi ý (việc đã gộp trước) ===== */
function enhanceTen(ctId) {
  const inp = $('#f_ten'); if (!inp) return;
  const wrap = inp.parentElement; wrap.classList.add('tenw');
  const box = document.createElement('div'); box.className = 'tenbox';
  box.innerHTML = '<button type="button" class="ten-x" aria-label="Xoá tên" hidden>✕</button><button type="button" class="ten-dd" aria-label="Gợi ý tên">▼</button>';
  inp.after(box);
  const pan = document.createElement('div'); pan.className = 'tenpan'; pan.hidden = true; wrap.appendChild(pan);
  const x = box.querySelector('.ten-x'), dd = box.querySelector('.ten-dd');
  const names = () => {
    const merged = [...new Set(DB.hm.filter(h => h.gop).sort((a, b) => (b.ctId === ctId) - (a.ctId === ctId)).map(h => h.ten))];
    const rest = [...new Set(DB.hm.map(h => h.ten))].filter(n => !merged.includes(n));
    return { merged, rest };
  };
  const fill = () => {
    const k = typed ? nd(inp.value).trim() : '', n = names();
    const f = a => a.filter(v => !k || nd(v).includes(k) || nd(v) === k).slice(0, 40);
    const m = f(n.merged), r = f(n.rest);
    pan.innerHTML = (m.length ? `<div class="tp-h">${ic('merge')} Công việc đã gộp</div>` + m.map(v => `<button type="button" class="tp-i" data-v="${esc(v)}">${esc(v)}</button>`).join('') : '')
      + (r.length ? `<div class="tp-h">Tên đã dùng</div>` + r.map(v => `<button type="button" class="tp-i" data-v="${esc(v)}">${esc(v)}</button>`).join('') : '')
      || '<div class="tp-h">Không có gợi ý</div>';
  };
  let typed = false;
  const sync = () => { x.hidden = !inp.value; };
  inp.addEventListener('input', () => { typed = true; sync(); if (!pan.hidden) fill(); });
  x.addEventListener('click', () => { typed = false; inp.value = ''; sync(); pan.hidden = true; inp.focus(); });
  dd.addEventListener('click', () => { if (pan.hidden) { typed = false; fill(); pan.hidden = false; } else pan.hidden = true; });
  pan.addEventListener('click', e => { const b = e.target.closest('.tp-i'); if (!b) return; inp.value = b.dataset.v; sync(); pan.hidden = true; });
  sync();
}
window.enhanceTen = enhanceTen;

/* Hạn trả khoán trước đây đặt ở công trình → chuyển xuống các công việc chưa có hạn (chạy một lần) */
function migrateHan() {
  let ch = false;
  DB.ct.forEach(c => {
    if (!c.han) return;
    DB.hm.forEach(h => { if (h.ctId === c.id && !h.han) { h.hanKieu = c.hanKieu; h.han = c.han; ch = true; } });
    c.han = ''; c.hanKieu = ''; ch = true;
  });
  if (ch) save();
}
window.migrateHan = migrateHan;

/* ================== BIỂU ĐỒ (bật/tắt ở mục Thêm → Cài đặt, lưu riêng từng máy) ================== */
const PREF_KEY = 'tdkhoan_pref';
const getPref = () => { try { return JSON.parse(localStorage.getItem(PREF_KEY)) || {}; } catch (e) { return {}; } };
const chartsOn = () => !!getPref().charts;
function setPref(k, v) { const p = getPref(); p[k] = v; try { localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch (e) {} }
const CH_COL = ['#0B4F8A', '#F28C28', '#14804A', '#7B4FC4', '#C62828', '#1F9FB5', '#B8860B', '#5A6B7B'];
/* ---------- 10 kiểu biểu đồ (chọn ở Thêm → Cài đặt) ---------- */
const CHART_TYPES = [
  ['hbar', 'Thanh ngang', '<rect x="3" y="5" width="22" height="5" rx="2"/><rect x="3" y="13" width="15" height="5" rx="2"/><rect x="3" y="21" width="19" height="5" rx="2"/>'],
  ['column', 'Cột đứng', '<rect x="4" y="12" width="5" height="14" rx="1.5"/><rect x="12" y="5" width="5" height="21" rx="1.5"/><rect x="20" y="16" width="5" height="10" rx="1.5"/>'],
  ['pie', 'Tròn', '<circle cx="14" cy="14" r="11" fill="none" stroke-width="2.5"/><path d="M14 14V3A11 11 0 0 1 24.5 17.5Z"/>'],
  ['donut', 'Vành khuyên', '<circle cx="14" cy="14" r="9" fill="none" stroke-width="6" stroke-dasharray="36 21"/>'],
  ['line', 'Đường', '<polyline points="3,22 10,12 16,17 25,5" fill="none" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><circle cx="10" cy="12" r="2"/><circle cx="25" cy="5" r="2"/>'],
  ['area', 'Vùng', '<polygon points="3,25 3,17 10,10 16,15 25,6 25,25" opacity=".85"/>'],
  ['treemap', 'Ô chữ nhật (Treemap)', '<rect x="3" y="3" width="14" height="14" rx="2"/><rect x="19" y="3" width="7" height="8" rx="2"/><rect x="19" y="13" width="7" height="13" rx="2"/><rect x="3" y="19" width="14" height="7" rx="2"/>'],
  ['waterfall', 'Thác nước', '<rect x="3" y="14" width="5" height="11" rx="1.5"/><rect x="10" y="8" width="5" height="8" rx="1.5"/><rect x="17" y="4" width="5" height="6" rx="1.5"/><rect x="24" y="4" width="2.5" height="21" rx="1"/>'],
  ['radar', 'Mạng nhện (Radar)', '<polygon points="14,3 25,11 21,24 7,24 3,11" fill="none" stroke-width="1.6"/><polygon points="14,8 20,12 18,20 10,20 8,12" opacity=".85"/>'],
  ['pareto', 'Pareto', '<rect x="3" y="7" width="5" height="19" rx="1.5"/><rect x="10" y="14" width="5" height="12" rx="1.5"/><rect x="17" y="19" width="5" height="7" rx="1.5"/><polyline points="5,6 13,8 21,5 26,4" fill="none" stroke-width="2" stroke-linecap="round"/>']
];
const chartType = () => { const t = getPref().chartType; return CHART_TYPES.some(x => x[0] === t) ? t : ''; };
const SER_C = ['#14804A', '#F28C28'];
const tot1 = x => x.v.reduce((a, b) => a + Math.max(0, b), 0);
const shortL = (t, n) => { t = String(t); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const ixLegend = (items, comp, ser) => `<div class="ix">${items.map((x, i) => {
  const a = `<span class="ixn" style="background:${comp ? CH_COL[i % CH_COL.length] : '#0B4F8A'}">${i + 1}</span><span class="ixl">${esc(x.l)}</span>`;
  const v = comp || ser.length < 2 ? `<b>${fmtShort(tot1(x))}</b>` : `<b>${fmtShort(tot1(x))}</b><small><em style="color:${SER_C[0]}">${fmtShort(x.v[0])}</em> / <em style="color:${SER_C[1]}">${fmtShort(x.v[1])}</em></small>`;
  return x.href ? `<a class="ixr" href="${esc(x.href)}">${a}${v}</a>` : `<div class="ixr">${a}${v}</div>`; }).join('')}</div>`;
function treemapLayout(items, x, y, w, h, out) {
  if (items.length === 1) { out.push({ it: items[0], x, y, w, h }); return; }
  const tot = items.reduce((a, b) => a + b.t, 0); let acc = 0, k = 0;
  while (k < items.length - 1 && acc + items[k].t / 2 < tot / 2) { acc += items[k].t; k++; }
  k = Math.max(1, k);
  const a = items.slice(0, k), b = items.slice(k), ta = a.reduce((s, q) => s + q.t, 0), r = ta / tot;
  if (w >= h) { treemapLayout(a, x, y, w * r, h, out); treemapLayout(b, x + w * r, y, w * (1 - r), h, out); }
  else { treemapLayout(a, x, y, w, h * r, out); treemapLayout(b, x, y + h * r, w, h * (1 - r), out); }
}
function mkChart(title, items, o = {}) {
  items = items.filter(x => tot1(x) > 0);
  if (!items.length) return '';
  const comp = !!o.comp; const names = (o.names || []).filter(Boolean);
  const ser = comp ? [{ n: '', c: '#0B4F8A' }] : (names.length > 1 ? [{ n: names[0], c: SER_C[0] }, { n: names[1], c: SER_C[1] }] : [{ n: names[0] || '', c: '#0B4F8A' }]);
  const type = o.type || chartType() || (comp ? 'donut' : 'hbar');
  // Biểu đồ cơ cấu (tròn, treemap…): vẽ riêng một biểu đồ cho "đã trả" và một biểu đồ cho "còn phải trả"
  if (!comp && ser.length > 1 && ['pie', 'donut', 'treemap', 'pareto', 'waterfall'].includes(type)) {
    const base = title.replace(/\s*:?\s*đã [^/—]*\/\s*(còn )?(phải trả|nợ)/i, '').trim();
    return ser.map((q, k) => mkChart(/^theo /i.test(base) ? q.n + ' ' + base.toLowerCase() : base ? base + ' — ' + q.n : q.n, items.map(x => ({ l: x.l, v: [x.v[k]], href: x.href })), { ...o, names: [q.n], type, center: q.n })).join('');
  }
  const keepOrder = type === 'line' || type === 'area';
  if (!keepOrder) items = items.slice().sort((a, b) => tot1(b) - tot1(a));
  const cap = type === 'radar' ? 8 : (type === 'pie' || type === 'donut') ? 7 : (o.max || 12);
  let more = 0;
  if (items.length > cap) {
    if (type === 'pie' || type === 'donut') { const rest = items.slice(cap - 1); items = items.slice(0, cap - 1); items.push({ l: 'Khác', v: ser.map((_, k) => rest.reduce((a, b) => a + Math.max(0, b.v[k] || 0), 0)) }); }
    else { more = items.length - cap; items = items.slice(0, cap); }
  }
  const T = items.reduce((a, x) => a + tot1(x), 0), n = items.length;
  const colOf = (x, i, k = 0) => comp ? CH_COL[i % CH_COL.length] : ser[k].c;
  const head = `<h2>${esc(title)}</h2>` + (!comp && ['hbar', 'column', 'line', 'area', 'radar'].includes(type) && ser.length ? `<div class="lg">${ser.filter(q => q.n).map(q => `<span><i style="background:${q.c}"></i>${esc(q.n)}</span>`).join('')}</div>` : '');
  const foot = more ? `<div class="muted" style="font-size:.8rem">Hiện ${n}/${n + more} mục lớn nhất.</div>` : '';
  const wrap = body => `<div class="card chart" data-ct="${type}">${head}${body}${foot}</div>`;
  const W = 320, svg = (h, inner) => `<svg viewBox="0 0 ${W} ${h}" class="cs" role="img" aria-label="${esc(title)}">${inner}</svg>`;
  const txt = (x, y, t, a = 'middle', sz = 9, f = '#556', wt = 400) => `<text x="${x}" y="${y}" text-anchor="${a}" font-size="${sz}" fill="${f}" font-weight="${wt}">${esc(t)}</text>`;
  if (type === 'hbar') {
    const mx = Math.max(...items.map(tot1), 1);
    return wrap(items.map((x, i) => { const w = v => (Math.max(0, v) / mx * 100).toFixed(1) + '%';
      const lab = `<div class="bl"><span>${esc(x.l)}</span><b>${fmtShort(tot1(x))}</b></div>`;
      const bar = `<div class="bb">${x.v.map((v, k) => `<i style="width:${w(v)};background:${colOf(x, i, k)}"></i>`).join('')}</div>`;
      return x.href ? `<a class="br" href="${esc(x.href)}">${lab}${bar}</a>` : `<div class="br">${lab}${bar}</div>`; }).join(''));
  }
  if (type === 'pie' || type === 'donut') {
    const R = type === 'pie' ? 35 : 52, SW = type === 'pie' ? 70 : 26, C = 2 * Math.PI * R; let off = 0;
    const arcs = items.map((x, i) => { const len = tot1(x) / T * C; const a = `<circle cx="70" cy="70" r="${R}" fill="none" stroke="${CH_COL[i % CH_COL.length]}" stroke-width="${SW}" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 70 70)"/>`; off += len; return a; }).join('');
    const mid = type === 'donut' ? `<text x="70" y="66" text-anchor="middle" font-size="11" fill="#667">${esc(o.center || 'Tổng')}</text><text x="70" y="84" text-anchor="middle" font-size="13" font-weight="800" fill="#0B4F8A">${fmtShort(T)}</text>` : '';
    return wrap(`<div class="dn-wrap"><svg viewBox="0 0 140 140" class="dn-svg" role="img">${arcs}${mid}</svg>
      <div class="dn-lg">${items.map((x, i) => { const inner = `<i style="background:${CH_COL[i % CH_COL.length]}"></i><span>${esc(x.l)}</span><b>${Math.round(tot1(x) / T * 100)}%</b><small>${fmtShort(tot1(x))}</small>`; return x.href ? `<a href="${esc(x.href)}" class="dnr">${inner}</a>` : `<div>${inner}</div>`; }).join('')}</div></div>`);
  }
  if (type === 'treemap') {
    const out = []; treemapLayout(items.map((x, i) => ({ x, i, t: tot1(x) })).sort((a, b) => b.t - a.t), 0, 0, 100, 100, out);
    return wrap(`<div class="tm">${out.map(r => { const x = r.it.x, big = r.w > 22 && r.h > 18;
      const st = `left:${r.x.toFixed(2)}%;top:${r.y.toFixed(2)}%;width:${r.w.toFixed(2)}%;height:${r.h.toFixed(2)}%;background:${CH_COL[r.it.i % CH_COL.length]}`;
      const inner = `<span>${big ? `<b>${esc(shortL(x.l, 22))}</b><em>${fmtShort(r.it.t)} · ${Math.round(r.it.t / T * 100)}%</em>` : `<b>${r.it.i + 1}</b>`}</span>`;
      return x.href ? `<a class="tmc" style="${st}" href="${esc(x.href)}">${inner}</a>` : `<div class="tmc" style="${st}">${inner}</div>`; }).join('')}</div>${ixLegend(items, comp, ser)}`);
  }
  if (type === 'radar') {
    if (n < 3) return mkChart(title, items, Object.assign({}, o, { type: 'hbar' }));
    const cx = 160, cy = 130, R = 78, mx = Math.max(...items.flatMap(x => x.v.map(v => Math.max(0, v))), 1);
    const pt = (i, f) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + Math.cos(a) * R * f, cy + Math.sin(a) * R * f]; };
    let g = [0.25, 0.5, 0.75, 1].map(f => `<polygon points="${items.map((_, i) => pt(i, f).map(q => q.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="#D5DCE4" stroke-width="1"/>`).join('');
    g += items.map((_, i) => { const [x, y] = pt(i, 1); return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#D5DCE4"/>`; }).join('');
    const sc = comp ? [{ c: '#0B4F8A' }] : ser;
    g += sc.map((q, k) => `<polygon points="${items.map((x, i) => pt(i, Math.max(0, x.v[k] || 0) / mx).map(z => z.toFixed(1)).join(',')).join(' ')}" fill="${q.c}" fill-opacity=".28" stroke="${q.c}" stroke-width="2"/>`).join('');
    g += items.map((x, i) => { const [px, py] = pt(i, 1.2), a = px < cx - 6 ? 'end' : px > cx + 6 ? 'start' : 'middle'; return txt(px.toFixed(1), (py + 3).toFixed(1), `${i + 1}. ${shortL(x.l, 11)}`, a, 8.5); }).join('');
    return wrap(svg(260, g) + ixLegend(items, comp, ser));
  }
  /* các kiểu có trục: column, line, area, waterfall, pareto */
  const L = 12, Rr = type === 'pareto' ? 28 : 8, top = 16, base = 150, pw = W - L - Rr, ph = base - top, slot = pw / n, xc = i => L + slot * (i + .5);
  let g = '';
  const grid = mx => [0, .25, .5, .75, 1].map(f => `<line x1="${L}" x2="${W - Rr}" y1="${(base - ph * f).toFixed(1)}" y2="${(base - ph * f).toFixed(1)}" stroke="#E3E9F0"/>${f > 0 && f < 1 ? txt(L + 1, (base - ph * f - 2).toFixed(1), fmtShort(mx * f), 'start', 7.5, '#8896A6') : ''}`).join('');
  const xl = items.map((_, i) => txt(xc(i).toFixed(1), base + 12, i + 1, 'middle', 9, '#556', 700)).join('');
  if (type === 'column') {
    const mx = Math.max(...items.map(tot1), 1), bw = Math.min(34, slot * .62); g = grid(mx);
    items.forEach((x, i) => { let y = base; x.v.forEach((v, k) => { const h = Math.max(0, v) / mx * ph; y -= h; g += `<rect x="${(xc(i) - bw / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${colOf(x, i, k)}"/>`; });
      if (n <= 8) g += txt(xc(i).toFixed(1), (y - 3).toFixed(1), fmtShort(tot1(x)), 'middle', 7.5, '#334', 700); });
    return wrap(svg(170, g + xl) + ixLegend(items, comp, ser));
  }
  if (type === 'line' || type === 'area') {
    const mx = Math.max(...items.flatMap(x => x.v.map(v => Math.max(0, v))), 1); g = grid(mx);
    const sc = comp ? [{ c: '#0B4F8A' }] : ser;
    sc.forEach((q, k) => { const pts = items.map((x, i) => [xc(i), base - Math.max(0, x.v[k] || 0) / mx * ph]);
      if (type === 'area') g += `<polygon points="${xc(0).toFixed(1)},${base} ${pts.map(z => z.map(m => m.toFixed(1)).join(',')).join(' ')} ${xc(n - 1).toFixed(1)},${base}" fill="${q.c}" fill-opacity=".25"/>`;
      g += `<polyline points="${pts.map(z => z.map(m => m.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="${q.c}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>` + pts.map(z => `<circle cx="${z[0].toFixed(1)}" cy="${z[1].toFixed(1)}" r="3.4" fill="#fff" stroke="${q.c}" stroke-width="2"/>`).join(''); });
    return wrap(svg(170, g + xl) + ixLegend(items, comp, ser));
  }
  if (type === 'waterfall') {
    const mx = T; g = grid(mx); let acc = 0; const bw = Math.min(30, slot * .62);
    items.forEach((x, i) => { const v = tot1(x), y1 = base - acc / mx * ph, y2 = base - (acc + v) / mx * ph;
      g += `<rect x="${(xc(i) - bw / 2).toFixed(1)}" y="${y2.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, y1 - y2).toFixed(1)}" rx="2" fill="${CH_COL[i % CH_COL.length]}"/>`;
      if (i < n - 1) g += `<line x1="${(xc(i) + bw / 2).toFixed(1)}" x2="${(xc(i + 1) - bw / 2).toFixed(1)}" y1="${y2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#8896A6" stroke-dasharray="2 2"/>`; acc += v; });
    g += `<text x="${(W - Rr - 2)}" y="${top - 4}" text-anchor="end" font-size="9" fill="#0B4F8A" font-weight="800">Tổng ${fmtShort(T)}</text>`;
    return wrap(svg(170, g + xl) + ixLegend(items, comp, ser));
  }
  if (type === 'pareto') {
    const mx = Math.max(...items.map(tot1), 1), bw = Math.min(32, slot * .6); g = grid(mx); let acc = 0; const pts = [];
    items.forEach((x, i) => { const v = tot1(x), h = v / mx * ph; g += `<rect x="${(xc(i) - bw / 2).toFixed(1)}" y="${(base - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="#0B4F8A"/>`; acc += v; pts.push([xc(i), base - acc / T * ph]); });
    g += `<polyline points="${pts.map(z => z.map(m => m.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="#F28C28" stroke-width="2.6" stroke-linejoin="round"/>` + pts.map(z => `<circle cx="${z[0].toFixed(1)}" cy="${z[1].toFixed(1)}" r="3" fill="#F28C28"/>`).join('');
    g += [0, 50, 100].map(f => txt(W - Rr + 3, (base - ph * f / 100 + 3).toFixed(1), f + '%', 'start', 7.5, '#F28C28', 700)).join('');
    return wrap(svg(170, g + xl) + `<div class="lg" style="margin-top:2px"><span><i style="background:#0B4F8A"></i>Giá trị</span><span><i style="background:#F28C28"></i>% cộng dồn</span></div>` + ixLegend(items, comp, ser));
  }
  return '';
}
const barChart = (title, rows, o = {}) => { const nm = (o.names || []).filter(Boolean);
  return mkChart(title, rows.map(r => ({ l: r.l, v: nm.length > 1 ? [r.da || 0, r.con || 0] : [(r.da || 0) + (nm.length > 1 ? 0 : 0)], href: r.href })), { names: nm, max: o.max }); };
const donutChart = (title, parts, centerLb) => mkChart(title, parts.map(p => ({ l: p.l, v: [p.v] })), { comp: true, center: centerLb });
/* Các nhóm biểu đồ theo từng màn */
function chartsHome() {
  if (!chartsOn()) return '';
  const G = sumGroups(); if (!G.length) return '';
  return donutChart('Cơ cấu tổng chi phí', G.map(g => ({ l: g.ten.split(' (')[0], v: g.tong })), 'Tổng chi phí')
    + barChart('Đã trả / còn phải trả theo khoản', G.map(g => ({ l: g.ten.split(' (')[0], da: g.da, con: g.con, href: g.h })), { names: ['Đã trả / tạm ứng', 'Còn phải trả'] });
}
function chartsBC() {
  if (!chartsOn()) return '';
  const G = sumGroups(); if (!G.length) return '';
  const by = G.find(g => g.k === 'kh'), cp = G.find(g => g.k === 'cp'), hd = G.find(g => g.k === 'hd');
  return `<div class="chart-sec muted">Biểu đồ</div>` + chartsHome()
    + (by ? barChart('Khoán theo công trình', by.items.map(x => ({ l: x.ten, da: x.da, con: x.con, href: x.h })), { names: ['Đã tạm ứng', 'Còn phải trả'] }) : '')
    + (by ? barChart('Khoán theo đội trưởng', leaders().map(n => { const s = sumDT(n); return { l: n, da: s.ung, con: s.con, href: '#dt/' + encodeURIComponent(n) }; }).sort((a, b) => (b.da + b.con) - (a.da + a.con)), { names: ['Đã tạm ứng', 'Còn phải trả'] }) : '')
    + (cp ? barChart('Chi phí chung theo loại', cp.items.map(x => ({ l: x.ten, da: x.da, con: x.con, href: '#cp' })), { names: ['Đã trả', 'Còn nợ'] }) : '')
    + (hd ? barChart('Hoá đơn theo đơn vị', hd.items.map(x => ({ l: x.ten, da: x.da, con: x.con, href: x.h })), { names: ['Đã chuyển', 'Còn nợ'] }) : '');
}
function chartsNo(L) {
  if (!chartsOn() || !L.length) return '';
  const b = (a, z) => L.filter(x => x.han && daysTo(x.han) >= a && daysTo(x.han) <= z).reduce((t, x) => t + x.tien, 0);
  const sumP = f => L.filter(f).reduce((t, x) => t + x.tien, 0);
  return donutChart('Công nợ theo loại', [{ l: 'Khoán nhân công', v: sumP(x => x.loai === 'khoan') }, { l: 'Chi phí chung', v: sumP(x => x.loai === 'cp') }, { l: 'Hoá đơn', v: sumP(x => x.loai === 'hd') }], 'Cần trả')
    + donutChart('Công nợ theo thời hạn', [{ l: 'Quá hạn', v: b(-99999, -1) }, { l: '0 – 7 ngày', v: b(0, 7) }, { l: '8 – 30 ngày', v: b(8, 30) }, { l: 'Trên 30 ngày', v: b(31, 99999) }, { l: 'Chưa đặt hạn', v: sumP(x => !x.han) }], 'Cần trả');
}
function chartsKL(gs) {
  if (!chartsOn() || !gs.length) return '';
  const top = gs.slice().sort((a, b) => b.tt - a.tt);
  const byCt = klCt === 'all' && DB.ct.length > 1 ? donutChart('Giá trị theo công trình', DB.ct.map(c => ({ l: c.ten, v: DB.hm.filter(h => h.ctId === c.id && (!klQuery || nd(h.ten).includes(nd(klQuery)))).reduce((a, h) => a + ttHM(h), 0) })).sort((a, b) => b.v - a.v).slice(0, 7), 'Thành tiền') : '';
  return byCt + barChart('Công việc có thành tiền lớn nhất', top.map(g => ({ l: g.ten, da: g.tt, con: 0 })), { names: ['Thành tiền', ''], max: 10 });
}
function chartsList(kind) {
  if (!chartsOn()) return '';
  const G = sumGroups(), g = G.find(x => x.k === kind); if (!g) return '';
  return kind === 'cp' ? barChart('Chi phí chung theo loại', g.items.map(x => ({ l: x.ten, da: x.da, con: x.con })), { names: ['Đã trả', 'Còn nợ'] })
    : barChart('Hoá đơn theo đơn vị', g.items.map(x => ({ l: x.ten, da: x.da, con: x.con, href: x.h })), { names: ['Đã chuyển', 'Còn nợ'] });
}
const NM = ['Đã tạm ứng', 'Còn phải trả'];
function chartsCTList() {
  if (!chartsOn() || !DB.ct.length) return '';
  const rows = DB.ct.map(c => { const x = sumCT(c.id); return { l: c.ten, da: x.ung, con: x.con, href: '#ct/' + c.id }; });
  return barChart('Các công trình: đã ứng / còn phải trả', rows, { names: NM });
}
function chartsCT(id, byDoi, jobs) {
  if (!chartsOn()) return '';
  const top = klGroups(jobs).sort((a, b) => b.tt - a.tt);
  return barChart('Theo đội trưởng', byDoi.map(r => ({ l: r.n, da: r.ung, con: r.con, href: '#dt/' + encodeURIComponent(r.n) })), { names: NM })
    + donutChart('Cơ cấu giá trị công việc', top.slice(0, 7).map(g => ({ l: g.ten, v: g.tt })), 'Giao khoán');
}
function chartsDTList() {
  if (!chartsOn()) return '';
  return barChart('Các đội trưởng: đã ứng / còn phải trả', leaders().map(n => { const x = sumDT(n); return { l: n, da: x.ung, con: x.con, href: '#dt/' + encodeURIComponent(n) }; }).sort((a, b) => (b.da + b.con) - (a.da + a.con)), { names: NM });
}
function chartsDT(s) {
  if (!chartsOn()) return '';
  const top = klGroups(s.hm).sort((a, b) => b.tt - a.tt);
  return barChart('Theo từng công trình', s.byCT.map(r => ({ l: r.ten, da: r.ung, con: r.con, href: '#ct/' + r.id })), { names: NM })
    + donutChart('Cơ cấu giá trị công việc', top.slice(0, 7).map(g => ({ l: g.ten, v: g.tt })), 'Nhận khoán');
}
function chartsTU(list) {
  if (!chartsOn() || !list.length) return '';
  const byD = new Map(), byM = new Map();
  list.forEach(t => { const k = (t.doi || '').trim(); byD.set(k, (byD.get(k) || 0) + round(t.tien)); const m = (t.ngay || '').slice(0, 7); byM.set(m, (byM.get(m) || 0) + round(t.tien)); });
  const one = ['Số tiền', ''];
  return barChart('Tạm ứng theo đội trưởng', [...byD].map(([l, v]) => ({ l, da: v, con: 0, href: '#dt/' + encodeURIComponent(l) })).sort((a, b) => b.da - a.da), { names: one })
    + barChart('Tạm ứng theo tháng', [...byM].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12).map(([m, v]) => ({ l: m ? m.slice(5) + '/' + m.slice(0, 4) : 'Chưa có ngày', da: v, con: 0 })), { names: one });
}
function chartsHDUnit(u) {
  if (!chartsOn() || !u.alloc.length) return '';
  return barChart('Từng hoá đơn: đã trả / còn nợ', u.alloc.map(({ r, tra, con }) => ({ l: (r.soHD ? 'HĐ ' + r.soHD : 'Hoá đơn') + ' · ' + fmtDate(r.ngay), da: tra, con })), { names: ['Đã trả', 'Còn nợ'] });
}
window.chartsOn = chartsOn; window.setPref = setPref;
function settingsHTML() {
  const on = chartsOn(), cur = chartType();
  const sample = [{ l: 'Công trình A', v: [45e6, 51e6] }, { l: 'Công trình B', v: [10e6, 35e6] }, { l: 'Đột xuất Km201', v: [20e6, 15e6] }, { l: 'Km0-Km6', v: [8e6, 30e6] }, { l: 'Km285', v: [12e6, 9e6] }];
  return `<div class="sec-title">Cài đặt</div>
    <button class="item" data-act="tog-cfm" role="switch" aria-checked="${cfmOn()}"><div class="av" style="background:#E6F4EA;color:#1B7A3E">${ic('cash')}</div><div class="bd"><div class="t">Hỏi xác nhận trước khi lưu</div><div class="s">${cfmOn() ? 'Đang bật — có hộp thoại Chấp nhận / Từ chối' : 'Đang tắt — lưu ngay'}</div></div></button>
    <button class="item" data-act="tog-charts" role="switch" aria-checked="${on}"><div class="av" style="background:#F0E9FB;color:#6B3FB0">${ic('report')}</div><div class="bd"><div class="t">Dùng biểu đồ</div><div class="s">${on ? 'Đang bật: báo cáo, thống kê hiển thị kèm biểu đồ' : 'Đang tắt: hiển thị bảng số như bình thường'}</div></div><span class="sw ${on ? 'on' : ''}"><i></i></span></button>
    ${on ? `<div class="card ctypes"><h2>Chọn kiểu biểu đồ</h2>
      <div class="ctg">${CHART_TYPES.map(([k, n, ic2]) => `<button type="button" class="cty ${cur === k ? 'on' : ''}" data-act="pick-chart" data-v="${k}"><svg viewBox="0 0 28 28" fill="currentColor" stroke="currentColor">${ic2}</svg><span>${n}</span></button>`).join('')}</div>
      <button type="button" class="linkbtn" data-act="pick-chart" data-v="" style="margin-top:8px">${cur ? 'Về mặc định (thanh ngang + vành khuyên)' : '✓ Đang dùng mặc định (thanh ngang + vành khuyên)'}</button></div>
      ${mkChart('Xem trước: ' + (cur ? CHART_TYPES.find(x => x[0] === cur)[1] : 'mặc định'), sample, { names: ['Đã trả', 'Còn lại'], type: cur || 'hbar' })}` : ''}`;
}
window.settingsHTML = settingsHTML;
document.addEventListener('click', e => { const c = e.target.closest('[data-act="pick-chart"]'); if (c) { setPref('chartType', c.dataset.v); render(); return; } });
document.addEventListener('click', e => { const b = e.target.closest('[data-act="tog-charts"]'); if (!b) return; setPref('charts', !chartsOn()); render(); toast(chartsOn() ? 'Đã bật biểu đồ' : 'Đã tắt biểu đồ'); });

/* ===== Phím "Tìm" trên bàn phím / nút "Xem": đóng bàn phím và cuộn tới bảng kết quả ===== */
const RES_OF = { q: '#qres', qbc: '#bcBody', qno: '#nores', qkl: '#klres', qcp: '#cplist', qhd: '#hdlist', qct: '#ctlist', qdt: '#dtlist', qjob: '#jlist' };
function seeResults(id) {
  const inp = document.getElementById(id); if (inp) inp.blur();
  let el = $(RES_OF[id] || '');
  if (id === 'qbc') el = [...document.querySelectorAll('#bcBody .rsec')].find(x => !x.hidden) || el;
  if (id === 'q' && (!el || !el.innerHTML.trim())) el = $('#homeBody');
  if (!el) return;
  setTimeout(() => { el.style.scrollMarginTop = '150px'; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 120);
}
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target && RES_OF[e.target.id]) { e.preventDefault(); seeResults(e.target.id); } });
document.addEventListener('click', e => { const b = e.target.closest('[data-act="see-res"]'); if (b) seeResults(b.dataset.for); });


/* ===== Hộp thoại xác nhận trước khi lưu: Chấp nhận / Từ chối ===== */
const cfmOn = () => getPref().confirm !== false;
window.cfmOn = cfmOn;
function cfmRows(form) {
  const rows = [];
  [...form.elements].forEach(el => {
    if (!el.name || el.type === 'hidden' || el.type === 'submit' || el.type === 'button' || el.type === 'file') return;
    if ((el.type === 'checkbox' || el.type === 'radio') && !el.checked) return;
    let v = el.tagName === 'SELECT' ? (el.value ? el.options[el.selectedIndex].text : '') : (el.type === 'checkbox' ? 'Có' : el.value);
    v = (v || '').trim(); if (!v) return;
    const lb = el.id && form.querySelector(`label[for="${el.id}"]`);
    const t = lb ? lb.textContent.trim() : el.name;
    if (el.dataset.money) v += ' đ'; else if (el.type === 'date') v = fmtDate(v);
    rows.push([t, v]);
  });
  return rows.slice(0, 10);
}
function cfmSave(form, ok) {
  const t = sheetTitle, edit = /^Sửa/.test(t);
  const rows = cfmRows(form);
  const d = document.createElement('div'); d.id = 'cfm'; d.className = 'cfm';
  d.innerHTML = `<div class="cfm-box" role="dialog" aria-modal="true"><h3>Chuẩn bị thực hiện</h3>
    <p>${edit ? 'Lưu thay đổi' : 'Ghi mới'}: <b>${esc(t.replace(/^(Sửa|Thêm|Nhập)(:| )\s*/, '') || t)}</b></p>
    ${rows.length ? `<div class="cfm-l">${rows.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>` : ''}
    <p class="muted" style="margin:8px 0 0">Anh/chị kiểm tra lại rồi bấm Chấp nhận để lưu vào phần mềm.</p>
    <div class="cfm-b"><button type="button" class="btn ok" data-cfm="ok">Chấp nhận</button><button type="button" class="btn" data-cfm="no">Từ chối</button></div></div>`;
  document.body.appendChild(d); pushLayer();
  d.addEventListener('click', e => {
    const b = e.target.closest('[data-cfm]');
    if (!b && e.target !== d) return;
    d.remove();
    if (b && b.dataset.cfm === 'ok') ok();
  });
  const okb = d.querySelector('[data-cfm="ok"]'); if (okb) okb.focus();
}
window.cfmSave = cfmSave;
/* Mũi tên chọn nhanh ở thanh trên các tab Công trình / Đội trưởng / Tạm ứng */
document.addEventListener('click', e => {
  const q = e.target.closest('[data-act="quick-pick"]');
  if (q) {
    const p = route().p; let t, L;
    if (p === 'ct') { t = 'Chuyển nhanh sang công trình'; L = DB.ct.map(c => ({ n: c.ten, s: DB.hm.filter(h => h.ctId === c.id).length + ' công việc', h: '#ct/' + c.id })); }
    else if (p === 'dt') { t = 'Chuyển nhanh sang đội trưởng'; L = leaders().map(n => ({ n, s: fmtShort(sumDT(n).con) + ' còn phải trả', h: '#dt/' + encodeURIComponent(n) })); }
    else { t = 'Tạm ứng của đội trưởng'; L = leaders().filter(n => DB.tu.some(x => sameName(x.doi, n))).map(n => ({ n, s: fmtShort(sumDT(n).ung) + ' đã ứng', h: '#dt/' + encodeURIComponent(n) })); }
    openSheet(t, L.length ? `<div class="qp-list">${L.map(x => `<button type="button" class="item" data-act="qp-go" data-h="${esc(x.h)}"><div class="bd"><div class="t">${esc(x.n)}</div><div class="s">${esc(x.s)}</div></div><span class="chev">›</span></button>`).join('')}</div>` : '<div class="note">Chưa có mục nào.</div>', null);
    return;
  }
  if (e.target.closest('[data-act="go-more"]')) { location.hash = '#more'; return; }
  const g = e.target.closest('[data-act="qp-go"]');
  if (g) { closeSheet(); location.hash = g.dataset.h; }
  const tg = e.target.closest('[data-act="tog-cfm"]');
  if (tg) { setPref('confirm', !cfmOn()); render(); toast(cfmOn() ? 'Đã bật hỏi xác nhận trước khi lưu' : 'Đã tắt hỏi xác nhận'); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { const d = $('#cfm'); if (d) d.remove(); } });

/* Trang đội trưởng: nhớ công trình nào đang mở danh sách công việc */
const dtOpen = new Set(); window.dtOpen = dtOpen;
document.addEventListener('toggle', e => { const d = e.target; if (d.classList && d.classList.contains('ctj')) { if (selCt || jobQ) return; if (d.open) dtOpen.add(d.dataset.k); else dtOpen.delete(d.dataset.k); } }, true);
