# TempoDesk Sprint 5 · Calendar Planning và Work Sessions

**Mục tiêu** — Người dùng lập lịch cho task, chia một task thành nhiều phiên làm việc và xem lịch cá nhân hoặc lịch nhóm.

**Trạng thái** — Planned. Sprint 5 gồm SCRUM-50 đến SCRUM-55. Sprint 6 bắt đầu ở SCRUM-56 theo danh mục ticket tổng.

**Căn cứ** — [Sprint 4](./sprint-04-tickets.md) · [Danh mục ticket MVP](./mvp-remaining-tickets.md) · [Roadmap MVP-R3](../roadmap/tempo-desk-sprints.md#7-mvp-r3--calendar-đầy-đủ-và-concurrent-time-tracking)

## Phạm vi và thứ tự

Sprint 5 triển khai Calendar Planning của MVP-R3. Đồng bộ lịch giữa các trình duyệt và nghiệm thu realtime thuộc SCRUM-64 ở Sprint 6, sau khi có SignalR. Timer, ghi giờ thực tế và nghiệm thu chung Calendar/Timer nằm ở Sprint 7. Việc đổi URL Task Preview sang mã như `TP-1` được để lại cho một thay đổi riêng.

1. **SCRUM-50–51** — Hoàn thành schema, API và luồng tạo/sửa phiên trên lịch tuần và danh sách.
2. **SCRUM-52–54** — Mở rộng nhiều người trên một phiên, đủ bốn chế độ xem và kéo thả.
3. **SCRUM-55** — Kiểm tra PostgreSQL, phân quyền, xung đột khi lưu và tính nhất quán sau khi tải lại.

### Đưa công việc vào Jira

- Tìm issue theo tên và phạm vi. Nếu đã có issue phù hợp, dùng lại mã hiện có và đưa issue vào Sprint 5.
- Tạo các issue còn thiếu theo thứ tự SCRUM-50 đến SCRUM-55. Jira tự cấp mã, nên đối chiếu issue hiện có trước khi tạo để tránh trùng phạm vi.

## Quy tắc chung

- Một task có thể có nhiều phiên. Giờ bắt đầu và kết thúc được lưu dưới dạng UTC; kết thúc phải sau bắt đầu. Calendar hiển thị múi giờ đang dùng và truy vấn tối đa 90 ngày mỗi lần.
- Phiên kế hoạch được phép chồng giờ. Lịch hiển thị các phiên chồng nhau và cảnh báo khi phù hợp. Đổi lịch giữ nguyên deadline và estimate của task. Thời gian lên lịch được hiển thị riêng với giờ thực tế.
- Owner/Admin/Member thao tác theo quyền quản lý task hiện có. Viewer chỉ đọc. API kiểm tra workspace, project, task và thành viên đang hoạt động của mỗi phiên.
- Lịch nhóm chỉ hiển thị các phiên trong phạm vi thành viên và workspace được phép. Phiên thuộc Personal không xuất hiện trên Team calendar.

## SCRUM-50 — Schema, API và truy vấn phiên làm việc

**Loại** Story · **Ưu tiên** P0 · **Phụ thuộc** SCRUM-39, SCRUM-45.

- Thêm `work_sessions` liên kết workspace/project/task, người được gán, người tạo, giờ bắt đầu/kết thúc, timestamps và `row_version`. Bản nền gán một thành viên đang hoạt động cho mỗi phiên.
- Cung cấp API tạo, sửa và truy vấn theo khoảng ngày. Xác thực khoảng thời gian và quyền trước khi ghi. Dùng version để phát hiện yêu cầu sửa dựa trên dữ liệu cũ.
- **Nghiệm thu** — Tạo được hai phiên cho cùng một task. Query trả đúng các phiên giao với khoảng chọn. Sửa phiên giữ nguyên deadline và estimate của task. Từ chối task hoặc thành viên nằm ngoài workspace.

## SCRUM-51 — Lịch tuần, danh sách và form tạo/sửa

**Loại** Story · **Ưu tiên** P0 · **Phụ thuộc** SCRUM-50.

- Xây dựng lịch tuần và chế độ danh sách. Form chọn task, người được gán, giờ bắt đầu/kết thúc; có bộ lọc Tôi/Cả nhóm và hiển thị múi giờ.
- Giữ dữ liệu form khi lưu lỗi, hiển thị cảnh báo chồng giờ và cho tải lại dữ liệu nếu xảy ra xung đột.
- **Nghiệm thu** — Tạo hai phiên sáng/chiều, sửa giờ bằng form, tải lại và xác nhận lịch cùng bộ lọc hiển thị đúng.

## SCRUM-52 — Nhiều người trên một phiên và API Calendar đầy đủ

**Loại** Story · **Ưu tiên** P0 · **Phụ thuộc** SCRUM-50.

- Thêm `session_assignees`, chuyển dữ liệu người được gán từ bản nền sang bảng liên kết và cập nhật các nơi sử dụng. Mỗi người được gán phải là thành viên đang hoạt động của workspace.
- Hoàn thiện API tạo, dời, đổi thời lượng, sao chép, xóa và truy vấn theo khoảng ngày/danh sách thành viên. Lưu estimate, trạng thái và version của phiên. Sao chép tạo phiên với ID và dấu vết audit riêng.
- **Nghiệm thu** — Nâng cấp dữ liệu cũ giữ đúng assignment. Một phiên gán được nhiều người và chỉ xuất hiện một lần trong kết quả khi nhiều người cùng khớp bộ lọc.

## SCRUM-53 — Chế độ xem và bộ lọc thành viên

**Loại** Story · **Ưu tiên** P0 · **Phụ thuộc** SCRUM-51, SCRUM-52.

- Hoàn thiện Day/Week/Month/List, danh sách task chưa lên lịch, bộ lọc Tôi/Cả nhóm/Nhiều thành viên và màu theo thành viên hoặc project.
- Hiển thị các phiên chồng giờ cạnh nhau ở chế độ xem theo giờ. Giữ form và thao tác bàn phím để tạo hoặc chỉnh phiên.
- **Nghiệm thu** — Các chế độ xem thể hiện đúng lịch và bộ lọc. Phiên Personal chỉ xuất hiện trong phạm vi cá nhân. Viewer xem được lịch mà không có thao tác chỉnh sửa.

## SCRUM-54 — Kéo thả và đổi thời lượng

**Loại** Story · **Ưu tiên** P0 · **Phụ thuộc** SCRUM-52, SCRUM-53.

- Kéo task vào lịch để tạo phiên. Kéo phiên để đổi ngày/giờ, resize để đổi thời lượng và hỗ trợ sao chép. Nếu server từ chối, khôi phục thay đổi tạm trên giao diện và tải lại dữ liệu.
- Xử lý phiên qua nửa đêm, giờ local bị thiếu hoặc lặp khi đổi DST, và hai thao tác cùng dựa trên một version. Phần đồng bộ giữa các phiên trình duyệt được theo dõi ở Sprint 6.
- **Nghiệm thu** — Kéo, dời, resize và sao chép đều lưu đúng sau reload. Yêu cầu dùng version cũ nhận lỗi xung đột và giữ dữ liệu mới hơn.

## SCRUM-55 — Nghiệm thu Calendar

**Loại** Task · **Ưu tiên** P0 · **Phụ thuộc** SCRUM-50–54.

- Test API và PostgreSQL cho database sạch và nâng cấp, quyền Viewer, truy cập cross-workspace, thành viên bị thu hồi quyền, version cũ, request trùng và giới hạn truy vấn.
- E2E đi từ task chưa lên lịch đến tạo nhiều phiên, dời, resize, copy, xóa, lọc nhiều người và reload. Kiểm tra phiên chồng giờ và DST.
- **Nghiệm thu** — CI backend/frontend/browser đạt trên commit nghiệm thu. Ghi lại kết quả migration và đo truy vấn lịch trong PR nghiệm thu. Nghiệm thu đồng bộ giữa hai trình duyệt ở Sprint 6.

## Tiêu chí đóng Sprint 5

- Demo một task có hai phiên làm việc, trong đó một phiên gán nhiều người. Calendar hiển thị đúng phiên trùng giờ và lịch theo bộ lọc cá nhân/nhóm.
- Dời hoặc sao chép phiên rồi xác nhận deadline và estimate của task giữ nguyên. Kiểm tra dữ liệu sau reload.
- Xác nhận phân quyền ở API, dữ liệu cũ sau nâng cấp và kết quả [kiểm thử trình duyệt](../../client/web/README.md#sprint-3-browser-tests). Đính kèm kết quả CI và các ca nghiệm thu trong PR.
