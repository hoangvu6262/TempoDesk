using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TempoDesk.Application.WorkItems;
using TempoDesk.Infrastructure.Identity;
using TempoDesk.Infrastructure.WorkItems.Persistence;
using TempoDesk.Infrastructure.Workspaces.Persistence;

namespace TempoDesk.Infrastructure.WorkItems;

internal sealed class MyWorkService(
    TempoDeskIdentityDbContext context,
    TimeProvider timeProvider) : IMyWorkService
{
    public async Task<WorkItemResult<MyWorkSummary>> GetAsync(
        Guid actorUserId,
        string? timeZone,
        CancellationToken cancellationToken = default)
    {
        if (!TryTimeZone(timeZone, out var zone))
        {
            return new(
                WorkItemResultStatus.Invalid,
                Errors: new Dictionary<string, string[]>
                {
                    ["timeZone"] = ["A valid IANA time zone is required."]
                });
        }

        var local = TimeZoneInfo.ConvertTime(
            timeProvider.GetUtcNow(), zone!);
        var today = DateOnly.FromDateTime(local.DateTime);
        var windowStartUtc = StartOfLocalDateUtc(today.AddDays(-6), zone!);
        var windowEndUtc = StartOfLocalDateUtc(today.AddDays(1), zone!);
        var tasks = await context.Tasks
            .Where(task => task.Project.ArchivedAt == null &&
                task.Project.Workspace.Members.Any(member =>
                    member.UserId == actorUserId &&
                    member.RemovedAt == null) &&
                (task.Project.Workspace.Type == WorkspaceTypeValues.Personal ||
                 task.Assignees.Any(link => link.UserId == actorUserId)) &&
                (task.Status.Category != WorkItemStatusValues.Done ||
                 task.ActivityLogs.Any(activity =>
                     activity.CreatedAt >= windowStartUtc &&
                     activity.CreatedAt < windowEndUtc &&
                     (activity.EventType == TaskActivityTypes.Created ||
                      activity.EventType == TaskActivityTypes.Updated))))
            .Include(task => task.Status)
            .Include(task => task.CreatedByUser)
            .Include(task => task.Assignees)
            .ThenInclude(link => link.User)
            .Include(task => task.TaskLabels)
            .ThenInclude(link => link.Label)
            .AsSplitQuery()
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        var taskIds = tasks.Select(task => task.Id).ToArray();
        var activity = taskIds.Length == 0
            ? []
            : await context.TaskActivityLogs
                .Where(item => taskIds.Contains(item.TaskId) &&
                    item.CreatedAt >= windowStartUtc &&
                    item.CreatedAt < windowEndUtc &&
                    (item.EventType == TaskActivityTypes.Created ||
                     item.EventType == TaskActivityTypes.Updated))
                .AsNoTracking()
                .OrderBy(item => item.CreatedAt)
                .ThenBy(item => item.Id)
                .ToListAsync(cancellationToken);
        var completions = activity
            .Where(IsCompletion)
            .GroupBy(item => item.TaskId)
            .ToDictionary(
                group => group.Key,
                group => group.Max(item => item.CreatedAt));

        var recentlyCompleted = new List<TaskSummary>();
        var overdue = new List<TaskSummary>();
        var todayItems = new List<TaskSummary>();
        var upcoming = new List<TaskSummary>();
        var later = new List<TaskSummary>();
        var unscheduled = new List<TaskSummary>();

        foreach (var task in tasks)
        {
            var summary = ToSummary(task);
            if (task.Status.Category == WorkItemStatusValues.Done)
            {
                if (completions.TryGetValue(task.Id, out var completedAt))
                {
                    var localCompletion = TimeZoneInfo.ConvertTime(
                        completedAt, zone!);
                    var completedDate = DateOnly.FromDateTime(
                        localCompletion.DateTime);
                    if (completedDate >= today.AddDays(-6) &&
                        completedDate <= today)
                    {
                        recentlyCompleted.Add(summary);
                    }
                }
                continue;
            }

            if (task.DueDate is null)
                unscheduled.Add(summary);
            else if (task.DueDate < today)
                overdue.Add(summary);
            else if (task.DueDate == today)
                todayItems.Add(summary);
            else if (task.DueDate <= today.AddDays(7))
                upcoming.Add(summary);
            else
                later.Add(summary);
        }

        return new(
            WorkItemResultStatus.Success,
            new MyWorkSummary(
                Order(recentlyCompleted),
                Order(overdue),
                Order(todayItems),
                Order(upcoming),
                Order(later),
                Order(unscheduled)));
    }

    private static bool TryTimeZone(
        string? timeZone,
        out TimeZoneInfo? zone)
    {
        if (string.IsNullOrWhiteSpace(timeZone))
        {
            zone = null;
            return false;
        }
        try
        {
            zone = TimeZoneInfo.FindSystemTimeZoneById(timeZone);
            return true;
        }
        catch (TimeZoneNotFoundException)
        {
            zone = null;
            return false;
        }
        catch (InvalidTimeZoneException)
        {
            zone = null;
            return false;
        }
    }

    private static DateTimeOffset StartOfLocalDateUtc(
        DateOnly date,
        TimeZoneInfo zone)
    {
        var local = DateTime.SpecifyKind(
            date.ToDateTime(TimeOnly.MinValue), DateTimeKind.Unspecified);
        while (zone.IsInvalidTime(local))
            local = local.AddMinutes(1);

        if (zone.IsAmbiguousTime(local))
        {
            var earliestOffset = zone.GetAmbiguousTimeOffsets(local).Max();
            return new DateTimeOffset(local, earliestOffset).ToUniversalTime();
        }

        return new DateTimeOffset(
            TimeZoneInfo.ConvertTimeToUtc(local, zone), TimeSpan.Zero);
    }

    private static bool IsCompletion(TaskActivityLog activity)
    {
        var details = activity.Details.RootElement;
        if (activity.EventType == TaskActivityTypes.Created)
        {
            return details.TryGetProperty("status", out var status) &&
                Category(status) == WorkItemStatusValues.Done;
        }

        return details.TryGetProperty("changes", out var changes) &&
            changes.TryGetProperty("status", out var statusChange) &&
            statusChange.TryGetProperty("to", out var target) &&
            Category(target) == WorkItemStatusValues.Done &&
            (!statusChange.TryGetProperty("from", out var source) ||
                Category(source) != WorkItemStatusValues.Done);
    }

    private static string? Category(JsonElement status) => status.ValueKind switch
    {
        JsonValueKind.String => status.GetString(),
        JsonValueKind.Object when status.TryGetProperty("category", out var category) =>
            category.GetString(),
        _ => null
    };

    private static List<TaskSummary> Order(
        IEnumerable<TaskSummary> tasks) => tasks
        .OrderBy(task => task.DueDate)
        .ThenBy(task => task.Title)
        .ThenBy(task => task.Id)
        .ToList();

    private static TaskSummary ToSummary(WorkTask task) => new(
        task.Id,
        task.WorkspaceId,
        task.ProjectId,
        task.ParentTaskId,
        task.Title,
        task.Description,
        task.Priority,
        task.Status.ToSummary(),
        task.StartDate,
        task.DueDate,
        task.EstimatedMinutes,
        task.SourceType,
        task.SortKey,
        task.RowVersion,
        task.CreatedAt,
        task.UpdatedAt,
        task.Assignees
            .OrderBy(link => link.User.Email)
            .Select(link => new AssigneeSummary(
                link.UserId, link.User.Email!))
            .ToList(),
        task.TaskLabels
            .OrderBy(link => link.Label.Name)
            .Select(link => new LabelSummary(
                link.LabelId, link.Label.Name))
            .ToList(),
        task.CreatedByUser?.Email);
}
