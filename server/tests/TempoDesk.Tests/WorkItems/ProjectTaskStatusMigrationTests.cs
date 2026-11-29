using Microsoft.EntityFrameworkCore;
using TempoDesk.Tests.Database;

namespace TempoDesk.Tests.WorkItems;

public sealed class ProjectTaskStatusMigrationTests
{
    [Fact]
    public async Task LegacyTasksKeepTheirStateAndMetadata()
    {
        const string legacyMigration = "202611161730_create_project_task_schema.sql";
        var now = new DateTimeOffset(2026, 11, 16, 10, 0, 0, TimeSpan.Zero);
        await using var database = new PostgreSqlFixture();
        await database.InitializeAsync(legacyMigration);
        var scenario = await WorkItemScenario.CreateAsync(database, now);
        await using var context = database.CreateContext();

        var workspace = scenario.TeamWorkspaceId;
        var owner = scenario.OwnerUserId;
        var project = Guid.NewGuid();
        var first = Guid.NewGuid();
        var second = Guid.NewGuid();
        var child = Guid.NewGuid();
        await context.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO public.projects
                (id, workspace_id, name, created_at, updated_at, archived_at)
            VALUES ({project}, {workspace}, 'Archived', {now}, {now}, {now});

            INSERT INTO public.tasks
                (id, workspace_id, project_id, created_by_user_id, parent_task_id,
                 title, status, sort_key, row_version, created_at, updated_at, deleted_at)
            VALUES
                ({first}, {workspace}, {project}, {owner}, NULL,
                 'First', 'todo', 1, 2, {now}, {now}, NULL),
                ({second}, {workspace}, {project}, {owner}, NULL,
                 'Second', 'in_progress', 2, 3, {now}, {now}, NULL),
                ({child}, {workspace}, {project}, {owner}, {second},
                 'Child', 'done', 3, 4, {now}, {now}, {now});
            """);

        await database.ApplyMigrationsAsync(afterMigration: legacyMigration);

        var rows = await context.Database.SqlQuery<string>($"""
            SELECT concat_ws('|', task.id, coalesce(task.parent_task_id::text, '-'),
                status.category, status.is_default::text, task.sort_key::integer,
                task.row_version, task.created_at = {now}, task.updated_at = {now},
                task.deleted_at IS NOT NULL) AS "Value"
            FROM public.tasks AS task
            JOIN public.project_task_statuses AS status
                ON status.id = task.status_id
            WHERE task.project_id = {project}
            ORDER BY task.sort_key
            """).ToListAsync();
        Assert.Equal(
            [
                $"{first}|-|todo|true|1|2|t|t|f",
                $"{second}|-|in_progress|false|2|3|t|t|f",
                $"{child}|{second}|done|false|3|4|t|t|t"
            ],
            rows);

        var migrated = await context.Projects.SingleAsync(item => item.Id == project);
        Assert.Equal("ARCH", migrated.Key);
        Assert.Equal(3L, migrated.LastTaskNumber);
        var items = await context.Tasks.IgnoreQueryFilters()
            .Where(task => task.ProjectId == project)
            .OrderBy(task => task.Id)
            .ToListAsync();
        Assert.Equal([1L, 2L, 3L], items.Select(item => item.Number).ToArray());
        Assert.Equal("subtask", items.Single(item => item.Id == child).Type);
        Assert.All(items.Where(item => item.Id != child), item => Assert.Equal("task", item.Type));
    }
}
