CREATE TABLE public.session_assignees (
    session_id uuid NOT NULL REFERENCES public.work_sessions (id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES public.users (id),
    PRIMARY KEY (session_id, user_id)
);

CREATE INDEX ix_session_assignees_user_session ON public.session_assignees (user_id, session_id);

INSERT INTO public.session_assignees (session_id, user_id)
SELECT id, assigned_user_id FROM public.work_sessions;

ALTER TABLE public.work_sessions
    DROP COLUMN assigned_user_id,
    ADD COLUMN estimated_minutes integer,
    ADD COLUMN status varchar(12) NOT NULL DEFAULT 'planned',
    ADD CONSTRAINT ck_work_sessions_estimated_minutes CHECK (estimated_minutes > 0),
    ADD CONSTRAINT ck_work_sessions_status CHECK (status IN ('planned', 'completed', 'cancelled'));
