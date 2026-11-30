using System.Text.Json;

namespace TempoDesk.Api.Controllers;

public sealed record SaveProjectTemplateRequestDto(Guid ProjectId, string? Name, string? Description = null);

public sealed record UpdateProjectTemplateRequestDto(
    long RowVersion, JsonElement Name = default, JsonElement Description = default);

public sealed record DeleteProjectTemplateRequestDto(long RowVersion);

public sealed record CreateProjectFromTemplateRequestDto(
    Guid TemplateId, Guid RequestId, string? Name, string? Description = null, string? Key = null);
