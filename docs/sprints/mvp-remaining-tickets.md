# TempoDesk — Danh mục ticket MVP theo sprint

Danh mục này là kế hoạch phân sprint và cấp mã đề xuất. Sprint 5 bắt đầu tại **SCRUM-50**. Mỗi sprint tiếp theo bắt đầu ngay sau mã cuối của sprint trước. Tạo issue theo thứ tự tăng dần trong từng sprint và đối chiếu Jira trước khi tạo để dùng lại issue đã có.

[Roadmap v4.0](../roadmap/tempo-desk-sprints.md) mô tả phạm vi theo các nhóm MVP-R1–R6 và dùng mã đề xuất cũ. Khi đối chiếu hai tài liệu, ghép theo tên và phạm vi ticket. Dùng mã và sprint trong danh mục này cho kế hoạch triển khai mới.

Các ticket từ Sprint 5 có trạng thái Planned và chưa ước lượng điểm.

## Phân bổ từ Sprint 5

| Sprint | Dải ticket | Phạm vi |
|---|---|---|
| Sprint 5 | SCRUM-50–55 | Calendar Planning và Work Sessions |
| Sprint 6 | SCRUM-56–64 | Nền tảng cộng tác và realtime |
| Sprint 7 | SCRUM-65–70 | Time Tracking |
| Sprint 8 | SCRUM-71–78 | Tích hợp Jira và đồng bộ hai chiều |
| Sprint 9 | SCRUM-79–86 | Dashboard, Analytics và Excel |
| Sprint 10 | SCRUM-87–90 | Ổn định hệ thống, UAT và phát hành |

## Sprint 4 — Task, board, sprint và project templates

Giữ lịch sử và mã ticket của nhóm MVP-R1. Xem thêm [tài liệu Sprint 4](./sprint-04-tickets.md).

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

## Sprint 5 — Calendar Planning và Work Sessions

Lịch cá nhân và nhóm hoạt động với nhiều phiên cho một task, hỗ trợ kéo thả và giữ dữ liệu khi tải lại. Xem [đặc tả Sprint 5](./sprint-05-tickets.md).

### SCRUM-50 — Work session schema/API và calendar query theo khoảng ngày

- **Sprint:** Sprint 5; **ưu tiên:** P0.
- **Kế thừa:** R3-01; ticket mới đề xuất, Planned.
- **Phụ thuộc:** SCRUM-39, SCRUM-45.
- **Nghiệm thu:** Session UTC có range query <=90 ngày, duration hợp lệ, assignment đúng workspace; sửa session không đổi task deadline.
- **Phạm vi chi tiết:** theo mục MVP-R3 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-51 — Calendar tuần, list view và form tạo/sửa phiên

- **Sprint:** Sprint 5; **ưu tiên:** P0.
- **Kế thừa:** R3-02; ticket mới đề xuất, Planned.
- **Phụ thuộc:** SCRUM-50.
- **Nghiệm thu:** Calendar tuần/list và form tạo/sửa session, lọc tôi/toàn nhóm, timezone và cảnh báo session overlap hoạt động.
- **Phạm vi chi tiết:** theo mục MVP-R3 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-52 — Multi-assignee work sessions và calendar API

- **Sprint:** Sprint 5; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** SCRUM-50.
- **Nghiệm thu:** Thêm session_assignees; migrate assigned_user_id cũ sang link, sau đó cập nhật callers và bỏ nguồn trùng. API create/move/resize/copy/delete và query range/member list. Session có estimate/status, UTC, version; tất cả assignee phải active trong workspace. Copy tạo ID/audit mới; task deadline không tự đổi.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R3 của roadmap.

### SCRUM-53 — Day/week/month/list và lọc thành viên

- **Sprint:** Sprint 5; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** SCRUM-51, SCRUM-52.
- **Nghiệm thu:** Calendar bốn view, sidebar task chưa lên lịch, filter all/self/multi-member, màu theo member/project. Session overlap hiển thị cạnh nhau; keyboard/form thay thế thao tác kéo. Một task có nhiều phiên, Personal không hiện qua Team calendar.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R3 của roadmap.

### SCRUM-54 — Kéo task, dời, resize và sao chép phiên

- **Sprint:** Sprint 5; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** SCRUM-52, SCRUM-53.
- **Nghiệm thu:** Kéo task tạo phiên, kéo đổi giờ/ngày, resize và copy. Khôi phục giao diện và tải lại khi conflict hoặc lỗi. Kiểm tra giờ DST bị thiếu/lặp, qua nửa đêm và khoảng thời gian hợp lệ.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R3 của roadmap.

### SCRUM-55 — Nghiệm thu Calendar trên PostgreSQL

- **Sprint:** Sprint 5; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** SCRUM-50–54.
- **Nghiệm thu:** E2E create/move/resize/copy/delete, nhiều phiên, overlap và lọc nhiều assignee. Test request trùng, version cũ, cross-workspace, removed member, Viewer, giới hạn và hiệu năng truy vấn trên PostgreSQL.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R3 của roadmap.

## Sprint 6 — Nền tảng cộng tác và realtime

Durable jobs phục vụ Inbox và phát sự kiện. Multi-board đi trước WIP và realtime board. Đồng bộ lịch sau khi có SignalR.

### SCRUM-56 — PostgreSQL durable jobs và Worker recovery

- **Sprint:** Sprint 6; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R1; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** Thêm background_jobs/attempts với idempotency key, attempt, next_run, lease và dead-letter. Claim FOR UPDATE SKIP LOCKED, không giữ DB transaction qua network I/O; retry bounded/backoff, reclaim khi worker chết. Hai Worker không tạo duplicate effect; audit replay và lỗi an toàn.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R2 của roadmap.

### SCRUM-57 — Google sign-in và account linking

- **Sprint:** Sprint 6; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R1; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** OAuth/OIDC có state/nonce và callback allowlist; xác minh issuer/audience/email_verified. Không tự nối account chỉ dựa vào email chưa chứng minh; linking yêu cầu đăng nhập/xác thực lại. Test callback giả, email trùng và logout/revoke.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R2 của roadmap.

### SCRUM-58 — Task attachments và object storage

- **Sprint:** Sprint 6; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** R1; các story trong sprint theo thứ tự schema/API → UI → acceptance.
- **Nghiệm thu:** Thêm task_attachments và storage adapter; metadata workspace/task/uploader, tên, media type, size, object key. Kiểm tra loại/kích thước và quyền upload/download/delete, không dùng tên file làm object path. File pending không công khai; upload lỗi có cleanup, download kiểm tra quyền tại request.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R2 của roadmap.

### SCRUM-59 — Inbox, reminders và notification preferences

- **Sprint:** Sprint 6; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** SCRUM-56.
- **Nghiệm thu:** Thêm notifications/preferences và job nhắc hạn theo timezone; Inbox unread/read, deep link và opt-out. Dedupe theo user/task/reminder window; hủy nhắc khi task done hoặc mất membership. Delivery in-app/email, mail local giả lập và production sender; test retry không gửi lặp ngoài luật đã định.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R2 của roadmap.

### SCRUM-60 — Multi-board và ánh xạ cột/status

- **Sprint:** Sprint 6; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** Sprint 4 và SCRUM-56.
- **Nghiệm thu:** Thêm boards/board_columns, board_id/column_id cho task; backfill board mặc định và cột từ custom status R1. Status vẫn thuộc project; cột map một status, mỗi status xuất hiện tối đa một lần/board. Mỗi task thuộc đúng một board/cột hợp lệ; FK chặn cross-project. Subtask được map cùng board parent. Không xóa board/cột có task nếu chưa remap; bảo vệ default và archived project.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R2 của roadmap.

### SCRUM-61 — WIP limits, fractional ordering và bộ lọc đầy đủ

- **Sprint:** Sprint 6; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** SCRUM-60.
- **Nghiệm thu:** Cấu hình WIP warning/block theo cột, kiểm tra transaction khi hai user move; fractional sort key/rebalance và row version. Filters assignee/label/priority/deadline/source; source Jira badge dùng chung. Move giữa board cùng project kiểm tra mapping/status, assignment và sprint; test reload giữ thứ tự và WIP race.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R2 của roadmap.

### SCRUM-62 — SignalR và optimistic board updates

- **Sprint:** Sprint 6; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** SCRUM-56, SCRUM-60, SCRUM-61.
- **Nghiệm thu:** Hub groups theo workspace/project/board sau authorization; chỉ broadcast sau commit qua outbox/job. Membership revoke chặn subscribe/reconnect và loại connection khỏi group, không để nhận event sau thu hồi quyền. UI optimistic rollback khi 403/409/5xx, version/dedupe, reconnect refetch để bù event mất.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R2 của roadmap.

### SCRUM-63 — Multi-board templates và E2E collaboration

- **Sprint:** Sprint 6; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** SCRUM-60, SCRUM-61, SCRUM-62.
- **Nghiệm thu:** Template R1 lưu board/cột/WIP/status mapping/order/default; clone ID mới và reset task về cột todo/default của board đích. Map sprint snapshot theo ID/name/category. Hai browser test create/update/move/delete, rollback, reconnect và Viewer; test migration project cũ và clone multi-board không rò workspace.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R2 của roadmap.

### SCRUM-64 — Đồng bộ Calendar realtime và nghiệm thu trên hai trình duyệt

- **Sprint:** Sprint 6 · **Ưu tiên:** P0 · **Trạng thái:** Planned.
- **Phụ thuộc:** SCRUM-54, SCRUM-55, SCRUM-62.
- **Nghiệm thu:** Thay đổi phiên được phát sau khi lưu và cập nhật giữa hai trình duyệt. Kiểm tra reconnect, sự kiện trùng và thu hồi quyền workspace. Sau reload, dữ liệu lịch khớp ở cả hai trình duyệt.
- **Quality gate:** API và E2E hai trình duyệt trên PostgreSQL.

## Sprint 7 — Time Tracking

Từ timer cơ bản đến nhiều timer, ghi giờ thủ công, audit và đồng bộ giữa các tab.

### SCRUM-65 — Timer start/stop và time entry thủ công có audit

- **Sprint:** Sprint 7; **ưu tiên:** P0.
- **Kế thừa:** R3-03; ticket mới đề xuất, Planned.
- **Phụ thuộc:** SCRUM-39 và vòng đời membership/archive.
- **Nghiệm thu:** Một timer/user qua DB constraint; start/stop/manual entry có concurrency, overlap validation và audit; đóng timer khi mất membership/archive.
- **Phạm vi chi tiết:** theo mục MVP-R3 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-66 — Test timezone, concurrency, quyền và E2E lịch/timer

- **Sprint:** Sprint 7; **ưu tiên:** P0.
- **Kế thừa:** R3-04; ticket mới đề xuất, Planned.
- **Phụ thuộc:** SCRUM-50, SCRUM-51, SCRUM-65.
- **Nghiệm thu:** E2E lịch/timer, hai tab start, stop lặp, qua nửa đêm/DST, manual overlap và quyền đều qua.
- **Phạm vi chi tiết:** theo mục MVP-R3 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-67 — Logical timers, interval events và migration

- **Sprint:** Sprint 7; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** SCRUM-65, SCRUM-66.
- **Nghiệm thu:** Thêm logical timer/state và timer_events; backfill R3 entry, bỏ unique một open entry/user. Mỗi timer có tối đa một interval mở; start/pause/resume/stop theo state machine, idempotency request key và version. Cho nhiều timer/user kể cả khác task; trả cảnh báo active timers nhưng không block.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R3 của roadmap.

### SCRUM-68 — Summed/union duration và manual corrections

- **Sprint:** Sprint 7; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** SCRUM-67.
- **Nghiệm thu:** Hàm tính duration summed và union cho giao/lồng/rời, cắt theo [from,to) và timezone report. Cho phép manual interval chồng lấn có cảnh báo, thay luật cấm overlap R3; sửa có lý do/audit. Union tính trên tập interval sau filter và theo member, không trộn giờ nhiều user thành giờ lao động một người.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R3 của roadmap.

### SCRUM-69 — Global multi-timer tray và realtime

- **Sprint:** Sprint 7; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** SCRUM-62, SCRUM-67, SCRUM-68.
- **Nghiệm thu:** Tray nhiều timer, task detail/session controls, time-entry history sửa với lý do. Hiển thị planned, actual summed và non-overlapping tách biệt; reload không dừng timer. Đồng bộ pause/resume/stop giữa tab/thiết bị; server timestamp là nguồn chuẩn.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R3 của roadmap.

### SCRUM-70 — Acceptance timer concurrency và quyền

- **Sprint:** Sprint 7; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** SCRUM-66–69.
- **Nghiệm thu:** Test hai timer đồng thời, pause/resume nhiều lần, request lặp, crash/reconnect, interval qua DST/ngày. Hai request cùng timer không tạo hai interval; removed membership/archive đóng tất cả timer liên quan, không ảnh hưởng workspace còn quyền. E2E báo cáo summed/union khớp fixtures.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R3 của roadmap.

## Sprint 8 — Tích hợp Jira và đồng bộ hai chiều

Kết nối, ánh xạ và import trước khi đồng bộ, xử lý xung đột và nghiệm thu.

### SCRUM-71 — Jira OAuth và vòng đời connection

- **Sprint:** Sprint 8; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** SCRUM-56, SCRUM-60.
- **Nghiệm thu:** Thêm jira_connections; auth code state/PKCE phù hợp provider, site accessible resources, select/disconnect và token refresh concurrency. Token mã hóa at rest, key ring bền vững và luân chuyển; không log secret. Owner/Admin cấu hình; stub test state mismatch, refresh fail, disconnect thu hồi job.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R4 của roadmap.

### SCRUM-72 — Project/status/user mapping và wizard

- **Sprint:** Sprint 8; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** SCRUM-71.
- **Nghiệm thu:** Thêm jira_project/status/user_mappings; wizard site/project/issue type/status/user, map status với board column, assignee/deadline. Validate permission và mapping thiếu; remap/delete column bị chặn khi đang được integration dùng trừ khi thay mapping an toàn.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R4 của roadmap.

### SCRUM-73 — Initial import phân trang và idempotency

- **Sprint:** Sprint 8; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** SCRUM-72.
- **Nghiệm thu:** Thêm jira_issue_mappings unique connection/issue ID; import JQL/pagination qua Worker có progress/checkpoint, retry và resume. Tasks source Jira có issue key/URL/badge. Import lại không duplicate, task manual không bị nhập nhầm; test page lặp và partial failure.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R4 của roadmap.

### SCRUM-74 — Webhook ingestion, registration và renewal

- **Sprint:** Sprint 8; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** SCRUM-71.
- **Nghiệm thu:** Thêm jira_webhook_events; validate nguồn/auth theo khả năng provider và verify tenant/issue bằng API khi cần, giới hạn payload/rate. Lưu event bền vững trước ack, dedupe ID và queue xử lý. Lưu expiration, gia hạn qua Worker; không mất event khi crash. Contract tests dùng stub, không phụ thuộc tenant live trong CI.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R4 của roadmap.

### SCRUM-75 — Transactional outbox và app-to-Jira sync

- **Sprint:** Sprint 8; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** SCRUM-56, SCRUM-73, SCRUM-74.
- **Nghiệm thu:** Thêm jira_sync_jobs/conflicts và source version/correlation. Ghi edit local cùng outbox trong transaction; Worker sync field được map sau commit. Timeout/429 Retry-After/5xx retry bounded, auth/mapping lỗi cần người xử lý; dead-letter/replay có quyền và idempotency.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R4 của roadmap.

### SCRUM-76 — Jira-to-app merge và chống vòng lặp

- **Sprint:** Sprint 8; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** SCRUM-72, SCRUM-74, SCRUM-75.
- **Nghiệm thu:** Webhook queued áp dụng theo issue/version và baseline từng field. Different-field merge tự động, same-field conflict có snapshot hai phía; stale/out-of-order event không ghi đè bản mới. Echo metadata chống sync loop; kiểm tra xóa/archive và reconnect policies rõ ràng, không hard-delete dữ liệu local âm thầm.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R4 của roadmap.

### SCRUM-77 — Conflict UI, retry và publish manual task

- **Sprint:** Sprint 8; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** SCRUM-75, SCRUM-76.
- **Nghiệm thu:** UI Synced/Syncing/Failed/Conflict, chi tiết mapping/permission, retry và chọn giá trị theo field. Publish manual task chỉ khi user chủ động, duplicate-submit không tạo issue trùng; external API timeout không rõ kết quả phải reconcile trước retry create.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R4 của roadmap.

### SCRUM-78 — Acceptance sync và phục hồi Worker

- **Sprint:** Sprint 8; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** SCRUM-71–77.
- **Nghiệm thu:** Stub tests two-way, pagination/rate-limit, duplicate/out-of-order webhook, same-field conflict/different-field merge, retry/dead-letter và renew. Kill Worker rồi phục hồi không mất edit; hai Worker không duplicate effects; E2E conflict resolution và publish payload đúng.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R4 của roadmap.

## Sprint 9 — Dashboard, Analytics và Excel

Báo cáo dùng dữ liệu Calendar, Timer và Jira. Dashboard và Excel dùng chung quy tắc tính chỉ số.

### SCRUM-79 — Query báo cáo và quy tắc metric thống nhất

- **Sprint:** Sprint 9; **ưu tiên:** P0.
- **Kế thừa:** R4-01; ticket mới đề xuất, Planned.
- **Phụ thuộc:** SCRUM-42, SCRUM-45, SCRUM-55, SCRUM-70, SCRUM-78.
- **Nghiệm thu:** Metric category done, overdue, interval clipping, distinct task và snapshot sprint đúng quy tắc; query có pagination.
- **Phạm vi chi tiết:** theo mục MVP-R5 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-80 — UI bộ lọc workspace/project/sprint/member/date và summary

- **Sprint:** Sprint 9; **ưu tiên:** P0.
- **Kế thừa:** R4-02; ticket mới đề xuất, Planned.
- **Phụ thuộc:** SCRUM-79.
- **Nghiệm thu:** UI filter workspace/project/sprint/member/date dùng cùng contract backend, có empty/error/loading và ghi rõ đơn vị.
- **Phạm vi chi tiết:** theo mục MVP-R5 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-81 — Excel export đồng bộ có giới hạn và authenticated download

- **Sprint:** Sprint 9; **ưu tiên:** P0.
- **Kế thừa:** R4-03; ticket mới đề xuất, Planned.
- **Phụ thuộc:** SCRUM-79.
- **Nghiệm thu:** Excel Summary/Tasks/Time Entries khớp filter, <=5.000 dòng, có timezone, chống formula injection và kiểm tra quyền.
- **Phạm vi chi tiết:** theo mục MVP-R5 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-82 — Test metric, đối chiếu export và phân quyền

- **Sprint:** Sprint 9; **ưu tiên:** P0.
- **Kế thừa:** R4-04; ticket mới đề xuất, Planned.
- **Phụ thuộc:** SCRUM-79, SCRUM-80, SCRUM-81.
- **Nghiệm thu:** Fixture nhiều assignee/subtask/date-boundary không nhân đôi actual; E2E đối chiếu workbook và test giới hạn/quyền.
- **Phạm vi chi tiết:** theo mục MVP-R5 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-83 — Daily aggregates và historical metrics

- **Sprint:** Sprint 9; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** SCRUM-79, SCRUM-82.
- **Nghiệm thu:** Thêm daily_task_statistics/daily_member_statistics với date/timezone/source và unique aggregation key; job upsert/rebuild idempotent. Dùng activity/event history để đếm completion/overdue tại ngày, không suy lịch sử từ task hiện tại; đánh dấu khoảng trước instrumentation là unavailable, không bịa dữ liệu. Reconcile từ raw entries và sửa correction.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R5 của roadmap.

### SCRUM-84 — Dashboard workload/trends và drill-down

- **Sprint:** Sprint 9; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** SCRUM-80, SCRUM-83.
- **Nghiệm thu:** KPI total/completion, status/priority/project/member/source, overdue list/trend, estimate/planned/actual summed/union, workload/member completion và Jira success/failure/conflict. Filters workspace/project/member/date/source/status thống nhất, lưu URL, drill-down có permission và loading/empty/error. Định nghĩa union theo member, realtime task metrics và historical aggregates có freshness label.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R5 của roadmap.

### SCRUM-85 — Excel queue, authenticated download và retention

- **Sprint:** Sprint 9; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** SCRUM-56, SCRUM-81, SCRUM-84.
- **Nghiệm thu:** Thêm report_exports: requester/workspace/filter snapshot/timezone/status/progress/file/expiry/error. Create/status/download/retry qua durable jobs; bốn sheet Summary/Task Details/Time Entries/Member Statistics, formats và values khớp dashboard. Thay export đồng bộ R5 bằng luồng nền; giới hạn ban đầu 366 ngày, 100.000 dòng tổng, 50 MB, hai job/user; từ chối vượt ngưỡng rõ ràng, không truncate. Retention 7 ngày, cleanup idempotent, file private, reauthorize cả generate/download, chống formula injection.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R5 của roadmap.

### SCRUM-86 — Acceptance analytics và export lớn

- **Sprint:** Sprint 9; **ưu tiên:** P0; **trạng thái:** Planned (mã đề xuất).
- **Phụ thuộc:** SCRUM-82–85.
- **Nghiệm thu:** Fixtures cross-workspace/multi-assignee/overlap/DST/Jira; rerun aggregation không nhân đôi. Workbook đối chiếu filter/metrics và formats, snapshot dữ liệu report/Excel chung revision/as-of. Export lớn không chặn API; revoke quyền, job crash/retry và cleanup chỉ xóa file hết hạn. Performance và query indexes có kết quả đo.
- **Quality gate:** Definition of Done và test/migration/E2E theo mục MVP-R5 của roadmap.

## Sprint 10 — Ổn định hệ thống, UAT và phát hành

Hồi quy, kiểm tra tải, diễn tập vận hành và nghiệm thu phát hành.

### SCRUM-87 — Regression và kiểm tra security/authorization các module MVP

- **Sprint:** Sprint 10; **ưu tiên:** P0.
- **Kế thừa:** R5-01; ticket mới đề xuất, Planned.
- **Phụ thuộc:** MVP-R1–R5.
- **Nghiệm thu:** Regression auth và permission mọi module; không còn lỗi cross-workspace, ghi dữ liệu dở dang hoặc UI báo lưu thành công sai.
- **Phạm vi chi tiết:** theo mục MVP-R6 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-88 — Kiểm tra tải, query/index và sửa bottleneck có đo lường

- **Sprint:** Sprint 10; **ưu tiên:** P0.
- **Kế thừa:** R5-02; ticket mới đề xuất, Planned.
- **Phụ thuộc:** MVP-R1–R5 trên staging.
- **Nghiệm thu:** Đo dataset/tải và p95 theo roadmap, ghi môi trường/kết quả; sửa bottleneck có bằng chứng, không thêm hạ tầng dự đoán.
- **Phạm vi chi tiết:** theo mục MVP-R6 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-89 — Staging/prod config, deploy/rollback, backup/restore và runbook

- **Sprint:** Sprint 10; **ưu tiên:** P0.
- **Kế thừa:** R5-03; ticket mới đề xuất, Planned.
- **Phụ thuộc:** Schema/runtime R1–R5 ổn định.
- **Nghiệm thu:** Runbook deploy/rollback/backup có diễn tập upgrade/restore, secrets/HTTPS/health/audit đúng cấu hình phát hành.
- **Phạm vi chi tiết:** theo mục MVP-R6 trong roadmap; áp dụng Definition of Done chung.

### SCRUM-90 — UAT, sửa lỗi blocker, release notes và smoke checks

- **Sprint:** Sprint 10; **ưu tiên:** P0.
- **Kế thừa:** R5-04; ticket mới đề xuất, Planned.
- **Phụ thuộc:** SCRUM-87, SCRUM-88, SCRUM-89 và mọi quality gate.
- **Nghiệm thu:** UAT critical flows có kết quả, không còn blocker/critical, release notes và known limits; production deploy cần ủy quyền riêng.
- **Phạm vi chi tiết:** theo mục MVP-R6 trong roadmap; áp dụng Definition of Done chung.

## Điều kiện nghiệm thu toàn bộ phạm vi

- SCRUM-40/41 là công việc kế thừa. Trạng thái nghiệm thu dựa trên kết quả kiểm thử.
- Sprint 10 xác nhận hồi quy, quyền, hiệu năng và vận hành cho toàn bộ phạm vi từ Sprint 4 đến Sprint 9.
- Các increment nền tảng và hoàn thiện đều phải đạt nghiệm thu, gồm Calendar realtime, concurrent timers, Jira hai chiều và Excel chạy nền.
- Kế hoạch sức chứa, ước lượng và mã issue thực tế cần được xác nhận trên Jira. Hạng mục sau MVP xem mục 12 của roadmap v4.0.
