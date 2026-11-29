ALTER TABLE public.projects
    ADD COLUMN project_key varchar(8),
    ADD COLUMN last_task_number bigint NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX uq_projects_workspace_project_key
    ON public.projects (workspace_id, project_key);

DO $$
DECLARE
    project record;
    normalized text;
    base_key text;
    candidate text;
    suffix integer;
BEGIN
    FOR project IN SELECT id, workspace_id, name FROM public.projects
        ORDER BY workspace_id, created_at, id
    LOOP
        normalized := upper(regexp_replace(
            normalize(translate(project.name, 'Đđ', 'Dd'), NFD),
            U&'[\0300-\036f]', '', 'g'));
        SELECT string_agg(left(words.word, 1), '' ORDER BY words.position)
        INTO base_key
        FROM (
            SELECT word, position
            FROM regexp_split_to_table(normalized COLLATE "C", '[^A-Z0-9]+')
                WITH ORDINALITY AS parts(word, position)
            WHERE word ~ '^[A-Z]'
            ORDER BY position LIMIT 4
        ) AS words;
        IF coalesce(length(base_key), 0) < 2 THEN
            base_key := left(regexp_replace(
                regexp_replace(normalized COLLATE "C", '[^A-Z0-9]', '', 'g'),
                '^[0-9]+', ''), 4);
        END IF;
        IF length(base_key) < 2 THEN
            base_key := 'PR';
        END IF;

        candidate := base_key;
        suffix := 1;
        WHILE EXISTS (
            SELECT 1 FROM public.projects
            WHERE workspace_id = project.workspace_id AND project_key = candidate
        ) LOOP
            suffix := suffix + 1;
            candidate := left(base_key, 8 - length(suffix::text)) || suffix::text;
        END LOOP;
        UPDATE public.projects SET project_key = candidate WHERE id = project.id;
    END LOOP;
END;
$$;

ALTER TABLE public.projects
    ALTER COLUMN project_key SET NOT NULL,
    ADD CONSTRAINT ck_projects_project_key CHECK (project_key COLLATE "C" ~ '^[A-Z][A-Z0-9]{1,7}$'),
    ADD CONSTRAINT ck_projects_last_task_number CHECK (last_task_number >= 0);

ALTER TABLE public.tasks
    ADD COLUMN task_number bigint,
    ADD COLUMN work_item_type varchar(10);

ALTER TABLE public.tasks DISABLE TRIGGER set_task_update_metadata;

WITH numbered AS (
    SELECT id, row_number() OVER (PARTITION BY project_id ORDER BY created_at, id) AS number
    FROM public.tasks
)
UPDATE public.tasks AS task
SET task_number = numbered.number,
    work_item_type = CASE WHEN task.parent_task_id IS NULL THEN 'task' ELSE 'subtask' END
FROM numbered
WHERE task.id = numbered.id;

ALTER TABLE public.tasks ENABLE TRIGGER set_task_update_metadata;

UPDATE public.projects AS project
SET last_task_number = numbered.last_number
FROM (SELECT project_id, max(task_number) AS last_number FROM public.tasks GROUP BY project_id) AS numbered
WHERE project.id = numbered.project_id;

ALTER TABLE public.tasks
    ALTER COLUMN task_number SET NOT NULL,
    ALTER COLUMN work_item_type SET NOT NULL,
    ADD CONSTRAINT ck_tasks_task_number CHECK (task_number > 0),
    ADD CONSTRAINT uq_tasks_project_task_number UNIQUE (project_id, task_number),
    ADD CONSTRAINT ck_tasks_work_item_type CHECK (
        (parent_task_id IS NULL AND work_item_type IN ('task', 'story', 'bug'))
        OR (parent_task_id IS NOT NULL AND work_item_type = 'subtask')
    );
