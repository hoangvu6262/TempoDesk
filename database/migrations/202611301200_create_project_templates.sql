CREATE TABLE public.project_templates (
    id uuid PRIMARY KEY,
    name varchar(200) NOT NULL,
    description text,
    kind varchar(20) NOT NULL,
    schema_version integer NOT NULL,
    workspace_id uuid,
    created_by_user_id uuid,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    row_version bigint NOT NULL DEFAULT 1,
    payload jsonb NOT NULL,
    CONSTRAINT fk_project_templates_workspace FOREIGN KEY (workspace_id)
        REFERENCES public.workspaces (id) ON DELETE CASCADE,
    CONSTRAINT fk_project_templates_creator FOREIGN KEY (created_by_user_id)
        REFERENCES public.users (id) ON DELETE RESTRICT,
    CONSTRAINT ck_project_templates_ownership CHECK (
        (kind = 'system' AND workspace_id IS NULL AND created_by_user_id IS NULL)
        OR (kind = 'workspace' AND workspace_id IS NOT NULL AND created_by_user_id IS NOT NULL)
    ),
    CONSTRAINT ck_project_templates_name CHECK (name = btrim(name) AND name <> ''),
    CONSTRAINT ck_project_templates_schema_version CHECK (schema_version > 0),
    CONSTRAINT ck_project_templates_row_version CHECK (row_version > 0),
    CONSTRAINT ck_project_templates_updated_at CHECK (updated_at >= created_at),
    CONSTRAINT ck_project_templates_payload CHECK (jsonb_typeof(payload) = 'object')
);

CREATE INDEX ix_project_templates_workspace_kind_name
    ON public.project_templates (workspace_id, kind, name, id);

CREATE FUNCTION public.guard_system_project_templates() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    touches_system boolean;
BEGIN
    touches_system := CASE TG_OP
        WHEN 'INSERT' THEN NEW.kind = 'system'
        WHEN 'DELETE' THEN OLD.kind = 'system'
        ELSE OLD.kind = 'system' OR NEW.kind = 'system'
    END;
    IF touches_system AND current_user <> (
        SELECT pg_catalog.pg_get_userbyid(relowner)
        FROM pg_catalog.pg_class WHERE oid = TG_RELID
    ) THEN
        RAISE EXCEPTION 'System project templates are read-only.' USING ERRCODE = '42501';
    END IF;

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER guard_system_project_templates
    BEFORE INSERT OR UPDATE OR DELETE ON public.project_templates
    FOR EACH ROW EXECUTE FUNCTION public.guard_system_project_templates();

WITH board(statuses) AS (
    VALUES ('[
        {"name":"To do","color":"gray","category":"todo","isDefault":true},
        {"name":"In progress","color":"blue","category":"in_progress","isDefault":false},
        {"name":"Done","color":"green","category":"done","isDefault":false}
    ]'::jsonb)
), seeds(id, name, description, backlog_sprint_enabled, tasks) AS (
    VALUES
        ('46a00000-0000-4000-8000-000000000001'::uuid, 'Simple Kanban',
            'Track work on a simple board.', false, '[]'::jsonb),
        ('46a00000-0000-4000-8000-000000000002'::uuid, 'Sprint Scrum',
            'Organize backlog work into sprints.', true, '[]'::jsonb),
        ('46a00000-0000-4000-8000-000000000003'::uuid, 'Work Checklist',
            'Start with a task and an ordered checklist.', false, '[
                {"key":"prepare","type":"task","title":"Prepare the work","priority":"none","labels":[]},
                {"key":"gather","parentKey":"prepare","type":"subtask","title":"Gather requirements","priority":"none","labels":[]},
                {"key":"review","parentKey":"prepare","type":"subtask","title":"Review the checklist","priority":"none","labels":[]}
            ]'::jsonb)
)
INSERT INTO public.project_templates
    (id, name, description, kind, schema_version, created_at, updated_at, row_version, payload)
SELECT id, name, description, 'system', 1,
    TIMESTAMPTZ '2026-11-30 00:00:00+00', TIMESTAMPTZ '2026-11-30 00:00:00+00', 1,
    jsonb_build_object('backlogSprintEnabled', backlog_sprint_enabled, 'statuses', statuses, 'tasks', tasks)
FROM seeds CROSS JOIN board;
