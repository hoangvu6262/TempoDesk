CREATE TABLE public.project_template_requests (
    workspace_id uuid NOT NULL REFERENCES public.workspaces (id) ON DELETE CASCADE,
    actor_user_id uuid NOT NULL,
    request_id uuid NOT NULL,
    fingerprint varchar(64) NOT NULL,
    response jsonb NOT NULL,
    PRIMARY KEY (workspace_id, actor_user_id, request_id),
    CONSTRAINT ck_project_template_requests_response CHECK (jsonb_typeof(response) = 'object')
);
