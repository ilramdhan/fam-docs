-- ponytail: this guards against app bugs, not a malicious DB owner (the owner can DROP the trigger or set the GUCs).
-- Upgrade path: run the app as a separate non-owner role with REVOKE UPDATE, DELETE, TRUNCATE on audit_logs
-- and only EXECUTE on purge_audit_logs().
CREATE FUNCTION audit_logs_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE'
     AND current_setting('famdocs.audit_purge', true) = 'on'
     AND OLD.created_at < current_setting('famdocs.audit_purge_cutoff', true)::timestamptz THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'audit_logs is append-only (% not allowed)', TG_OP USING ERRCODE = 'insufficient_privilege';
END $$;
--> statement-breakpoint
CREATE TRIGGER audit_logs_no_update_delete BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_logs_guard();
--> statement-breakpoint
CREATE TRIGGER audit_logs_no_truncate BEFORE TRUNCATE ON audit_logs
  FOR EACH STATEMENT EXECUTE FUNCTION audit_logs_guard();
--> statement-breakpoint
CREATE FUNCTION purge_audit_logs(retention interval DEFAULT '365 days') RETURNS bigint
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE n bigint;
BEGIN
  PERFORM set_config('famdocs.audit_purge', 'on', true);
  PERFORM set_config('famdocs.audit_purge_cutoff', (now() - retention)::text, true);
  DELETE FROM public.audit_logs WHERE created_at < now() - retention;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('famdocs.audit_purge', 'off', true);
  RETURN n;
END $$;
