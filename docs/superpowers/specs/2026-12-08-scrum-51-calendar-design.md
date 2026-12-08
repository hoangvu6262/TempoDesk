# SCRUM-51 — Lịch tuần và form phiên làm việc

## Phạm vi

Tab Calendar hiện có của project hiển thị các phiên làm việc từ SCRUM-50. Người dùng có thể chuyển giữa lịch tuần và danh sách, lọc Tôi/Cả nhóm và tạo hoặc sửa phiên bằng form. Summary và Timeline giữ vai trò hiện tại. Timeline tiếp tục hiển thị ngày bắt đầu và hạn của task. Chế độ ngày/tháng, nhiều người trên một phiên, kéo thả và đồng bộ realtime thuộc các ticket sau.

## Giao diện và thành phần dùng chung

- Giữ route Calendar, shell của project và cách mở Task Preview từ liên kết có mã task. Thanh điều khiển có tuần trước, tuần sau, hôm nay, Week/List, bộ lọc Tôi/Cả nhóm và tên múi giờ đang dùng.
- Week hiển thị bảy ngày từ thứ Hai, nhóm phiên theo ngày và giờ địa phương. Phiên qua nửa đêm xuất hiện ở mỗi ngày mà nó giao. List hiển thị mỗi phiên một lần, theo giờ bắt đầu. Cả hai hiển thị task, người được gán và khoảng giờ. Dùng chung dữ liệu, bộ lọc và trạng thái tải.
- Dùng `Button`, `IconButton`, `FormField`, `Input`, `Select`, `SearchSelect`, `Alert` và `Skeleton` từ UI kit theo nhu cầu. Dialog dùng mẫu Base UI và token hiện có. Dùng `SearchSelect` cho task và `Select` cho thành viên. Giữ cách hiển thị label, focus, lỗi và nút lưu giống các form project. Ở màn hình hẹp, List vẫn đọc và thao tác được bằng bàn phím.
- Form có bốn trường và có thể dùng state cục bộ theo mẫu form project hiện có. Frontend hiện chưa khai báo React Hook Form hay Zod. Chọn giữ cách làm hiện tại cho SCRUM-51 để giới hạn thay đổi trong Calendar. Các component UI dùng được nếu nhóm quyết định chuẩn hóa form bằng hai thư viện đó sau này.

## Dữ liệu và luồng tạo/sửa

- API client dùng Axios runtime của ứng dụng và workspace/project ID. Tải phiên bằng `GET .../work-sessions?from=...&to=...` cho tuần đang xem. Tính hai mốc nửa đêm theo lịch địa phương rồi đổi sang UTC để tuần có DST vẫn đúng. Bỏ kết quả của request cũ khi đổi tuần hoặc project.
- Dùng danh sách task của project và thành viên workspace cho nhãn hiển thị và lựa chọn form. Bộ lọc Tôi lọc theo người được gán dựa trên ID người đăng nhập. Viewer có thể xem lịch và mở task. Owner/Admin/Member được thao tác theo `canManageTasks` và kiểm tra của API.
- Form tạo yêu cầu task, một thành viên, giờ bắt đầu và kết thúc. Form sửa hiển thị task cố định vì API sửa chỉ nhận assignee và giờ. Hiển thị giờ theo múi giờ trình duyệt, gửi timestamp UTC và kiểm tra kết thúc sau bắt đầu. Nếu giờ địa phương rơi vào khoảng không tồn tại khi đổi DST, báo lỗi tại trường giờ.
- Cảnh báo khi phiên của cùng người trùng giờ với dữ liệu phiên đã tải. Hai phiên chỉ chạm đầu hoặc cuối không tính là trùng. Khi sửa, bỏ chính phiên hiện tại khỏi phép so sánh. Cảnh báo không chặn lưu và phản ánh phạm vi dữ liệu đã tải.
- Tạo bằng `POST .../tasks/{taskId}/work-sessions`, sửa bằng `PUT .../work-sessions/{sessionId}` với `If-Match` từ row version đang xem. Sau thành công, cập nhật lịch từ server. Giữ draft khi lỗi và ánh xạ lỗi API vào trường tương ứng. Nếu `409`, báo dữ liệu đã thay đổi, cho tải lại tuần và giữ draft để người dùng đối chiếu. Chỉ thử lưu lại sau khi người dùng xác nhận bản mới. Nếu phiên đã rời tuần, thông báo rằng nó không còn trong kết quả hiện tại.

## Nghiệm thu

- Playwright mở Calendar của project, tạo hai phiên sáng/chiều cho cùng task, chuyển Week/List, sửa giờ, tải lại, kiểm tra bộ lọc Tôi/Cả nhóm và mở Task Preview qua liên kết phiên. Dùng ngày cùng tuần theo đồng hồ kiểm thử để test không lệ thuộc ngày chạy.
- Kiểm tra trùng lịch, giờ không hợp lệ, lỗi lưu vẫn giữ form, xử lý `409`, và Viewer không có nút tạo/sửa. Kiểm tra ranh giới tuần và phiên qua nửa đêm.
- Ca hồi quy điều hướng Summary/Calendar/Timeline mở task từ phiên đã lên lịch khi ở Calendar và từ task có ngày ở Timeline. Chạy lint, build và các test Playwright liên quan.
