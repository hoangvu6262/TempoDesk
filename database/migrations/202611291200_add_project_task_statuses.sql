CREATE TABLE public.project_task_statuses (
    id uuid PRIMARY KEY,
    workspace_id uuid NOT NULL,
    project_id uuid NOT NULL,
    name varchar(100) NOT NULL,
    normalized_name text NOT NULL,
    color varchar(20) NOT NULL,
    category varchar(20) NOT NULL,
    sort_key numeric(30, 15) NOT NULL,
    is_default boolean NOT NULL DEFAULT false,
    row_version bigint NOT NULL DEFAULT 1,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_project_task_statuses_project
        FOREIGN KEY (workspace_id, project_id)
        REFERENCES public.projects (workspace_id, id) ON DELETE CASCADE,
    CONSTRAINT uq_project_task_statuses_scope UNIQUE (workspace_id, project_id, id),
    CONSTRAINT uq_project_task_statuses_name UNIQUE (workspace_id, project_id, normalized_name),
    CONSTRAINT ck_project_task_statuses_name CHECK (name = btrim(name) AND name <> ''),
    CONSTRAINT ck_project_task_statuses_color
        CHECK (color IN ('gray', 'blue', 'green', 'purple', 'orange', 'red')),
    CONSTRAINT ck_project_task_statuses_category
        CHECK (category IN ('todo', 'in_progress', 'done')),
    CONSTRAINT ck_project_task_statuses_default CHECK (NOT is_default OR category = 'todo'),
    CONSTRAINT ck_project_task_statuses_row_version CHECK (row_version > 0)
);

CREATE UNIQUE INDEX ux_project_task_statuses_default
    ON public.project_task_statuses (workspace_id, project_id)
    WHERE is_default;

INSERT INTO public.project_task_statuses
    (id, workspace_id, project_id, name, normalized_name, color, category, sort_key, is_default)
SELECT gen_random_uuid(), project.workspace_id, project.id, seed.name,
    upper(seed.name), seed.color, seed.category, seed.sort_key, seed.category = 'todo'
FROM public.projects AS project
CROSS JOIN (VALUES
    ('To do', 'gray', 'todo', 0),
    ('In progress', 'blue', 'in_progress', 1),
    ('Done', 'green', 'done', 2)
) AS seed(name, color, category, sort_key);

ALTER TABLE public.tasks ADD COLUMN status_id uuid;

-- Preserve task metadata during backfill.
ALTER TABLE public.tasks DISABLE TRIGGER set_task_update_metadata;
UPDATE public.tasks AS task
SET status_id = status.id
FROM public.project_task_statuses AS status
WHERE status.workspace_id = task.workspace_id
    AND status.project_id = task.project_id
    AND status.category = task.status;
ALTER TABLE public.tasks ENABLE TRIGGER set_task_update_metadata;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM public.tasks WHERE status_id IS NULL) THEN
        RAISE EXCEPTION 'Project task status migration left unmapped tasks';
    END IF;
END;
$$;

ALTER TABLE public.tasks
    ALTER COLUMN status_id SET NOT NULL,
    ADD CONSTRAINT fk_tasks_project_status
        FOREIGN KEY (workspace_id, project_id, status_id)
        REFERENCES public.project_task_statuses (workspace_id, project_id, id),
    DROP COLUMN status;

CREATE INDEX ix_tasks_workspace_project_status
    ON public.tasks (workspace_id, project_id, status_id, sort_key, id);
