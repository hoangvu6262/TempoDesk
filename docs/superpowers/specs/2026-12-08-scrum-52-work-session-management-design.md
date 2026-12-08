# SCRUM-52 — Quản lý phiên làm việc và nhiều người được gán

## Phạm vi

Hoàn thiện dữ liệu và API phiên làm việc cấp project. Tích hợp chọn nhiều người, estimate, trạng thái, Duplicate và Remove from calendar vào form SCRUM-51. Giao diện tiếp tục dùng FullCalendar, Appearance và các thành phần dùng chung của TempoDesk. Bộ lọc nhiều thành viên trên giao diện thuộc SCRUM-53. Kéo task, kéo dời và resize trên lưới thuộc SCRUM-54.

## Dữ liệu và migration

- Tạo `session_assignees` với khóa chính `(session_id, user_id)`. Khóa ngoại đến phiên và tài khoản. Xóa phiên dọn các liên kết của phiên. Backfill từ `work_sessions.assigned_user_id`, rồi bỏ cột cũ trong cùng migration. Giữ nguyên ID, người được gán, khoảng giờ và `row_version` của các phiên đã có. Assignment lịch sử được giữ lại kể cả khi người đó đã rời workspace.
- Thêm estimate phút tùy chọn, phải lớn hơn 0 khi có giá trị. Trạng thái của phiên gồm `planned`, `completed` và `cancelled`, với `planned` là mặc định cho phiên mới và dữ liệu cũ. Các trạng thái độc lập với task. Lưu UTC cho thời gian phiên và giữ khóa phạm vi workspace/project/task hiện có.
- Ghi dấu vết sao chép với ID phiên nguồn, ID phiên mới, người thao tác và UTC timestamp trong cùng transaction. Phiên sao chép có ID và version mới.

## API và quyền

- Tạo và sửa nhận `assignedUserIds`, `estimatedMinutes`, `status` và khoảng giờ. Yêu cầu ít nhất một người, loại trùng ID và kiểm tra tất cả người được gán đang hoạt động trong workspace trước khi ghi. Cập nhật phiên và danh sách gán trong cùng transaction. Viewer chỉ đọc. Owner/Admin/Member thao tác theo quyền `ManageTasks` hiện có.
- API danh sách nhận nhiều `memberIds` tùy chọn và trả phiên nếu có bất kỳ người được gán nào khớp. Dùng điều kiện tồn tại trên bảng liên kết để mỗi phiên chỉ xuất hiện một lần. Giữ khoảng truy vấn tối đa 90 ngày và quy tắc giao khoảng `[from, to)`. Response trả tất cả người được gán của từng phiên.
- `PUT .../work-sessions/{sessionId}` dùng `If-Match` cho mọi chỉnh sửa, bao gồm dời giờ và đổi thời lượng. Phiên sửa vẫn liên kết task ban đầu. Nếu version cũ, trả `409` và version hiện tại.
- `POST .../work-sessions/{sessionId}/copy` dùng `If-Match` của phiên nguồn và nhận dữ liệu của phiên mới. Mặc định trên form là cùng task và người được gán, khoảng giờ có thể chỉnh trước khi lưu, trạng thái bản sao bắt đầu `planned`. Chỉ tạo bản sao sau lần xác nhận lưu.
- `DELETE .../work-sessions/{sessionId}` dùng `If-Match` và trả `204` khi xóa thành công. Xóa một phiên giữ nguyên task, deadline, estimate của task và mọi phiên khác. Dùng version và khóa ghi hiện có để xử lý các thao tác đồng thời.

## Giao diện

- Dùng mẫu chọn assignee nhiều người hiện có của task và các field chung. Hiển thị nhiều người trên event và form. Bộ lọc Mine khớp nếu tài khoản hiện tại là một trong các assignee. Cảnh báo trùng giờ nếu phiên giao thời gian với bất kỳ người nào trong draft.
- Form sửa có Duplicate và Remove from calendar. Duplicate mở draft mới để xác nhận ngày giờ và assignee. Remove from calendar mở xác nhận cho riêng phiên hiện tại. Thành công thì tải lại khoảng đang xem. Khi lỗi hoặc `409`, giữ draft và không làm biến mất phiên trên lịch.

## Nghiệm thu

- Kiểm thử migration PostgreSQL từ schema SCRUM-50 với phiên đã có. Xác nhận mất cột cũ nhưng giữ liên kết và các trường của phiên.
- Kiểm thử tạo, sửa người được gán, dời giờ, resize qua API, sao chép với audit và xóa một phiên. Bao phủ Viewer, thành viên đã rời workspace, truy cập chéo project/workspace, version cũ và danh sách nhiều bộ lọc không nhân bản kết quả.
- Kiểm thử trình duyệt chọn nhiều người, Mine/Team, Duplicate, xác nhận xóa, xung đột và mở Task Preview. Chạy suite backend, build/lint frontend và các ca Calendar liên quan.
