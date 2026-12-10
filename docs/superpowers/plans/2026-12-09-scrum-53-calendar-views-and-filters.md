# SCRUM-53 Calendar Views and Filters Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans for inline execution or superpowers:subagent-driven-development for delegated execution. Track steps using the checkboxes below.

**Goal:** Hoàn thiện Calendar với bộ lọc nhiều thành viên, chế độ màu và danh sách task chưa lên lịch.

**Architecture:** Giữ truy vấn phiên theo khoảng ngày đang xem. Backend cung cấp danh sách ID task chưa lên lịch theo phạm vi project. Frontend ghép ID với dữ liệu task đã có và dùng lại Task Preview, AssigneeSelect và Work Session Dialog.

**Tech Stack:** ASP.NET Core, EF Core, React, TypeScript, FullCalendar, Playwright.

## Ràng buộc

- Giữ Day, 3 days, Week, Month, List, điều hướng ngày, hiển thị phiên trùng giờ cạnh nhau và thao tác bằng bàn phím.
- Giữ phạm vi Personal/Team theo workspace. Viewer được đọc và lọc. Kéo thả và resize thuộc SCRUM-54.
- Thiết kế đã duyệt tại `docs/superpowers/specs/2026-12-09-scrum-53-calendar-views-and-filters-design.md`.

### Task 1 — Đọc danh sách task chưa lên lịch

**Files**

- `server/src/TempoDesk.Application/WorkItems/IWorkSessionService.cs`
- `server/src/TempoDesk.Infrastructure/WorkItems/WorkSessionService.cs`
- `server/src/TempoDesk.Api/Features/WorkItems/WorkSessionsController.cs`
- `server/tests/TempoDesk.Tests/WorkItems/WorkSessionTests.cs`

**Contract:** `GET .../work-sessions/unscheduled-task-ids` trả `Guid[]`; service `ListUnscheduledTaskIdsAsync(Guid actor, Guid workspace, Guid project, CancellationToken cancellationToken)` trả `WorkItemResult<IReadOnlyList<Guid>>`.

- [ ] Viết test tạo hai task trong project, lên lịch một task ở tuần khác và xác nhận kết quả chỉ có task còn lại. Xóa phiên và xác nhận cả hai ID xuất hiện. Bao phủ viewer, project khác, workspace khác và task archive.
- [ ] Chạy `dotnet test server/TempoDesk.sln --filter FullyQualifiedName~WorkSessionTests` và xác nhận ca mới thất bại trước khi triển khai.
- [ ] Dùng cùng kiểm tra quyền đọc và phạm vi project như API danh sách phiên. Dùng truy vấn task đang hoạt động của service và điều kiện `!Any` trên work sessions cùng workspace/project/task. Chiếu trực tiếp sang ID. Dùng quy ước response lỗi của controller hiện có.
- [ ] Chạy lại bộ WorkSessionTests và xác nhận tất cả ca đạt.

### Task 2 — Bộ lọc và màu Calendar

**Files**

- `client/web/src/features/projects/components/ProjectCalendar.tsx`
- `client/web/src/features/tasks/components/AssigneeSelect.tsx`
- `client/web/e2e/project-calendar.spec.ts`

- [ ] Mở rộng fixture Calendar để có phiên gán hai người, một phiên riêng và một người không khớp. Chọn hai người rồi kiểm tra request có các `memberIds`, phiên khớp hiển thị một lần, đổi view vẫn gửi cùng bộ lọc và xóa người cuối quay về Team. Thêm ca đổi chế độ màu và kiểm tra Viewer dùng được bộ lọc.
- [ ] Giữ nhánh Team gửi danh sách ID rỗng và Mine gửi ID tài khoản hiện tại. Với Members, dùng danh sách ID được chọn. Chuyển vào trình chọn trước khi gửi filter mới và về Team khi xóa lựa chọn cuối. Reset state theo project, giữ state khi đổi ngày hoặc view.
- [ ] Bổ sung nhãn tùy chọn cho AssigneeSelect và action xóa lựa chọn, giữ mặc định hiện tại cho Task Preview và form. Tái sử dụng tìm kiếm, avatar, checkbox và cơ chế retry tải thành viên.
- [ ] Tạo lựa chọn màu bằng Select hiện có. Tính màu theo ID assignee nhỏ nhất ở chế độ Member, ID project ở chế độ Project, dùng `sessionColor` và giữ các avatar.
- [ ] Từ `client/web`, chạy `npm run test:e2e -- project-calendar.spec.ts` và xác nhận lọc, chế độ màu và các ca điều hướng cũ đạt.

### Task 3 — Sidebar và luồng lên lịch

**Files**

- `client/web/src/api/work-session-api.ts`
- `client/web/src/features/projects/components/ProjectCalendar.tsx`
- `client/web/src/features/projects/components/ProjectCalendar.scss`
- `client/web/src/features/projects/components/WorkSessionDialog.tsx`
- `client/web/e2e/project-calendar.spec.ts`

- [ ] Mock endpoint cho một task chưa lên lịch. Kiểm tra click mở Task Preview, nút lên lịch mở form với task chọn sẵn, sau khi lưu task biến mất và sau khi xóa phiên cuối task trở lại. Kiểm tra lỗi sidebar có thể retry và Viewer đọc được danh sách.
- [ ] Thêm `listUnscheduledTaskIds(): Promise<string[]>` vào work-session API theo cùng project base URL. Tải sidebar độc lập với ngày và bộ lọc, bỏ kết quả cũ khi chuyển project, hiển thị loading/rỗng/lỗi. Ghép ID với task theo `taskById`.
- [ ] Đặt danh sách dưới mini calendar và cuộn nội bộ khi dài. Dùng điều hướng Task Preview hiện có cho tên task. Chỉ hiển thị nút lên lịch khi có quyền. Truyền `initialTaskId?: string` tới WorkSessionDialog và khởi tạo bằng `session?.taskId ?? initialTaskId ?? ''`.
- [ ] Sau khi create hoặc delete thành công, tải lại cả khoảng đang xem và sidebar. Giữ phản hồi lỗi và draft của dialog khi thao tác không thành công.
- [ ] Chạy `dotnet test server/TempoDesk.sln` ở repo root. Từ `client/web`, chạy `npm run build`, `npm run lint` và `npm run test:e2e -- project-calendar.spec.ts`. Kiểm tra `git diff --check` trước khi báo kết quả.
