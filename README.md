# Theo dõi chi phí công trình

Ứng dụng chạy trên điện thoại để theo dõi tiền giao khoán nhân công theo **công trình** và **đội trưởng**, ghi **tạm ứng**, tính **còn phải trả**, có **hỏi bằng giọng nói tiếng Việt**.

## Cài lên điện thoại
1. Mở link ứng dụng bằng **Chrome** (Android) hoặc **Safari** (iPhone).
2. Android: menu ⋮ → *Thêm vào màn hình chính*. iPhone: nút Chia sẻ → *Thêm vào MH chính*.
3. Mở từ biểu tượng **Chi phí CT** như một ứng dụng bình thường, dùng được cả khi mất mạng (riêng nhận giọng nói cần có mạng).

## Chức năng
| Chức năng | Ở đâu |
|---|---|
| Tìm nhanh công trình / đội trưởng / công việc (không cần gõ dấu) | Ô tìm kiếm to ở Trang chủ, có nút micro để nói |
| Tổng hợp toàn công ty: giao khoán, đã tạm ứng, còn phải trả | Trang chủ |
| Tổng hợp 1 công trình (kèm chia theo từng đội) | Tab Công trình → chọn công trình |
| Tổng hợp 1 đội trưởng (nhận nhiều công trình) | Tab Đội trưởng → chọn tên |
| Nhập tạm ứng | Nút “Nhập tạm ứng”, hoặc trong trang công trình / đội trưởng |
| Nhập từ Excel, tải file mẫu, xuất báo cáo Excel | Tab Thêm |
| Hỏi bằng giọng nói | Nút cam “Bấm để hỏi bằng giọng nói” hoặc micro góc trên |
| Sao lưu / khôi phục dữ liệu | Tab Thêm |
| Thùng rác: mục đã xoá giữ 7 ngày, khôi phục được; quá 7 ngày tự xoá vĩnh viễn | Tab Thêm → Thùng rác, hoặc nút “Hoàn tác” ngay sau khi xoá |

## Đồng bộ nhiều máy qua Google Drive
Dữ liệu lưu tại *Google Drive › Khoán nhân công › du_lieu_khoan_nhan_cong.json*, mỗi ngày thêm 1 bản `sao_luu_YYYY-MM-DD.json`.
Các máy đăng nhập **cùng một tài khoản Google**. Khi đồng bộ, dữ liệu được **gộp theo từng dòng** (dòng sửa sau cùng được giữ, dòng xoá ở máy nào thì xoá ở mọi máy), nên nhiều máy cùng nhập không đè mất của nhau.
Tự đồng bộ khi mở phần mềm và vài giây sau mỗi lần sửa. Phiên đăng nhập Google hết hạn sau khoảng 1 giờ: biểu tượng đám mây hiện chấm đỏ, bấm vào là đăng nhập lại và đồng bộ.

### Tạo mã kết nối Google (làm 1 lần, khoảng 10 phút)
1. Vào https://console.cloud.google.com → tạo Project mới (vd `Khoan nhan cong`).
2. *APIs & Services → Library* → tìm **Google Drive API** → **Enable**.
3. *APIs & Services → OAuth consent screen* (Google Auth Platform): User type **External**, tên ứng dụng, email hỗ trợ. Ở mục *Data access / Scopes* thêm `.../auth/drive.file`. Ở *Audience* bấm **Publish app** (In production). Quyền `drive.file` không cần Google duyệt; khi đăng nhập có thể hiện màn hình “Google chưa xác minh ứng dụng”, bấm *Nâng cao → Tiếp tục*.
4. *Credentials → Create credentials → OAuth client ID* → loại **Web application** → *Authorized JavaScript origins* thêm `https://kendu1102-afk.github.io` → **Create**.
5. Sao chép **Client ID** (dạng `xxxx.apps.googleusercontent.com`, không phải mật khẩu). Dán vào `config.js` (mục `googleClientId`) để mọi máy dùng chung, hoặc dán trong Tab Thêm → Đồng bộ trên từng máy.

## Cập nhật phiên bản
Khi phát hành bản mới: tăng `APP_VERSION` và thêm `CHANGELOG` trong `app.js`, sửa `version.json`, sửa `VERSION` trong `sw.js`. Máy đang mở phần mềm sẽ thấy thanh **“Có phiên bản mới — Cập nhật”**; sau khi cập nhật hiện bảng **“Có gì mới”**.

## Mẫu file Excel
Bấm **Tải file mẫu** trong phần mềm (file `mau/Mau_giao_khoan.xlsx`, có kẻ khung, tô màu dòng công trình, công thức Thành tiền). Sửa mẫu: chỉnh `tools/tao_file_mau.py` rồi chạy `python3 tools/tao_file_mau.py`.

**Ký hiệu công trình:** cột STT ghi số La Mã (I, II, III…) là dòng tên công trình; các dòng 1, 2, 3… bên dưới là công việc của công trình đó. Một file chứa được nhiều công trình.

**Sửa bằng file báo cáo:** Xuất báo cáo Excel → sửa ở sheet *Chi tiet giao khoan* / *Tam ung* → nhập lại file đó. Phần mềm dựa vào cột Mã (ẩn) để cập nhật đúng dòng: dòng sửa được cập nhật, dòng thêm được thêm mới, dòng xoá trong file chuyển vào thùng rác (chỉ với công trình có trong file). Sheet *TH cong trinh*, *TH doi truong* là công thức tự tính, chỉ để xem. Thư viện Excel: xlsx-js-style (Apache-2.0, `lib/xlsx-style-LICENSE.txt`).

Sheet giao khoán, dòng tiêu đề: `Hạng mục | Khối lượng | Đơn vị | Đơn giá | Thành tiền | Đội trưởng`.
- Dòng chỉ có tên, ví dụ `Công trình A`, là **tên công trình**; các dòng phía dưới là công việc của công trình đó.
- Có thể dùng thêm cột `Công trình` thay cho cách chia nhóm trên.
- Không có KL, đơn giá thì app lấy cột Thành tiền.
- Số tiền viết `1.250.000` hay `1250000` đều đọc được.

Sheet tạm ứng (không bắt buộc): `Ngày | Đội trưởng | Công trình | Số tiền | Ghi chú`.

Trước khi nhập, app hiện bảng xem trước để kiểm tra. Có 2 cách: *thêm vào dữ liệu hiện có* (công trình trùng tên được gộp) hoặc *thay thế toàn bộ*.

## Câu hỏi giọng nói mẫu
- “Đội anh Hùng còn lại bao nhiêu?”
- “Công trình A đã tạm ứng bao nhiêu?”
- “Tổng công ty còn nợ bao nhiêu?”
- “Tìm bê tông kè”

## Lưu ý dữ liệu
Dữ liệu lưu trên điện thoại và (nếu bật đồng bộ) trên Google Drive của bạn — không qua máy chủ nào khác. Chưa bật đồng bộ thì nên **sao lưu hằng tuần** (Tab Thêm → Sao lưu).

## Kỹ thuật
HTML/CSS/JS thuần, không cần cài đặt hay build. Đọc/ghi Excel bằng SheetJS (`lib/`). Giọng nói dùng Web Speech API (`vi-VN`). `sw.js` cho phép chạy khi mất mạng. Khi sửa code, tăng `VERSION` trong `sw.js` để điện thoại nhận bản mới.

## Chi phí chung, hoá đơn, công nợ (từ bản 1.5.0)
- **Chi phí chung** (`#cp`): Chi phí bên A; Lương lái xe, lái máy; Lương văn phòng (lương tháng × số tháng đã làm); thêm loại chi phí tuỳ ý. Mỗi khoản có Đã trả → Còn nợ.
- **Hoá đơn** (`#hd`): nhập hoá đơn theo đơn vị (số tiền sau thuế) và tiền đã chuyển; tiền chuyển trừ dần vào hoá đơn cũ nhất trước.
- **Thời hạn trả**: "Cần trả trước ngày…" hoặc "Có thể trả sau ngày…" — đặt ở công trình (khoán), từng khoản chi phí, từng hoá đơn.
- **Tra công nợ** (`#no`): nhập số ngày tới, xem các khoản đến hạn theo từng người / đơn vị, kèm tổng.
- **Báo cáo** (`#bc`): xem trong máy, ô tìm kiếm lọc nhanh các dòng; nút Xuất Excel.
- **Gộp công việc**: trong trang công trình, gộp các dòng cùng đội trưởng, cùng đơn giá, cùng đơn vị (dòng cũ vào thùng rác, ghi chú "Gộp từ…").
- **Tra khối lượng** (`#kl`): cộng dồn khối lượng theo tên công việc + đơn vị + đơn giá, theo công trình hoặc toàn bộ.
- Excel xuất thêm các sheet: Chi phi chung, Hoa don, Chuyen tien HD, Cong no, Khoi luong (chỉ để xem, không đọc khi nhập lại).

## Bản 1.6.0
- Nhập Excel cho **Chi phí chung**, **Hoá đơn**, **Chuyển tiền HĐ** (file mẫu và file báo cáo xuất ra đều nhập lại được; dòng STT La Mã là loại chi phí / tên đơn vị; cột Mã ẩn để cập nhật đúng dòng; Kiểu hạn "Trả trước"/"Trả sau" + Ngày hạn).
- Hỏi giọng nói: lương, chi phí chung, hoá đơn từng đơn vị, công nợ trong N ngày tới, khoản quá hạn.
- File Excel: font mặc định Times New Roman, kẻ ô, bỏ lưới nền, cố định dòng tiêu đề, in A4 ngang vừa 1 trang bề rộng, lặp tiêu đề mỗi trang, đánh số trang, khối ký tên (Người lập biểu, Kế toán, Giám đốc) ở các bảng tổng hợp.
