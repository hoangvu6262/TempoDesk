# Project Calendar — FullCalendar và điều hướng ngày

## Phạm vi

Nâng cấp tab Calendar hiện có bằng FullCalendar React. Dùng lại API phiên làm việc, form tạo/sửa, Task Preview và bộ lọc Mine/Team của SCRUM-51. Bố cục lấy cảm hứng từ ảnh tham khảo và dùng màu sắc, khoảng cách, nút, Select và popover của TempoDesk. Kéo task từ Work Pool, kéo dời và resize phiên thuộc SCRUM-54.

## Lịch chính và điều hướng

- Mặc định hiển thị Tuần với trục giờ dọc và ngày theo cột. Hỗ trợ Ngày, 3 ngày, Tuần, Tháng và Danh sách. Dùng các plugin chuẩn của FullCalendar. Today đưa lịch về ngày hiện tại theo múi giờ trình duyệt và giữ chế độ đang chọn. Trước/Sau điều hướng theo đơn vị của chế độ hiện tại.
- Lịch tháng nhỏ bên phải dùng để nhảy ngày. Bấm nhãn khoảng ngày trên toolbar mở popover hai tháng liên tiếp, xếp dọc khi màn hình hẹp. Dùng Select chung để đổi tháng/năm và nút mũi tên để dịch tháng. Đánh dấu hôm nay và khoảng đang hiển thị. Chọn một ngày cập nhật lịch chính và đóng popover. Phần chọn ngày có thể dùng bằng bàn phím, Escape đóng popover và trả focus về nút mở.
- Lấy khoảng ngày hiển thị từ FullCalendar để truy vấn API, loại trừ mốc kết thúc và giữ giới hạn 90 ngày. Bỏ phản hồi cũ khi đổi khoảng hoặc project. Lịch tháng nhỏ và popover dùng cùng ngày đang được chọn, không tải thêm dữ liệu phiên riêng. Lỗi tải hiển thị retry và giữ điều hướng.

## Phiên làm việc

- Với người có quyền, chọn ô giờ hoặc một khoảng giờ để điền sẵn form. Bấm ô ngày ở chế độ Tháng điền ngày đã chọn và giờ mặc định. Giữ nút New work session làm đường vào bằng bàn phím. Viewer xem được lịch và mở task.
- Mở form sửa từ phiên đã có, giữ liên kết mở Task Preview. Dùng lại `If-Match`, cảnh báo chồng giờ, giữ bản nháp khi lỗi, và quy trình tải lại khi xung đột. Dời giờ qua form giữ nguyên deadline và estimate của task.

## Nghiệm thu

- Kiểm tra chuyển đủ năm chế độ, Today giữ chế độ, đổi tháng/năm trong popover, chọn ngày đồng bộ lịch chính, và điều hướng qua biên năm. Kiểm tra ngày hiện tại, khoảng được tô sáng và tương tác bàn phím.
- Kiểm tra tạo từ ô giờ, chọn một khoảng, tạo từ ô ngày, sửa phiên, trùng giờ, xung đột và quyền Viewer. Kiểm tra Mine/Team, phiên qua nửa đêm, DST và điều hướng nhanh giữa hai khoảng tải.
- Chạy lint, build và các ca Calendar cùng hồi quy Task Preview trong Playwright.
