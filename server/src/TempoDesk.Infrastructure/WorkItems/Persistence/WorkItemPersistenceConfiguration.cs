using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using TempoDesk.Application.WorkItems;
using TempoDesk.Infrastructure.Identity;
using TempoDesk.Infrastructure.Workspaces.Persistence;

namespace TempoDesk.Infrastructure.WorkItems.Persistence;

public static class WorkItemPersistenceConfiguration
{
    public static void Configure(ModelBuilder builder)
    {
        ConfigureProjects(builder);
        ConfigureProjectTemplates(builder);
        ConfigureProjectTemplateRequests(builder);
        ConfigureSprints(builder);
        ConfigureProjectTaskStatuses(builder);
        ConfigureTasks(builder);
        ConfigureAssignees(builder);
        ConfigureLabels(builder);
        ConfigureTaskLabels(builder);
        ConfigureComments(builder);
        ConfigureActivity(builder);
    }

    private static void ConfigureProjects(ModelBuilder builder)
    {
        builder.Entity<Project>(entity =>
        {
            entity.ToTable("projects", "public", table =>
            {
                table.HasCheckConstraint(
                    "ck_projects_name_not_empty", "btrim(name) <> ''");
                table.HasCheckConstraint(
                    "ck_projects_updated_at", "updated_at >= created_at");
                table.HasCheckConstraint(
                    "ck_projects_archived_at",
                    "archived_at IS NULL OR archived_at >= created_at");
            });
            entity.HasKey(project => project.Id);
            entity.HasAlternateKey(project => new
                { project.WorkspaceId, project.Id })
                .HasName("uq_projects_workspace_id");
            entity.Property(project => project.Id).HasColumnName("id");
            entity.Property(project => project.WorkspaceId)
                .HasColumnName("workspace_id");
            entity.Property(project => project.Name)
                .HasColumnName("name").HasMaxLength(200).IsRequired();
            entity.Property(project => project.Key)
                .HasColumnName("project_key").HasMaxLength(8).IsRequired();
            entity.Property(project => project.LastTaskNumber)
                .HasColumnName("last_task_number").HasDefaultValue(0L);
            entity.Property(project => project.BacklogSprintEnabled)
                .HasColumnName("backlog_sprint_enabled").HasDefaultValue(true).HasSentinel(true);
            entity.HasIndex(project => new { project.WorkspaceId, project.Key })
                .IsUnique().HasDatabaseName("uq_projects_workspace_project_key");
            entity.Property(project => project.Description)
                .HasColumnName("description");
            entity.Property(project => project.CreatedAt)
                .HasColumnName("created_at")
                .HasDefaultValueSql("CURRENT_TIMESTAMP");
            entity.Property(project => project.UpdatedAt)
                .HasColumnName("updated_at")
                .HasDefaultValueSql("CURRENT_TIMESTAMP");
            entity.Property(project => project.ArchivedAt)
                .HasColumnName("archived_at");
            entity.HasOne(project => project.Workspace)
                .WithMany()
                .HasForeignKey(project => project.WorkspaceId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("fk_projects_workspace");
            entity.HasIndex(project => new
                { project.WorkspaceId, project.Name, project.Id })
                .HasDatabaseName("ix_projects_workspace_active")
                .HasFilter("archived_at IS NULL");
        });
    }

    private static void ConfigureProjectTemplates(ModelBuilder builder)
    {
        builder.Entity<ProjectTemplate>(entity =>
        {
            entity.ToTable("project_templates", "public", table =>
            {
                table.HasCheckConstraint("ck_project_templates_ownership", """
                    (kind = 'system' AND workspace_id IS NULL AND created_by_user_id IS NULL)
                    OR (kind = 'workspace' AND workspace_id IS NOT NULL AND created_by_user_id IS NOT NULL)
                    """);
                table.HasCheckConstraint("ck_project_templates_name", "name = btrim(name) AND name <> ''");
                table.HasCheckConstraint("ck_project_templates_schema_version", "schema_version > 0");
                table.HasCheckConstraint("ck_project_templates_row_version", "row_version > 0");
                table.HasCheckConstraint("ck_project_templates_updated_at", "updated_at >= created_at");
                table.HasCheckConstraint("ck_project_templates_payload", "jsonb_typeof(payload) = 'object'");
            });
            entity.HasKey(template => template.Id);
            entity.Property(template => template.Id).HasColumnName("id");
            entity.Property(template => template.Name).HasColumnName("name").HasMaxLength(200);
            entity.Property(template => template.Description).HasColumnName("description");
            entity.Property(template => template.Kind).HasColumnName("kind").HasMaxLength(20);
            entity.Property(template => template.SchemaVersion).HasColumnName("schema_version");
            entity.Property(template => template.WorkspaceId).HasColumnName("workspace_id");
            entity.Property(template => template.CreatedByUserId).HasColumnName("created_by_user_id");
            entity.Property(template => template.CreatedAt).HasColumnName("created_at").HasDefaultValueSql("CURRENT_TIMESTAMP");
            entity.Property(template => template.UpdatedAt).HasColumnName("updated_at").HasDefaultValueSql("CURRENT_TIMESTAMP");
            entity.Property(template => template.RowVersion).HasColumnName("row_version")
                .HasDefaultValue(1L).IsConcurrencyToken();
            entity.Property(template => template.Payload).HasColumnName("payload").HasColumnType("jsonb");
            entity.HasOne<Workspace>().WithMany().HasForeignKey(template => template.WorkspaceId)
                .OnDelete(DeleteBehavior.Cascade).HasConstraintName("fk_project_templates_workspace");
            entity.HasOne<ApplicationUser>().WithMany().HasForeignKey(template => template.CreatedByUserId)
                .OnDelete(DeleteBehavior.Restrict).HasConstraintName("fk_project_templates_creator");
            entity.HasIndex(template => new { template.WorkspaceId, template.Kind, template.Name, template.Id })
                .HasDatabaseName("ix_project_templates_workspace_kind_name");
        });
    }

    private static void ConfigureProjectTemplateRequests(ModelBuilder builder)
    {
        builder.Entity<ProjectTemplateRequest>(entity =>
        {
            entity.ToTable("project_template_requests", "public", table =>
                table.HasCheckConstraint("ck_project_template_requests_response", "jsonb_typeof(response) = 'object'"));
            entity.HasKey(item => new { item.WorkspaceId, item.ActorUserId, item.RequestId });
            entity.Property(item => item.WorkspaceId).HasColumnName("workspace_id");
            entity.Property(item => item.ActorUserId).HasColumnName("actor_user_id");
            entity.Property(item => item.RequestId).HasColumnName("request_id");
            entity.Property(item => item.Fingerprint).HasColumnName("fingerprint").HasMaxLength(64);
            entity.Property(item => item.Response).HasColumnName("response").HasColumnType("jsonb");
            entity.HasOne<Workspace>().WithMany().HasForeignKey(item => item.WorkspaceId)
                .OnDelete(DeleteBehavior.Cascade);
        });
    }

    private static void ConfigureSprints(ModelBuilder builder)
    {
        builder.Entity<ProjectSprint>(entity =>
        {
            entity.ToTable("project_sprints", "public");
            entity.HasKey(item => item.Id);
            entity.HasAlternateKey(item => new { item.WorkspaceId, item.ProjectId, item.Id })
                .HasName("uq_project_sprints_scope");
            entity.HasOne<Project>().WithMany()
                .HasForeignKey(item => new { item.WorkspaceId, item.ProjectId })
                .HasPrincipalKey(project => new { project.WorkspaceId, project.Id })
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasIndex(item => item.ProjectId).IsUnique()
                .HasDatabaseName("uq_project_sprints_one_active").HasFilter("status = 'active'");
            entity.Property(item => item.Id).HasColumnName("id");
            entity.Property(item => item.WorkspaceId).HasColumnName("workspace_id");
            entity.Property(item => item.ProjectId).HasColumnName("project_id");
            entity.Property(item => item.Name).HasColumnName("name").HasMaxLength(200);
            entity.Property(item => item.Goal).HasColumnName("goal");
            entity.Property(item => item.StartDate).HasColumnName("start_date");
            entity.Property(item => item.EndDate).HasColumnName("end_date");
            entity.Property(item => item.Status).HasColumnName("status").HasMaxLength(20);
            entity.Property(item => item.StartedAt).HasColumnName("started_at");
            entity.Property(item => item.CompletedAt).HasColumnName("completed_at");
            entity.Property(item => item.CreatedByUserId).HasColumnName("created_by_user_id");
            entity.Property(item => item.CompletedByUserId).HasColumnName("completed_by_user_id");
            entity.Property(item => item.CreatedAt).HasColumnName("created_at");
            entity.Property(item => item.UpdatedAt).HasColumnName("updated_at");
            entity.Property(item => item.RowVersion).HasColumnName("row_version").IsConcurrencyToken();
            entity.Property(item => item.CompletionSnapshot).HasColumnName("completion_snapshot").HasColumnType("jsonb");
        });
    }

    private static void ConfigureProjectTaskStatuses(ModelBuilder builder)
    {
        builder.Entity<ProjectTaskStatus>(entity =>
        {
            entity.ToTable("project_task_statuses", "public");
            entity.HasKey(status => status.Id);
            entity.HasAlternateKey(status => new
                { status.WorkspaceId, status.ProjectId, status.Id });
            entity.Property(status => status.Id).HasColumnName("id");
            entity.Property(status => status.WorkspaceId).HasColumnName("workspace_id");
            entity.Property(status => status.ProjectId).HasColumnName("project_id");
            entity.Property(status => status.Name).HasColumnName("name").HasMaxLength(100);
            entity.Property(status => status.NormalizedName).HasColumnName("normalized_name");
            entity.Property(status => status.Color).HasColumnName("color").HasMaxLength(20);
            entity.Property(status => status.Category).HasColumnName("category").HasMaxLength(20);
            entity.Property(status => status.SortKey).HasColumnName("sort_key").HasPrecision(30, 15);
            entity.Property(status => status.IsDefault).HasColumnName("is_default");
            entity.Property(status => status.RowVersion).HasColumnName("row_version").IsConcurrencyToken();
            entity.Property(status => status.CreatedAt).HasColumnName("created_at");
            entity.Property(status => status.UpdatedAt).HasColumnName("updated_at");
            entity.HasOne<Project>().WithMany()
                .HasForeignKey(status => new { status.WorkspaceId, status.ProjectId })
                .HasPrincipalKey(project => new { project.WorkspaceId, project.Id })
                .OnDelete(DeleteBehavior.Cascade);
        });
    }

    private static void ConfigureTasks(ModelBuilder builder)
    {
        builder.Entity<WorkTask>(entity =>
        {
            entity.ToTable("tasks", "public", table =>
            {
                table.HasCheckConstraint(
                    "ck_tasks_not_self_parent",
                    "parent_task_id IS NULL OR parent_task_id <> id");
                table.HasCheckConstraint(
                    "ck_tasks_title_not_empty", "btrim(title) <> ''");
                table.HasCheckConstraint(
                    "ck_tasks_priority",
                    "priority IN ('none', 'low', 'medium', 'high', 'urgent')");
                table.HasCheckConstraint(
                    "ck_tasks_source_type",
                    "source_type IN ('manual', 'jira')");
                table.HasCheckConstraint(
                    "ck_tasks_dates",
                    "start_date IS NULL OR due_date IS NULL OR due_date >= start_date");
                table.HasCheckConstraint(
                    "ck_tasks_estimated_minutes",
                    "estimated_minutes IS NULL OR estimated_minutes > 0");
                table.HasCheckConstraint(
                    "ck_tasks_row_version", "row_version > 0");
                table.HasCheckConstraint(
                    "ck_tasks_updated_at", "updated_at >= created_at");
                table.HasCheckConstraint(
                    "ck_tasks_deleted_at",
                    "deleted_at IS NULL OR deleted_at >= created_at");
            });
            entity.HasKey(task => task.Id);
            entity.HasAlternateKey(task => new
                { task.WorkspaceId, task.Id })
                .HasName("uq_tasks_workspace_id");
            entity.HasAlternateKey(task => new
                { task.WorkspaceId, task.ProjectId, task.Id })
                .HasName("uq_tasks_workspace_project_id");
            entity.Property(task => task.Id).HasColumnName("id");
            entity.Property(task => task.WorkspaceId)
                .HasColumnName("workspace_id");
            entity.Property(task => task.ProjectId)
                .HasColumnName("project_id");
            entity.Property(task => task.SprintId).HasColumnName("sprint_id");
            entity.HasOne(task => task.Sprint).WithMany()
                .HasForeignKey(task => new { task.WorkspaceId, task.ProjectId, task.SprintId })
                .HasPrincipalKey(sprint => new { sprint.WorkspaceId, sprint.ProjectId, sprint.Id })
                .OnDelete(DeleteBehavior.NoAction).HasConstraintName("fk_tasks_project_sprint");
            entity.HasIndex(task => new { task.WorkspaceId, task.ProjectId, task.SprintId })
                .HasDatabaseName("ix_tasks_workspace_project_sprint_id");
            entity.Property(task => task.ParentTaskId)
                .HasColumnName("parent_task_id");
            entity.Property(task => task.Number).HasColumnName("task_number");
            entity.Property(task => task.Type)
                .HasColumnName("work_item_type").HasMaxLength(10).IsRequired();
            entity.HasIndex(task => new { task.ProjectId, task.Number })
                .IsUnique().HasDatabaseName("uq_tasks_project_task_number");
            entity.Property(task => task.CreatedByUserId)
                .HasColumnName("created_by_user_id");
            entity.Property(task => task.Title)
                .HasColumnName("title").HasMaxLength(300).IsRequired();
            entity.Property(task => task.Description)
                .HasColumnName("description");
            entity.Property(task => task.Priority)
                .HasColumnName("priority").HasMaxLength(20)
                .HasDefaultValue(WorkItemPriorityValues.None).IsRequired();
            entity.Property(task => task.StatusId).HasColumnName("status_id");
            entity.HasOne(task => task.Status).WithMany()
                .HasForeignKey(task => new { task.WorkspaceId, task.ProjectId, task.StatusId })
                .HasPrincipalKey(status => new { status.WorkspaceId, status.ProjectId, status.Id })
                .OnDelete(DeleteBehavior.NoAction)
                .HasConstraintName("fk_tasks_project_status");
            entity.Property(task => task.StartDate)
                .HasColumnName("start_date");
            entity.Property(task => task.DueDate).HasColumnName("due_date");
            entity.Property(task => task.EstimatedMinutes)
                .HasColumnName("estimated_minutes");
            entity.Property(task => task.SourceType)
                .HasColumnName("source_type").HasMaxLength(20)
                .HasDefaultValue(WorkItemSourceTypeValues.Manual).IsRequired();
            entity.Property(task => task.SortKey)
                .HasColumnName("sort_key").HasPrecision(30, 15)
                .HasDefaultValue(0m);
            entity.Property(task => task.RowVersion)
                .HasColumnName("row_version").HasDefaultValue(1L)
                .ValueGeneratedOnAddOrUpdate().IsConcurrencyToken();
            entity.Property(task => task.CreatedAt)
                .HasColumnName("created_at")
                .HasDefaultValueSql("CURRENT_TIMESTAMP");
            var updatedAt = entity.Property(task => task.UpdatedAt)
                .HasColumnName("updated_at")
                .HasDefaultValueSql("CURRENT_TIMESTAMP")
                .ValueGeneratedOnAddOrUpdate();
            updatedAt.Metadata.SetBeforeSaveBehavior(PropertySaveBehavior.Save);
            entity.Property(task => task.DeletedAt)
                .HasColumnName("deleted_at");
            entity.HasOne(task => task.Project)
                .WithMany(project => project.Tasks)
                .HasForeignKey(task => new
                    { task.WorkspaceId, task.ProjectId })
                .HasPrincipalKey(project => new
                    { project.WorkspaceId, project.Id })
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("fk_tasks_project");
            entity.HasOne(task => task.Parent)
                .WithMany(parent => parent.Children)
                .HasForeignKey(task => new
                    { task.WorkspaceId, task.ProjectId, task.ParentTaskId })
                .HasPrincipalKey(parent => new
                    { parent.WorkspaceId, parent.ProjectId, parent.Id })
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("fk_tasks_parent");
            entity.HasOne(task => task.CreatedByUser)
                .WithMany()
                .HasForeignKey(task => task.CreatedByUserId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("fk_tasks_creator");
            entity.HasIndex(task => new
                { task.WorkspaceId, task.ProjectId, task.SortKey, task.Id })
                .HasDatabaseName("ix_tasks_workspace_project_active")
                .HasFilter("deleted_at IS NULL");
            entity.HasIndex(task => new
                { task.ParentTaskId, task.SortKey, task.Id })
                .HasDatabaseName("ix_tasks_parent_active")
                .HasFilter(
                    "parent_task_id IS NOT NULL AND deleted_at IS NULL");
            entity.HasIndex(task => new
                { task.WorkspaceId, task.DueDate, task.Id })
                .HasDatabaseName("ix_tasks_workspace_due_active")
                .HasFilter("due_date IS NOT NULL AND deleted_at IS NULL");
            entity.HasQueryFilter(task => task.DeletedAt == null);
        });
    }

    private static void ConfigureAssignees(ModelBuilder builder)
    {
        builder.Entity<TaskAssignee>(entity =>
        {
            entity.ToTable("task_assignees", "public");
            entity.HasKey(assignee => new
                { assignee.TaskId, assignee.UserId })
                .HasName("pk_task_assignees");
            entity.Property(assignee => assignee.WorkspaceId)
                .HasColumnName("workspace_id");
            entity.Property(assignee => assignee.TaskId)
                .HasColumnName("task_id");
            entity.Property(assignee => assignee.UserId)
                .HasColumnName("user_id");
            entity.Property(assignee => assignee.AssignedAt)
                .HasColumnName("assigned_at")
                .HasDefaultValueSql("CURRENT_TIMESTAMP");
            entity.HasOne(assignee => assignee.Task)
                .WithMany(task => task.Assignees)
                .HasForeignKey(assignee => new
                    { assignee.WorkspaceId, assignee.TaskId })
                .HasPrincipalKey(task => new
                    { task.WorkspaceId, task.Id })
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("fk_task_assignees_task");
            entity.HasOne(assignee => assignee.User)
                .WithMany()
                .HasForeignKey(assignee => assignee.UserId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("fk_task_assignees_user");
            entity.HasIndex(assignee => new
                { assignee.UserId, assignee.WorkspaceId, assignee.TaskId })
                .HasDatabaseName("ix_task_assignees_user_workspace");
        });
    }

    private static void ConfigureLabels(ModelBuilder builder)
    {
        builder.Entity<Label>(entity =>
        {
            entity.ToTable("labels", "public", table =>
            {
                table.HasCheckConstraint(
                    "ck_labels_name_not_empty", "btrim(name) <> ''");
                table.HasCheckConstraint(
                    "ck_labels_normalized_name_not_empty",
                    "btrim(normalized_name) <> ''");
            });
            entity.HasKey(label => label.Id);
            entity.HasAlternateKey(label => new
                { label.WorkspaceId, label.Id })
                .HasName("uq_labels_workspace_id");
            entity.Property(label => label.Id).HasColumnName("id");
            entity.Property(label => label.WorkspaceId)
                .HasColumnName("workspace_id");
            entity.Property(label => label.Name)
                .HasColumnName("name").HasMaxLength(100).IsRequired();
            entity.Property(label => label.NormalizedName)
                .HasColumnName("normalized_name").HasMaxLength(100)
                .IsRequired();
            entity.Property(label => label.CreatedAt)
                .HasColumnName("created_at")
                .HasDefaultValueSql("CURRENT_TIMESTAMP");
            entity.HasOne(label => label.Workspace)
                .WithMany()
                .HasForeignKey(label => label.WorkspaceId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("fk_labels_workspace");
            entity.HasIndex(label => new
                { label.WorkspaceId, label.NormalizedName })
                .HasDatabaseName("ux_labels_workspace_normalized_name")
                .IsUnique();
        });
    }

    private static void ConfigureTaskLabels(ModelBuilder builder)
    {
        builder.Entity<TaskLabel>(entity =>
        {
            entity.ToTable("task_labels", "public");
            entity.HasKey(link => new { link.TaskId, link.LabelId })
                .HasName("pk_task_labels");
            entity.Property(link => link.WorkspaceId)
                .HasColumnName("workspace_id");
            entity.Property(link => link.TaskId).HasColumnName("task_id");
            entity.Property(link => link.LabelId).HasColumnName("label_id");
            entity.HasOne(link => link.Task)
                .WithMany(task => task.TaskLabels)
                .HasForeignKey(link => new { link.WorkspaceId, link.TaskId })
                .HasPrincipalKey(task => new
                    { task.WorkspaceId, task.Id })
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("fk_task_labels_task");
            entity.HasOne(link => link.Label)
                .WithMany(label => label.TaskLabels)
                .HasForeignKey(link => new { link.WorkspaceId, link.LabelId })
                .HasPrincipalKey(label => new
                    { label.WorkspaceId, label.Id })
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("fk_task_labels_label");
            entity.HasIndex(link => new { link.LabelId, link.TaskId })
                .HasDatabaseName("ix_task_labels_label_id");
        });
    }

    private static void ConfigureComments(ModelBuilder builder)
    {
        builder.Entity<TaskComment>(entity =>
        {
            entity.ToTable("task_comments", "public", table =>
                table.HasCheckConstraint(
                    "ck_task_comments_body_not_empty", "btrim(body) <> ''"));
            entity.HasKey(comment => comment.Id);
            entity.Property(comment => comment.Id).HasColumnName("id");
            entity.Property(comment => comment.WorkspaceId)
                .HasColumnName("workspace_id");
            entity.Property(comment => comment.TaskId)
                .HasColumnName("task_id");
            entity.Property(comment => comment.AuthorUserId)
                .HasColumnName("author_user_id");
            entity.Property(comment => comment.ParentCommentId)
                .HasColumnName("parent_comment_id");
            entity.Property(comment => comment.Reactions)
                .HasColumnName("reactions").HasColumnType("jsonb").IsRequired();
            entity.Property(comment => comment.Body)
                .HasColumnName("body").IsRequired();
            entity.Property(comment => comment.CreatedAt)
                .HasColumnName("created_at")
                .HasDefaultValueSql("CURRENT_TIMESTAMP");
            entity.HasOne(comment => comment.Task)
                .WithMany(task => task.Comments)
                .HasForeignKey(comment => new
                    { comment.WorkspaceId, comment.TaskId })
                .HasPrincipalKey(task => new
                    { task.WorkspaceId, task.Id })
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("fk_task_comments_task");
            entity.HasOne(comment => comment.AuthorUser)
                .WithMany()
                .HasForeignKey(comment => comment.AuthorUserId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("fk_task_comments_author");
            entity.HasIndex(comment => new
                { comment.TaskId, comment.CreatedAt, comment.Id })
                .HasDatabaseName("ix_task_comments_task_created");
        });
    }

    private static void ConfigureActivity(ModelBuilder builder)
    {
        builder.Entity<TaskActivityLog>(entity =>
        {
            entity.ToTable("task_activity_logs", "public", table =>
            {
                table.HasCheckConstraint(
                    "ck_task_activity_logs_event_type_not_empty",
                    "btrim(event_type) <> ''");
                table.HasCheckConstraint(
                    "ck_task_activity_logs_details_object",
                    "jsonb_typeof(details) = 'object'");
            });
            entity.HasKey(activity => activity.Id);
            entity.Property(activity => activity.Id).HasColumnName("id");
            entity.Property(activity => activity.WorkspaceId)
                .HasColumnName("workspace_id");
            entity.Property(activity => activity.TaskId)
                .HasColumnName("task_id");
            entity.Property(activity => activity.ActorUserId)
                .HasColumnName("actor_user_id");
            entity.Property(activity => activity.EventType)
                .HasColumnName("event_type").HasMaxLength(50).IsRequired();
            entity.Property(activity => activity.Details)
                .HasColumnName("details").HasColumnType("jsonb")
                .HasDefaultValueSql("'{}'::jsonb");
            entity.Property(activity => activity.CreatedAt)
                .HasColumnName("created_at")
                .HasDefaultValueSql("CURRENT_TIMESTAMP");
            entity.HasOne(activity => activity.Task)
                .WithMany(task => task.ActivityLogs)
                .HasForeignKey(activity => new
                    { activity.WorkspaceId, activity.TaskId })
                .HasPrincipalKey(task => new
                    { task.WorkspaceId, task.Id })
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("fk_task_activity_logs_task");
            entity.HasOne(activity => activity.ActorUser)
                .WithMany()
                .HasForeignKey(activity => activity.ActorUserId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("fk_task_activity_logs_actor");
            entity.HasIndex(activity => new
                { activity.TaskId, activity.CreatedAt, activity.Id })
                .HasDatabaseName("ix_task_activity_logs_task_created");
        });
    }
}
