# SCRUM-47 Project Template API Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal** — Expose the template catalog, manage private snapshots, and create independent projects with atomic cloning and durable request replay.

**Architecture** — Reuse the SCRUM-46 reader and validator at the API boundary. Workspace-locked services own snapshot mutations and project cloning. PostgreSQL commits each clone and its request receipt together.

**Tech stack** — .NET 10, ASP.NET Core, EF Core, Npgsql, PostgreSQL, xUnit and Testcontainers.

## Global constraints

- Follow the [approved SCRUM-47 design](../specs/2026-11-30-scrum-47-project-template-api-design.md), including its HTTP paths and status codes.
- Keep SQL-first migrations additive. Preserve blank-project behavior and existing sprint capabilities. SCRUM-48 consumes the new project flag and API.
- Use the authenticated actor and route workspace. Owner/Admin manage templates and clone, Member/Viewer can read, and foreign private IDs return 404.
- Keep version-1 payload limits at 200 work items including subtasks and 1 MiB compact UTF-8 JSON. Reuse the existing validator and PostgreSQL workspace lock.
- Run the commands from the repository root with Docker available. Use isolated PostgreSqlFixture instances for tests that assert seed rows.

---

## Task 1 — Project feature flag

**Files** — Create `database/migrations/202611301300_add_project_backlog_sprint_flag.sql` and `server/tests/TempoDesk.Tests/WorkItems/ProjectTemplateProjectFlagTests.cs`. Modify `server/src/TempoDesk.Infrastructure/WorkItems/Persistence/Project.cs`, `server/src/TempoDesk.Infrastructure/WorkItems/Persistence/WorkItemPersistenceConfiguration.cs`, `server/src/TempoDesk.Infrastructure/WorkItems/ProjectService.cs`, `server/src/TempoDesk.Application/WorkItems/WorkItemModels.cs`, `server/src/TempoDesk.Api/Features/WorkItems/WorkItemResponseDtos.cs`, and `server/src/TempoDesk.Api/Features/WorkItems/WorkItemControllerSupport.cs`.

**Interface** — `Project.BacklogSprintEnabled`, `ProjectSummary.BacklogSprintEnabled` and `ProjectResponseDto.BacklogSprintEnabled` are booleans.

- [ ] Write a PostgreSQL test that initializes through `202611301200_create_project_templates.sql`, inserts an existing project with raw SQL after arranging `WorkItemScenario`, and applies the new migration. Load that project through `ProjectService.GetAsync`, create a blank project, and persist and reload a project with the flag set to false. Assert that legacy and blank projects read true and false survives an insert.

  ```csharp
  Assert.True(legacy.Value!.BacklogSprintEnabled);
  Assert.True(blank.Value!.BacklogSprintEnabled);
  Assert.False((await projects.GetAsync(actor, workspace, disabledId)).Value!.BacklogSprintEnabled);
  ```

- [ ] Run `dotnet test server/tests/TempoDesk.Tests/TempoDesk.Tests.csproj --filter FullyQualifiedName~ProjectTemplateProjectFlagTests`. Expect the new flag member to be missing.
- [ ] Add the migration and EF mapping. Forward the flag through both project projections. Add a trailing optional boolean defaulting to true to the summary and DTO records to preserve existing constructors.

  ```sql
  ALTER TABLE public.projects
      ADD COLUMN backlog_sprint_enabled boolean NOT NULL DEFAULT true;
  ```

  ```csharp
  public bool BacklogSprintEnabled { get; set; } = true;
  // In the Project mapping:
  entity.Property(project => project.BacklogSprintEnabled)
      .HasColumnName("backlog_sprint_enabled").HasDefaultValue(true).HasSentinel(true);
  ```

- [ ] Update `server/tests/TempoDesk.Tests/WorkItems/ProjectTemplateMigrationTests.cs` so its legacy setup does not issue EF project queries before the new flag column exists. Insert an existing project, statuses, a sprint and a task through SQL with explicit IDs, key, task number, status and sprint references. Use its existing before/after raw row comparison. Apply the upgrade only through `202611301200_create_project_templates.sql` in that test so it measures the SCRUM-46 migration alone. The fresh side can run the entire chain.
- [ ] Rerun the focused test and `dotnet test server/tests/TempoDesk.Tests/TempoDesk.Tests.csproj --filter 'FullyQualifiedName~ProjectServiceTests|FullyQualifiedName~WorkItemApiTests|FullyQualifiedName~ProjectTemplateMigrationTests'`. Expect all to pass. Commit as `feat(SCRUM-47): persist project backlog and sprint setting`.

## Task 2 — Template catalog and snapshot management API

**Files** — Create `server/src/TempoDesk.Application/WorkItems/IProjectTemplateWriter.cs`, `server/src/TempoDesk.Infrastructure/WorkItems/ProjectTemplateWriter.cs`, `server/src/TempoDesk.Api/Features/WorkItems/ProjectTemplatesController.cs`, `server/src/TempoDesk.Api/Features/WorkItems/ProjectTemplateRequestDtos.cs`, `server/tests/TempoDesk.Tests/WorkItems/ProjectTemplateWriterTests.cs`, and `server/tests/TempoDesk.Tests/WorkItems/ProjectTemplateApiTests.cs`. Modify `server/src/TempoDesk.Infrastructure/Identity/IdentityConfiguration.cs`. Reuse `server/src/TempoDesk.Application/WorkItems/IProjectTemplateReader.cs` and `server/src/TempoDesk.Application/WorkItems/ProjectTemplatePayloadValidator.cs`.

**Interfaces** — Define `IProjectTemplateWriter` in Application and register its scoped implementation.

```csharp
Task<WorkItemResult<ProjectTemplatePreview>> SaveAsync(
    Guid actor, Guid workspace, Guid projectId, string? name, string? description, CancellationToken ct = default);
Task<WorkItemResult<ProjectTemplateSummary>> UpdateAsync(
    Guid actor, Guid workspace, Guid templateId, long rowVersion,
    FieldUpdate<string> name, FieldUpdate<string?> description, CancellationToken ct = default);
Task<WorkItemResult<object>> DeleteAsync(
    Guid actor, Guid workspace, Guid templateId, long rowVersion, CancellationToken ct = default);
```

- [ ] Write PostgreSQL writer tests from an active project and a second workspace. Assert that saved status and sibling order match the source, task keys are local, the flag is captured, and excluded source fields are absent from payload JSON. Cover 201 tasks, missing/archived/foreign projects, system update/delete, Member/Viewer denial, Admin success, stale update/delete, a matching metadata no-op, and clearing description. Assert no catalog row is added after invalid save. Add controller tests that use an authenticated principal like `WorkItemApiTests`, check authorization attributes and route templates, and check validation, `201` location, `204`, `403`, `404`, and `409` mapping.

  ```csharp
  var stale = await writer.DeleteAsync(owner, workspace, saved.Summary.Id, saved.Summary.RowVersion);
  Assert.Equal(WorkItemResultStatus.Conflict, stale.Status);
  Assert.Equal(updated.RowVersion, stale.CurrentRowVersion);
  ```

- [ ] Run `dotnet test server/tests/TempoDesk.Tests/TempoDesk.Tests.csproj --filter 'FullyQualifiedName~ProjectTemplateWriterTests|FullyQualifiedName~ProjectTemplateApiTests'`. Expect missing writer or controller before implementation.
- [ ] Implement save inside `WorkItemMutationLock.BeginAsync`, using `ManageProjects` and the active, workspace-scoped project predicate. Read status fields in `SortKey, Id` order. Query tasks before labels, using global soft-delete filtering, and bound the result first.

  ```csharp
  var tasks = await context.Tasks.AsNoTracking()
      .Where(task => task.WorkspaceId == workspace && task.ProjectId == projectId)
      .OrderBy(task => task.SortKey).ThenBy(task => task.Id)
      .Select(task => new { task.Id, task.ParentTaskId, task.Type, task.Title,
          task.Description, task.Priority, task.EstimatedMinutes })
      .Take(ProjectTemplatePayloadValidator.MaximumEntries + 1).ToListAsync(ct);
  ```

  Return the `tasks` field error for more than 200 rows before fetching labels. Load scoped label names in a second query, sort names by normalized name then ID, and group by task. Generate ordinal local keys using the task positions. Return an indexed parent error if a source parent ID cannot be mapped. Create and serialize the version-1 records with `JsonSerializerOptions.Web`, validate, then store the normalized payload from the successful result. Record owner, creator, row version 1, and UTC timestamps at database microsecond precision. Create the response from the saved row and validated payload.

- [ ] Implement update and delete under the same lock and permission check. Find the template by ID within `WorkspaceId == null || WorkspaceId == workspace`, return `Forbidden` for system rows, and verify the supplied version before editing or deleting. Reuse project-name validation for the 200-character template name and reject embedded NUL in name/description. A no-op metadata update returns the original version. Increment the version and update the timestamp for a material change. Map EF concurrency failure to conflict.

  ```csharp
  if (template.WorkspaceId is null)
      return new(WorkItemResultStatus.Forbidden);
  if (template.RowVersion != rowVersion)
      return new(WorkItemResultStatus.Conflict, CurrentRowVersion: template.RowVersion);
  ```

- [ ] Add the authorized `ProjectTemplatesController` at `api/workspaces/{workspaceId:guid}/project-templates`. Wire GET list/read to the reader and the three mutation routes to the writer. Bind PATCH fields as `JsonElement` or nullable `JsonElement` with the existing `TryRequiredString` and `TryNullableString` helpers, preserving explicit null via `JsonElement.ValueKind`. Reject an empty patch and nonpositive versions before mutation. Use `CreatedAtAction(nameof(Read), new { workspaceId, templateId = preview.Summary.Id }, preview)` and forward failures through `WorkItemControllerSupport.Failure`. Register `AddScoped<IProjectTemplateWriter, ProjectTemplateWriter>()`.
- [ ] Rerun the task filter plus `dotnet test server/tests/TempoDesk.Tests/TempoDesk.Tests.csproj --filter FullyQualifiedName~ProjectTemplateReaderTests`. Expect success. Commit as `feat(SCRUM-47): expose and manage workspace project templates`.

## Task 3 — Atomic clone and durable replay

**Files** — Create `database/migrations/202611301400_create_project_template_requests.sql`, `server/src/TempoDesk.Infrastructure/WorkItems/Persistence/ProjectTemplateRequest.cs`, `server/src/TempoDesk.Infrastructure/WorkItems/ProjectCreation.cs`, `server/src/TempoDesk.Infrastructure/WorkItems/ProjectTemplateCloner.cs`, `server/src/TempoDesk.Application/WorkItems/IProjectTemplateCloner.cs`, `server/src/TempoDesk.Api/Features/WorkItems/ProjectTemplateProjectsController.cs`, and `server/tests/TempoDesk.Tests/WorkItems/ProjectTemplateCloneTests.cs`. Modify `server/src/TempoDesk.Infrastructure/WorkItems/ProjectService.cs`, `server/src/TempoDesk.Infrastructure/Identity/TempoDeskIdentityDbContext.cs`, `server/src/TempoDesk.Infrastructure/WorkItems/Persistence/WorkItemPersistenceConfiguration.cs`, `server/src/TempoDesk.Infrastructure/Identity/IdentityConfiguration.cs`, `server/src/TempoDesk.Api/Features/WorkItems/ProjectTemplateRequestDtos.cs`, and `server/tests/TempoDesk.Tests/WorkItems/ProjectTemplateApiTests.cs`.

**Interfaces** — `IProjectTemplateCloner.CreateAsync(Guid actor, Guid workspace, CreateProjectFromTemplate request, CancellationToken ct = default)` returns `Task<WorkItemResult<ProjectSummary>>`. Define `CreateProjectFromTemplate(Guid TemplateId, Guid RequestId, string? Name, string? Description, string? Key)`.

- [ ] Write integration cases to clone all three system templates and a private saved project. Use a custom board, task and child in a nondefault status, label variants with an existing normalized destination label, a deleted task, assignee, dates, sprint, comment and activity on the source. Assert new project/status/task IDs, new task-label links, matching label reuse, preserved titles, task types, priorities, estimates and sibling order, mapped parent, default status and null sprint IDs. Check project counter by creating the next task through TaskService. Assert no source-only data carried over and source and clone remain intact after editing and deleting the template.
- [ ] Add concurrency and failure tests. Start two cloners with separate contexts and a shared request ID via `Task.WhenAll`. Assert one project and one receipt. Replay normalized equivalent fields, assert conflict for changed input, and replay after editing the project and deleting the template. Cover independent request keys under a different actor or workspace, role denial and foreign template denial. Create a test-only PostgreSQL trigger as migrator that raises on task insertion, assert project/status/task/label/receipt counts match baseline after failure, drop the trigger in a finally block and retry the same request ID.

  ```csharp
  var results = await Task.WhenAll(left.CreateAsync(actor, workspace, request),
      right.CreateAsync(actor, workspace, request));
  Assert.All(results, result => Assert.Equal(WorkItemResultStatus.Success, result.Status));
  Assert.Equal(results[0].Value, results[1].Value);
  ```

- [ ] Add API tests for `POST /projects/from-template`, authenticated actor, positive input validation, `201` project location, stable replay body, and `409` for a mismatched request. Run `dotnet test server/tests/TempoDesk.Tests/TempoDesk.Tests.csproj --filter 'FullyQualifiedName~ProjectTemplateCloneTests|FullyQualifiedName~ProjectTemplateApiTests'`. Expect missing cloner or controller.
- [ ] Add the SQL receipt table and corresponding EF entity and set. Store the immutable application summary as `JsonDocument` in `response`. Scope identity by the composite primary key. Add no relation to the template.

  ```sql
  CREATE TABLE public.project_template_requests (
      workspace_id uuid NOT NULL REFERENCES public.workspaces (id) ON DELETE CASCADE,
      actor_user_id uuid NOT NULL,
      request_id uuid NOT NULL,
      fingerprint varchar(64) NOT NULL,
      response jsonb NOT NULL CHECK (jsonb_typeof(response) = 'object'),
      PRIMARY KEY (workspace_id, actor_user_id, request_id)
  );
  ```

- [ ] Extract project name, description and requested-key normalization and available key allocation from `ProjectService.CreateAsync` into `ProjectCreation`. Provide `Validate(string? name, string? description, string? key)` returning `WorkItemResult<ProjectCreationInput>` with normalized values and `AllocateKeyAsync(TempoDeskIdentityDbContext context, Guid workspace, ProjectCreationInput input, CancellationToken ct)` returning `Task<WorkItemResult<string>>`. Keep explicit duplicate rejection and generated key suffixing, including archived keys. Both callers hold the workspace lock during allocation.
- [ ] Implement cloner authorization, replay and source read. Validate nonempty IDs and project inputs. Once authorized inside the lock, hash the normalized requested input with `SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(new { request.TemplateId, input.Name, input.Description, input.Key }))` and store uppercase hex. Load any prior receipt by its full key and return its deserialized summary if the fingerprint matches, otherwise conflict. For first requests, use the scoped reader to validate the template and forward its result. Resolve project key only after the receipt and template checks.
- [ ] Build the new records in the same locked transaction. Assign status IDs and ordered sort keys, preallocate task IDs, and attach parent references using the payload key map. Allocate task numbers with `index + 1`, set the project counter to task count and use `(index + 1) * 1000m` for task order. Set default status, null sprint, actor, manual source type, and microsecond timestamps from one clock reading. Apply the payload feature flag. Resolve normalized labels once per workspace and reuse the existing insert-on-conflict pattern in `TaskService`. Add links using `TaskLabel { WorkspaceId = workspace, TaskId = task.Id, LabelId = label.Id }`. Store the response and commit in the same transaction.

  ```csharp
  context.ProjectTemplateRequests.Add(new ProjectTemplateRequest
  {
      WorkspaceId = workspace, ActorUserId = actor, RequestId = request.RequestId,
      Fingerprint = fingerprint, Response = JsonSerializer.SerializeToDocument(summary)
  });
  await context.SaveChangesAsync(ct);
  await transaction.CommitAsync(ct);
  ```

- [ ] Register `AddScoped<IProjectTemplateCloner, ProjectTemplateCloner>()`. Add the authenticated clone controller route and use `CreatedAtAction(nameof(ProjectsController.Read), "Projects", new { workspaceId, projectId = response.Id }, response)`. The dedicated controller preserves the blank controller's existing constructor and API.
- [ ] Rerun the task filter and the full suite. Confirm migrations run on clean and populated PostgreSQL, all acceptance cases pass, and there are no whitespace errors. Commit as `feat(SCRUM-47): clone projects atomically with request replay`.

  ```sh
  dotnet test server/tests/TempoDesk.Tests/TempoDesk.Tests.csproj --filter 'FullyQualifiedName~ProjectTemplate'
  dotnet test server/tests/TempoDesk.Tests/TempoDesk.Tests.csproj
  git diff --check
  ```
