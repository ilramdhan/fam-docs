-- Phase 12: purge_audit_logs() is SECURITY DEFINER; without a floor `select purge_audit_logs('0 s')` wiped the whole log.
-- Retention can only be >= 365 days (SPEC §9), and EXECUTE is no longer granted to PUBLIC (owner keeps it; a future
-- non-owner app role gets an explicit GRANT).
CREATE OR REPLACE FUNCTION purge_audit_logs(retention interval DEFAULT '365 days') RETURNS bigint
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE n bigint;
BEGIN
  IF retention IS NULL OR retention < interval '365 days' THEN
    RAISE EXCEPTION 'audit retention must be at least 365 days' USING ERRCODE = 'insufficient_privilege';
  END IF;
  PERFORM set_config('famdocs.audit_purge', 'on', true);
  PERFORM set_config('famdocs.audit_purge_cutoff', (now() - retention)::text, true);
  DELETE FROM public.audit_logs WHERE created_at < now() - retention;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('famdocs.audit_purge', 'off', true);
  RETURN n;
END $$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION purge_audit_logs(interval) FROM PUBLIC;
