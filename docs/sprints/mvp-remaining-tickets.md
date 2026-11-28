# TempoDesk — Tickets cho 6 sprint MVP đầy đủ

**Cập nhật:** 2026-11-28

Nguồn phạm vi và quy tắc chi tiết: [roadmap v4.0](../roadmap/tempo-desk-sprints.md).
SCRUM-38/39 có phần triển khai schema/API; SCRUM-40/41 được giữ cho công việc UI và
acceptance còn lại. Không khẳng định ticket cũ Done khi chưa nghiệm thu.
SCRUM-42–89 là mã đề xuất tiếp nối mã cao nhất thấy trong repository; chưa được
xác nhận/tạo trên Jira. Đối chiếu mã thực tế trước khi import hoặc commitment.

Mọi ticket mới ở trạng thái **Planned**, chưa ước lượng story points. Ưu tiên P0
trong phạm vi MVP đã chọn; không có nghĩa mọi ticket có thể làm đồng thời.
Các mã R1-01… trong bảng là mã kế hoạch cũ để đối chiếu, không dùng làm ticket mới.

## Danh sách và ánh xạ

| Sprint | Ticket SCRUM | Mã kế hoạch cũ | Công việc |
|---|---|---|---|
| MVP-R1 | SCRUM-40 | R1-01 | Đối chiếu và chốt project/task/subtask, assignment, comment, My Work hiện có |
| MVP-R1 | SCRUM-42 | R1-02 | Schema, luật nghiệp vụ và API sprint |
| MVP-R1 | SCRUM-43 | R1-03 | UI backlog, tạo/sửa sprint, bắt đầu/hoàn thành sprint |
| MVP-R1 | SCRUM-44 | R1-04 | Lọc board theo sprint/backlog; giữ kéo thả và thứ tự sau reload |
| MVP-R1 | SCRUM-41 | R1-05 | Frontend test runner, critical E2E và tích hợp CI |
| MVP-R1 | SCRUM-45 | R1-06 | Status/cột board tùy chỉnh: schema, API, UI, migration và test |
| MVP-R1 | SCRUM-46 | R2-01 | Template schema, validation và ba mẫu hệ thống |
| MVP-R1 | SCRUM-47 | R2-02 | API lưu project thành template và tạo project từ template |
| MVP-R1 | SCRUM-48 | R2-03 | UI chọn/xem trước mẫu, lưu mẫu và quản lý mẫu workspace |
| MVP-R1 | SCRUM-49 | R2-04 | Test clone, rollback, quyền và hồi quy project creation |
| MVP-R2 | SCRUM-62 | Mới v3.0 | Google sign-in và account linking |
| MVP-R2 | SCRUM-63 | Mới v3.0 | Task attachments và object storage |
| MVP-R2 | SCRUM-64 | Mới v3.0 | PostgreSQL durable jobs và Worker recovery |
| MVP-R2 | SCRUM-65 | Mới v3.0 | Inbox, reminders và notification preferences |
| MVP-R2 | SCRUM-66 | Mới v3.0 | Multi-board và ánh xạ cột/status |
| MVP-R2 | SCRUM-67 | Mới v3.0 | WIP limits, fractional ordering và bộ lọc đầy đủ |
| MVP-R2 | SCRUM-68 | Mới v3.0 | SignalR và optimistic board updates |
| MVP-R2 | SCRUM-69 | Mới v3.0 | Multi-board templates và E2E collaboration |
| MVP-R3 | SCRUM-50 | R3-01 | Work session schema/API và calendar query theo khoảng ngày |
| MVP-R3 | SCRUM-51 | R3-02 | Calendar tuần, list view và form tạo/sửa phiên |
| MVP-R3 | SCRUM-52 | R3-03 | Timer start/stop và time entry thủ công có audit |
| MVP-R3 | SCRUM-53 | R3-04 | Test timezone, concurrency, quyền và E2E lịch/timer |
| MVP-R3 | SCRUM-70 | Mới v3.0 | Multi-assignee work sessions và calendar API |
| MVP-R3 | SCRUM-71 | Mới v3.0 | Day/week/month/list và lọc thành viên |
| MVP-R3 | SCRUM-72 | Mới v3.0 | Kéo task, move/resize/copy session và realtime |
| MVP-R3 | SCRUM-73 | Mới v3.0 | Acceptance calendar trên PostgreSQL và hai browser |
| MVP-R3 | SCRUM-74 | Mới v3.0 | Logical timers, interval events và migration |
| MVP-R3 | SCRUM-75 | Mới v3.0 | Summed/union duration và manual corrections |
| MVP-R3 | SCRUM-76 | Mới v3.0 | Global multi-timer tray và realtime |
| MVP-R3 | SCRUM-77 | Mới v3.0 | Acceptance timer concurrency và quyền |
| MVP-R4 | SCRUM-78 | Mới v3.0 | Jira OAuth và vòng đời connection |
| MVP-R4 | SCRUM-79 | Mới v3.0 | Project/status/user mapping và wizard |
| MVP-R4 | SCRUM-80 | Mới v3.0 | Initial import phân trang và idempotency |
| MVP-R4 | SCRUM-81 | Mới v3.0 | Webhook ingestion, registration và renewal |
| MVP-R4 | SCRUM-82 | Mới v3.0 | Transactional outbox và app-to-Jira sync |
| MVP-R4 | SCRUM-83 | Mới v3.0 | Jira-to-app merge và chống vòng lặp |
| MVP-R4 | SCRUM-84 | Mới v3.0 | Conflict UI, retry và publish manual task |
| MVP-R4 | SCRUM-85 | Mới v3.0 | Acceptance sync và phục hồi Worker |
| MVP-R5 | SCRUM-54 | R4-01 | Query báo cáo và quy tắc metric thống nhất |
| MVP-R5 | SCRUM-55 | R4-02 | UI bộ lọc workspace/project/sprint/member/date và summary |
| MVP-R5 | SCRUM-56 | R4-03 | Excel export đồng bộ có giới hạn và authenticated download |
| MVP-R5 | SCRUM-57 | R4-04 | Test metric, đối chiếu export và phân quyền |
| MVP-R5 | SCRUM-86 | Mới v3.0 | Daily aggregates và historical metrics |
| MVP-R5 | SCRUM-87 | Mới v3.0 | Dashboard workload/trends và drill-down |
| MVP-R5 | SCRUM-88 | Mới v3.0 | Excel queue, authenticated download và retention |
| MVP-R5 | SCRUM-89 | Mới v3.0 | Acceptance analytics và export lớn |
| MVP-R6 | SCRUM-58 | R5-01 | Regression và kiểm tra security/authorization các module MVP |
| MVP-R6 | SCRUM-59 | R5-02 | Kiểm tra tải, query/index và sửa bottleneck có đo lường |
| MVP-R6 | SCRUM-60 | R5-03 | Staging/prod config, deploy/rollback, backup/restore và runbook |
| MVP-R6 | SCRUM-61 | R5-04 | UAT, sửa lỗi blocker, release notes và smoke checks |

## Thứ tự thực hiện

1. R1: kiểm kê SCRUM-40; chuẩn bị SCRUM-41; làm status SCRUM-45 trước sprint
   SCRUM-42/43/44, rồi template SCRUM-46–49. Test/CI SCRUM-41 chạy xuyên suốt.
2. R2: jobs SCRUM-64 trước reminders/realtime; Google/files có thể triển khai độc lập;
   multi-board SCRUM-66 trước WIP/realtime/template extension SCRUM-67–69.
3. R3: nền tảng calendar/timer SCRUM-50–53 trước calendar đầy đủ SCRUM-70–73 và
   concurrent timers SCRUM-74–77; một timer và một assignee chỉ là bước chuyển tiếp.
4. R4: connection/mapping/import/webhooks SCRUM-78–81 trước sync/conflict SCRUM-82–85.
5. R5: query/report nền SCRUM-54/55 và tests SCRUM-57; daily aggregates/dashboard
   SCRUM-86/87; export cơ bản SCRUM-56 được nâng cấp thành export nền SCRUM-88,
   nghiệm thu toàn bộ bằng SCRUM-89. Có thể dùng chung implementation, không cần
   triển khai/vận hành hai hệ thống export; giữ traceability hai ticket.
6. R6: regression/load/runbook SCRUM-58–60 trước UAT/release SCRUM-61.

Dependency cùng sprint là dependency giữa increment/ticket, không yêu cầu đợi sprint
đó đóng mới bắt đầu. Số SCRUM không biểu thị thứ tự thời gian.

## Chi tiết nghiệm thu từng ticket

### SCRUM-40 — Đối chiếu và chốt project/task/subtask, assignment, comment, My Work hiện có

- **Sprint:** MVP-R1; **ưu tiên:** P0.
- **Kế thừa:** R1-01; đối chiếu/hoàn thiện ticket hiện có, chưa xác nhận Done.
- **Phụ thuộc:** SCRUM-38/39/40 hiện có.
- **Nghiệm thu:** Luồng project/task/subtask/assignee/comment/My Work hiện có đạt nghiệm thu; mọi thiếu sót backend liên kết SCRUM-39. Không viết lại phần đã hoạt động.
- **Phạm vi chi tiết:** theo mục MVP-R1 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-42 — Schema, luật nghiệp vụ và API sprint

- **Sprint:** MVP-R1; **ưu tiên:** P0.
- **Kế thừa:** R1-02; ticket mới đề xuất, Planned.
- **Phụ thuộc:** SCRUM-45 (status/category ổn định).
- **Nghiệm thu:** Tạo/sửa/start/complete sprint có transaction, row version, một active sprint/project và snapshot lịch sử; test cross-workspace và concurrent start.
- **Phạm vi chi tiết:** theo mục MVP-R1 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-43 — UI backlog, tạo/sửa sprint, bắt đầu/hoàn thành sprint

- **Sprint:** MVP-R1; **ưu tiên:** P0.
- **Kế thừa:** R1-03; ticket mới đề xuất, Planned.
- **Phụ thuộc:** SCRUM-42.
- **Nghiệm thu:** Backlog và dialog sprint hoạt động theo role; đóng sprint chọn đích task chưa xong và hiển thị lỗi/conflict rõ ràng.
- **Phạm vi chi tiết:** theo mục MVP-R1 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-44 — Lọc board theo sprint/backlog; giữ kéo thả và thứ tự sau reload

- **Sprint:** MVP-R1; **ưu tiên:** P0.
- **Kế thừa:** R1-04; ticket mới đề xuất, Planned.
- **Phụ thuộc:** SCRUM-42, SCRUM-45.
- **Nghiệm thu:** Board lọc sprint/backlog, kéo thả và reload giữ đúng task/thứ tự; đổi project không giữ state cũ.
- **Phạm vi chi tiết:** theo mục MVP-R1 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-41 — Frontend test runner, critical E2E và tích hợp CI

- **Sprint:** MVP-R1; **ưu tiên:** P0.
- **Kế thừa:** R1-05; đối chiếu/hoàn thiện ticket hiện có, chưa xác nhận Done.
- **Phụ thuộc:** SCRUM-38–40; mở rộng coverage sau SCRUM-42–45.
- **Nghiệm thu:** Bổ sung frontend runner và critical E2E vào CI; kế thừa acceptance scope SCRUM-41, không tạo ticket test infrastructure trùng.
- **Phạm vi chi tiết:** theo mục MVP-R1 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-45 — Status/cột board tùy chỉnh: schema, API, UI, migration và test

- **Sprint:** MVP-R1; **ưu tiên:** P0.
- **Kế thừa:** R1-06; ticket mới đề xuất, Planned.
- **Phụ thuộc:** SCRUM-38/39/40 hiện có.
- **Nghiệm thu:** Add/rename/color/reorder/default/delete status có migration dữ liệu cũ; nhóm nghiệp vụ và FK ngăn sai project; test chuyển task trước xóa và snapshot sprint.
- **Phạm vi chi tiết:** theo mục MVP-R1 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-46 — Template schema, validation và ba mẫu hệ thống

- **Sprint:** MVP-R1; **ưu tiên:** P0.
- **Kế thừa:** R2-01; ticket mới đề xuất, Planned.
- **Phụ thuộc:** SCRUM-45.
- **Nghiệm thu:** Ba template hệ thống và payload validate category/default/parent; reject invalid hoặc trên 200 task trước mutation.
- **Phạm vi chi tiết:** theo mục MVP-R1 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-47 — API lưu project thành template và tạo project từ template

- **Sprint:** MVP-R1; **ưu tiên:** P0.
- **Kế thừa:** R2-02; ticket mới đề xuất, Planned.
- **Phụ thuộc:** SCRUM-46.
- **Nghiệm thu:** Save-from-project và create-from-template clone status/task/label trong transaction; retry cùng request ID không tạo trùng project.
- **Phạm vi chi tiết:** theo mục MVP-R1 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-48 — UI chọn/xem trước mẫu, lưu mẫu và quản lý mẫu workspace

- **Sprint:** MVP-R1; **ưu tiên:** P0.
- **Kế thừa:** R2-03; ticket mới đề xuất, Planned.
- **Phụ thuộc:** SCRUM-47.
- **Nghiệm thu:** Chọn/preview mẫu, lưu mẫu và quản lý mẫu đúng role; nêu rõ dữ liệu được sao chép và không sao chép.
- **Phạm vi chi tiết:** theo mục MVP-R1 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-49 — Test clone, rollback, quyền và hồi quy project creation

- **Sprint:** MVP-R1; **ưu tiên:** P0.
- **Kế thừa:** R2-04; ticket mới đề xuất, Planned.
- **Phụ thuộc:** SCRUM-46, SCRUM-47, SCRUM-48.
- **Nghiệm thu:** Test ID mapping mới, default/category, rollback, workspace isolation và xóa template không ảnh hưởng project đã tạo.
- **Phạm vi chi tiết:** theo mục MVP-R1 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-50 — Work session schema/API và calendar query theo khoảng ngày

- **Sprint:** MVP-R3; **ưu tiên:** P0.
- **Kế thừa:** R3-01; ticket mới đề xuất, Planned.
- **Phụ thuộc:** SCRUM-39, SCRUM-45.
- **Nghiệm thu:** Session UTC có range query <=90 ngày, duration hợp lệ, assignment đúng workspace; sửa session không đổi task deadline.
- **Phạm vi chi tiết:** theo mục MVP-R3 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-51 — Calendar tuần, list view và form tạo/sửa phiên

- **Sprint:** MVP-R3; **ưu tiên:** P0.
- **Kế thừa:** R3-02; ticket mới đề xuất, Planned.
- **Phụ thuộc:** SCRUM-50.
- **Nghiệm thu:** Calendar tuần/list và form tạo/sửa session, lọc tôi/toàn nhóm, timezone và cảnh báo session overlap hoạt động.
- **Phạm vi chi tiết:** theo mục MVP-R3 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-52 — Timer start/stop và time entry thủ công có audit

- **Sprint:** MVP-R3; **ưu tiên:** P0.
- **Kế thừa:** R3-03; ticket mới đề xuất, Planned.
- **Phụ thuộc:** SCRUM-39 và membership/archive lifecycle.
- **Nghiệm thu:** Một timer/user qua DB constraint; start/stop/manual entry có concurrency, overlap validation và audit; đóng timer khi mất membership/archive.
- **Phạm vi chi tiết:** theo mục MVP-R3 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-53 — Test timezone, concurrency, quyền và E2E lịch/timer

- **Sprint:** MVP-R3; **ưu tiên:** P0.
- **Kế thừa:** R3-04; ticket mới đề xuất, Planned.
- **Phụ thuộc:** SCRUM-50, SCRUM-51, SCRUM-52.
- **Nghiệm thu:** E2E lịch/timer, hai tab start, stop lặp, qua nửa đêm/DST, manual overlap và quyền đều qua.
- **Phạm vi chi tiết:** theo mục MVP-R3 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-54 — Query báo cáo và quy tắc metric thống nhất

- **Sprint:** MVP-R5; **ưu tiên:** P0.
- **Kế thừa:** R4-01; ticket mới đề xuất, Planned.
- **Phụ thuộc:** SCRUM-42, SCRUM-45, SCRUM-50, SCRUM-52.
- **Nghiệm thu:** Metric category done, overdue, interval clipping, distinct task và snapshot sprint đúng quy tắc; query có pagination.
- **Phạm vi chi tiết:** theo mục MVP-R5 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-55 — UI bộ lọc workspace/project/sprint/member/date và summary

- **Sprint:** MVP-R5; **ưu tiên:** P0.
- **Kế thừa:** R4-02; ticket mới đề xuất, Planned.
- **Phụ thuộc:** SCRUM-54.
- **Nghiệm thu:** UI filter workspace/project/sprint/member/date dùng cùng contract backend, có empty/error/loading và ghi rõ đơn vị.
- **Phạm vi chi tiết:** theo mục MVP-R5 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-56 — Excel export đồng bộ có giới hạn và authenticated download

- **Sprint:** MVP-R5; **ưu tiên:** P0.
- **Kế thừa:** R4-03; ticket mới đề xuất, Planned.
- **Phụ thuộc:** SCRUM-54.
- **Nghiệm thu:** Excel Summary/Tasks/Time Entries khớp filter, <=5.000 dòng, có timezone, chống formula injection và kiểm tra quyền.
- **Phạm vi chi tiết:** theo mục MVP-R5 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-57 — Test metric, đối chiếu export và phân quyền

- **Sprint:** MVP-R5; **ưu tiên:** P0.
- **Kế thừa:** R4-04; ticket mới đề xuất, Planned.
- **Phụ thuộc:** SCRUM-54, SCRUM-55, SCRUM-56.
- **Nghiệm thu:** Fixture nhiều assignee/subtask/date-boundary không nhân đôi actual; E2E đối chiếu workbook và test giới hạn/quyền.
- **Phạm vi chi tiết:** theo mục MVP-R5 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-58 — Regression và kiểm tra security/authorization các module MVP

- **Sprint:** MVP-R6; **ưu tiên:** P0.
- **Kế thừa:** R5-01; ticket mới đề xuất, Planned.
- **Phụ thuộc:** MVP-R1–R5.
- **Nghiệm thu:** Regression auth và permission mọi module; không còn lỗi cross-workspace, ghi dữ liệu dở dang hoặc UI báo lưu thành công sai.
- **Phạm vi chi tiết:** theo mục MVP-R6 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-59 — Kiểm tra tải, query/index và sửa bottleneck có đo lường

- **Sprint:** MVP-R6; **ưu tiên:** P0.
- **Kế thừa:** R5-02; ticket mới đề xuất, Planned.
- **Phụ thuộc:** MVP-R1–R5 trên staging.
- **Nghiệm thu:** Đo dataset/tải và p95 theo roadmap, ghi môi trường/kết quả; sửa bottleneck có bằng chứng, không thêm hạ tầng dự đoán.
- **Phạm vi chi tiết:** theo mục MVP-R6 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-60 — Staging/prod config, deploy/rollback, backup/restore và runbook

- **Sprint:** MVP-R6; **ưu tiên:** P0.
- **Kế thừa:** R5-03; ticket mới đề xuất, Planned.
- **Phụ thuộc:** Schema/runtime R1–R5 ổn định.
- **Nghiệm thu:** Runbook deploy/rollback/backup có diễn tập upgrade/restore, secrets/HTTPS/health/audit đúng cấu hình phát hành.
- **Phạm vi chi tiết:** theo mục MVP-R6 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-61 — UAT, sửa lỗi blocker, release notes và smoke checks

- **Sprint:** MVP-R6; **ưu tiên:** P0.
- **Kế thừa:** R5-04; ticket mới đề xuất, Planned.
- **Phụ thuộc:** SCRUM-58, SCRUM-59, SCRUM-60 và mọi quality gate.
- **Nghiệm thu:** UAT critical flows có kết quả, không còn blocker/critical, release notes và known limits; production deploy cần ủy quyền riêng.
- **Phạm vi chi tiết:** theo mục MVP-R6 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-62 — Google sign-in và account linking

- **Sprint:** MVP-R2; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R1; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** OAuth/OIDC có state/nonce và callback allowlist; xác minh issuer/audience/email_verified. Không tự nối account chỉ dựa vào email chưa chứng minh; linking yêu cầu đăng nhập/xác thực lại. Test callback giả, email trùng và logout/revoke.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R2 của roadmap.

### SCRUM-63 — Task attachments và object storage

- **Sprint:** MVP-R2; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R1; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** Thêm task_attachments và storage adapter; metadata workspace/task/uploader, tên, media type, size, object key. Kiểm tra loại/kích thước và quyền upload/download/delete, không dùng tên file làm object path. File pending không công khai; upload lỗi có cleanup, download kiểm tra quyền tại request.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R2 của roadmap.

### SCRUM-64 — PostgreSQL durable jobs và Worker recovery

- **Sprint:** MVP-R2; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R1; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** Thêm background_jobs/attempts với idempotency key, attempt, next_run, lease và dead-letter. Claim FOR UPDATE SKIP LOCKED, không giữ DB transaction qua network I/O; retry bounded/backoff, reclaim khi worker chết. Hai Worker không tạo duplicate effect; audit replay và lỗi an toàn.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R2 của roadmap.

### SCRUM-65 — Inbox, reminders và notification preferences

- **Sprint:** MVP-R2; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R1; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** Thêm notifications/preferences và job nhắc hạn theo timezone; Inbox unread/read, deep link và opt-out. Dedupe theo user/task/reminder window; hủy nhắc khi task done hoặc mất membership. Delivery in-app/email, mail local giả lập và production sender; test retry không gửi lặp ngoài luật đã định.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R2 của roadmap.

### SCRUM-66 — Multi-board và ánh xạ cột/status

- **Sprint:** MVP-R2; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R1 và SCRUM-64; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** Thêm boards/board_columns, board_id/column_id cho task; backfill board mặc định và cột từ custom status R1. Status vẫn thuộc project; cột map một status, mỗi status xuất hiện tối đa một lần/board. Mỗi task thuộc đúng một board/cột hợp lệ; FK chặn cross-project. Subtask được map cùng board parent. Không xóa board/cột có task nếu chưa remap; bảo vệ default và archived project.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R2 của roadmap.

### SCRUM-67 — WIP limits, fractional ordering và bộ lọc đầy đủ

- **Sprint:** MVP-R2; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R1 và SCRUM-64; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** Cấu hình WIP warning/block theo cột, kiểm tra transaction khi hai user move; fractional sort key/rebalance và row version. Filters assignee/label/priority/deadline/source; source Jira badge dùng chung. Move giữa board cùng project kiểm tra mapping/status, assignment và sprint; test reload giữ thứ tự và WIP race.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R2 của roadmap.

### SCRUM-68 — SignalR và optimistic board updates

- **Sprint:** MVP-R2; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R1 và SCRUM-64; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** Hub groups theo workspace/project/board sau authorization; chỉ broadcast sau commit qua outbox/job. Membership revoke chặn subscribe/reconnect và loại connection khỏi group, không để nhận event sau thu hồi quyền. UI optimistic rollback khi 403/409/5xx, version/dedupe, reconnect refetch để bù event mất.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R2 của roadmap.

### SCRUM-69 — Multi-board templates và E2E collaboration

- **Sprint:** MVP-R2; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R1 và SCRUM-64; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** Template R1 lưu board/cột/WIP/status mapping/order/default; clone ID mới và reset task về cột todo/default của board đích. Map sprint snapshot theo ID/name/category. Hai browser test create/update/move/delete, rollback, reconnect và Viewer; test migration project cũ và clone multi-board không rò workspace.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R2 của roadmap.

### SCRUM-70 — Multi-assignee work sessions và calendar API

- **Sprint:** MVP-R3; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R3 và R2; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** Thêm session_assignees; migrate assigned_user_id cũ sang link, sau đó cập nhật callers và bỏ nguồn trùng. API create/move/resize/copy/delete và query range/member list. Session có estimate/status, UTC, version; tất cả assignee phải active trong workspace. Copy tạo ID/audit mới; task deadline không tự đổi.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R3 của roadmap.

### SCRUM-71 — Day/week/month/list và lọc thành viên

- **Sprint:** MVP-R3; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R3 và R2; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** Calendar bốn view, sidebar task chưa lên lịch, filter all/self/multi-member, màu theo member/project. Session overlap hiển thị cạnh nhau; keyboard/form thay thế thao tác kéo. Một task có nhiều phiên, Personal không hiện qua Team calendar.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R3 của roadmap.

### SCRUM-72 — Kéo task, move/resize/copy session và realtime

- **Sprint:** MVP-R3; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R3 và R2; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** Kéo task vào lịch tạo session, drag move, resize duration và copy; optimistic rollback/refetch khi conflict/lỗi. Test timezone/DST, gap/fold, qua nửa đêm và interval hợp lệ. Realtime cập nhật đa tab qua R2, không nhân bản session.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R3 của roadmap.

### SCRUM-73 — Acceptance calendar trên PostgreSQL và hai browser

- **Sprint:** MVP-R3; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R3 và R2; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** E2E create/move/resize/copy/delete nhiều phiên, overlap, multi-assignee filter; request trùng và hai thao tác stale version. API cross-workspace, removed member và read-only Viewer đều đúng; query có range/row limits và test hiệu năng.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R3 của roadmap.

### SCRUM-74 — Logical timers, interval events và migration

- **Sprint:** MVP-R3; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R3 và R2; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** Thêm logical timer/state và timer_events; backfill R3 entry, bỏ unique một open entry/user. Mỗi timer có tối đa một interval mở; start/pause/resume/stop theo state machine, idempotency request key và version. Cho nhiều timer/user kể cả khác task; trả cảnh báo active timers nhưng không block.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R3 của roadmap.

### SCRUM-75 — Summed/union duration và manual corrections

- **Sprint:** MVP-R3; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R3 và R2; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** Hàm tính duration summed và union cho giao/lồng/rời, cắt theo [from,to) và timezone report. Cho phép manual interval chồng lấn có cảnh báo, thay luật cấm overlap R3; sửa có lý do/audit. Union tính trên tập interval sau filter và theo member, không trộn giờ nhiều user thành giờ lao động một người.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R3 của roadmap.

### SCRUM-76 — Global multi-timer tray và realtime

- **Sprint:** MVP-R3; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R3 và R2; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** Tray nhiều timer, task detail/session controls, time-entry history sửa với lý do. Hiển thị planned, actual summed và non-overlapping tách biệt; reload không dừng timer. Đồng bộ pause/resume/stop giữa tab/thiết bị; server timestamp là nguồn chuẩn.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R3 của roadmap.

### SCRUM-77 — Acceptance timer concurrency và quyền

- **Sprint:** MVP-R3; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R3 và R2; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** Test hai timer đồng thời, pause/resume nhiều lần, request lặp, crash/reconnect, interval qua DST/ngày. Hai request cùng timer không tạo hai interval; removed membership/archive đóng tất cả timer liên quan, không ảnh hưởng workspace còn quyền. E2E báo cáo summed/union khớp fixtures.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R3 của roadmap.

### SCRUM-78 — Jira OAuth và vòng đời connection

- **Sprint:** MVP-R4; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R2 jobs và R2 board; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** Thêm jira_connections; auth code state/PKCE phù hợp provider, site accessible resources, select/disconnect và token refresh concurrency. Token mã hóa at rest, key ring bền vững và luân chuyển; không log secret. Owner/Admin cấu hình; stub test state mismatch, refresh fail, disconnect thu hồi job.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R4 của roadmap.

### SCRUM-79 — Project/status/user mapping và wizard

- **Sprint:** MVP-R4; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R2 jobs và R2 board; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** Thêm jira_project/status/user_mappings; wizard site/project/issue type/status/user, map status với board column, assignee/deadline. Validate permission và mapping thiếu; remap/delete column bị chặn khi đang được integration dùng trừ khi thay mapping an toàn.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R4 của roadmap.

### SCRUM-80 — Initial import phân trang và idempotency

- **Sprint:** MVP-R4; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R2 jobs và R2 board; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** Thêm jira_issue_mappings unique connection/issue ID; import JQL/pagination qua Worker có progress/checkpoint, retry và resume. Tasks source Jira có issue key/URL/badge. Import lại không duplicate, task manual không bị nhập nhầm; test page lặp và partial failure.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R4 của roadmap.

### SCRUM-81 — Webhook ingestion, registration và renewal

- **Sprint:** MVP-R4; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R2 jobs và R2 board; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** Thêm jira_webhook_events; validate nguồn/auth theo khả năng provider và verify tenant/issue bằng API khi cần, giới hạn payload/rate. Lưu event bền vững trước ack, dedupe ID và queue xử lý. Lưu expiration, gia hạn qua Worker; không mất event khi crash. Contract tests dùng stub, không phụ thuộc tenant live trong CI.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R4 của roadmap.

### SCRUM-82 — Transactional outbox và app-to-Jira sync

- **Sprint:** MVP-R4; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R4; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** Thêm jira_sync_jobs/conflicts và source version/correlation. Ghi edit local cùng outbox trong transaction; Worker sync field được map sau commit. Timeout/429 Retry-After/5xx retry bounded, auth/mapping lỗi cần người xử lý; dead-letter/replay có quyền và idempotency.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R4 của roadmap.

### SCRUM-83 — Jira-to-app merge và chống vòng lặp

- **Sprint:** MVP-R4; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R4; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** Webhook queued áp dụng theo issue/version và baseline từng field. Different-field merge tự động, same-field conflict có snapshot hai phía; stale/out-of-order event không ghi đè bản mới. Echo metadata chống sync loop; kiểm tra xóa/archive và reconnect policies rõ ràng, không hard-delete dữ liệu local âm thầm.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R4 của roadmap.

### SCRUM-84 — Conflict UI, retry và publish manual task

- **Sprint:** MVP-R4; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R4; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** UI Synced/Syncing/Failed/Conflict, chi tiết mapping/permission, retry và chọn giá trị theo field. Publish manual task chỉ khi user chủ động, duplicate-submit không tạo issue trùng; external API timeout không rõ kết quả phải reconcile trước retry create.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R4 của roadmap.

### SCRUM-85 — Acceptance sync và phục hồi Worker

- **Sprint:** MVP-R4; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R4; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** Stub tests two-way, pagination/rate-limit, duplicate/out-of-order webhook, same-field conflict/different-field merge, retry/dead-letter và renew. Kill Worker rồi phục hồi không mất edit; hai Worker không duplicate effects; E2E conflict resolution và publish payload đúng.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R4 của roadmap.

### SCRUM-86 — Daily aggregates và historical metrics

- **Sprint:** MVP-R5; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R5, R3, R4; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** Thêm daily_task_statistics/daily_member_statistics với date/timezone/source và unique aggregation key; job upsert/rebuild idempotent. Dùng activity/event history để đếm completion/overdue tại ngày, không suy lịch sử từ task hiện tại; đánh dấu khoảng trước instrumentation là unavailable, không bịa dữ liệu. Reconcile từ raw entries và sửa correction.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R5 của roadmap.

### SCRUM-87 — Dashboard workload/trends và drill-down

- **Sprint:** MVP-R5; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R5, R3, R4; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** KPI total/completion, status/priority/project/member/source, overdue list/trend, estimate/planned/actual summed/union, workload/member completion và Jira success/failure/conflict. Filters workspace/project/member/date/source/status thống nhất, lưu URL, drill-down có permission và loading/empty/error. Định nghĩa union theo member, realtime task metrics và historical aggregates có freshness label.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R5 của roadmap.

### SCRUM-88 — Excel queue, authenticated download và retention

- **Sprint:** MVP-R5; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R5, R3, R4; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** Thêm report_exports: requester/workspace/filter snapshot/timezone/status/progress/file/expiry/error. Create/status/download/retry qua durable jobs; bốn sheet Summary/Task Details/Time Entries/Member Statistics, formats và values khớp dashboard. Thay export đồng bộ R5 bằng luồng nền; giới hạn ban đầu 366 ngày, 100.000 dòng tổng, 50 MB, hai job/user; từ chối vượt ngưỡng rõ ràng, không truncate. Retention 7 ngày, cleanup idempotent, file private, reauthorize cả generate/download, chống formula injection.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R5 của roadmap.

### SCRUM-89 — Acceptance analytics và export lớn

- **Sprint:** MVP-R5; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R5, R3, R4; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** Fixtures cross-workspace/multi-assignee/overlap/DST/Jira; rerun aggregation không nhân đôi. Workbook đối chiếu filter/metrics và formats, snapshot dữ liệu report/Excel chung revision/as-of. Export lớn không chặn API; revoke quyền, job crash/retry và cleanup chỉ xóa file hết hạn. Performance và query indexes có kết quả đo.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R5 của roadmap.

## Điều kiện nghiệm thu toàn bộ phạm vi

- SCRUM-40/41 là công việc kế thừa; không coi Done chỉ vì giữ mã.
- SCRUM-58–61 giữ nguyên danh tính, chuyển sang MVP-R6 và nghiệm thu R1–R5,
  bao gồm Google/attachments/Inbox/jobs, multi-board/realtime, calendar đầy đủ,
  concurrent timers, Jira hai chiều, analytics và background Excel.
- SCRUM-62–89 phục hồi các phần bị hoãn ở roadmap 2.x. Không đánh dấu full MVP
  hoàn thành nếu chỉ các increment cơ bản đạt Done; các increment hoàn thiện trong R2/R3/R5
  cũng phải đạt nghiệm thu. Các mã R5-01… cũ trong bảng chỉ là mapping lịch sử trước khi chuyển release.
- Chưa tạo/cập nhật ticket trên Jira và chưa ước lượng story points. Toàn bộ mã mới
  cần đối chiếu Jira; kế hoạch thời gian phải dựa trên capacity thực tế.
- Backlog sau MVP chỉ còn mở rộng ngoài phạm vi gốc, xem mục 12 của roadmap v4.0.
