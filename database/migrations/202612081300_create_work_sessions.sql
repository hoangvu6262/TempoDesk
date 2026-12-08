CREATE TABLE public.work_sessions (
    id uuid PRIMARY KEY,
    workspace_id uuid NOT NULL,
    project_id uuid NOT NULL,
    task_id uuid NOT NULL,
    assigned_user_id uuid NOT NULL REFERENCES public.users (id),
    created_by_user_id uuid NOT NULL REFERENCES public.users (id),
    planned_start timestamptz NOT NULL,
    planned_end timestamptz NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    row_version bigint NOT NULL DEFAULT 1,
    CONSTRAINT fk_work_sessions_task FOREIGN KEY (workspace_id, project_id, task_id)
        REFERENCES public.tasks (workspace_id, project_id, id) ON DELETE CASCADE,
    CONSTRAINT ck_work_sessions_interval CHECK (planned_end > planned_start),
    CONSTRAINT ck_work_sessions_updated_at CHECK (updated_at >= created_at),
    CONSTRAINT ck_work_sessions_row_version CHECK (row_version > 0)
);

CREATE INDEX ix_work_sessions_calendar
    ON public.work_sessions (workspace_id, project_id, planned_start, id);
CREATE INDEX ix_work_sessions_task
    ON public.work_sessions (workspace_id, project_id, task_id);
