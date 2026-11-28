# TempoDesk Sprint 4 · MVP-R1

**Mục tiêu** — Hoàn thiện luồng từ backlog đến lúc đóng sprint trong một project, đồng thời cho phép tạo project từ mẫu. Một project có một board với các cột trạng thái tùy chỉnh.

**Trạng thái** — Planned. SCRUM-42 đến SCRUM-49 là mã đề xuất theo repo. Đối chiếu Jira trước khi tạo ticket hoặc cam kết phạm vi. Ước lượng điểm sau khi đội kỹ thuật rà schema, API và UI hiện có.

**Căn cứ** — [Roadmap MVP-R1](../roadmap/tempo-desk-sprints.md#5-mvp-r1--taskboard-custom-status-sprint-và-project-templates) · [Danh mục ticket MVP](./mvp-remaining-tickets.md) · [Nghiệm thu Sprint 3](./sprint-03-tickets.md) · [CI của commit đóng Sprint 3](https://github.com/hoangvu6262/TempoDesk/actions/runs/46170664748)

## Phạm vi và thứ tự

1. **SCRUM-45** — Trạng thái tùy chỉnh và migration dữ liệu hiện có.
2. **SCRUM-42** — Schema, luật nghiệp vụ và API sprint. Phụ thuộc SCRUM-45.
3. **SCRUM-43** và **SCRUM-44** — Backlog, vòng đời sprint và Board theo sprint. Cả hai phụ thuộc SCRUM-42. SCRUM-44 dùng cấu hình cột của SCRUM-45.
4. **SCRUM-46 → SCRUM-47 → SCRUM-48 → SCRUM-49** — Schema mẫu, API lưu và tạo từ mẫu, UI, rồi nghiệm thu. SCRUM-46 phụ thuộc SCRUM-45.

PR #21 đã merge vào `development` tại commit `7239004`. CI backend, frontend và browser đều đạt. Dùng lại project, task, subtask, phân quyền, My Work và các bài kiểm thử của SCRUM-38–41. Theo dõi riêng lỗi Escape có thể đóng Task Preview sau khi cập nhật nhãn. Realtime thuộc MVP-R2.

## Quy tắc chung

- **Owner/Admin** quản lý cấu hình board, vòng đời sprint và template workspace. **Member** quản lý task và phân bổ task vào sprint theo quyền hiện có. **Viewer** chỉ đọc.
- Mọi thao tác phải kiểm tra workspace và project ở API. Khóa ngoại, row version và transaction bảo vệ các thao tác thay đổi nhiều bản ghi.
- Hành vi đang có của Board, Task Preview, My Work và dữ liệu task cũ phải tiếp tục qua các bài hồi quy. UI cập nhật từ dữ liệu server sau khi lưu hoặc khi gặp xung đột.

## SCRUM-45 — Trạng thái và cột Board tùy chỉnh

**Loại** Story · **Ưu tiên** P0 · **Phụ thuộc** Nền tảng SCRUM-38–40.

### Triển khai

- Thêm `project_task_statuses` với ID ổn định, workspace/project, tên chuẩn hóa, màu, nhóm `todo`/`in_progress`/`done`, thứ tự, cờ mặc định và row version. Thêm khóa ngoại tổng hợp từ `tasks.status_id` theo workspace/project.
- Migration tạo To do, In progress và Done cho project cũ, rồi ánh xạ cả task và subtask, kể cả bản ghi soft-deleted. Kiểm tra đủ ánh xạ trước khi bật `NOT NULL` và bỏ trường status enum cũ.
- API và Board settings cho thêm, đổi tên/màu, sắp xếp, đặt mặc định và xóa. Tên trim tối đa 100 ký tự và không trùng trong project. Category được chọn khi tạo. Mỗi nhóm phải còn ít nhất một status và chỉ một status `todo` được làm mặc định.
- Khi xóa status có task, hiển thị số mục bị ảnh hưởng và yêu cầu chọn status thay thế cùng project. Chuyển mọi tham chiếu và ghi activity trong cùng transaction. Cập nhật form, filter, My Work và Summary để dùng status ID và category.

### Nghiệm thu

- Tạo Review, chuyển task vào Review, đổi tên/màu, kéo đổi thứ tự cột và tải lại. Cột và task giữ đúng vị trí.
- Tạo task nhanh dùng status mặc định. Xóa status có task giữ nguyên task/subtask và đưa chúng đến status thay thế. Có cảnh báo nếu status thay thế thuộc category khác.
- Có test migration trên dữ liệu cũ, tên trùng, xóa status cuối nhóm, thay mặc định đồng thời, cross-workspace và quyền Member/Viewer.

## SCRUM-42 — Schema và API vòng đời sprint

**Loại** Story · **Ưu tiên** P0 · **Phụ thuộc** SCRUM-45.

### Triển khai

- Thêm `project_sprints` với tên, goal, ngày kế hoạch dạng date-only, thời gian bắt đầu/kết thúc thực tế theo UTC, trạng thái `draft`/`active`/`completed` và row version. Thêm `tasks.sprint_id` nullable, trong đó null là backlog. Ràng buộc cùng workspace/project và tối đa một sprint active/project.
- API danh sách, tạo/sửa draft, bắt đầu, hoàn thành, xóa draft rỗng và chuyển task. Subtask đi theo parent. Sprint đã đóng chỉ đọc.
- Khi đóng sprint, xác định task đã xong bằng category `done`. Chuyển cây task chưa xong về backlog hoặc draft cùng project, giữ trạng thái. Chặn đóng nếu parent đã Done nhưng còn subtask chưa Done. Lưu snapshot task/status và ghi activity trong cùng transaction với việc chuyển task.

### Nghiệm thu

- Hai yêu cầu bắt đầu sprint đồng thời chỉ có một yêu cầu thành công. Yêu cầu cũ khi đóng hoặc chuyển task nhận xung đột và không làm mất dữ liệu.
- Ngày kết thúc trước ngày bắt đầu, đích khác project, xóa draft có task và thay đổi sprint đã đóng đều bị từ chối.
- Đổi tên hoặc xóa status hiện tại không thay đổi snapshot lịch sử. Kiểm thử thêm project đã archive và quyền Owner/Admin, Member, Viewer.

## SCRUM-43 — Backlog và giao diện quản lý sprint

**Loại** Story · **Ưu tiên** P0 · **Phụ thuộc** SCRUM-42.

### Triển khai

- Backlog hiển thị task chưa vào sprint và các draft sprint của project. Tạo hoặc chuyển task ở đúng ngữ cảnh.
- Dialog tạo/sửa sprint có tên, goal và thời gian. Owner/Admin có thao tác bắt đầu, hoàn thành và xóa draft hợp lệ. Member có thao tác phân bổ task. Viewer xem được dữ liệu.
- Dialog hoàn thành hiển thị số task đã xong/chưa xong, yêu cầu chọn đích cho phần chưa xong và giải thích khi còn subtask chặn đóng. Có trạng thái lưu, lỗi giới hạn quyền, validation và reload khi xung đột.

### Nghiệm thu

- Tạo draft từ Backlog, đưa task vào sprint, bắt đầu và hoàn thành bằng UI. Đích nhận đúng các task chưa xong.
- Lỗi lưu giữ nội dung nhập. Đổi project không giữ draft hay hiển thị task của project trước. Viewer xem được lịch sử sprint mà không có nút mutation.

## SCRUM-44 — Board theo sprint và backlog

**Loại** Story · **Ưu tiên** P0 · **Phụ thuộc** SCRUM-42, SCRUM-45.

### Triển khai

- Thêm lựa chọn active sprint, sprint cụ thể hoặc backlog. Hiển thị tên, goal và ngày của sprint. Cột và bộ lọc đọc status động của project.
- Kéo task giữa cột cập nhật status ID và thứ tự theo row version. Sau khi thay đổi sprint, cột bị xóa hoặc đổi project, tải lại cấu hình và bỏ lựa chọn bộ lọc không còn hợp lệ.
- Board trong sprint đã đóng hiển thị dữ liệu lịch sử ở chế độ chỉ đọc.

### Nghiệm thu

- Chuyển giữa backlog và các sprint chỉ thấy task thuộc phạm vi được chọn. Kéo task trong sprint active và tải lại vẫn giữ trạng thái, thứ tự và sprint.
- Kiểm thử lỗi lưu, xung đột khi kéo, quyền Viewer và điều hướng qua hai workspace/project. E2E đi từ tạo project đến đưa task vào sprint, kéo trạng thái, tải lại và đóng sprint.

## SCRUM-46 — Schema và ba mẫu project hệ thống

**Loại** Story · **Ưu tiên** P0 · **Phụ thuộc** SCRUM-45.

### Triển khai

- Thêm `project_templates` với metadata, schema version, workspace sở hữu, creator, row version và payload cấu hình board/task. Mẫu hệ thống có workspace null, chỉ đọc.
- Seed **Kanban đơn giản**, **Scrum theo sprint** và **Checklist công việc**. Mẫu Scrum bật backlog/sprint và để người dùng chủ động tạo sprint. Mẫu Checklist có task/subtask mẫu.
- Validate cấu trúc cột, category, một status mặc định `todo`, thứ tự, parent một cấp, label, priority, estimate và tối đa 200 task/subtask trước mutation.

### Nghiệm thu

- Ba mẫu có dữ liệu xác định và có thể preview. Payload sai category, default, parent hoặc quá giới hạn bị từ chối, kèm lỗi có thể xử lý.
- Migration chạy trên database sạch và dữ liệu cũ. Tenant khác không đọc được template workspace.

## SCRUM-47 — API lưu project thành mẫu và tạo project từ mẫu

**Loại** Story · **Ưu tiên** P0 · **Phụ thuộc** SCRUM-46.

### Triển khai

- API list/read, lưu snapshot từ project, sửa metadata, xóa mẫu và tạo project từ mẫu. Kiểm tra quyền ở workspace nguồn và workspace đích. Chỉ Owner/Admin quản lý mẫu workspace và tạo project từ mẫu.
- Clone project, cột, task/subtask và label trong một transaction. Tạo ID mới, map parent và deduplicate label ở workspace đích. Task bắt đầu ở status mặc định của project mới và thuộc backlog.
- Payload mẫu gồm cấu trúc, priority, estimate và thứ tự. Assignee, ngày, sprint cũ, bình luận, activity, thời gian và dữ liệu tích hợp thuộc project gốc.
- Gắn request ID với user và workspace. Retry cùng khóa và payload trả kết quả đã tạo. Cùng khóa nhưng payload khác nhận conflict.

### Nghiệm thu

- Dùng mẫu hệ thống và mẫu lưu từ project thật tạo được project độc lập. Chỉnh hoặc xóa mẫu không tác động project đã được tạo.
- Lỗi giữa transaction rollback toàn bộ. Hai yêu cầu cùng request ID chỉ tạo một project. Cross-workspace và role không đủ quyền bị chặn.

## SCRUM-48 — UI chọn và quản lý template

**Loại** Story · **Ưu tiên** P0 · **Phụ thuộc** SCRUM-47.

### Triển khai

- Trong luồng New project, cho chọn tạo trống hoặc chọn template. Preview hiển thị các cột và cấu trúc task sẽ được sao chép, cùng những dữ liệu sẽ cần nhập lại.
- Thêm Save as template và danh sách template workspace. Owner/Admin sửa metadata hoặc xóa mẫu workspace. Member và Viewer chỉ xem. Mẫu hệ thống ở chế độ chỉ đọc.
- Dùng request ID ổn định trong một lần tạo khi retry. Hiển thị lỗi tải mẫu, lưu và quyền truy cập, rồi điều hướng đến project mới sau khi tạo thành công.

### Nghiệm thu

- Có thể preview và tạo project từ cả ba mẫu hệ thống, lưu một project thành mẫu và dùng lại mẫu đó.
- Tạo trống vẫn hoạt động. Người không đủ quyền không có nút mutation. Retry sau lỗi mạng không tạo project trùng.

## SCRUM-49 — Nghiệm thu clone, rollback và hồi quy tạo project

**Loại** Task · **Ưu tiên** P0 · **Phụ thuộc** SCRUM-46, SCRUM-47, SCRUM-48.

### Triển khai

- Thêm test backend cho ánh xạ ID cột/parent, deduplicate label, mặc định theo category, kiểm tra workspace/role, idempotency và rollback khi ghi dở.
- Thêm E2E tạo project từ mẫu và lưu/dùng lại mẫu workspace. Xác nhận dữ liệu chỉ thuộc project gốc không xuất hiện ở project mới. Giữ bài hồi quy tạo project trống.
- Nối các ca vào CI backend và browser hiện có từ SCRUM-41.

### Nghiệm thu

- Bài kiểm thử phát hiện clone thiếu cột, sai parent, trùng project hoặc ghi một phần khi lỗi. Xóa template không làm mất dữ liệu project.
- CI chạy thành công trên commit nghiệm thu, gồm test cũ của Sprint 3 và các ca mới.

## Tiêu chí đóng Sprint 4

- Demo một project có status tùy chỉnh và một sprint hoàn chỉnh từ backlog đến snapshot sau khi đóng. Task chưa hoàn thành đi đúng đích đã chọn.
- Demo tạo project từ mẫu hệ thống và một mẫu workspace. Xác nhận dùng lại mẫu và tạo trống đều hoạt động.
- Xác nhận migration trên PostgreSQL sạch và dữ liệu Sprint 3, quyền và workspace isolation, xung đột và rollback. Lưu kết quả demo và liên kết CI trong PR nghiệm thu.
- Chạy `dotnet test server/TempoDesk.sln --configuration Release`, frontend `format:check`, `lint`, `build`, dependency audit và `test:e2e` theo hướng dẫn [chạy kiểm thử trình duyệt](../../client/web/README.md#sprint-3-browser-tests).
