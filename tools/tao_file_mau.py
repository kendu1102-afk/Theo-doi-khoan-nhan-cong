"""Tạo file Excel mẫu (mau/Mau_giao_khoan.xlsx) có định dạng: khung, tô màu dòng công trình, công thức thành tiền.
Chạy lại khi muốn sửa mẫu:  python3 tools/tao_file_mau.py"""
from datetime import date
from pathlib import Path
from openpyxl import Workbook
from openpyxl.styles import Font, Alignment, Border, Side, PatternFill

FONT = 'Times New Roman'
f_norm, f_bold = Font(name=FONT, size=12), Font(name=FONT, size=12, bold=True)
thin = Side(style='thin', color='000000')
box = Border(left=thin, right=thin, top=thin, bottom=thin)
pink = PatternFill('solid', fgColor='F2DCDB')
C, L, Rg = (Alignment(horizontal=h, vertical='center', wrap_text=True) for h in ('center', 'left', 'right'))

def cell(ws, r, c, v=None, font=f_norm, al=L, fmt=None, fill=None):
    x = ws.cell(r, c, v)
    x.font, x.alignment, x.border = font, al, box
    if fmt: x.number_format = fmt
    if fill: x.fill = fill
    return x

wb = Workbook()
# ---------- Sheet giao khoán ----------
ws = wb.active; ws.title = 'Giao khoan'
heads = ['STT', 'Hạng mục', 'Khối lượng', 'Đơn vị', 'Đơn giá', 'Thành tiền', 'Đội trưởng']
for i, h in enumerate(heads, 1): cell(ws, 1, i, h, f_bold, C)
data = [('I', 'Công trình A'), (1, 'Láng nhựa', 1200, 'm2', 25000, 'Nguyễn Văn Hùng'), (2, 'Bê tông kè', 85.5, 'm3', 450000, 'Nguyễn Văn Hùng'),
        (3, 'Bê tông lề', 40, 'm3', 420000, 'Trần Văn Nam'), (4, 'Xếp rọ đá', 60, 'rọ', 180000, 'Trần Văn Nam'),
        ('II', 'Công trình B'), (1, 'Láng nhựa', 900, 'm2', 25000, 'Lê Văn Bình'), (2, 'Bê tông kè', 50, 'm3', 450000, 'Nguyễn Văn Hùng')]
F = lambda r: f'=IF(AND(C{r}<>"",E{r}<>""),ROUND(C{r}*E{r},0),"")'
r = 2; ct_start = None
for d in data:
    if len(d) == 2:  # dòng tên công trình: STT số La Mã
        cell(ws, r, 1, d[0], f_bold, C, fill=pink); cell(ws, r, 2, d[1], f_bold, L, fill=pink)
        for c in range(3, 8): cell(ws, r, c, None, fill=pink)
    else:
        stt, ten, kl, dv, dg, doi = d
        cell(ws, r, 1, stt, al=C); cell(ws, r, 2, ten)
        cell(ws, r, 3, kl, al=Rg, fmt='#,##0' if float(kl).is_integer() else '#,##0.0')
        cell(ws, r, 4, dv, al=C); cell(ws, r, 5, dg, al=Rg, fmt='#,##0')
        cell(ws, r, 6, F(r), al=Rg, fmt='#,##0'); cell(ws, r, 7, doi, al=C)
    ws.row_dimensions[r].height = 22
    r += 1
for rr in range(r, r + 20):  # dòng trống kẻ sẵn khung để điền tiếp
    cell(ws, rr, 1, al=C); cell(ws, rr, 2); cell(ws, rr, 3, al=Rg, fmt='#,##0.##'); cell(ws, rr, 4, al=C); cell(ws, rr, 5, al=Rg, fmt='#,##0')
    cell(ws, rr, 6, F(rr), al=Rg, fmt='#,##0'); cell(ws, rr, 7, al=C)
    ws.row_dimensions[rr].height = 22
for col, w in zip('ABCDEFG', (6, 34, 13, 9, 14, 16, 22)): ws.column_dimensions[col].width = w
ws.row_dimensions[1].height = 26
ws.freeze_panes = 'A2'
ws.page_setup.orientation = 'portrait'; ws.page_setup.fitToWidth = 1; ws.sheet_properties.pageSetUpPr.fitToPage = True; ws.page_setup.fitToHeight = 0
ws.print_title_rows = '1:1'

# ---------- Sheet tạm ứng ----------
wt = wb.create_sheet('Tam ung')
for i, h in enumerate(['Ngày', 'Đội trưởng', 'Công trình', 'Số tiền', 'Ghi chú'], 1): cell(wt, 1, i, h, f_bold, C)
cell(wt, 2, 1, date(2026, 12, 16), al=C, fmt='dd/mm/yyyy'); cell(wt, 2, 2, 'Nguyễn Văn Hùng', al=C); cell(wt, 2, 3, 'Công trình A', al=C)
cell(wt, 2, 4, 20000000, al=Rg, fmt='#,##0'); cell(wt, 2, 5, 'Tạm ứng đợt 1', al=C)
for rr in range(3, 23):
    cell(wt, rr, 1, al=C, fmt='dd/mm/yyyy'); cell(wt, rr, 2, al=C); cell(wt, rr, 3, al=C); cell(wt, rr, 4, al=Rg, fmt='#,##0'); cell(wt, rr, 5, al=C)
for rr in range(1, 23): wt.row_dimensions[rr].height = 24
for col, w in zip('ABCDE', (13, 24, 20, 15, 20)): wt.column_dimensions[col].width = w
wt.freeze_panes = 'A2'
wt.sheet_properties.pageSetUpPr.fitToPage = True; wt.page_setup.fitToWidth = 1; wt.page_setup.fitToHeight = 0


# ---------- Chi phí chung ----------
def table(ws, heads, widths, rows, blanks, money_cols, date_cols=(), center_cols=(1,), formulas=None):
    for i, h in enumerate(heads, 1): cell(ws, 1, i, h, f_bold, C)
    r = 2
    for d in rows + [None] * blanks:
        grp = d is not None and len(d) == 2 and isinstance(d[0], str)
        for c in range(1, len(heads) + 1):
            v = d[c - 1] if d is not None and c - 1 < len(d) else None
            if formulas and c in formulas and not grp: v = formulas[c](r)
            al = Rg if c in money_cols else C if (c in center_cols or c in date_cols) else L
            fmt = '#,##0' if c in money_cols else 'dd/mm/yyyy' if c in date_cols else None
            cell(ws, r, c, v, f_bold if grp else f_norm, al, fmt=fmt, fill=pink if grp else None)
        ws.row_dimensions[r].height = 22
        r += 1
    for col, w in zip('ABCDEFGHIJK', widths): ws.column_dimensions[col].width = w
    ws.row_dimensions[1].height = 30
    ws.freeze_panes = 'A2'
    ws.sheet_properties.pageSetUpPr.fitToPage = True; ws.page_setup.fitToWidth = 1; ws.page_setup.fitToHeight = 0; ws.page_setup.orientation = 'landscape'

wc = wb.create_sheet('Chi phi chung')
table(wc, ['STT', 'Họ tên / Nội dung', 'Lương tháng', 'Số tháng', 'Phải trả', 'Đã trả', 'Còn lại', 'Kiểu hạn', 'Ngày hạn', 'Ghi chú'],
      (6, 30, 14, 9, 15, 15, 15, 11, 12, 22),
      [('I', 'Chi phí bên A'), (1, 'Chi phí giám sát', None, None, 15000000, 0, None, 'Trả sau', date(2027, 3, 1), ''),
       ('II', 'Lương lái xe, lái máy'), (1, 'Nguyễn Văn Tài', 9000000, 5, None, 20000000, None, 'Trả trước', date(2026, 12, 31), 'Lái máy xúc'),
       ('III', 'Lương văn phòng'), (1, 'Lê Thị Hoa', 7000000, 2.5, None, 0, None, '', None, '')],
      15, money_cols=(3, 5, 6, 7), date_cols=(9,), center_cols=(1, 4, 8),
      formulas={5: lambda r: f'=IF(AND(C{r}<>"",D{r}<>""),ROUND(C{r}*D{r},0),"")', 7: lambda r: f'=IF(E{r}="","",E{r}-N(F{r}))'})
# Khoản không theo lương: ghi thẳng số tiền vào Phải trả
wc['E3'] = 15000000; wc['G3'] = '=IF(E3="","",E3-N(F3))'

wd = wb.create_sheet('Hoa don')
table(wd, ['STT', 'Đơn vị / Số hoá đơn', 'Ngày HĐ', 'Số tiền sau thuế', 'Kiểu hạn', 'Ngày hạn', 'Ghi chú'],
      (6, 34, 13, 17, 11, 12, 24),
      [('I', 'Công ty TNHH Vật liệu X'), (1, '0001234', date(2026, 11, 1), 50000000, 'Trả trước', date(2026, 12, 25), 'Đá dăm'),
       (2, '0001300', date(2026, 12, 1), 30000000, 'Trả trước', date(2027, 2, 1), 'Nhựa đường')],
      15, money_cols=(4,), date_cols=(3, 6), center_cols=(1, 2, 5))

wk = wb.create_sheet('Chuyen tien HD')
table(wk, ['STT', 'Ngày', 'Đơn vị', 'Số tiền', 'Ghi chú'], (6, 13, 34, 16, 24),
      [(1, date(2026, 12, 10), 'Công ty TNHH Vật liệu X', 60000000, 'Chuyển khoản')], 15, money_cols=(4,), date_cols=(2,))

# ---------- Hướng dẫn ----------
wh = wb.create_sheet('Huong dan')
lines = ['HƯỚNG DẪN ĐIỀN FILE MẪU', '',
 'Sheet "Giao khoan":',
 '• Cột STT là KÝ HIỆU để phần mềm nhận biết: dòng ghi số La Mã (I, II, III, IV…) là TÊN CÔNG TRÌNH (tô hồng).',
 '• Các dòng ghi STT 1, 2, 3… bên dưới là công việc của công trình đó. Một file ghi được nhiều công trình nối tiếp nhau.',
 '• Mỗi công việc điền: Hạng mục, Khối lượng, Đơn vị, Đơn giá, Đội trưởng. Cột Thành tiền tự tính = Khối lượng × Đơn giá.',
 '• Công trình mới: thêm 1 dòng STT số La Mã tiếp theo, ghi tên công trình, rồi điền các công việc bên dưới.',
 '• Ghi tên đội trưởng thống nhất (cùng 1 cách viết) để phần mềm cộng đúng.', '',
 'Sheet "Tam ung" (không bắt buộc):',
 '• Mỗi lần tạm ứng 1 dòng: Ngày (dd/mm/yyyy), Đội trưởng, Công trình (đúng tên như sheet Giao khoan), Số tiền, Ghi chú.', '',
 'Sheet "Chi phi chung" (không bắt buộc):',
 '• Dòng STT số La Mã (I, II…) là LOẠI CHI PHÍ: Chi phí bên A, Lương lái xe lái máy, Lương văn phòng hoặc tên loại khác tuỳ ý.',
 '• Lương: điền Lương tháng và Số tháng đã làm, Phải trả tự tính. Khoản khác: điền thẳng số tiền vào cột Phải trả.',
 '• Đã trả: số tiền đã trả. Kiểu hạn ghi "Trả trước" (cần trả trước ngày) hoặc "Trả sau" (có thể trả sau ngày), kèm Ngày hạn.', '',
 'Sheet "Hoa don" (không bắt buộc):',
 '• Dòng STT số La Mã là TÊN ĐƠN VỊ; các dòng 1, 2… bên dưới là hoá đơn: số hoá đơn, ngày, số tiền sau thuế, kiểu hạn, ngày hạn.', '',
 'Sheet "Chuyen tien HD" (không bắt buộc):',
 '• Mỗi lần chuyển tiền trả hoá đơn một dòng: ngày, đơn vị (đúng tên như sheet Hoa don), số tiền. Phần mềm tự trừ vào hoá đơn cũ nhất trước.', '',
 'Điền xong: mở phần mềm → Nhập từ Excel → Chọn file đã điền → kiểm tra bảng xem trước → Nhập.',
 'Có thể xoá các dòng ví dụ trước khi điền số liệu thật.', '',
 'Muốn sửa số liệu đã có: trong phần mềm bấm Xuất báo cáo Excel, sửa ở sheet "Chi tiet giao khoan" / "Tam ung" rồi nhập lại file đó.',
 'Không sửa, không xoá cột Mã (cột ẩn) trong file xuất ra — phần mềm dựa vào đó để biết dòng nào là dòng nào.']
for i, t in enumerate(lines, 1):
    c = wh.cell(i, 1, t); c.font = Font(name=FONT, size=13 if i == 1 else 12, bold=(i == 1 or t.endswith(':')))
wh.column_dimensions['A'].width = 110

out = Path(__file__).resolve().parent.parent / 'mau' / 'Mau_giao_khoan.xlsx'
wb.save(out); print('Đã tạo', out)
