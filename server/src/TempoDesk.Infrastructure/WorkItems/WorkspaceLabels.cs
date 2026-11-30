using Microsoft.EntityFrameworkCore;
using TempoDesk.Infrastructure.Identity;
using TempoDesk.Infrastructure.WorkItems.Persistence;

namespace TempoDesk.Infrastructure.WorkItems;

internal static class WorkspaceLabels
{
    public static async Task<List<Label>> ResolveAsync(TempoDeskIdentityDbContext context,
        Guid workspace, IReadOnlyDictionary<string, string> names, DateTimeOffset now, CancellationToken ct)
    {
        if (names.Count == 0)
            return [];

        foreach (var (normalizedName, displayName) in names)
        {
            await context.Database.ExecuteSqlInterpolatedAsync($"""
                INSERT INTO public.labels
                    (id, workspace_id, name, normalized_name, created_at)
                VALUES ({Guid.NewGuid()}, {workspace}, {displayName}, {normalizedName}, {now})
                ON CONFLICT (workspace_id, normalized_name) DO NOTHING
                """, ct);
        }
        var normalizedNames = names.Keys.ToArray();
        return await context.Labels.Where(label => label.WorkspaceId == workspace &&
            normalizedNames.Contains(label.NormalizedName)).ToListAsync(ct);
    }
}
