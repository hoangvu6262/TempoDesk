CREATE TABLE public.project_sprints (
    id uuid PRIMARY KEY,
    workspace_id uuid NOT NULL,
    project_id uuid NOT NULL,
    name varchar(200) NOT NULL CHECK (btrim(name) <> ''),
    goal text,
    start_date date,
    end_date date,
    status varchar(20) NOT NULL DEFAULT 'draft',
    started_at timestamptz,
    completed_at timestamptz,
    created_by_user_id uuid NOT NULL REFERENCES public.users (id),
    completed_by_user_id uuid REFERENCES public.users (id),
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    row_version bigint NOT NULL DEFAULT 1 CHECK (row_version > 0),
    completion_snapshot jsonb,
    CONSTRAINT fk_project_sprints_project FOREIGN KEY (workspace_id, project_id)
        REFERENCES public.projects (workspace_id, id) ON DELETE CASCADE,
    CONSTRAINT uq_project_sprints_scope UNIQUE (workspace_id, project_id, id),
    CONSTRAINT ck_project_sprints_dates CHECK (end_date >= start_date),
    CONSTRAINT ck_project_sprints_lifecycle CHECK (
        (status = 'draft' AND started_at IS NULL AND completed_at IS NULL
            AND completed_by_user_id IS NULL AND completion_snapshot IS NULL)
        OR (status = 'active' AND started_at IS NOT NULL AND completed_at IS NULL
            AND completed_by_user_id IS NULL AND completion_snapshot IS NULL)
        OR (status = 'completed' AND started_at IS NOT NULL
            AND completed_at IS NOT NULL AND completed_at >= started_at
            AND completed_by_user_id IS NOT NULL AND completion_snapshot IS NOT NULL
            AND jsonb_typeof(completion_snapshot) = 'array')
    )
);

CREATE UNIQUE INDEX uq_project_sprints_one_active
    ON public.project_sprints (project_id) WHERE status = 'active';

ALTER TABLE public.tasks ADD COLUMN sprint_id uuid;
ALTER TABLE public.tasks ADD CONSTRAINT fk_tasks_project_sprint
    FOREIGN KEY (workspace_id, project_id, sprint_id)
    REFERENCES public.project_sprints (workspace_id, project_id, id);

CREATE INDEX ix_tasks_workspace_project_sprint_id
    ON public.tasks (workspace_id, project_id, sprint_id);
