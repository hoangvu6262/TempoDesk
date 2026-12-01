using System.Globalization;
using Microsoft.EntityFrameworkCore;
using TempoDesk.Application.WorkItems;
using TempoDesk.Infrastructure.Identity;
using TempoDesk.Infrastructure.WorkItems.Persistence;

namespace TempoDesk.Infrastructure.WorkItems;

internal sealed record ProjectCreationInput(string Name, string? Description, string? Key);

internal static class ProjectCreation
{
    public static WorkItemResult<ProjectCreationInput> Validate(string? name, string? description, string? key)
    {
        var validation = WorkItemValidation.ProjectName(name);
        if (validation.Errors.Count > 0)
            return new(WorkItemResultStatus.Invalid, Errors: validation.Errors);
        if (name!.Contains('\0'))
            return Invalid<ProjectCreationInput>("name", "Name contains an invalid character.");
        if (description?.Contains('\0') == true)
            return Invalid<ProjectCreationInput>("description", "Description contains an invalid character.");

        var requestedKey = key?.Trim().ToUpperInvariant();
        if (requestedKey is not null && !ProjectKey.IsValid(requestedKey))
            return Invalid<ProjectCreationInput>("key", "Use 2–8 letters or digits, starting with a letter.");
        return new(WorkItemResultStatus.Success,
            new(validation.Value!, WorkItemValidation.NormalizeOptional(description), requestedKey));
    }

    public static async Task<WorkItemResult<string>> AllocateKeyAsync(
        TempoDeskIdentityDbContext context, Guid workspace, ProjectCreationInput input, CancellationToken ct)
    {
        var usedKeys = (await context.Projects.Where(item => item.WorkspaceId == workspace)
            .Select(item => item.Key).ToListAsync(ct)).ToHashSet(StringComparer.Ordinal);
        if (input.Key is not null && usedKeys.Contains(input.Key))
            return Invalid<string>("key", "This project key is already in use.");

        var baseKey = input.Key ?? ProjectKey.Suggest(input.Name);
        var projectKey = baseKey;
        for (var number = 2; usedKeys.Contains(projectKey); number++)
        {
            var suffix = number.ToString(CultureInfo.InvariantCulture);
            projectKey = baseKey[..Math.Min(baseKey.Length, 8 - suffix.Length)] + suffix;
        }
        return new(WorkItemResultStatus.Success, projectKey);
    }

    public static ProjectSummary ToSummary(Project project) => new(
        project.Id, project.WorkspaceId, project.Name, project.Description,
        project.CreatedAt, project.UpdatedAt, project.Key, project.BacklogSprintEnabled);

    private static WorkItemResult<T> Invalid<T>(string field, string message) =>
        new(WorkItemResultStatus.Invalid, Errors: new Dictionary<string, string[]> { [field] = [message] });
}
