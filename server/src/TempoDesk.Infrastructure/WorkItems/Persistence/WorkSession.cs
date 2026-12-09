using Microsoft.EntityFrameworkCore;
using TempoDesk.Application.WorkItems;
using TempoDesk.Infrastructure.Identity;

namespace TempoDesk.Infrastructure.WorkItems.Persistence;

public sealed class WorkSession
{
    public Guid Id { get; set; }
    public Guid WorkspaceId { get; set; }
    public Guid ProjectId { get; set; }
    public Guid TaskId { get; set; }
    public ICollection<SessionAssignee> Assignees { get; } = [];
    public int? EstimatedMinutes { get; set; }
    public string Status { get; set; } = "planned";
    public Guid CreatedByUserId { get; set; }
    public DateTimeOffset PlannedStart { get; set; }
    public DateTimeOffset PlannedEnd { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public long RowVersion { get; set; } = 1;

    internal WorkSessionSummary ToSummary() => new(
        Id, WorkspaceId, ProjectId, TaskId, Assignees.Select(item => item.UserId).Order().ToArray(), CreatedByUserId,
        PlannedStart, PlannedEnd, CreatedAt, UpdatedAt, RowVersion, EstimatedMinutes, Status);

    internal static void Configure(ModelBuilder builder)
    {
        builder.Entity<WorkSession>(entity =>
        {
            entity.ToTable("work_sessions", "public", table =>
            {
                table.HasCheckConstraint("ck_work_sessions_interval", "planned_end > planned_start");
                table.HasCheckConstraint("ck_work_sessions_updated_at", "updated_at >= created_at");
                table.HasCheckConstraint("ck_work_sessions_row_version", "row_version > 0");
                table.HasCheckConstraint("ck_work_sessions_estimated_minutes", "estimated_minutes > 0");
                table.HasCheckConstraint("ck_work_sessions_status", "status IN ('planned', 'completed', 'cancelled')");
            });
            entity.HasKey(session => session.Id);
            entity.Property(session => session.Id).HasColumnName("id");
            entity.Property(session => session.WorkspaceId).HasColumnName("workspace_id");
            entity.Property(session => session.ProjectId).HasColumnName("project_id");
            entity.Property(session => session.TaskId).HasColumnName("task_id");
            entity.Property(session => session.EstimatedMinutes).HasColumnName("estimated_minutes");
            entity.Property(session => session.Status).HasColumnName("status").HasMaxLength(12);
            entity.Property(session => session.CreatedByUserId).HasColumnName("created_by_user_id");
            entity.Property(session => session.PlannedStart).HasColumnName("planned_start");
            entity.Property(session => session.PlannedEnd).HasColumnName("planned_end");
            entity.Property(session => session.CreatedAt).HasColumnName("created_at");
            entity.Property(session => session.UpdatedAt).HasColumnName("updated_at");
            entity.Property(session => session.RowVersion).HasColumnName("row_version").IsConcurrencyToken();
            entity.HasOne<WorkTask>().WithMany()
                .HasForeignKey(session => new { session.WorkspaceId, session.ProjectId, session.TaskId })
                .HasPrincipalKey(task => new { task.WorkspaceId, task.ProjectId, task.Id })
                .HasConstraintName("fk_work_sessions_task").OnDelete(DeleteBehavior.Cascade);
            entity.HasOne<ApplicationUser>().WithMany().HasForeignKey(session => session.CreatedByUserId)
                .OnDelete(DeleteBehavior.NoAction);
            entity.HasIndex(session => new { session.WorkspaceId, session.ProjectId, session.PlannedStart, session.Id })
                .HasDatabaseName("ix_work_sessions_calendar");
            entity.HasIndex(session => new { session.WorkspaceId, session.ProjectId, session.TaskId })
                .HasDatabaseName("ix_work_sessions_task");
        });

        builder.Entity<SessionAssignee>(entity =>
        {
            entity.ToTable("session_assignees", "public");
            entity.HasKey(item => new { item.SessionId, item.UserId });
            entity.Property(item => item.SessionId).HasColumnName("session_id");
            entity.Property(item => item.UserId).HasColumnName("user_id");
            entity.HasOne<WorkSession>().WithMany(session => session.Assignees).HasForeignKey(item => item.SessionId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne<ApplicationUser>().WithMany().HasForeignKey(item => item.UserId).OnDelete(DeleteBehavior.NoAction);
            entity.HasIndex(item => new { item.UserId, item.SessionId }).HasDatabaseName("ix_session_assignees_user_session");
        });
    }
}

public sealed class SessionAssignee
{
    public Guid SessionId { get; set; }
    public Guid UserId { get; set; }
}
