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
heads = ['Hạng mục', 'Khối lượng', 'Đơn vị', 'Đơn giá', 'Thành tiền', 'Đội trưởng']
for i, h in enumerate(heads, 1): cell(ws, 1, i, h, f_bold, C)
data = [('Công trình A',), ('Láng nhựa', 1200, 'm2', 25000, 'Nguyễn Văn Hùng'), ('Bê tông kè', 85.5, 'm3', 450000, 'Nguyễn Văn Hùng'),
        ('Bê tông lề', 40, 'm3', 420000, 'Trần Văn Nam'), ('Xếp rọ đá', 60, 'rọ', 180000, 'Trần Văn Nam'),
        ('Công trình B',), ('Láng nhựa', 900, 'm2', 25000, 'Lê Văn Bình'), ('Bê tông kè', 50, 'm3', 450000, 'Nguyễn Văn Hùng')]
r = 2
for d in data:
    if len(d) == 1:  # dòng tên công trình
        cell(ws, r, 1, d[0], f_norm, L, fill=pink)
        for c in range(2, 7): cell(ws, r, c, None, fill=pink)
    else:
        ten, kl, dv, dg, doi = d
        cell(ws, r, 1, ten)
        cell(ws, r, 2, kl, al=Rg, fmt='#,##0' if float(kl).is_integer() else '#,##0.0')
        cell(ws, r, 3, dv, al=C)
        cell(ws, r, 4, dg, al=Rg, fmt='#,##0')
        cell(ws, r, 5, f'=IF(AND(B{r}<>"",D{r}<>""),ROUND(B{r}*D{r},0),"")', al=Rg, fmt='#,##0')
        cell(ws, r, 6, doi, al=C)
    ws.row_dimensions[r].height = 22
    r += 1
for rr in range(r, r + 20):  # dòng trống kẻ sẵn khung để điền tiếp
    cell(ws, rr, 1); cell(ws, rr, 2, al=Rg, fmt='#,##0.##'); cell(ws, rr, 3, al=C); cell(ws, rr, 4, al=Rg, fmt='#,##0')
    cell(ws, rr, 5, f'=IF(AND(B{rr}<>"",D{rr}<>""),ROUND(B{rr}*D{rr},0),"")', al=Rg, fmt='#,##0'); cell(ws, rr, 6, al=C)
    ws.row_dimensions[rr].height = 22
for col, w in zip('ABCDEF', (24, 13, 11, 14, 16, 24)): ws.column_dimensions[col].width = w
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

# ---------- Hướng dẫn ----------
wh = wb.create_sheet('Huong dan')
lines = ['HƯỚNG DẪN ĐIỀN FILE MẪU', '',
 'Sheet "Giao khoan":',
 '• Dòng chỉ ghi tên (tô hồng), ví dụ "Công trình A" = tên công trình. Các dòng bên dưới là công việc của công trình đó.',
 '• Mỗi công việc điền: Hạng mục, Khối lượng, Đơn vị, Đơn giá, Đội trưởng. Cột Thành tiền tự tính = Khối lượng × Đơn giá.',
 '• Công trình mới: thêm 1 dòng ghi tên công trình rồi điền các công việc bên dưới.',
 '• Ghi tên đội trưởng thống nhất (cùng 1 cách viết) để phần mềm cộng đúng.', '',
 'Sheet "Tam ung" (không bắt buộc):',
 '• Mỗi lần tạm ứng 1 dòng: Ngày (dd/mm/yyyy), Đội trưởng, Công trình (đúng tên như sheet Giao khoan), Số tiền, Ghi chú.', '',
 'Điền xong: mở phần mềm → Nhập từ Excel → Chọn file đã điền → kiểm tra bảng xem trước → Nhập.',
 'Có thể xoá các dòng ví dụ trước khi điền số liệu thật.']
for i, t in enumerate(lines, 1):
    c = wh.cell(i, 1, t); c.font = Font(name=FONT, size=13 if i == 1 else 12, bold=(i == 1 or t.endswith(':')))
wh.column_dimensions['A'].width = 110

out = Path(__file__).resolve().parent.parent / 'mau' / 'Mau_giao_khoan.xlsx'
wb.save(out); print('Đã tạo', out)
