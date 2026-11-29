CREATE OR REPLACE FUNCTION public.set_task_update_metadata()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.row_version := OLD.row_version + 1;
    NEW.updated_at := GREATEST(clock_timestamp(), OLD.updated_at, NEW.created_at);
    RETURN NEW;
END;
$$;
