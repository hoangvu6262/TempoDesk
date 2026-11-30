# SCRUM-46 Project Templates Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal** — Persist three system templates and provide a workspace-scoped backend catalog with validated previews.

**Architecture** — Application owns the versioned snapshot contract and validation. A SQL-first migration creates and seeds the catalog, and Infrastructure checks workspace access before projecting metadata or validating a preview.

**Tech stack** — .NET 10, System.Text.Json, EF Core, Npgsql, PostgreSQL, xUnit and Testcontainers.

## Global constraints

- Follow the [approved SCRUM-46 design](../specs/2026-11-30-scrum-46-project-templates-design.md) and SCRUM-45 status rules. Add one SQL migration and keep applied migrations intact.
- Version 1 supports a single board, up to 200 task/subtask entries combined, and compact UTF-8 JSON up to 1 MiB. Array positions determine order.
- System templates use fixed IDs and timestamps, have null workspace and creator, and are read-only to the runtime role. Private templates are visible only within the requested workspace after membership authorization.
- SCRUM-46 delivers an internal read contract. SCRUM-47 owns HTTP and mutations, and SCRUM-48 owns the UI.
- Run commands from the repository root. PostgreSQL tests require a running Docker engine.

---

## File map

- `server/src/TempoDesk.Application/WorkItems/ProjectTemplatePayload.cs` defines the version-1 records.
- `server/src/TempoDesk.Application/WorkItems/ProjectTemplatePayloadValidator.cs` parses, validates and normalizes a snapshot. `server/src/TempoDesk.Application/WorkItems/WorkItemValues.cs` holds the shared SCRUM-45 status rules used by the validator and status service.
- `database/migrations/202611301200_create_project_templates.sql` creates the catalog, runtime guard and fixed seeds.
- `server/src/TempoDesk.Infrastructure/WorkItems/Persistence/ProjectTemplate.cs` and `server/src/TempoDesk.Infrastructure/WorkItems/Persistence/WorkItemPersistenceConfiguration.cs` define the EF model. `server/src/TempoDesk.Infrastructure/Identity/TempoDeskIdentityDbContext.cs` exposes the set.
- `server/src/TempoDesk.Application/WorkItems/IProjectTemplateReader.cs` defines list, get and their return models. `server/src/TempoDesk.Infrastructure/WorkItems/ProjectTemplateReader.cs` implements both reads. `server/src/TempoDesk.Infrastructure/Identity/IdentityConfiguration.cs` registers the reader.
- The corresponding test files are listed below. Use independent `PostgreSqlFixture` instances for tests that assert seed data because shared fixture reset uses `TRUNCATE … CASCADE` on workspaces and users.

## Task 1 — Version 1 payload and validator

**Files**

- Create `server/src/TempoDesk.Application/WorkItems/ProjectTemplatePayload.cs` and `server/src/TempoDesk.Application/WorkItems/ProjectTemplatePayloadValidator.cs`.
- Modify `server/src/TempoDesk.Application/WorkItems/WorkItemValues.cs` and `server/src/TempoDesk.Infrastructure/WorkItems/ProjectTaskStatusService.cs` only as needed to share status validation constants.
- Test `server/tests/TempoDesk.Tests/WorkItems/ProjectTemplatePayloadValidatorTests.cs`.

**Interface** — `ProjectTemplatePayloadValidator.Validate(int schemaVersion, JsonElement payload)` returns `WorkItemResult<ProjectTemplatePayload>`. Use success only for a validated, normalized snapshot. Add `SchemaVersion = 1`, `MaximumEntries = 200`, and `MaximumPayloadBytes = 1_048_576` constants on the validator.

- [x] Write a failing test using a valid raw JSON document with `backlogSprintEnabled`, `statuses`, and `tasks`. Assert typed values and array order. Add malformed shape cases using JSON strings so missing booleans cannot silently become false. Check invalid categories, category coverage, zero/two defaults and a non-todo default, duplicate normalized names, invalid colors, null entries, and unsupported versions. Test a child before its root, a missing parent, self-parent, a two-node cycle, a grandchild, duplicate keys, and root/child type mismatches. Also cover title, duplicate and malformed labels, invalid priority, zero and fractional estimates, and null estimates. Example assertion:

  ```csharp
  var result = ProjectTemplatePayloadValidator.Validate(1, document.RootElement);
  Assert.Equal(WorkItemResultStatus.Invalid, result.Status);
  Assert.Contains("tasks[1].parentKey", result.Errors!.Keys);
  ```

  Build 199 roots and one subtask, then append a distinct subtask to exceed the limit. Assert the first payload succeeds and the second reports `tasks`. Separately add a description consisting of more than `MaximumPayloadBytes` ASCII characters and assert an error at `payload`.
- [x] Run `dotnet test server/tests/TempoDesk.Tests/TempoDesk.Tests.csproj --filter FullyQualifiedName~ProjectTemplatePayloadValidatorTests`. Expect missing payload/validator types on the first run.
- [x] Define the records below in `TempoDesk.Application.WorkItems`. Annotate the non-optional JSON properties with `[property: JsonRequired]`, including each flag, list, and non-null status/task field. Validate null collection values, elements and non-null strings explicitly because a required property can be present with a null value.

  ```csharp
  public sealed record ProjectTemplatePayload(bool BacklogSprintEnabled,
      IReadOnlyList<ProjectTemplateStatus> Statuses, IReadOnlyList<ProjectTemplateTask> Tasks);
  public sealed record ProjectTemplateStatus(string Name, string Color, string Category, bool IsDefault);
  public sealed record ProjectTemplateTask(string Key, string? ParentKey, string Type,
      string Title, string? Description, string Priority, int? EstimatedMinutes,
      IReadOnlyList<string> Labels);
  ```

- [x] Implement `Validate`. Reject an unsupported version at `schemaVersion` and a non-object at `payload`. Measure compact UTF-8 JSON with `JsonSerializer.SerializeToUtf8Bytes(payload).Length`. Deserialize with web camel-case names, strict number handling and unmapped members disallowed. Convert `JsonException.Path` to a field path by removing the `$.` prefix, falling back to `payload`. Use the existing result convention:

  ```csharp
  return errors.Count == 0
      ? new(WorkItemResultStatus.Success, snapshot)
      : new(WorkItemResultStatus.Invalid, Errors: errors);
  ```

  Check the task limit before traversing tasks. Build a `Dictionary<string, ProjectTemplateTask>` with ordinal comparison using `TryAdd` so a duplicate reports `tasks[i].key` instead of throwing. For each supplied parent key, require a different key and a lookup hit with `ParentKey == null`. Use `WorkItemTypeValues.IsValid` with `Guid.Empty` as a presence marker for child type checks. Use `WorkItemValidation.Task(new(task.Title, task.Description, task.Priority, null, null, null, task.EstimatedMinutes, ParentTaskId: null))` and prefix its keys with `tasks[i].`. Use `WorkItemValidation.Label` and an ordinal set of normalized names per task. Move the SCRUM-45 color predicate (`gray`, `blue`, `green`, `purple`, `orange`, `red`), category predicate, and name limit (100) into shared Application code. Reject embedded NUL in status names as the existing status service does. Compare trimmed status names after `ToUpperInvariant()`. Preserve array order and use normalized display values for trimmed status names, task titles, descriptions, and labels in a successful preview. Report aggregate category coverage/default count at `statuses` and individual failures at the corresponding indexed field.
- [x] Rerun the validator filter. Run `dotnet test server/tests/TempoDesk.Tests/TempoDesk.Tests.csproj --filter FullyQualifiedName~ProjectTaskStatusApiTests` if status constants moved. Expect both filters to pass. Commit the validator, records, related constant changes and tests together.

## Task 2 — Database catalog, runtime guard and deterministic seeds

**Files**

- Create `database/migrations/202611301200_create_project_templates.sql` and `server/src/TempoDesk.Infrastructure/WorkItems/Persistence/ProjectTemplate.cs`.
- Modify `server/src/TempoDesk.Infrastructure/WorkItems/Persistence/WorkItemPersistenceConfiguration.cs` and `server/src/TempoDesk.Infrastructure/Identity/TempoDeskIdentityDbContext.cs`.
- Test `server/tests/TempoDesk.Tests/WorkItems/ProjectTemplateMigrationTests.cs`.

**Interfaces** — `TempoDeskIdentityDbContext.ProjectTemplates` is a `DbSet<ProjectTemplate>`. Map row properties `Id`, `Name`, `Description`, `Kind`, `SchemaVersion`, `WorkspaceId`, `CreatedByUserId`, `CreatedAt`, `UpdatedAt`, `RowVersion`, and `Payload`. `Payload` is a `JsonDocument` mapped to `jsonb`. Task 3 reads these rows and passes `Payload.RootElement` to Task 1.

- [x] Add tests for clean migration and upgrade. Use a fresh fixture with `InitializeAsync()` for the clean case. In the upgrade case, initialize through `202611300900_keep_task_update_timestamps_monotonic.sql`, use `WorkItemScenario` and the existing project, task and sprint services to create a project with its default statuses, a draft and a task assigned to it. Capture project, status, task and sprint rows including IDs, references, versions and timestamps. Apply `database.ApplyMigrationsAsync(afterMigration: previousMigration)` and compare the captured data using fresh no-tracking queries. In both cases assert exactly three fixed seeds and validate each stored payload:

  ```csharp
  var seeds = await context.ProjectTemplates.AsNoTracking().OrderBy(x => x.Id).ToListAsync();
  Assert.Equal(3, seeds.Count);
  Assert.All(seeds, seed => Assert.Equal(WorkItemResultStatus.Success,
      ProjectTemplatePayloadValidator.Validate(seed.SchemaVersion, seed.Payload.RootElement).Status));
  ```

  Add runtime-role tests using separate commands for system insert, update, delete and private-to-system reclassification. Assert SQLSTATE `42501` and reload the seeds afterward. For reclassification, insert an otherwise valid workspace row with a real creator and set kind and both ownership fields together in the prohibited update.
- [x] Run `dotnet test server/tests/TempoDesk.Tests/TempoDesk.Tests.csproj --filter FullyQualifiedName~ProjectTemplateMigrationTests`. Expect the missing EF set to cause compilation failure before implementation.
- [x] Add the table with `uuid` PK and foreign keys, `varchar(200)` name, `text` nullable description, `varchar(20)` kind, `integer` schema version, `timestamptz` timestamps, `bigint` row version default 1, and `jsonb` payload. Use workspace cascade and creator restrict. Add a lookup index `(workspace_id, kind, name, id)`. Require a nonblank trimmed name, `updated_at >= created_at`, positive versions and `jsonb_typeof(payload) = 'object'`. Use this ownership check:

  ```sql
  CHECK ((kind = 'system' AND workspace_id IS NULL AND created_by_user_id IS NULL)
      OR (kind = 'workspace' AND workspace_id IS NOT NULL AND created_by_user_id IS NOT NULL))
  ```

  Attach a `BEFORE INSERT OR UPDATE OR DELETE` row trigger with an invoker-context function. Resolve the migration owner's role from the table rather than hard-coding the configured database username:

  ```sql
  SELECT pg_catalog.pg_get_userbyid(relowner) INTO table_owner
  FROM pg_catalog.pg_class WHERE oid = TG_RELID;
  ```

  For `current_user <> table_owner`, reject `OLD.kind = 'system'` on UPDATE/DELETE and `NEW.kind = 'system'` on INSERT/UPDATE with `RAISE EXCEPTION 'System project templates are read-only' USING ERRCODE = '42501'`. Branch on the operation before checking `OLD` or `NEW`, return `OLD` for deletes and `NEW` otherwise. The runtime role has no `TRUNCATE` grant.
- [x] Seed system IDs `46a00000-0000-4000-8000-000000000001` through `46a00000-0000-4000-8000-000000000003` in Kanban, Scrum, Checklist order. Set both timestamps to `TIMESTAMPTZ '2026-11-30 00:00:00+00'`, both versions to 1, kind to `system`, and both ownership fields to null. Use the spec's names, with descriptions `Track work on a simple board.`, `Organize backlog work into sprints.`, and `Start with a task and an ordered checklist.` Build each snapshot from one shared status literal and three fixed flag/task values using `jsonb_build_object`. Use this structure for the ordered status literal:

  ```json
  [
    {"name":"To do","color":"gray","category":"todo","isDefault":true},
    {"name":"In progress","color":"blue","category":"in_progress","isDefault":false},
    {"name":"Done","color":"green","category":"done","isDefault":false}
  ]
  ```

  Kanban and Scrum use `[]` for `tasks`. Set `backlogSprintEnabled` true only for Scrum. Checklist uses the following task array:

  ```json
  [
    {"key":"prepare","type":"task","title":"Prepare the work","priority":"none","labels":[]},
    {"key":"gather","parentKey":"prepare","type":"subtask","title":"Gather requirements","priority":"none","labels":[]},
    {"key":"review","parentKey":"prepare","type":"subtask","title":"Review the checklist","priority":"none","labels":[]}
  ]
  ```

- [x] Map the EF entity to `public.project_templates` in `ConfigureProjectTemplates`, called from `WorkItemPersistenceConfiguration.Configure`. Match columns, default, foreign keys, index and SQL checks. Configure `RowVersion` with `.HasDefaultValue(1L).IsConcurrencyToken()` and add `public DbSet<ProjectTemplate> ProjectTemplates => Set<ProjectTemplate>();` to the context. Add assertions for fixed IDs, metadata, and full payload equality between fresh and upgraded databases. Compare JSON structurally.
- [x] Rerun the migration filter. Expect clean and legacy paths and runtime guard tests to pass against PostgreSQL. Commit the migration, mappings and tests together.

## Task 3 — Workspace-authorized list and preview

**Files**

- Create `server/src/TempoDesk.Application/WorkItems/IProjectTemplateReader.cs` and `server/src/TempoDesk.Infrastructure/WorkItems/ProjectTemplateReader.cs`.
- Modify `server/src/TempoDesk.Infrastructure/Identity/IdentityConfiguration.cs`.
- Test `server/tests/TempoDesk.Tests/WorkItems/ProjectTemplateReaderTests.cs`.

**Interfaces** — Define `ProjectTemplateSummary(Guid Id, string Name, string? Description, string Kind, int SchemaVersion, Guid? WorkspaceId, Guid? CreatedByUserId, DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt, long RowVersion)` and `ProjectTemplatePreview(ProjectTemplateSummary Summary, ProjectTemplatePayload Payload)`. The reader contract is:

```csharp
Task<WorkItemResult<IReadOnlyList<ProjectTemplateSummary>>> ListAsync(
    Guid actorUserId, Guid workspaceId, CancellationToken cancellationToken = default);
Task<WorkItemResult<ProjectTemplatePreview>> GetAsync(
    Guid actorUserId, Guid workspaceId, Guid templateId, CancellationToken cancellationToken = default);
```

- [x] Add a PostgreSQL test that creates `WorkItemScenario` in an isolated fixture and inserts private templates in its team and personal workspaces, where the owner has membership in both. Use the existing owner, admin, member and Viewer identities, plus the unrelated actor for the negative case. Read all seeds and assert the common column order, Scrum-only flag, empty Scrum task list, Checklist parent and child order, and system-first list sort. Seed an invalid private payload using the fixture so get returns `Invalid` at the indexed field. Test both directions of private ID isolation and compare with an unknown ID:

  ```csharp
  var foreign = await reader.GetAsync(scenario.OwnerUserId, scenario.TeamWorkspaceId, personalId);
  var missing = await reader.GetAsync(scenario.OwnerUserId, scenario.TeamWorkspaceId, Guid.NewGuid());
  Assert.Equal(WorkItemResultStatus.NotFound, foreign.Status);
  Assert.Equal(missing, foreign);
  ```

  Assert non-members get `NotFound` for both list and get, including a known system ID. Check that the foreign result carries no metadata. Exercise the scoped DI registration when resolving the reader for at least one test.
- [x] Run `dotnet test server/tests/TempoDesk.Tests/TempoDesk.Tests.csproj --filter FullyQualifiedName~ProjectTemplateReaderTests`. Expect missing reader types before implementation.
- [x] Implement `internal sealed class ProjectTemplateReader(TempoDeskIdentityDbContext context, IWorkspaceAuthorizationService authorization) : IProjectTemplateReader`. Authorize with `WorkspaceAction.ViewWorkItems` at the start of each operation. Map missing access to `NotFound` and denied access to `Forbidden` as in `ProjectService`. Start every template query with:

  ```csharp
  context.ProjectTemplates.AsNoTracking()
      .Where(template => template.WorkspaceId == null || template.WorkspaceId == workspaceId);
  ```

  List with `OrderBy(template => template.WorkspaceId != null).ThenBy(template => template.Name).ThenBy(template => template.Id)`. Project only `ProjectTemplateSummary` in SQL. Get a single scoped row by ID, return `NotFound` when absent, validate using its schema version and payload, and pass through the validation errors if invalid. Register `services.AddScoped<IProjectTemplateReader, ProjectTemplateReader>();` near the existing work-item services.
- [x] Run the reader filter, then the full verification set. Expect all template cases and existing server suites to pass. Commit reader and tests together.

  ```sh
  dotnet test server/tests/TempoDesk.Tests/TempoDesk.Tests.csproj --filter 'FullyQualifiedName~ProjectTemplate'
  dotnet test server/tests/TempoDesk.Tests/TempoDesk.Tests.csproj
  git diff --check
  ```
