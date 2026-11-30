# SCRUM-44 — Board theo sprint và backlog

Board của mỗi project cho phép xem Backlog, sprint đang active hoặc một sprint cụ thể. Người dùng có quyền sửa có thể tạo và kéo thả task trong phạm vi đang xem. Sprint đã đóng hiển thị dữ liệu tại thời điểm đóng.

## Chọn phạm vi

- Bộ chọn có **Active sprint**, **Backlog** và từng sprint của project, gồm cả draft và sprint đã đóng. Khi mở Board lần đầu, chọn Active sprint nếu project có sprint active, nếu chưa có thì mở Backlog.
- Ghi phạm vi vào URL để reload hoặc chia sẻ link vẫn mở đúng Board. Lựa chọn **Active sprint** trỏ tới sprint đang active tại thời điểm tải. Nếu sprint được chọn không còn tồn tại hoặc project không còn sprint active, dùng mặc định hợp lệ của project. Điều hướng sang project hoặc workspace khác dùng mặc định của đích.
- Với một sprint cụ thể, hiển thị tên, goal, ngày bắt đầu, ngày kết thúc và trạng thái. Hiển thị tên sprint thực tế khi dùng lựa chọn Active sprint.
- Backlog chỉ hiện task có `sprintId` bằng null. Board của sprint draft hoặc active chỉ hiện task có `sprintId` trùng với sprint đó, kể cả khi nhóm subtask theo parent. Tạo task từ Board hoặc từ một cột dùng phạm vi đang xem và status đã chọn. Subtask tiếp tục kế thừa sprint của parent.

## Dữ liệu và kéo thả

- Dùng các API hiện có để tải task, sprint và status của project. Cột và bộ lọc status của Board đang làm việc lấy từ cấu hình status hiện hành. Chỉ tính kết quả tìm kiếm, bộ lọc và đích kéo thả từ task trong phạm vi đang xem.
- Tải lại cấu hình khi đổi phạm vi, sau khi sửa cấu hình cột và khi đổi workspace hoặc project. Bỏ các status hoặc người được giao đã chọn nếu chúng không còn trong các lựa chọn hợp lệ. Giữ các bộ lọc còn hợp lệ khi đổi sprint trong cùng project. Bỏ kết quả tải muộn từ phạm vi đã rời.
- Giữ luồng kéo thả bằng chuột, bàn phím và cảm ứng. Gửi status ID, task đứng sau vị trí thả nếu có, và row version của task qua `If-Match` bằng API cập nhật task hiện có. Server chỉ tính và cân lại thứ tự trong cùng project, cùng status đích và cùng sprint hoặc Backlog với task đang kéo. Từ chối task làm mốc nếu khác phạm vi. Thao tác này giữ nguyên sprint của task.
- Sau khi lưu, tải lại dữ liệu từ server. Khi lưu lỗi, hiển thị toast lỗi và tải lại Board. Với `409`, dùng toast cảnh báo dữ liệu đã thay đổi rồi tải lại task, sprint và status. Server giữ kiểm tra quyền và row version, đồng thời từ chối kéo thả với task còn thuộc sprint đã đóng.
- Viewer có thể xem, tìm kiếm và lọc. Các thao tác tạo, sửa task, kéo thả và thay đổi cột tuân theo quyền hiện tại.

## Sprint đã đóng

- Dùng endpoint snapshot của sprint. Card, chi tiết task và cột lịch sử dùng nội dung cùng status ID, tên, loại và màu đã lưu. Task đã chuyển sang sprint khác hoặc Backlog vẫn xuất hiện trong snapshot của sprint cũ. Đổi tên hoặc xóa status hiện tại không làm đổi dữ liệu lịch sử.
- Dùng thứ tự các bản ghi trong snapshot. Tiếp tục đọc được các snapshot đã có. Với snapshot mới, ghi thứ tự card theo thứ tự Board tại lúc đóng.
- Cho phép tìm theo key hoặc title và lọc theo các trường đã lưu trong snapshot. Mở chi tiết lịch sử từ chính Board đó. Board lịch sử có chế độ chỉ đọc và dùng các trường của snapshot cho phần chi tiết.

## Mở task tại chỗ

- Khi bấm task từ Board, Backlog, Summary, Calendar, Timeline hoặc My Work, mở Task Preview trên trang nguồn. Giữ tab, phạm vi sprint, tìm kiếm, bộ lọc và vị trí cuộn trong lúc preview mở và khi đóng.
- Dùng lại giao diện và thao tác của Task Preview hiện tại cho task live. Kết quả chỉnh sửa cập nhật dữ liệu trên trang nguồn. Mở parent hoặc subtask từ preview cũng giữ nguyên trang nguồn.
- Giữ đường dẫn task trực tiếp hiện có để các link đã chia sẻ tiếp tục mở được. Với preview mở tại chỗ, Back của trình duyệt đóng preview và quay về đúng trang nguồn. Kiểm tra quyền truy cập task theo workspace và project, kể cả khi mở từ My Work.

## Kiểm thử và nghiệm thu

- E2E tạo project, tạo task, đưa task vào sprint, xác nhận Backlog và các sprint hiển thị đúng task, kéo task đổi cột và thứ tự, rồi reload để xác nhận phạm vi, status, thứ tự và sprint. Đóng sprint và kiểm tra snapshot chỉ đọc, gồm task đã được chuyển đi và status đã bị đổi hoặc xóa khỏi Board hiện tại.
- Kiểm tra lỗi lưu, `409` khi kéo, quyền Viewer và điều hướng qua hai workspace/project. Xác nhận không còn filter status đã bị xóa, dữ liệu tải muộn không hiện trên Board mới, và đổi phạm vi không gửi thao tác sang sprint khác.
- Kiểm tra mở và đóng Task Preview từ các trang nguồn, giữ nguyên ngữ cảnh, cập nhật trang sau khi sửa, và mở trực tiếp link task hiện có.
- Kiểm thử tích hợp PostgreSQL cho thứ tự theo sprint/backlog, task làm mốc sai phạm vi, row version cũ, chặn kéo task thuộc sprint đã đóng và quyền Viewer.
