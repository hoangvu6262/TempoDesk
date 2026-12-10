# SCRUM-53 — Chế độ xem và bộ lọc thành viên

## Phạm vi

Hoàn thiện Calendar cấp project với bộ lọc nhiều thành viên, hai chế độ màu và danh sách task chưa lên lịch. Giữ FullCalendar, Day, 3 days, Week, Month, List, điều hướng ngày và cách chia cột cho các phiên trùng giờ. Kéo thả và resize thuộc SCRUM-54.

## Bộ lọc và màu

- Giữ Team và Mine, thêm chế độ chọn nhiều thành viên. Tái sử dụng phần tìm kiếm, checkbox và avatar của bộ chọn assignee dùng trong Task Preview và Work Session. Chế độ lọc dùng nhãn riêng phù hợp với Calendar.
- Team gửi truy vấn theo khoảng ngày của view. Mine gửi thêm ID tài khoản hiện tại. Chế độ nhiều thành viên dùng tham số `memberIds` hiện có. Phiên khớp bất kỳ người đã chọn nào xuất hiện đúng một lần. Xóa lựa chọn cuối cùng đưa bộ lọc về Team. Giữ bộ lọc khi đổi ngày hoặc view, và đặt lại khi chuyển project.
- Chế độ màu mặc định là theo thành viên. Dùng ID assignee nhỏ nhất theo thứ tự chuỗi làm khóa màu ổn định cho phiên có nhiều người, đồng thời vẫn hiển thị các avatar. Chế độ theo project dùng ID project làm khóa màu. Cả hai dùng bảng màu Calendar hiện có và giữ độ tương phản với chữ.
- Lỗi tải thành viên hoặc phiên hiển thị thông báo và nút thử lại. Trạng thái rỗng của lịch phản ánh bộ lọc đang dùng.

## Danh sách task chưa lên lịch

- Backend truy vấn task đang hoạt động trong project qua quyền đọc hiện có, với điều kiện task không có bản ghi work session nào. Kiểm tra trên toàn bộ lịch của project, độc lập với khoảng ngày và bộ lọc thành viên. Dùng dữ liệu phiên hiện có.
- Đặt danh sách dưới mini calendar, có trạng thái tải, rỗng và lỗi kèm nút thử lại. Tên hoặc mã task mở Task Preview theo điều hướng sẵn có.
- Với người có quyền quản lý task, thao tác lên lịch mở Work Session Dialog với task đã chọn sẵn và vẫn cho chỉnh giờ, người được gán. Viewer có thể duyệt danh sách và mở Task Preview.
- Sau khi tạo hoặc xóa phiên thành công, làm mới dữ liệu lịch và danh sách. Task biến mất khi có phiên đầu tiên và xuất hiện lại khi xóa phiên cuối.

## Phạm vi dữ liệu và nghiệm thu

- Truy vấn phiên và task cùng giới hạn theo workspace và project được cấp quyền. Calendar của Team chỉ đọc dữ liệu trong Team workspace tương ứng. Phiên Personal chỉ hiển thị trong Personal workspace.
- Kiểm thử API cho phiên khớp nhiều thành viên, truy cập chéo project và workspace, và danh sách chưa lên lịch khi task có phiên ngoài tuần đang xem hoặc vừa mất phiên cuối.
- Kiểm thử trình duyệt đổi view và ngày với bộ lọc đang áp dụng, đổi chế độ màu, mở Task Preview, lên lịch qua form và cập nhật danh sách sau thao tác. Kiểm tra Viewer dùng được bộ lọc và các thao tác đọc, đồng thời không có thao tác tạo hoặc sửa phiên. Giữ thao tác bàn phím cho bộ lọc, danh sách và form.
