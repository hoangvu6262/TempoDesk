# TempoDesk — Roadmap MVP đầy đủ

**Phiên bản:** 4.0
**Cập nhật:** 2026-11-28
**Phạm vi:** React + ASP.NET Core API/Worker + PostgreSQL
**Kế hoạch còn lại:** 6 sprint, tham chiếu 4 tuần/sprint; cần ước lượng lại theo capacity
**Trạng thái:** Kế hoạch triển khai; chưa phải cam kết ngày phát hành

> **Export Excel nằm ở MVP-R5**, gồm lọc theo báo cáo, chạy nền, tiến trình,
> tải file có phân quyền, bốn sheet và retention/cleanup.

## 1. Mục tiêu và điểm bắt đầu

Đưa TempoDesk đến bản MVP có thể dùng cho công việc cá nhân và nhóm: quản lý
project/task trên board, tổ chức sprint, tạo project từ template, lên lịch,
ghi thời gian, đồng bộ Jira và xem/xuất báo cáo đầy đủ.

Đánh giá code ngày 2026-11-28 cho thấy project đang ở cuối Sprint 3 của roadmap
cũ và đã triển khai một phần Sprint 4. Authentication, workspace, phân quyền,
project/task và board đã có phần triển khai chính. Đây là đánh giá từ repository,
không phải xác nhận tất cả tiêu chí nghiệm thu đã đạt. Sprint mới đầu tiên phải
kiểm tra lại các luồng nền tảng trước khi mở rộng.

Calendar và Timeline hiện hiển thị danh sách task theo ngày; chưa được tính là
calendar planning hoàn chỉnh. Summary hiện có là đầu vào cho báo cáo cơ bản,
không cần viết lại từ đầu.

### Quy ước đánh số

- Các Sprint 0–3 cũ là lịch sử phát triển, giữ nguyên ticket và tài liệu đã có.
- Phần còn lại dùng tên **MVP-R1** đến **MVP-R6**, tránh nhầm với Sprint 0–11 cũ.
- “Sprint” trong sản phẩm là sprint do người dùng tạo trong project; khác với
  các sprint phát triển TempoDesk trong tài liệu này.
- Giữ SCRUM-38/39 cho schema/API đã triển khai và SCRUM-40/41 cho UI/acceptance
  còn lại; không tạo ticket trùng cho phần cũ. Lỗi backend phát hiện khi nghiệm thu
  liên kết SCRUM-39 hoặc ticket lỗi thực tế, không đổi phạm vi lịch sử im lặng.
- Ticket mới nối từ SCRUM-42 đến SCRUM-89 nối tiếp SCRUM-41 của tài liệu cũ và các mã đã đề xuất ở bản 2.x.
  Đây là mã đề xuất trong repository, chưa đối chiếu hoặc tạo trên Jira. Nếu Jira
  đã dùng mã này thì giữ mã Jira thực tế và cập nhật mapping trước commitment.
- Chi tiết ticket, dependency và tiêu chí nghiệm thu tại
  [MVP remaining tickets](../sprints/mvp-remaining-tickets.md); không suy ra Done từ mã ticket.

### Đối chiếu đầy đủ với kế hoạch ban đầu

Phiên bản 4.0 gộp 12 sprint của bản 3.0 thành 6 sprint, giữ toàn bộ khả năng MVP ban đầu,
đồng thời thêm sprint, project templates và custom status. Không coi increment
cơ bản là sản phẩm đã đủ để nghiệm thu toàn bộ MVP.

| Phạm vi | Sprint triển khai/nghiệm thu |
|---|---|
| Foundation, email/password, workspace/roles, task/subtask, My Work | Kế thừa và chốt R1; regression R6 |
| Sprint và custom status/cột board | R1 |
| Project templates từ mẫu hệ thống hoặc project hiện tại | R1; mở rộng nhiều board ở R2 |
| Calendar và timer cơ bản | R3 |
| Summary và Excel cơ bản | R5 |
| Google sign-in, attachments, Inbox/nhắc việc, durable jobs | R2 |
| Nhiều board, cột/WIP, filters và realtime/optimistic rollback | R2 |
| Calendar day/week/month/list, kéo/resize/copy, nhiều assignee | R3 |
| Concurrent timers, pause/resume/audit và summed/union duration | R3 |
| Jira OAuth, mapping, import và webhook | R4 |
| Jira two-way sync, retry/dead-letter, conflict và publish manual task | R4 |
| Dashboard/trends/workload, daily aggregates, Excel nền đầy đủ | R5 |
| Security, performance, UAT, deploy/rollback và backup/restore | R6 |

### Phạm vi phát hành

- Có toàn bộ các hàng trong bảng trên; quyền được kiểm tra tại server cho mọi API,
  realtime subscription, attachment và export download.
- Giữ desktop-first, tablet và tác vụ mobile-browser thiết yếu; kiểm tra accessibility,
  timezone, loading/empty/error và cập nhật tài liệu mỗi increment.
- Các giới hạn một timer, một assignee/phiên, một board và Excel đồng bộ ở các increment cơ bản
  chỉ là bước chuyển tiếp, bắt buộc được thay thế ở các increment hoàn thiện trước full-MVP release.
- Còn ngoài MVP: native mobile app/offline, Chrome extension, recurring tasks/lịch ngoài,
  template marketplace/version propagation, sprint analytics nâng cao và sprint song song.
  Đây là mở rộng sau MVP, không phải phần bị cắt từ MVP gốc.
- Redis/microservices chỉ thêm khi có số đo; không phải điều kiện đầy đủ chức năng.

### Quy tắc chung

- Giữ modular monolith, PostgreSQL và cấu trúc module hiện có; chưa thêm Redis,
  message broker hay microservices.
- Mọi API đọc/ghi kiểm tra membership và quyền ở backend. Ẩn nút trên UI không
  thay thế authorization. Truy vấn luôn giới hạn đúng workspace/resource.
- Thay đổi schema bằng migration SQL mới; không sửa migration đã áp dụng.
  Theo workflow database-first của repository, không sửa file generated bằng tay.
- Dùng row version cho các cập nhật có thể xung đột. Thao tác nhiều bản ghi phải
  có transaction; lỗi không được để lại trạng thái dở dang.
- Không ghi password, token hoặc dữ liệu nhạy cảm vào log.
- Tái sử dụng UI và API hiện có. Không mở rộng kiến trúc chỉ để chuẩn bị tính
  năng ngoài phạm vi MVP.

## 3. Definition of Ready và Definition of Done

### Ready

Story có hành vi người dùng, tiêu chí nghiệm thu, permission matrix, thay đổi
schema/API, tình huống lỗi và dependency rõ ràng. Ước lượng dựa trên code hiện có
trước khi đưa vào sprint. SCRUM-40/41 kế thừa ticket cũ; SCRUM-42–89 là mã
đề xuất cho công việc mới, cần đối chiếu Jira trước khi dùng chính thức.

### Done cho từng story

- Hoạt động từ UI đến database trên môi trường tích hợp; loading/empty/error và
  retry có hành vi rõ ràng.
- Migration mới chạy được trên database sạch và nâng cấp database hiện có.
- Backend build, frontend lint/type-check/build và test liên quan đều qua.
- Có test backend cho luật nghiệp vụ, transaction, concurrency và quyền có rủi ro;
  có test UI/E2E cho luồng tương tác quan trọng bị tác động.
- Kiểm tra workspace isolation và quyền Viewer cho API mới.
- Có demo, tài liệu cập nhật và kết quả nghiệm thu. Không đánh dấu Done chỉ vì có tab.

### Quality gates

```bash
dotnet build server/TempoDesk.sln
dotnet test server/TempoDesk.sln --no-build
npm --prefix client/web run lint
npm --prefix client/web run build
npm --prefix client/web run format:check
```

MVP-R1 bổ sung test runner frontend và script `test`, `test:e2e`; sau khi có,
CI phải chạy component/unit test và critical E2E với PostgreSQL thật cùng API.
Không giả định các script này đã tồn tại. Tiếp tục dependency audit theo CI hiện có.

## 4. Tổng quan 6 sprint còn lại

| Sprint | Phạm vi đầy đủ | Ticket SCRUM | Phụ thuộc |
|---|---|---|---|
| MVP-R1 | Task/board, custom status, sprint và project templates | 40–49 | Nền tảng hiện có |
| MVP-R2 | Google, attachments, Inbox/reminders/jobs, nhiều board/WIP, realtime | 62–69 | R1 |
| MVP-R3 | Calendar đầy đủ và concurrent timers | 50–53, 70–77 | R1–R2 |
| MVP-R4 | Jira connection/import và two-way sync/conflict | 78–85 | R2–R3 |
| MVP-R5 | Dashboard, analytics và Excel nền đầy đủ | 54–57, 86–89 | R3–R4, jobs R2 |
| MVP-R6 | Hardening, security, performance, UAT và phát hành | 58–61 | R1–R5 Done |

- Giữ nguyên toàn bộ 50 ticket SCRUM-40–89 và tiêu chí nghiệm thu; chỉ đổi nhóm sprint.
- Mã SCRUM-42–89 vẫn là mã đề xuất, chưa xác nhận/tạo trên Jira.
- Mỗi sprint tham chiếu 4 tuần, tổng 24 tuần; gộp sprint không tự giảm khối lượng.
- Mỗi tuần demo một increment; hoàn thiện backend/UI/test theo dependency của ticket.
- Các increment cơ bản và hoàn thiện cùng một sprint được mô tả riêng bên dưới để
  giữ traceability. Chúng không phải sprint bổ sung và chưa đủ để đóng sprint riêng.
- R1 template một board được mở rộng thành multi-board ở R2. R3 phải hoàn thành
  concurrent timer/multi-assignee, R5 phải hoàn thành background Excel trước khi Done.

## 5. MVP-R1 — Task/board, custom status, sprint và project templates

### Increment 1: Hoàn thiện task/board và quản lý sprint

#### Mục tiêu

Khép kín luồng tạo project → tạo/giao task → đưa vào sprint → kéo trạng thái →
hoàn thành → đóng sprint. Sửa hồi quy nền tảng trước khi mở tính năng mới.

#### Stories

| ID | Công việc | Ưu tiên |
|---|---|---|
| SCRUM-40 | Đối chiếu và chốt project/task/subtask, assignment, comment, My Work hiện có | P0 |
| SCRUM-42 | Schema, luật nghiệp vụ và API sprint | P0 |
| SCRUM-43 | UI backlog, tạo/sửa sprint, bắt đầu/hoàn thành sprint | P0 |
| SCRUM-44 | Lọc board theo sprint/backlog; giữ kéo thả và thứ tự sau reload | P0 |
| SCRUM-41 | Frontend test runner, critical E2E và tích hợp CI | P0 |
| SCRUM-45 | Status/cột board tùy chỉnh: schema, API, UI, migration và test | P0 |

#### Status/cột board tùy chỉnh — SCRUM-45

##### Hành vi và phạm vi

- Mỗi project có một board trong MVP; mỗi status tương ứng một cột. Owner/Admin
  có thể thêm status (ví dụ Review, Testing, Blocked), đổi tên/màu, kéo đổi thứ tự
  cột và xóa status. Member được chuyển task, Viewer chỉ xem.
- Status có ID ổn định, tên hiển thị, màu và nhóm nghiệp vụ: `todo` (chưa bắt đầu),
  `in_progress` (đang xử lý), `done` (hoàn thành). Tên do user tùy chỉnh; nhóm dùng
  chung cho sprint, My Work và báo cáo. Review/Testing thường thuộc in_progress.
- Project mới mặc định có To do/todo, In progress/in_progress, Done/done. Có thể
  có nhiều status cùng nhóm; phải còn ít nhất một status mỗi nhóm và đúng một
  status mặc định thuộc nhóm todo để tạo task nhanh.
- Nhóm được chọn khi tạo status và không đổi sau đó trong MVP, tránh đổi ý nghĩa
  hoàn thành của hàng loạt task. Muốn đổi nhóm: tạo status mới rồi chuyển task.
- Đổi tên/màu/thứ tự không đổi nhóm hoặc ID, không làm mất task. Chuyển task
  giữa cột cập nhật status và thứ tự trong cùng transaction, có row version/audit.
  Subtask có status riêng; không tự hoàn thành subtask khi parent chuyển sang Done.
- Xóa status có task phải chọn status thay thế cùng project, hiển thị số task bị
  ảnh hưởng và xác nhận. Di chuyển toàn bộ task/subtask tham chiếu (kể cả soft-deleted),
  ghi activity và xóa status trong cùng transaction; không cascade-delete task.
  Đích khác nhóm phải cảnh báo thay đổi ý nghĩa hoàn thành. Không xóa status mặc định
  nếu chưa đặt một status todo khác làm mặc định hoặc chọn thay thế làm mặc định.
- Snapshot sprint đã đóng giữ ID/tên/nhóm status lúc đóng. Xóa/đổi tên status hiện tại
  không sửa lịch sử snapshot; mọi task hiện tại vẫn phải tham chiếu status hợp lệ.

##### Schema và API

- Thêm `project_task_statuses`: id, workspace_id, project_id, name, normalized_name,
  color, category, sort_key, is_default, created_at, updated_at, row_version.
- Unique tên chuẩn hóa trong project; validate tên trim không rỗng, tối đa 100 ký tự,
  màu theo palette cho phép, category hợp lệ. Partial unique index chặn nhiều default.
- Thêm `tasks.status_id` và composite foreign key theo workspace/project/status để
  chặn cross-project. Status ID là nguồn dữ liệu chính; bỏ trường enum status cũ
  sau khi cập nhật callers, không giữ hai nguồn có thể lệch nhau.
- Migration seed ba status cho mọi project hiện có, map enum task cũ sang status ID,
  kiểm tra không có task thiếu mapping trước khi bật NOT NULL/FK. Không reset dữ liệu.
- API list/create/update metadata/reorder/delete-with-replacement và set-default;
  API create/update/move task nhận statusId. Response trả status ID, tên, màu,
  category và thứ tự để UI không hard-code ba cột.
- Các mutation cấu hình khóa/serialize theo project, kiểm tra row version để hai
  request không cùng xóa status cuối nhóm hoặc đổi default trái quy tắc.
- Cập nhật toàn bộ task API, validators, board/filter, form/detail, My Work, summary,
  sprint snapshot và tests/fixtures. Đóng sprint xét category=done, không xét tên cột.

##### UI, kiểm thử và nghiệm thu

- Có Add status trên board và Board settings cho rename/color/reorder/default/delete;
  chỉ Owner/Admin thấy action quản lý. Form task và bộ lọc lấy danh sách status động.
- Filter status dùng ID; sau xóa status hoặc đổi project phải tải lại cấu hình và
  bỏ filter không còn hợp lệ. Hiển thị lỗi conflict và tải lại dữ liệu khi lưu thất bại.
- E2E thêm Review → kéo task vào Review → đổi tên/màu → sắp xếp cột → reload;
  mọi cấu hình và task giữ đúng. Tạo task nhanh dùng default status của project.
- Test tên trùng/không hợp lệ, cross-workspace, quyền Member/Viewer, xóa status có
  task/subtask/soft-deleted task, xóa status cuối nhóm và default, request đồng thời.
- Test migration database cũ, sprint hoàn thành qua status tên tùy chỉnh, snapshot
  không đổi khi rename/delete và rollback toàn bộ khi chuyển task trước xóa thất bại.

#### Database và backend

- Thêm `project_sprints`: id, workspace_id, project_id, name, goal, start_date,
  end_date, status (`draft`, `active`, `completed`), started_at, completed_at,
  created_by_user_id, created_at, updated_at và row_version.
- Ngày kế hoạch là date-only; timestamp sự kiện dùng UTC. Bắt buộc end_date
  không trước start_date. Thời gian thực tế bắt đầu/kết thúc lưu riêng.
- Thêm `tasks.sprint_id` nullable, index theo workspace/project/sprint; null là backlog.
  Foreign key phải chặn task tham chiếu sprint của project/workspace khác.
- Unique partial index bảo đảm tối đa một sprint active/project, kể cả khi hai
  request bắt đầu sprint đồng thời.
- Task cấp cao nhất quyết định sprint; subtask đi theo parent. API không cho
  gán subtask sang sprint khác; đổi parent/sprint cập nhật nhất quán trong transaction.
- API: list/create/update draft, start, complete, delete draft và chuyển task.
  Completed sprint chỉ đọc; không sửa ngày hoặc phân bổ task sau khi đóng.
- Start chỉ áp dụng cho draft. Task chỉ được chuyển vào draft/active sprint;
  chặn chuyển khỏi completed sprint. Thay đổi có row version và activity log.
- Complete nhận đích cho task chưa xong: backlog hoặc một draft sprint cùng project.
  Chuyển parent và subtask còn thuộc parent cùng nhau; giữ nguyên trạng thái.
  Nếu parent chưa thuộc nhóm done thì chuyển cả cây, kể cả subtask thuộc nhóm done,
  để giữ cùng sprint. Chặn đóng khi parent thuộc nhóm done nhưng còn subtask chưa
  thuộc nhóm done và yêu cầu xử lý trước.
  Lưu snapshot task/status khi đóng để lịch sử không phụ thuộc trạng thái tương lai.
- Complete và chuyển task trong cùng transaction. Double-click/retry không được
  chuyển lần hai; request cũ nhận conflict và UI tải lại trạng thái hiện tại.
- Delete chỉ cho draft không có task; draft có task phải chuyển task ra trước.
- Owner/Admin quản lý vòng đời sprint. Member quản lý task và đưa task vào
  draft/active sprint theo quyền task hiện có. Viewer chỉ đọc.
- Project archive không cho sửa sprint/task; giữ lịch sử sprint để tra cứu.

#### Frontend

- Backlog hiển thị task chưa vào sprint và các draft sprint; tạo task tại đúng ngữ cảnh.
- Dialog tạo/sửa sprint có tên, mục tiêu, ngày; hành động start/complete có trạng thái
  saving, lỗi validation/conflict và hướng dẫn xử lý.
- Board có chọn active sprint, sprint cụ thể hoặc backlog; hiển thị tên/mục tiêu/ngày.
- Đóng sprint hiển thị số task hoàn thành/chưa xong và chọn đích trước khi xác nhận.
- Sau lưu tải lại dữ liệu có thẩm quyền; không để task cũ tồn tại khi đổi project.

#### Kiểm thử và nghiệm thu

- E2E tạo project → task/subtask → assign → comment → sprint → move → reload → complete.
- Hai request start cùng lúc chỉ một thành công; complete đồng thời với task move
  không mất task và không để task thuộc sprint đã đóng sai quy tắc.
- Test chuyển parent/subtask, xóa draft có task, project archive và quyền khác workspace.
- Test đổi workspace/project, lỗi lưu board và Viewer không thể sửa qua API.
- Demo hai user cùng project; refresh thể hiện dữ liệu mới nhất. Realtime tự động
  không phải điều kiện Done của R1; realtime bắt buộc đạt ở R2 trước phát hành.

### Increment 2: Project templates

#### Mục tiêu

Tạo project mới nhanh từ cấu trúc mẫu và lưu cấu trúc project đang dùng làm mẫu.

#### Stories

| ID | Công việc | Ưu tiên |
|---|---|---|
| SCRUM-46 | Template schema, validation và ba mẫu hệ thống | P0 |
| SCRUM-47 | API lưu project thành template và tạo project từ template | P0 |
| SCRUM-48 | UI chọn/xem trước mẫu, lưu mẫu và quản lý mẫu workspace | P0 |
| SCRUM-49 | Test clone, rollback, quyền và hồi quy project creation | P0 |

#### Phạm vi dữ liệu và hành vi

- Mẫu hệ thống: Kanban đơn giản, Scrum theo sprint, Checklist công việc.
- Sao chép cấu hình status của board: tên, màu, category, thứ tự và default. Ba mẫu
  hệ thống dùng bộ status mặc định; mẫu tự lưu giữ cấu hình đã tùy chỉnh ở R1.
  Scrum bật backlog/sprint, không tạo lịch/active sprint tự động; Checklist dùng task/subtask mẫu.
- Template lưu tên, mô tả, loại, schema_version, owner workspace (null cho mẫu hệ
  thống), creator và cấu trúc task/subtask, label, priority, estimate, thứ tự.
- Chọn mô hình persistence nhỏ nhất phù hợp; nếu dùng JSONB, validate đầy đủ schema,
  giới hạn kích thước/số task và reference parent trước khi ghi hoặc clone.
- Không sao chép assignee, ngày tháng, trạng thái hoàn thành, comment, activity,
  time entry, dữ liệu timer, sprint cũ hoặc dữ liệu tích hợp.
- Task tạo từ mẫu bắt đầu ở status mặc định thuộc category todo của project mới,
  thuộc backlog; không sao chép trạng thái hoàn thành của task nguồn. Người dùng
  chọn ngày/assignee sau; mọi status được tạo với ID mới, không giữ reference nguồn.
- Preview và màn hình xác nhận nêu rõ các trường được sao chép. Việc lưu mẫu là
  snapshot; chỉnh template không cập nhật project đã tạo.
- Label trong project mới dùng label của workspace đích, deduplicate theo quy tắc
  chuẩn hóa hiện có. Map parent bằng ID mới; không giữ ID task nguồn.

#### Database, API và quyền

- Thêm `project_templates` với metadata, payload/child records và row_version.
  Index workspace/type/name theo truy vấn thực tế.
- Owner/Admin tạo project từ mẫu, lưu project thành mẫu, sửa metadata và xóa mẫu
  workspace. Member/Viewer chỉ xem mẫu trong workspace đang có quyền truy cập.
- Mẫu hệ thống read-only. Không đọc hoặc dùng template workspace khác.
- API list/get/create-from-project/update-metadata/delete và create-project-from-template.
  Validate nguồn và đích bằng quyền server; tạo project, status, task và label trong transaction.
- Giới hạn bản đầu: tối đa 200 task/subtask mỗi template. Template vượt giới hạn
  bị từ chối trước mutation; không âm thầm cắt bớt nội dung.
- Chống double-submit bằng request ID cho create-from-template; cùng user/workspace
  và request ID trả cùng kết quả, payload khác cùng key bị conflict.

#### Kiểm thử và nghiệm thu

- Tạo project từ cả ba mẫu; lưu project hiện tại thành mẫu rồi dùng lại.
- Test mapping parent/label/status ID mới, default/category và thứ tự cột; dữ liệu
  không được sao chép và payload invalid/quá giới hạn. Thiếu status của một category
  hoặc default không hợp lệ phải bị từ chối trước khi clone.
- Gây lỗi giữa transaction không để lại project/task một phần.
- Hai lần gửi cùng request ID chỉ tạo một project; task mới có ID và activity mới.
- Xóa mẫu không xóa hoặc thay đổi project đã được tạo từ mẫu.

## 6. MVP-R2 — Identity, files, Inbox/jobs và collaboration realtime

### Increment 1: Identity bổ sung, attachments, Inbox và durable jobs

#### Mục tiêu và phụ thuộc

Hoàn thành identity bổ sung, attachments, inbox và durable jobs theo phạm vi MVP gốc. Phụ thuộc: R1.

#### Stories và tiêu chí nghiệm thu

##### SCRUM-62 — Google sign-in và account linking

OAuth/OIDC có state/nonce và callback allowlist; xác minh issuer/audience/email_verified. Không tự nối account chỉ dựa vào email chưa chứng minh; linking yêu cầu đăng nhập/xác thực lại. Test callback giả, email trùng và logout/revoke.

##### SCRUM-63 — Task attachments và object storage

Thêm task_attachments và storage adapter; metadata workspace/task/uploader, tên, media type, size, object key. Kiểm tra loại/kích thước và quyền upload/download/delete, không dùng tên file làm object path. File pending không công khai; upload lỗi có cleanup, download kiểm tra quyền tại request.

##### SCRUM-64 — PostgreSQL durable jobs và Worker recovery

Thêm background_jobs/attempts với idempotency key, attempt, next_run, lease và dead-letter. Claim FOR UPDATE SKIP LOCKED, không giữ DB transaction qua network I/O; retry bounded/backoff, reclaim khi worker chết. Hai Worker không tạo duplicate effect; audit replay và lỗi an toàn.

##### SCRUM-65 — Inbox, reminders và notification preferences

Thêm notifications/preferences và job nhắc hạn theo timezone; Inbox unread/read, deep link và opt-out. Dedupe theo user/task/reminder window; hủy nhắc khi task done hoặc mất membership. Delivery in-app/email, mail local giả lập và production sender; test retry không gửi lặp ngoài luật đã định.

#### Quality gate

Migration SQL nâng cấp database cũ và database sạch; API/permission/concurrency tests
và critical E2E đều qua. Demo luồng thành công và phục hồi lỗi trên staging; áp dụng
Definition of Done chung. Chưa đạt acceptance thì chưa đóng sprint.

### Increment 2: Nhiều board, WIP, filters và realtime

#### Mục tiêu và phụ thuộc

Hoàn thành nhiều board, wip, filters và realtime theo phạm vi MVP gốc. Phụ thuộc: R1 và SCRUM-64.

#### Stories và tiêu chí nghiệm thu

##### SCRUM-66 — Multi-board và ánh xạ cột/status

Thêm boards/board_columns, board_id/column_id cho task; backfill board mặc định và cột từ custom status R1. Status vẫn thuộc project; cột map một status, mỗi status xuất hiện tối đa một lần/board. Mỗi task thuộc đúng một board/cột hợp lệ; FK chặn cross-project. Subtask được map cùng board parent. Không xóa board/cột có task nếu chưa remap; bảo vệ default và archived project.

##### SCRUM-67 — WIP limits, fractional ordering và bộ lọc đầy đủ

Cấu hình WIP warning/block theo cột, kiểm tra transaction khi hai user move; fractional sort key/rebalance và row version. Filters assignee/label/priority/deadline/source; source Jira badge dùng chung. Move giữa board cùng project kiểm tra mapping/status, assignment và sprint; test reload giữ thứ tự và WIP race.

##### SCRUM-68 — SignalR và optimistic board updates

Hub groups theo workspace/project/board sau authorization; chỉ broadcast sau commit qua outbox/job. Membership revoke chặn subscribe/reconnect và loại connection khỏi group, không để nhận event sau thu hồi quyền. UI optimistic rollback khi 403/409/5xx, version/dedupe, reconnect refetch để bù event mất.

##### SCRUM-69 — Multi-board templates và E2E collaboration

Template R1 lưu board/cột/WIP/status mapping/order/default; clone ID mới và reset task về cột todo/default của board đích. Map sprint snapshot theo ID/name/category. Hai browser test create/update/move/delete, rollback, reconnect và Viewer; test migration project cũ và clone multi-board không rò workspace.

#### Quality gate

Migration SQL nâng cấp database cũ và database sạch; API/permission/concurrency tests
và critical E2E đều qua. Demo luồng thành công và phục hồi lỗi trên staging; áp dụng
Definition of Done chung. Chưa đạt acceptance thì chưa đóng sprint.

## 7. MVP-R3 — Calendar đầy đủ và concurrent time tracking

### Increment 1: Calendar và time tracking cơ bản

> Increment nền tảng: giới hạn một timer/user và một assignee/phiên chỉ áp dụng
> trong R3; R3/R3 phải nâng cấp trước khi nghiệm thu MVP đầy đủ.

#### Mục tiêu

Lập kế hoạch bằng phiên làm việc và ghi actual time cho task; phân biệt rõ thời
gian dự kiến, thời gian được lên lịch và thời gian thực tế.

#### Stories

| ID | Công việc | Ưu tiên |
|---|---|---|
| SCRUM-50 | Work session schema/API và calendar query theo khoảng ngày | P0 |
| SCRUM-51 | Calendar tuần, list view và form tạo/sửa phiên | P0 |
| SCRUM-52 | Timer start/stop và time entry thủ công có audit | P0 |
| SCRUM-53 | Test timezone, concurrency, quyền và E2E lịch/timer | P0 |

#### Database và backend

- `work_sessions`: workspace/project/task, assigned_user_id, planned_start/end,
  creator, timestamps, row_version. Bản đầu mỗi phiên gán một thành viên đang active.
- Một task có nhiều session; cho phép session kế hoạch chồng lấn, UI cảnh báo rõ.
  Đổi session không tự đổi task due date hoặc estimate.
- `time_entries`: workspace/project/task, user_id, start/end, source (`timer`, `manual`),
  timestamps, row_version. End null biểu thị timer đang chạy.
- Unique partial index chỉ một entry mở/user trên toàn hệ thống. Start timer mới
  khi còn timer cũ trả conflict, kèm đường xử lý timer hiện tại trong phạm vi quyền.
- Interval lưu UTC; end phải sau start. Manual entry không được nằm trong tương lai
  hoặc chồng entry của cùng user; xét cả timer mở. Kiểm tra và ghi trong transaction
  với cơ chế serialize theo user để tránh hai request tạo overlap cùng lúc.
- Start/stop kiểm tra version; stop lặp không tạo interval mới. Refresh hoặc đóng
  browser không dừng timer; duration tính từ server timestamp.
- User sửa/xóa time entry của mình khi còn quyền workspace; lưu audit actor và giá trị
  trước/sau. Không cho user tự sửa entry của người khác trong MVP.
- Owner/Admin/Member lên lịch theo quyền task; Viewer chỉ đọc và không ghi time.
  Khi mất membership, timer được đóng tại thời điểm thu hồi trong cùng transaction;
  archive project cũng đóng các timer liên quan. Lịch sử được giữ lại.
- Query theo range có giới hạn tối đa 90 ngày, task và member trong workspace được phép.

#### Frontend

- Calendar tuần và list view, form chọn task/member/start/end; lọc “tôi” hoặc toàn nhóm.
- Hiển thị timezone đang dùng; nhận input giờ local và gửi UTC. Test ngày đổi DST;
  giờ không tồn tại/không rõ phải được từ chối hoặc yêu cầu người dùng xác định offset.
- Nút start/stop trên task và chỉ báo timer hiện tại dùng chung toàn ứng dụng.
- Form ghi giờ thủ công, xem/sửa lịch sử và thông báo conflict khi timer đã đổi ở tab khác.
- Kéo/resize calendar triển khai ở R3; Timeline biểu diễn task theo khoảng ngày
  có thể dùng dữ liệu lịch, không thay thế calendar planning. Gantt dependency nâng cao
  không phải tiêu chí MVP gốc.

#### Kiểm thử và nghiệm thu

- E2E tạo hai session cho một task, sửa giờ, reload, start/stop và ghi manual time.
- Hai tab start đồng thời chỉ một timer mở. Test stop lặp và timer qua nửa đêm.
- Test overlap manual/timer, timezone/DST, end <= start, mất membership và archive.
- Planned time và actual time hiển thị riêng; không cộng session vào actual.

### Increment 2: Calendar planning đầy đủ

#### Mục tiêu và phụ thuộc

Hoàn thành calendar planning đầy đủ theo phạm vi MVP gốc. Phụ thuộc: increment nền tảng SCRUM-50–53 cùng sprint và realtime R2.

#### Stories và tiêu chí nghiệm thu

##### SCRUM-70 — Multi-assignee work sessions và calendar API

Thêm session_assignees; migrate assigned_user_id cũ sang link, sau đó cập nhật callers và bỏ nguồn trùng. API create/move/resize/copy/delete và query range/member list. Session có estimate/status, UTC, version; tất cả assignee phải active trong workspace. Copy tạo ID/audit mới; task deadline không tự đổi.

##### SCRUM-71 — Day/week/month/list và lọc thành viên

Calendar bốn view, sidebar task chưa lên lịch, filter all/self/multi-member, màu theo member/project. Session overlap hiển thị cạnh nhau; keyboard/form thay thế thao tác kéo. Một task có nhiều phiên, Personal không hiện qua Team calendar.

##### SCRUM-72 — Kéo task, move/resize/copy session và realtime

Kéo task vào lịch tạo session, drag move, resize duration và copy; optimistic rollback/refetch khi conflict/lỗi. Test timezone/DST, gap/fold, qua nửa đêm và interval hợp lệ. Realtime cập nhật đa tab qua R2, không nhân bản session.

##### SCRUM-73 — Acceptance calendar trên PostgreSQL và hai browser

E2E create/move/resize/copy/delete nhiều phiên, overlap, multi-assignee filter; request trùng và hai thao tác stale version. API cross-workspace, removed member và read-only Viewer đều đúng; query có range/row limits và test hiệu năng.

#### Quality gate

Migration SQL nâng cấp database cũ và database sạch; API/permission/concurrency tests
và critical E2E đều qua. Demo luồng thành công và phục hồi lỗi trên staging; áp dụng
Definition of Done chung. Chưa đạt acceptance thì chưa đóng sprint.

### Increment 3: Concurrent timers và thời lượng chồng lấn

#### Mục tiêu và phụ thuộc

Hoàn thành concurrent timers và thời lượng chồng lấn theo phạm vi MVP gốc. Phụ thuộc: increment nền tảng SCRUM-50–53 cùng sprint và realtime R2.

#### Stories và tiêu chí nghiệm thu

##### SCRUM-74 — Logical timers, interval events và migration

API StartTimer/PauseTimer/ResumeTimer/StopTimer. Thêm logical timer/state và timer_events; backfill R3 entry, bỏ unique một open entry/user. Mỗi timer có tối đa một interval mở; start/pause/resume/stop theo state machine, idempotency request key và version. Cho nhiều timer/user kể cả khác task; trả cảnh báo active timers nhưng không block.

##### SCRUM-75 — Summed/union duration và manual corrections

Hàm tính duration summed và union cho giao/lồng/rời, cắt theo [from,to) và timezone report. Cho phép manual interval chồng lấn có cảnh báo, thay luật cấm overlap R3; sửa có lý do/audit. Union tính trên tập interval sau filter và theo member, không trộn giờ nhiều user thành giờ lao động một người.

##### SCRUM-76 — Global multi-timer tray và realtime

Tray nhiều timer, task detail/session controls, time-entry history sửa với lý do. Hiển thị planned, actual summed và non-overlapping tách biệt; reload không dừng timer. Đồng bộ pause/resume/stop giữa tab/thiết bị; server timestamp là nguồn chuẩn.

##### SCRUM-77 — Acceptance timer concurrency và quyền

Test hai timer đồng thời, pause/resume nhiều lần, request lặp, crash/reconnect, interval qua DST/ngày. Hai request cùng timer không tạo hai interval; removed membership/archive đóng tất cả timer liên quan, không ảnh hưởng workspace còn quyền. E2E báo cáo summed/union khớp fixtures.

#### Quality gate

Migration SQL nâng cấp database cũ và database sạch; API/permission/concurrency tests
và critical E2E đều qua. Demo luồng thành công và phục hồi lỗi trên staging; áp dụng
Definition of Done chung. Chưa đạt acceptance thì chưa đóng sprint.

## 8. MVP-R4 — Jira connection và đồng bộ hai chiều

### Increment 1: Jira Cloud connection và initial import

#### Mục tiêu và phụ thuộc

Hoàn thành jira cloud connection và initial import theo phạm vi MVP gốc. Phụ thuộc: R2 jobs và R2 board.

#### Stories và tiêu chí nghiệm thu

##### SCRUM-78 — Jira OAuth và vòng đời connection

Thêm jira_connections; auth code state/PKCE phù hợp provider, site accessible resources, select/disconnect và token refresh concurrency. Token mã hóa at rest, key ring bền vững và luân chuyển; không log secret. Owner/Admin cấu hình; stub test state mismatch, refresh fail, disconnect thu hồi job.

##### SCRUM-79 — Project/status/user mapping và wizard

Thêm jira_project/status/user_mappings; wizard site/project/issue type/status/user, map status với board column, assignee/deadline. Validate permission và mapping thiếu; remap/delete column bị chặn khi đang được integration dùng trừ khi thay mapping an toàn.

##### SCRUM-80 — Initial import phân trang và idempotency

Thêm jira_issue_mappings unique connection/issue ID; import JQL/pagination qua Worker có progress/checkpoint, retry và resume. Tasks source Jira có issue key/URL/badge. Import lại không duplicate, task manual không bị nhập nhầm; test page lặp và partial failure.

##### SCRUM-81 — Webhook ingestion, registration và renewal

Thêm jira_webhook_events; validate nguồn/auth theo khả năng provider và verify tenant/issue bằng API khi cần, giới hạn payload/rate. Lưu event bền vững trước ack, dedupe ID và queue xử lý. Lưu expiration, gia hạn qua Worker; không mất event khi crash. Contract tests dùng stub, không phụ thuộc tenant live trong CI.

#### Quality gate

Migration SQL nâng cấp database cũ và database sạch; API/permission/concurrency tests
và critical E2E đều qua. Demo luồng thành công và phục hồi lỗi trên staging; áp dụng
Definition of Done chung. Chưa đạt acceptance thì chưa đóng sprint.

### Increment 2: Jira two-way sync và conflict resolution

#### Mục tiêu và phụ thuộc

Hoàn thành jira two-way sync và conflict resolution theo phạm vi MVP gốc. Phụ thuộc: increment connection/import SCRUM-78–81 cùng sprint.

#### Stories và tiêu chí nghiệm thu

##### SCRUM-82 — Transactional outbox và app-to-Jira sync

Thêm jira_sync_jobs/conflicts và source version/correlation. Ghi edit local cùng outbox trong transaction; Worker sync field được map sau commit. Timeout/429 Retry-After/5xx retry bounded, auth/mapping lỗi cần người xử lý; dead-letter/replay có quyền và idempotency.

##### SCRUM-83 — Jira-to-app merge và chống vòng lặp

Webhook queued áp dụng theo issue/version và baseline từng field. Different-field merge tự động, same-field conflict có snapshot hai phía; stale/out-of-order event không ghi đè bản mới. Echo metadata chống sync loop; kiểm tra xóa/archive và reconnect policies rõ ràng, không hard-delete dữ liệu local âm thầm.

##### SCRUM-84 — Conflict UI, retry và publish manual task

UI Synced/Syncing/Failed/Conflict, chi tiết mapping/permission, retry và chọn giá trị theo field. Publish manual task chỉ khi user chủ động, duplicate-submit không tạo issue trùng; external API timeout không rõ kết quả phải reconcile trước retry create.

##### SCRUM-85 — Acceptance sync và phục hồi Worker

Stub tests two-way, pagination/rate-limit, duplicate/out-of-order webhook, same-field conflict/different-field merge, retry/dead-letter và renew. Kill Worker rồi phục hồi không mất edit; hai Worker không duplicate effects; E2E conflict resolution và publish payload đúng.

#### Quality gate

Migration SQL nâng cấp database cũ và database sạch; API/permission/concurrency tests
và critical E2E đều qua. Demo luồng thành công và phục hồi lỗi trên staging; áp dụng
Definition of Done chung. Chưa đạt acceptance thì chưa đóng sprint.

## 9. MVP-R5 — Dashboard, analytics và export Excel

### Increment 1: Báo cáo cơ bản và Excel

> Increment nền tảng: export đồng bộ giới hạn 5.000 dòng ở đây được nâng cấp
> thành export nền và báo cáo đầy đủ trong increment 2 cùng sprint R5.
> Có thể dùng chung implementation; không bắt buộc phát hành/vận hành hai hệ thống export.

#### Mục tiêu

Tận dụng Summary đã có để xem tiến độ, overdue và thời gian; Excel phản ánh đúng
bộ lọc và quyền truy cập của báo cáo.

#### Stories

| ID | Công việc | Ưu tiên |
|---|---|---|
| SCRUM-54 | Query báo cáo và quy tắc metric thống nhất | P0 |
| SCRUM-55 | UI bộ lọc workspace/project/sprint/member/date và summary | P0 |
| SCRUM-56 | Excel export đồng bộ có giới hạn và authenticated download | P0 |
| SCRUM-57 | Test metric, đối chiếu export và phân quyền | P0 |

#### Quy tắc báo cáo

- Task counts theo status ID/tên tùy chỉnh, priority, assignee; tổng hợp xuyên project
  theo category, không gộp chỉ vì trùng tên. Completion = số task category done/total;
  mẫu số 0 trả 0%.
  Ghi rõ đơn vị task/subtask và áp dụng giống nhau giữa UI và Excel.
- Overdue = due_date trước ngày hiện tại theo timezone báo cáo và status.category != done.
- Estimate là estimated minutes hiện tại; planned là tổng duration work_sessions;
  actual là time_entries đã đóng. Timer đang chạy hiển thị riêng, không đưa vào export.
- Khoảng thời gian là [from, to); actual/planned giao với khoảng được lọc phải được
  cắt tại biên trước khi cộng. Bộ lọc member dùng assignee cho task counts, assigned
  user cho planned và chủ time entry cho actual; UI giải thích rõ khác biệt.
- Task counts là trạng thái hiện tại, không phải biểu đồ lịch sử. Bộ lọc date cho
  task counts dựa trên due date; task không có due date được hiển thị thành nhóm
  riêng khi không lọc date. Khi có date filter, loại task không có due date.
- Không join trực tiếp nhiều assignee/label làm nhân đôi actual time. Đếm task distinct.
- Sprint completed dùng snapshot R1 cho kết quả lúc đóng; estimate và actual hiện tại
  phải ghi nhãn riêng, không trình bày thành lịch sử sprint bất biến.

#### API, UI và export

- Backend cung cấp summary/detail từ cùng bộ lọc đã validate; frontend không tải
  toàn bộ workspace chỉ để tính thống kê.
- Date range tối đa 90 ngày; query list có pagination. Lưu timezone vào request/export.
- Workbook gồm Summary, Tasks và Time Entries; có thời điểm xuất, filter và đơn vị.
- Export đồng bộ tối đa 5.000 dòng chi tiết tổng cộng. Vượt giới hạn trả lỗi có hướng
  dẫn thu hẹp filter; không âm thầm truncate. Dùng lại khả năng document processing
  và thư viện hiện có nếu phù hợp; chưa dựng queue export mới.
- Escape nội dung text do user nhập để Excel không diễn giải thành formula.
- Kiểm tra lại quyền tại request xuất; không có URL public hoặc file dùng chung giữa user.
  Viewer có thể xem/xuất dữ liệu họ được phép xem.

#### Kiểm thử và nghiệm thu

- Fixture có task nhiều assignee, subtask, quá hạn, không deadline, không estimate,
  time entry qua ngày và planned overlap; kết quả đúng theo quy tắc trên.
- E2E lọc project/member/date → xuất → đối chiếu summary và dữ liệu workbook.
- Test formula injection, vượt 5.000 dòng, workspace khác và quyền bị thu hồi.

### Increment 2: Dashboard đầy đủ và background Excel

#### Mục tiêu và phụ thuộc

Hoàn thành dashboard đầy đủ và background excel theo phạm vi MVP gốc. Phụ thuộc: report nền SCRUM-54–57 cùng sprint, timer R3 và Jira R4.

#### Stories và tiêu chí nghiệm thu

##### SCRUM-86 — Daily aggregates và historical metrics

Thêm daily_task_statistics/daily_member_statistics với date/timezone/source và unique aggregation key; job upsert/rebuild idempotent. Dùng activity/event history để đếm completion/overdue tại ngày, không suy lịch sử từ task hiện tại; đánh dấu khoảng trước instrumentation là unavailable, không bịa dữ liệu. Reconcile từ raw entries và sửa correction.

##### SCRUM-87 — Dashboard workload/trends và drill-down

KPI total/completion, status/priority/project/member/source, overdue list/trend, estimate/planned/actual summed/union, workload/member completion và Jira success/failure/conflict. Filters workspace/project/member/date/source/status thống nhất, lưu URL, drill-down có permission và loading/empty/error. Định nghĩa union theo member, realtime task metrics và historical aggregates có freshness label.

##### SCRUM-88 — Excel queue, authenticated download và retention

Thêm report_exports: requester/workspace/filter snapshot/timezone/status/progress/file/expiry/error. Create/status/download/retry qua durable jobs; bốn sheet Summary/Task Details/Time Entries/Member Statistics, formats và values khớp dashboard. Thay export đồng bộ R5 bằng luồng nền; giới hạn ban đầu 366 ngày, 100.000 dòng tổng, 50 MB, hai job/user; từ chối vượt ngưỡng rõ ràng, không truncate. Retention 7 ngày, cleanup idempotent, file private, reauthorize cả generate/download, chống formula injection.

##### SCRUM-89 — Acceptance analytics và export lớn

Fixtures cross-workspace/multi-assignee/overlap/DST/Jira; rerun aggregation không nhân đôi. Workbook đối chiếu filter/metrics và formats, snapshot dữ liệu report/Excel chung revision/as-of. Export lớn không chặn API; revoke quyền, job crash/retry và cleanup chỉ xóa file hết hạn. Performance và query indexes có kết quả đo.

#### Quality gate

Migration SQL nâng cấp database cũ và database sạch; API/permission/concurrency tests
và critical E2E đều qua. Demo luồng thành công và phục hồi lỗi trên staging; áp dụng
Definition of Done chung. Chưa đạt acceptance thì chưa đóng sprint.

## 10. MVP-R6 — Hardening, UAT và phát hành

### Increment 1: Hardening, UAT và phát hành

#### Mục tiêu

Đưa bản đã đạt nghiệm thu chức năng lên môi trường phát hành, có thể triển khai,
khôi phục và vận hành mà không mất dữ liệu.

#### Stories

| ID | Công việc | Ưu tiên |
|---|---|---|
| SCRUM-58 | Regression và kiểm tra security/authorization các module MVP | P0 |
| SCRUM-59 | Kiểm tra tải, query/index và sửa bottleneck có đo lường | P0 |
| SCRUM-60 | Staging/prod config, deploy/rollback, backup/restore và runbook | P0 |
| SCRUM-61 | UAT, sửa lỗi blocker, release notes và smoke checks | P0 |

#### Phạm vi kiểm chứng

- Auth email/password, verify/reset, refresh/session revoke và lời mời workspace
  hoạt động với cấu hình email triển khai thật; không dùng sender giả ở production.
- Rà soát membership/role trên sprint, template, board/realtime, Google linking,
  attachments/Inbox, Jira connection/webhook, jobs, session, timer, report và export;
  kiểm tra IDOR bằng cách thay ID resource của workspace khác.
- E2E: đăng ký/đăng nhập → workspace → project từ template → task/subtask → sprint →
  board → đóng sprint → calendar kéo/resize → concurrent timers → Jira import/sync/
  conflict → dashboard → Excel nền. Google login, attachments và reminders cũng phải qua E2E.
- Kiểm tra lỗi API/mất kết nối, request trùng, conflict và đổi project/workspace;
  UI không báo thành công khi ghi dữ liệu thất bại.
- Test bàn phím, focus dialog, loading/error/empty và các tác vụ mobile thiết yếu.
- Dataset tham chiếu: 20 user hoạt động đồng thời, 10 project × 1.000 task trong một
  workspace và 10.000 time entries. Đây là mục tiêu thử tải ban đầu, cần xác nhận
  theo người dùng pilot và ghi cấu hình máy/môi trường cùng kết quả.
- Mục tiêu staging: p95 API đọc thông thường <= 1 giây; mutation <= 2 giây; không tính
  email/export. Export giới hạn hoàn tất <= 30 giây. Số lỗi quyền hoặc mất dữ liệu = 0.
- Diễn tập upgrade migration với dữ liệu cũ; rollback app chỉ khi schema tương thích.
  Nếu không tương thích, có phương án forward-fix/restore được ghi rõ.
- Backup tự động hằng ngày, kiểm chứng restore trên môi trường riêng; mục tiêu ban
  đầu RPO <= 24 giờ, RTO <= 4 giờ và ghi lại kết quả thực tế.
- Secrets ngoài repository, HTTPS/CORS, dependency audit, health checks và log có
  trace ID; không coi Docker Compose local là deployment production.

#### Điều kiện phát hành

- R1–R5 đạt Done; không còn blocker/critical hoặc lỗi rò rỉ/mất dữ liệu.
- Critical E2E và CI xanh; UAT có người nghiệm thu và kết quả được ghi nhận.
- Runbook deploy/rollback/backup có bằng chứng diễn tập; có release notes và known limits.
- Chuẩn bị bản phát hành và kết quả kiểm chứng trước; chỉ triển khai production khi
  có yêu cầu/ủy quyền phát hành riêng. Tài liệu roadmap không tự cho phép deployment.

## 11. Theo dõi tiến độ, lịch và điều kiện đầy đủ

- MVP-R1–R6 đều Planned; R1 kế thừa code hiện có, không làm lại từ đầu.
- 6 × 4 tuần = 24 tuần là khung tham chiếu từ lúc bắt đầu R1, chưa cam kết ngày
  phát hành hoặc năng suất. Chia ticket/ước lượng theo capacity trước commitment.
- Không cắt phạm vi để giữ thời lượng. Nếu một sprint vượt capacity, điều chỉnh
  lịch sau khi đánh giá; giữ đủ Google/Jira/realtime/calendar/timers/reports/export.
- Demo hằng tuần, kiểm thử và cập nhật docs liên tục. R6 là kiểm chứng tích hợp
  cuối cùng; story ở sprint trước vẫn phải đạt Definition of Done.
- Theo dõi story Done, defects, p95 API, slow queries, queue depth/age, retry/dead-letter,
  webhook delay/renewal, sync conflicts, export duration/size và E2E flakiness.
- Full MVP release chỉ khi R1–R5 Done, toàn bộ bảng đối chiếu mục 1 được nghiệm thu,
  không có blocker/critical, UAT và backup/restore rehearsal có bằng chứng.
- Bảng mapping ticket giữ danh tính SCRUM cũ. Các mã R1-01… và nhãn “Mới v3.0”
  trong ticket index chỉ là lịch sử, không xác định sprint phát triển hiện tại.

### Rủi ro và cách kiểm soát

| Rủi ro | Kiểm soát |
|---|---|
| Phạm vi đủ nhưng vượt capacity | Re-estimate và tăng thời gian/số sprint; không cắt chức năng âm thầm |
| Multi-board/status migration làm lệch task | Backfill/FK, default mapping, clone tests và restore rehearsal |
| Calendar/timezone/overlap làm sai số liệu | UTC, event history, DST fixtures và union theo member |
| Worker/realtime/Jira xử lý lại | Outbox, leases, idempotency, version và reconnect refetch |
| OAuth/storage/export rò dữ liệu | Quyền backend, private files, encryption và revoke tests |
| Aggregate lịch sử thiếu dữ liệu | Ghi rõ coverage/as-of, rebuild có kiểm chứng và không bịa trend |

## 12. Sau MVP — chỉ các mở rộng ngoài phạm vi ban đầu

1. Chrome extension, native mobile app, offline và push notifications.
2. Recurring tasks và tích hợp calendar ngoài Jira.
3. Epic/sprint analytics nâng cao, capacity planning và sprint song song.
4. Template marketplace/chia sẻ xuyên workspace/version propagation.
5. Billing/subscriptions, AI scheduling, chat/video, payroll và attendance processing.
6. Redis, Kubernetes hoặc tách service khi metrics chứng minh cần thiết.

Spec/plan cũ và ticket Sprint 0–3 giữ làm lịch sử/chi tiết triển khai. Roadmap v4.0
và [ticket index](../sprints/mvp-remaining-tickets.md) là nguồn phạm vi còn lại.
Các giới hạn ở các increment cơ bản chỉ áp dụng tạm thời; increment hoàn thiện thay thế rõ ràng trước
nghiệm thu full MVP. Spec cũ về concurrent timers, Jira và realtime được phục hồi,
không còn thuộc danh sách hoãn của roadmap 2.x.

Đối chiếu phạm vi với [thiết kế MVP gốc](../superpowers/specs/2026-09-23-tempodesk-design.md)
và roadmap v1 trong lịch sử Git. Việc cập nhật kế hoạch không tự xác nhận code
đã triển khai, ticket đã Done hoặc các mã mới đã tồn tại trên Jira.
