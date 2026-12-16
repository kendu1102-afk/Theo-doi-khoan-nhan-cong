# Theo dõi khoán nhân công

Ứng dụng chạy trên điện thoại để theo dõi tiền giao khoán nhân công theo **công trình** và **đội trưởng**, ghi **tạm ứng**, tính **còn phải trả**, có **hỏi bằng giọng nói tiếng Việt**.

## Cài lên điện thoại
1. Mở link ứng dụng bằng **Chrome** (Android) hoặc **Safari** (iPhone).
2. Android: menu ⋮ → *Thêm vào màn hình chính*. iPhone: nút Chia sẻ → *Thêm vào MH chính*.
3. Mở từ biểu tượng **KNC** như một ứng dụng bình thường, dùng được cả khi mất mạng (riêng nhận giọng nói cần có mạng).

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

## Mẫu file Excel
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
Dữ liệu lưu **trên chính điện thoại** (không gửi lên máy chủ nào). Xoá dữ liệu trình duyệt hoặc đổi máy sẽ mất, nên **sao lưu hằng tuần** (Tab Thêm → Sao lưu) và gửi file qua Zalo/Email để cất giữ. Mỗi điện thoại có dữ liệu riêng, không tự đồng bộ giữa các máy.

## Kỹ thuật
HTML/CSS/JS thuần, không cần cài đặt hay build. Đọc/ghi Excel bằng SheetJS (`lib/`). Giọng nói dùng Web Speech API (`vi-VN`). `sw.js` cho phép chạy khi mất mạng. Khi sửa code, tăng `VERSION` trong `sw.js` để điện thoại nhận bản mới.
