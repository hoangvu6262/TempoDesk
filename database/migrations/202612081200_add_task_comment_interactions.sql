ALTER TABLE public.task_comments
    ADD COLUMN parent_comment_id uuid REFERENCES public.task_comments (id),
    ADD COLUMN reactions jsonb NOT NULL DEFAULT '{}'::jsonb;
