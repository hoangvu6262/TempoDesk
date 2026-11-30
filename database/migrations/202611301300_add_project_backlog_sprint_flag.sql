ALTER TABLE public.projects
    ADD COLUMN backlog_sprint_enabled boolean NOT NULL DEFAULT true;
